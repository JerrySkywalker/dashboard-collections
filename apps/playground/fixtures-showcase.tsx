import { Activity, Cpu, GitBranch, Network, ShieldCheck } from 'lucide-react'
import { useMemo, useState } from 'react'
import { AppShell } from '../../src/shell.js'
import { AsyncAction, Modal, StatusBadge } from '../../src/overlays.js'
import { DataTable, DetailGrid, MetricCard } from '../../src/table.js'
import { Sparkline, TimeSeriesChart, type TimeSeries } from '../../src/charts.js'
import { GraphView, type GraphEdge, type GraphNode } from '../../src/graph.js'
import {
  AlertList,
  createFixtureLiveDataSource,
  DiagnosticsPanel,
  EventTimeline,
  useLiveDataSource,
} from '../../src/observability.js'
import { HudFrame, SegmentedGauge, TechGridBackdrop, TelemetryReadout } from '../../src/hud.js'
import type { SkinShellKind } from '../../src/motion.js'

const BASE_TS = 1_766_200_000_000

const SERVICE_SERIES: readonly TimeSeries[] = [
  {
    id: 'cpu',
    label: 'CPU Utilization',
    unit: 'percent',
    source: 'fixture://host-metrics',
    coverage: 0.94,
    points: Array.from({ length: 48 }, (_, i) => ({
      ts: BASE_TS + i * 60_000,
      value: i >= 20 && i <= 22 ? null : Math.round((28 + Math.sin(i / 4) * 14 + (i % 5)) * 10) / 10,
    })),
  },
  {
    id: 'io',
    label: 'Disk Read Rate',
    unit: 'bytes/s',
    source: 'fixture://host-metrics',
    coverage: 0.94,
    points: Array.from({ length: 48 }, (_, i) => ({
      ts: BASE_TS + i * 60_000,
      value: i >= 20 && i <= 22 ? null : Math.round((1_200_000 + Math.cos(i / 3) * 450_000)),
    })),
  },
]

const WORKFLOW_NODES: readonly GraphNode[] = [
  { id: 'fetch', label: 'Fetch Source', kind: 'stage', status: 'healthy', subtitle: '0.8s' },
  { id: 'compile', label: 'Compile Artifacts', kind: 'stage', status: 'healthy', subtitle: '14.2s' },
  { id: 'unit', label: 'Unit Suite', kind: 'check', status: 'healthy', subtitle: '128 passed' },
  { id: 'lint', label: 'Static Analysis', kind: 'check', status: 'warning', subtitle: '1 retry' },
  { id: 'package', label: 'Package Bundle', kind: 'stage', status: 'healthy', subtitle: '2.1s' },
  { id: 'quarantine', label: 'Quarantined Runner', kind: 'isolated', status: 'unknown', subtitle: 'unassigned' },
]

const WORKFLOW_EDGES: readonly GraphEdge[] = [
  { id: 'w1', from: 'fetch', to: 'compile', status: 'healthy', label: 'tarball' },
  { id: 'w2', from: 'compile', to: 'unit', status: 'healthy', label: 'bin' },
  { id: 'w3', from: 'compile', to: 'lint', status: 'warning', label: 'ast' },
  { id: 'w4', from: 'lint', to: 'compile', status: 'warning', kind: 'dashed', label: 'retry-loop' },
  { id: 'w5', from: 'unit', to: 'package', status: 'healthy', label: 'pass' },
  { id: 'w6', from: 'lint', to: 'package', status: 'info', label: 'advisory' },
]

const MESH_NODES: readonly GraphNode[] = [
  { id: 'ingress-a', label: 'Ingress Alpha', kind: 'edge', status: 'healthy', badge: '2 links' },
  { id: 'worker-1', label: 'Compute Node 1', kind: 'worker', status: 'healthy', badge: 'active' },
  { id: 'worker-2', label: 'Compute Node 2', kind: 'worker', status: 'stale', badge: 'stale' },
  { id: 'archive-s', label: 'Cold Store', kind: 'storage', status: 'healthy', badge: 'ro' },
]

const MESH_EDGES: readonly GraphEdge[] = [
  { id: 'm1', from: 'ingress-a', to: 'worker-1', status: 'healthy', kind: 'data', label: 'stream-a', flow: 1 },
  { id: 'm2', from: 'ingress-a', to: 'worker-2', status: 'stale', kind: 'data', label: 'stream-b', quality: 'stale', flow: 0 },
  { id: 'm3', from: 'worker-1', to: 'archive-s', status: 'info', kind: 'control', label: 'checkpoint' },
  { id: 'm4', from: 'worker-2', to: 'archive-s', status: 'warning', kind: 'dashed', label: 'delayed' },
]

