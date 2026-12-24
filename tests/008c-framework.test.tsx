import assert from 'node:assert/strict'
import test from 'node:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import {
  ResourceCoordinator,
  encodeQrMatrix,
  QRDisplay,
  SecretReveal,
  Wizard,
  SignalPulse,
  DataTable,
  TimeSeriesChart,
  GraphView,
  Callout,
  CheckboxField,
  PlanSummaryList,
} from '../src/index.js'

test('ResourceCoordinator coalesces concurrent fetches, preserves data on refresh, and rejects stale generation', async () => {
  const coord = new ResourceCoordinator(16)
  let calls = 0
  let resolveFirst!: (v: string) => void
  const firstFetch = () =>
    new Promise<string>((resolve) => {
      calls += 1
      resolveFirst = resolve
    })

  // Two simultaneous fetches coalesce to 1 network call
  const p1 = coord.fetch({ scopeKey: 'inst-a', resourceKey: 'overview', fetcher: firstFetch })
  const p2 = coord.fetch({ scopeKey: 'inst-a', resourceKey: 'overview', fetcher: firstFetch })
  assert.equal(calls, 1)
  resolveFirst('v1')
  const [r1, r2] = await Promise.all([p1, p2])
  assert.equal(r1.data, 'v1')
  assert.equal(r2.data, 'v1')
  assert.equal(r1.status, 'fresh')

  // Abort scope bumps generation so an in-flight slow response cannot overwrite after scope invalidation
  let resolveSlow!: (v: string) => void
  const slowPromise = coord.fetch({
    scopeKey: 'inst-a',
    resourceKey: 'overview',
    force: true,
    fetcher: () =>
      new Promise<string>((resolve) => {
        resolveSlow = resolve
      }),
  })
  // Previous data stays visible while refreshing
  assert.equal(coord.getState<string>('inst-a', 'overview').data, 'v1')
  assert.equal(coord.getState<string>('inst-a', 'overview').isRefreshing, true)

  coord.abortScope('inst-a')
  resolveSlow('stale-late-response')
  await slowPromise
  assert.equal(coord.getState<string>('inst-a', 'overview').data, 'v1')

  // clearAll wipes state cleanly (logout)
  coord.clearAll()
  assert.equal(coord.getState<string>('inst-a', 'overview').data, null)
  assert.equal(coord.getState<string>('inst-a', 'overview').status, 'idle')
})

test('encodeQrMatrix produces valid ISO/IEC 18004 matrices with quiet zone >= 4 in QRDisplay', () => {
  const shortMat = encodeQrMatrix('https://example.org/item/123')
  assert.equal(shortMat.size, shortMat.version * 4 + 17)
  // Top-left finder pattern 7x7 outer border
  for (let i = 0; i < 7; i += 1) {
    assert.equal(shortMat.modules[0]![i], true)
    assert.equal(shortMat.modules[6]![i], true)
    assert.equal(shortMat.modules[i]![0], true)
    assert.equal(shortMat.modules[i]![6], true)
  }

  // Long 100+ byte URI (Version 5-7 range)
  const longUrl = 'https://service.example.invalid/s/' + 'a1b2c3d4'.repeat(8)
  const longMat = encodeQrMatrix(longUrl)
  assert.ok(longMat.version >= 4 && longMat.version <= 10)

  // Quiet zone clamped >= 4 even if caller passes 1, responsive SVG class present
  const html = renderToStaticMarkup(
    createElement(QRDisplay, { value: longUrl, quietZone: 1, label: 'Test QR' }),
  )
  assert.match(html, /data-qr-quiet-zone="4"/)
  assert.match(html, /dc-qr-svg/)
  assert.match(html, /--dc-qr-max-size:208px/)
  assert.match(html, /role="img"/)
})

test('SecretReveal renders masked by default and reveals only when value is supplied', () => {
  const masked = renderToStaticMarkup(
    createElement(SecretReveal, { label: 'Token', value: null, warningNotice: 'Sensitive' }),
  )
  assert.match(masked, /data-revealed="false"/)
  assert.match(masked, /••••/)

  const shown = renderToStaticMarkup(
    createElement(SecretReveal, { label: 'Token', value: 'ephemeral-sample-val' }),
  )
  assert.match(shown, /data-revealed="true"/)
  assert.match(shown, /ephemeral-sample-val/)
})

