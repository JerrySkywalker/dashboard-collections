import assert from 'node:assert/strict'
import test from 'node:test'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import {
  resolveMotionPreference,
  SkinRegistry,
  validateSkinLayoutSpec,
} from '../src/motion.js'
import { AppShell, CollapsibleSidebar } from '../src/shell.js'
import { EmptyState, ErrorState, PermissionBoundary, StatusBadge } from '../src/overlays.js'
import { CopyField, DataTable, MetricCard } from '../src/table.js'
import { downsampleSeriesPoints, formatUnitValue, Sparkline, TimeSeriesChart } from '../src/charts.js'
import { computeGraphLayout, GraphView } from '../src/graph.js'
import {
  AlertList,
  createFixtureLiveDataSource,
  createSseLiveDataSource,
  DiagnosticsPanel,
  EventTimeline,
  SseLineParser,
} from '../src/observability.js'
import { HudFrame, SegmentedGauge, TelemetryReadout } from '../src/hud.js'

test('motion preference resolution and declarative SkinRegistry validation', () => {
  assert.equal(resolveMotionPreference('system', true), 'off')
  assert.equal(resolveMotionPreference('system', false), 'standard')
  assert.equal(resolveMotionPreference('off', false), 'off')
  assert.equal(resolveMotionPreference('standard', true), 'standard')

  const valid = validateSkinLayoutSpec({
    id: 'flight-hud',
    version: 1,
    localizedName: { en: 'Flight HUD', 'zh-CN': '飞行平视仪' },
    shell: 'hud',
    navStyle: 'hud-rail',
    overviewLayout: 'hud-cockpit',
    cardStyle: 'hud-segmented',
    density: 'compact',
    defaultThemeId: 'oled-black',
    defaultMode: 'oled',
  })
  assert.equal(valid.ok, true)

  const xss = validateSkinLayoutSpec({
    id: 'bad',
    version: 1,
    localizedName: { en: '<script>alert(1)</script>', 'zh-CN': '坏' },
    shell: 'topbar',
    navStyle: 'tabs',
    overviewLayout: 'collection-grid',
    cardStyle: 'bordered',
    density: 'comfortable',
    defaultThemeId: 'graphite',
    defaultMode: 'dark',
  })
  assert.equal(xss.ok, false)

  const unknownField = validateSkinLayoutSpec({
    id: 'extra',
    version: 1,
    localizedName: { en: 'Extra', 'zh-CN': '额外' },
    shell: 'topbar',
    navStyle: 'tabs',
    overviewLayout: 'collection-grid',
    cardStyle: 'bordered',
    density: 'comfortable',
    defaultThemeId: 'graphite',
    defaultMode: 'dark',
    customCss: 'body{display:none}',
  })
  assert.equal(unknownField.ok, false)

  const reg = new SkinRegistry()
  reg.register(valid.ok ? valid.value : {})
  assert.equal(reg.list().length, 1)
  assert.equal(reg.get('flight-hud')?.shell, 'hud')
})

test('MetricCard strictly distinguishes missing values from zero', () => {
  const zeroHtml = renderToStaticMarkup(
    <MetricCard label="Errors" value={0} unit="count" status="healthy" statusLabel="Healthy" />,
  )
  assert.match(zeroHtml, /data-missing="false"/)
  assert.match(zeroHtml, />0</)

  const missingHtml = renderToStaticMarkup(
    <MetricCard label="Throughput" value={null} unit="bytes/s" status="unavailable" statusLabel="Unavailable" missingLabel="N/A" />,
  )
  assert.match(missingHtml, /data-missing="true"/)
  assert.match(missingHtml, />N\/A</)
  assert.doesNotMatch(missingHtml, />0</)
})