export function FixturesShowcase({ onBack }: { onBack?: () => void }) {
  const [tab, setTab] = useState<'service' | 'dag' | 'mesh'>('service')
  const [shellLayout, setShellLayout] = useState<SkinShellKind>('sidebar')
  const [motion, setMotion] = useState<'standard' | 'off'>('standard')
  const [collapsed, setCollapsed] = useState(false)
  const [selectedNode, setSelectedNode] = useState<string | null>('compile')
  const [range, setRange] = useState('1h')
  const [modalOpen, setModalOpen] = useState(false)
  const [acked, setAcked] = useState<Set<string>>(() => new Set())

  const liveSource = useMemo(
    () =>
      createFixtureLiveDataSource<{ ticks: number; queueDepth: number }, { delta: number }>({
        initial: { ticks: 1, queueDepth: 3 },
        applyDelta: (cur, d) => ({ ticks: cur.ticks + 1, queueDepth: Math.max(0, cur.queueDepth + d.delta) }),
        produceDelta: (_, seq) => ({ delta: seq % 2 === 0 ? 1 : -1 }),
        intervalMs: 4000,
      }),
    [],
  )
  const liveSnap = useLiveDataSource(liveSource, true)

  return (
    <AppShell
      layout={shellLayout}
      motion={motion}
      sidebarCollapsed={collapsed}
      onSidebarCollapsedChange={setCollapsed}
      brand={<strong>Framework 0.4 Fixtures</strong>}
      navItems={[
        { id: 'service', label: 'Service Monitor', icon: <Cpu size={16} />, group: 'non-ftl' },
        { id: 'dag', label: 'Task Workflow DAG', icon: <GitBranch size={16} />, group: 'non-ftl' },
        { id: 'mesh', label: 'Generic Mesh HUD', icon: <Network size={16} />, group: 'generic' },
      ]}
      navGroupLabels={{ 'non-ftl': 'Non-Domain Fixtures', generic: 'Topology & HUD' }}
      activeNavId={tab}
      onSelectNav={(id) => setTab(id as 'service' | 'dag' | 'mesh')}
      headerActions={
        <>
          <select
            className="dc-input"
            aria-label="Shell layout"
            value={shellLayout}
            onChange={(e) => setShellLayout(e.target.value as SkinShellKind)}
          >
            <option value="topbar">Classic (Topbar)</option>
            <option value="sidebar">Command Deck (Sidebar)</option>
            <option value="hud">Flight HUD</option>
            <option value="minimal">Minimal</option>
          </select>
          <button type="button" className="dc-button" onClick={() => setMotion((m) => (m === 'off' ? 'standard' : 'off'))}>
            Motion: {motion}
          </button>
          <button type="button" className="dc-button" onClick={() => setModalOpen(true)}>
            Test Modal
          </button>
          {onBack && (
            <button type="button" className="dc-button" onClick={onBack}>
              Back to Playground
            </button>
          )}
        </>
      }
      statusStrip={
        <>
          <StatusBadge status="info" label="Demo data / 演示数据" />
          <StatusBadge
            status={liveSnap.connectionState === 'live' ? 'healthy' : liveSnap.connectionState === 'error' ? 'critical' : 'stale'}
            label={`LiveDataSource: ${liveSnap.connectionState} (${liveSnap.cursor ?? 'none'})`}
          />
          <button type="button" className="dc-button" onClick={() => liveSource.pause()}>Pause</button>
          <button type="button" className="dc-button" onClick={() => liveSource.injectStale()}>Inject Stale</button>
          <button type="button" className="dc-button" onClick={() => liveSource.injectFault('Fixture transport reset')}>Inject Fault</button>
          <button type="button" className="dc-button" onClick={() => liveSource.reconnect()}>Reconnect</button>
        </>
      }
    >
      {tab === 'service' && (
        <>
          <DetailGrid columns={3}>
            <MetricCard
              label="Host CPU"
              value={31.4}
              unit="%"
              status="healthy"
              statusLabel="Measured"
              source="fixture://host-metrics"
              observedAt="2026-12-20T00:00:00Z"
              sparkline={<Sparkline points={SERVICE_SERIES[0]!.points} ariaLabel="CPU trend" />}
            />
            <MetricCard
              label="Queue Depth (Live Fixture)"
              value={liveSnap.data?.queueDepth ?? null}
              unit="jobs"
              status={liveSnap.connectionState === 'live' ? 'healthy' : 'stale'}
              statusLabel={liveSnap.connectionState}
              source="fixture://live-queue"
            />
            <MetricCard
              label="Unobserved GPU Temp"
              value={null}
              unit="°C"
              status="unsupported"
              statusLabel="Unsupported"
              missingLabel="Unavailable"
              source="fixture://sensor-absent"
            />
          </DetailGrid>
          <TimeSeriesChart
            title="Service Resource Monitor (Non-FTL Fixture)"
            demoNotice="Demo data / 演示数据"
            series={SERVICE_SERIES}
            ranges={[{ id: '1h', label: '1h' }, { id: '24h', label: '24h' }, { id: '30d', label: '30d' }]}
            selectedRange={range}
            onSelectRange={setRange}
            motion={motion}
            sourceLabel="Synthetic host resource metrics with explicit null gap at samples 20-22"
          />
          <AlertList
            alerts={[
              {
                id: 'al-1',
                severity: 'warning',
                source: 'fixture://disk-monitor',
                timestamp: '2026-12-20T00:02:00Z',
                title: 'Sample gap detected on storage collector',
                guidance: 'Check synthetic collector heartbeat; UI acknowledgement is local only.',
              },
            ]}
            acknowledgedIds={acked}
            onAcknowledge={(id) => setAcked((prev) => new Set(prev).add(id))}
          />
        </>
      )}

      {tab === 'dag' && (
        <>
          <GraphView
            title="Generic Task / Workflow DAG (Cycles, Multi-Edge & Isolated Node)"
            nodes={WORKFLOW_NODES}
            edges={WORKFLOW_EDGES}
            selectedNodeId={selectedNode}
            onSelectNode={(n) => setSelectedNode(n.id)}
            motion={motion}
            notice="Demo data / 演示数据"
            legend={[
              { label: 'Dependency', kind: 'solid', status: 'healthy' },
              { label: 'Retry cycle', kind: 'dashed', status: 'warning' },
            ]}
          />
          <DataTable
            rows={WORKFLOW_NODES}
            getRowId={(r) => r.id}
            searchAccessor={(r) => `${r.label} ${r.kind} ${r.subtitle ?? ''}`}
            columns={[
              { id: 'label', header: 'Stage', render: (r) => r.label, sortValue: (r) => r.label },
              { id: 'kind', header: 'Kind', render: (r) => r.kind, sortValue: (r) => r.kind },
              { id: 'status', header: 'Status', render: (r) => <StatusBadge status={r.status} label={r.status} />, sortValue: (r) => r.status },
              { id: 'sub', header: 'Detail', render: (r) => r.subtitle ?? '—' },
            ]}
            selectable
          />
          <EventTimeline
            title="Pipeline Events"
            events={[
              { id: 'ev-1', timestamp: '2026-12-20T00:01:00Z', category: 'pipeline', title: 'Compile finished', status: 'healthy', actor: 'runner-01' },
              { id: 'ev-2', timestamp: '2026-12-20T00:01:22Z', category: 'pipeline', title: 'Static analysis requested retry', status: 'warning', actor: 'runner-02' },
            ]}
          />
        </>
      )}

      {tab === 'mesh' && (
        <TechGridBackdrop>
          <HudFrame title="Generic Mesh Telemetry Deck" subtitle="Demo data / 演示数据" status="healthy" statusLabel="Nominal">
            <DetailGrid columns={3}>
              <TelemetryReadout label="Active Streams" value={1} unit="ch" meta="Measured" />
              <TelemetryReadout label="Stale Nodes" value={1} unit="node" status="warning" />
              <SegmentedGauge label="Mesh Readiness" ratio={0.75} valueText="3 / 4" status="healthy" />
            </DetailGrid>
          </HudFrame>
          <GraphView
            title="Generic Mesh Topology"
            nodes={MESH_NODES}
            edges={MESH_EDGES}
            motion={motion}
            notice="Demo data / 演示数据"
            legend={[
              { label: 'Active data stream', kind: 'solid', status: 'healthy' },
              { label: 'Control / checkpoint', kind: 'dashed', status: 'info' },
              { label: 'Stale link', kind: 'dashed', status: 'stale' },
            ]}
          />
          <DiagnosticsPanel
            title="Mesh Diagnostics"
            checks={[
              { id: 'd1', label: 'Ingress Listener', status: 'healthy', statusLabel: 'Ready', summary: 'Accepting synthetic frames', rawCode: 'ingress_ok' },
              { id: 'd2', label: 'Compute Node 2', status: 'stale', statusLabel: 'Stale', summary: 'Last heartbeat older than threshold', rawCode: 'heartbeat_stale' },
            ]}
          />
        </TechGridBackdrop>
      )}

      <Modal
        open={modalOpen}
        title="Accessible Modal Verification"
        subtitle="Focus trap, ESC close, and focus restoration"
        onClose={() => setModalOpen(false)}
        footer={
          <>
            <button type="button" className="dc-button" onClick={() => setModalOpen(false)}>Close</button>
            <AsyncAction
              label="Confirm Sample Action"
              variant="primary"
              onClick={async () => {
                await new Promise((r) => setTimeout(r, 150))
                setModalOpen(false)
              }}
            />
          </>
        }
      >
        <p><ShieldCheck size={14} /> <Activity size={14} /> Keyboard focus stays trapped inside this modal until closed.</p>
      </Modal>
    </AppShell>
  )
}