test('Wizard, SignalPulse, DataTable i18n, and TimeSeriesChart full-window bounds render cleanly', () => {
  const wizHtml = renderToStaticMarkup(
    createElement(Wizard, {
      activeIndex: 1,
      onStepChange: () => undefined,
      steps: [
        { id: 's1', title: 'Step 1', content: createElement('div', null, 'One') },
        { id: 's2', title: 'Step 2', content: createElement('div', null, 'Two') },
      ],
    }),
  )
  assert.match(wizHtml, /dc-stepper/)
  assert.match(wizHtml, /Two/)

  const idlePulse = renderToStaticMarkup(createElement(SignalPulse, { label: 'Link', rate: 0, inactiveLabel: 'Idle' }))
  assert.match(idlePulse, /data-signal-active="false"/)
  assert.doesNotMatch(idlePulse, /dc-signal-pulse-active/)

  const activePulse = renderToStaticMarkup(createElement(SignalPulse, { label: 'Link', rate: 1200, valueText: '1.2 KiB/s', motion: 'standard' }))
  assert.match(activePulse, /data-signal-active="true"/)
  assert.match(activePulse, /dc-signal-pulse-active/)

  const reducedPulse = renderToStaticMarkup(createElement(SignalPulse, { label: 'Link', rate: 1200, valueText: '1.2 KiB/s', motion: 'off' }))
  assert.doesNotMatch(reducedPulse, /dc-signal-pulse-active/)

  const tableHtml = renderToStaticMarkup(
    createElement(DataTable<{ id: string; name: string; cat: string }>, {
      rows: [{ id: '1', name: 'Alpha', cat: 'a' }],
      getRowId: (r) => r.id,
      columns: [{ id: 'name', header: 'Name', render: (r) => r.name }],
      filterOptions: [{ value: 'a', label: 'Cat A' }],
      filterAccessor: (r) => r.cat,
      allFilterLabel: '全部',
    }),
  )
  assert.match(tableHtml, /全部/)

  const chartHtml = renderToStaticMarkup(
    createElement(TimeSeriesChart, {
      title: 'Temp',
      fromTs: 1_700_000_000_000,
      toTs: 1_700_086_400_000,
      coverageText: 'Coverage 98%',
      downsampledNotice: 'Downsampled 2m',
      series: [{ id: 's', label: 'Sensor', unit: 'count', points: [{ ts: 1_700_010_000_000, value: 42 }] }],
    }),
  )
  assert.match(chartHtml, /Coverage 98%/)
  assert.match(chartHtml, /Downsampled 2m/)

  const graphHtml = renderToStaticMarkup(
    createElement(GraphView, {
      title: 'DAG',
      headerActions: createElement('button', { type: 'button' }, 'PlaneToggle'),
      nodes: [
        { id: 'n1', label: 'Build', kind: 'job', status: 'healthy' },
        { id: 'n2', label: 'Test', kind: 'job', status: 'healthy' },
      ],
      edges: [{ id: 'e1', from: 'n1', to: 'n2', status: 'healthy', flow: 100 }],
    }),
  )
  assert.match(graphHtml, /Build/)
  assert.match(graphHtml, /PlaneToggle/)

  const calloutHtml = renderToStaticMarkup(
    createElement(
      Callout,
      { tone: 'warning', title: 'Impact Warning', testId: 'test-callout' },
      createElement('ul', null, createElement('li', null, 'Previous URL stops refreshing')),
    ),
  )
  assert.match(calloutHtml, /dc-callout-warning/)
  assert.match(calloutHtml, /Impact Warning/)
  assert.match(calloutHtml, /Previous URL stops refreshing/)

  const checkHtml = renderToStaticMarkup(
    createElement(CheckboxField, {
      checked: true,
      variant: 'card',
      label: 'Confirm mutation',
      onChange: () => undefined,
      inputTestId: 'confirm-cb',
    }),
  )
  assert.match(checkHtml, /dc-checkbox-card/)
  assert.match(checkHtml, /is-checked/)
  assert.match(checkHtml, /Confirm mutation/)

  const planHtml = renderToStaticMarkup(
    createElement(PlanSummaryList, {
      rows: [
        { label: 'Action', value: 'Rotate URL' },
        { label: 'Revision', value: 'rev:abc', mono: true },
      ],
    }),
  )
  assert.match(planHtml, /dc-plan-card/)
  assert.match(planHtml, /dc-plan-mono/)
})