test('TimeSeriesChart unit formatting, gap-preserving downsampling, and Sparkline null breaks', () => {
  assert.equal(formatUnitValue(1536, 'bytes', 'en'), '1.5 KiB')
  assert.equal(formatUnitValue(2_500_000, 'bits/s', 'en'), '2.5 Mbps')
  assert.equal(formatUnitValue(null, 'bytes/s', 'en'), '—')

  const big = Array.from({ length: 1200 }, (_, i) => ({
    ts: 1_760_000_000_000 + i * 5000,
    value: i >= 500 && i <= 520 ? null : Math.sin(i / 20) * 100 + 200,
  }))
  const sampled = downsampleSeriesPoints(big, 200)
  assert.ok(sampled.length <= 240)
  assert.ok(sampled.some((p) => p.value === null), 'downsampling must preserve null gaps')

  const sparkHtml = renderToStaticMarkup(
    <Sparkline
      ariaLabel="CPU trend"
      points={[
        { ts: 1, value: 10 },
        { ts: 2, value: 20 },
        { ts: 3, value: null },
        { ts: 4, value: 30 },
        { ts: 5, value: 40 },
      ]}
    />,
  )
  const pathCount = (sparkHtml.match(/<path /g) ?? []).length
  assert.equal(pathCount, 2, 'null gap must split Sparkline into 2 disconnected path segments')

  const tsHtml = renderToStaticMarkup(
    <TimeSeriesChart
      title="Service Resource Monitor"
      demoNotice="Demo data"
      series={[
        { id: 'cpu', label: 'CPU', unit: 'percent', points: [{ ts: 1000, value: 24 }, { ts: 2000, value: null }, { ts: 3000, value: 31 }] },
        { id: 'net', label: 'Network', unit: 'bytes/s', points: [{ ts: 1000, value: 2048 }, { ts: 2000, value: 4096 }] },
      ]}
    />,
  )
  assert.match(tsHtml, /Service Resource Monitor/)
  assert.match(tsHtml, /Demo data/)
})

test('computeGraphLayout handles DAG, cycles, multi-edges, isolated nodes, and bounds', () => {
  const nodes = [
    { id: 'n1', label: 'Ingest', kind: 'stage', status: 'healthy' as const },
    { id: 'n2', label: 'Build', kind: 'stage', status: 'healthy' as const },
    { id: 'n3', label: 'Verify', kind: 'stage', status: 'warning' as const },
    { id: 'n4', label: 'Isolated Worker', kind: 'worker', status: 'unknown' as const },
  ]
  const edges = [
    { id: 'e1', from: 'n1', to: 'n2', status: 'healthy' as const, label: 'artifact' },
    { id: 'e2', from: 'n2', to: 'n3', status: 'healthy' as const, label: 'pass-1' },
    { id: 'e3', from: 'n2', to: 'n3', status: 'info' as const, label: 'pass-2' },
    { id: 'e4', from: 'n3', to: 'n2', status: 'warning' as const, label: 'retry-cycle' },
  ]
  const layout = computeGraphLayout(nodes, edges)
  assert.equal(layout.nodes.length, 4)
  assert.equal(layout.edges.length, 4)
  assert.equal(layout.hasCycles, true)
  const isolatedNode = layout.nodes.find((n) => n.node.id === 'n4')
  assert.equal(isolatedNode?.layer, -1)
  const multi = layout.edges.filter((e) => e.edge.from === 'n2' && e.edge.to === 'n3')
  assert.notEqual(multi[0]?.curveOffset, multi[1]?.curveOffset, 'parallel multi-edges must get distinct curve offsets')

  // Bounded truncation
  const bounded = computeGraphLayout(nodes, edges, { maxNodes: 2, maxEdges: 1 })
  assert.equal(bounded.nodes.length, 2)
  assert.equal(bounded.truncatedNodes, 2)

  const html = renderToStaticMarkup(<GraphView title="Task DAG" nodes={nodes} edges={edges} motion="off" />)
  assert.match(html, /Task DAG/)
  assert.doesNotMatch(html, /dc-graph-edge-flowing/, 'edges without positive flow must stay static')

  // Domain container groups + explicit column layers (even for zero-degree idle client nodes)
  const domainNodes = [
    { id: 'c-active', label: 'ZenBook Duo', kind: 'CLIENT', status: 'healthy' as const, layer: 0, order: 0 },
    { id: 'c-idle', label: 'Skyforge', kind: 'CLIENT', status: 'unknown' as const, layer: 0, order: 1 },
    { id: 'o-1', label: 'Bay 94', kind: 'OUTPOST', status: 'healthy' as const, layer: 1 },
    { id: 'o-2', label: 'Pad 327', kind: 'OUTPOST', status: 'healthy' as const, layer: 1 },
    { id: 'egress', label: 'Egress', kind: 'EGRESS', status: 'healthy' as const, layer: 2 },
  ]
  const domainEdges = [
    { id: 'link-1', from: 'c-active', to: 'o-1', status: 'healthy' as const, flow: 1024 },
    { id: 'link-2', from: 'o-1', to: 'egress', status: 'healthy' as const, flow: 1024 },
  ]
  const domainGroups = [
    { id: 'hub-domain', label: 'Hub · Mos Eisley', badge: 'HUB', status: 'info' as const, nodeIds: ['o-1', 'o-2'] },
  ]
  const groupedLayout = computeGraphLayout(domainNodes, domainEdges, { groups: domainGroups })
  assert.equal(groupedLayout.groups.length, 1)
  const idlePos = groupedLayout.nodes.find((p) => p.node.id === 'c-idle')
  const activePos = groupedLayout.nodes.find((p) => p.node.id === 'c-active')
  assert.equal(idlePos?.layer, 0, 'explicit layer=0 keeps zero-edge idle client in left column')
  assert.equal(idlePos?.x, activePos?.x, 'both active and idle clients align in column 0')
  const groupHtml = renderToStaticMarkup(
    <GraphView title="Data Plane" nodes={domainNodes} edges={domainEdges} groups={domainGroups} motion="off" />,
  )
  assert.match(groupHtml, /dc-graph-group/)
  assert.match(groupHtml, /Hub · Mos Eisley/)
})

test('LiveDataSource generic fixture supports snapshot, delta, stale, pause, fault, and epoch reset', () => {
  const src = createFixtureLiveDataSource<{ count: number }, { inc: number }>({
    initial: { count: 10 },
    applyDelta: (cur, d) => ({ count: cur.count + d.inc }),
    epoch: 'ep-1',
  })
  const seen: string[] = []
  const unsub = src.subscribe((s) => seen.push(s.connectionState))
  src.connect()
  assert.equal(src.getSnapshot().connectionState, 'live')
  assert.equal(src.getSnapshot().data?.count, 10)
  src.emitDelta({ inc: 5 })
  assert.equal(src.getSnapshot().data?.count, 15)
  assert.equal(src.getSnapshot().cursor, 'ep-1:2')
  src.injectStale()
  assert.equal(src.getSnapshot().connectionState, 'stale')
  src.pause()
  assert.equal(src.getSnapshot().connectionState, 'paused')
  src.injectFault('stream disconnected')
  assert.equal(src.getSnapshot().connectionState, 'error')
  src.resetEpoch('ep-2', { count: 100 })
  assert.equal(src.getSnapshot().epoch, 'ep-2')
  assert.equal(src.getSnapshot().data?.count, 100)
  unsub()
  src.disconnect()
  assert.equal(src.getSnapshot().connectionState, 'closed')
  assert.ok(seen.includes('live') && seen.includes('stale') && seen.includes('error'))
})

test('AppShell, DataTable, Overlays, Observability, and HUD render cleanly via SSR', () => {
  const html = renderToStaticMarkup(
    <AppShell
      layout="hud"
      motion="off"
      navItems={[{ id: 'home', label: 'Overview' }, { id: 'tasks', label: 'Tasks' }]}
      activeNavId="home"
      onSelectNav={() => undefined}
    >
      <HudFrame title="Telemetry Bus" status="healthy" statusLabel="Ready">
        <SegmentedGauge label="Budget" ratio={null} missingLabel="Pending" />
        <TelemetryReadout label="Rate" value={0} unit="B/s" />
      </HudFrame>
      <DataTable
        rows={[{ id: '1', name: 'worker-a', load: 0.42 }]}
        columns={[
          { id: 'name', header: 'Name', render: (r) => r.name, sortValue: (r) => r.name },
          { id: 'load', header: 'Load', render: (r) => r.load, sortValue: (r) => r.load },
        ]}
        getRowId={(r) => r.id}
        selectable
      />
      <EventTimeline events={[{ id: 'e1', timestamp: '2026-12-20T00:00:00Z', category: 'sys', title: 'Started', status: 'healthy' }]} />
      <AlertList alerts={[{ id: 'a1', severity: 'warning', source: 'scheduler', timestamp: '2026-12-20T00:00:00Z', title: 'High latency' }]} />
      <DiagnosticsPanel checks={[{ id: 'c1', label: 'Store', status: 'healthy', statusLabel: 'OK', summary: 'Writable', rawCode: 'store_ok' }]} />
      <PermissionBoundary allowed={false} title="Read-only" reason="Insufficient role">
        <span>Hidden</span>
      </PermissionBoundary>
      <CopyField label="Token" value="sample-value" masked />
      <EmptyState title="Empty" />
      <ErrorState title="Error" code="unavailable" />
      <StatusBadge status="stale" label="Stale" />
      <CollapsibleSidebar items={[{ id: 'a', label: 'Alpha' }]} activeId="a" onSelect={() => undefined} collapsed onCollapsedChange={() => undefined} />
    </AppShell>,
  )
  assert.match(html, /Telemetry Bus/)
  assert.match(html, /data-motion="off"/)
  assert.match(html, /Read-only/)
  assert.match(html, /store_ok/)
})

test('SseLineParser handles CRLF, multiline data, retry, and keepalive comments', () => {
  const parser = new SseLineParser()
  const events = parser.feed(
    'id: ep1:1\r\nevent: snapshot\r\nretry: 2500\r\ndata: {"v":\r\ndata: 42}\r\n\r\n: keepalive\n\n',
  )
  assert.equal(events.length, 2)
  assert.equal(events[0]?.event, 'snapshot')
  assert.equal(events[0]?.id, 'ep1:1')
  assert.equal(events[0]?.retryMs, 2500)
  assert.equal(events[0]?.data, '{"v":\n42}')
  assert.equal(events[1]?.commentOnly, true)
})

test('createSseLiveDataSource supports snapshot, delta, Last-Event-ID resume, resync_required, and 401 stop', async () => {
  const seenHeaders: Array<string | null> = []
  let callCount = 0
  let resyncReason = ''
  let unauthStatus = 0

  const encoder = new TextEncoder()
  const mockFetch = (async (_url: RequestInfo | URL, init?: RequestInit) => {
    const hdrs = (init?.headers ?? {}) as Record<string, string>
    seenHeaders.push(hdrs['Last-Event-ID'] ?? null)
    callCount += 1

    if (callCount === 1) {
      const payload =
        'id: e1:1\nevent: snapshot\ndata: {"n":10}\n\n' +
        'id: e1:2\nevent: delta\ndata: {"inc":5}\n\n' +
        ': keepalive\n\n'
      return new Response(
        new ReadableStream({
          start(c) {
            c.enqueue(encoder.encode(payload))
            c.close()
          },
        }),
        { status: 200, headers: { 'Content-Type': 'text/event-stream' } },
      )
    }

    if (callCount === 2) {
      const payload =
        'event: resync_required\ndata: {"reason":"backpressure_overflow","dropped":3}\n\n'
      return new Response(
        new ReadableStream({
          start(c) {
            c.enqueue(encoder.encode(payload))
            c.close()
          },
        }),
        { status: 200, headers: { 'Content-Type': 'text/event-stream' } },
      )
    }

    return new Response('unauthorized', { status: 401 })
  }) as typeof fetch

  const src = createSseLiveDataSource<{ n: number }, { n?: number; inc?: number }>({
    url: '/api/v1/events/stream',
    baseRetryMs: 100,
    maxRetryMs: 200,
    staleAfterMs: 0,
    fetchImpl: mockFetch,
    onResyncRequired: (r) => {
      resyncReason = r
    },
    onUnauthorized: (s) => {
      unauthStatus = s
    },
    applyEvent: (cur, ev, p) => {
      if (ev === 'snapshot' && typeof p.n === 'number') return { n: p.n }
      if (ev === 'delta' && cur && typeof p.inc === 'number') return { n: cur.n + p.inc }
      return cur
    },
  })

  src.connect()
  for (let i = 0; i < 40; i += 1) {
    if (src.getSnapshot().connectionState === 'unauthorized') break
    await new Promise((r) => setTimeout(r, 30))
  }

  const snap = src.getSnapshot()
  assert.equal(snap.connectionState, 'unauthorized')
  assert.equal(unauthStatus, 401)
  assert.equal(snap.data?.n, 15)
  assert.equal(resyncReason, 'backpressure_overflow')
  assert.equal(snap.backpressureDropped, 3)
  assert.equal(seenHeaders[0], null)
  assert.equal(seenHeaders[1], 'e1:2', 'reconnect must send Last-Event-ID cursor')
  assert.equal(seenHeaders[2], null, 'resync_required must clear stale cursor before reconnect')
  src.disconnect()
})
