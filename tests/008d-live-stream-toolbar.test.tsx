import assert from 'node:assert/strict'
import test from 'node:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { LiveStreamToolbar } from '../src/observability.js'

test('LiveStreamToolbar renders non-FTL HTTP gateway live feed controls cleanly', () => {
  const html = renderToStaticMarkup(
    createElement(LiveStreamToolbar, {
      status: 'healthy',
      statusLabel: 'Live',
      mode: 'on_demand',
      modeOptions: [
        { value: 'off', label: 'Off' },
        { value: 'on_demand', label: 'On-demand (auto-stop)' },
        { value: 'always_on', label: 'Always on' },
      ],
      capturing: true,
      paused: false,
      leaseBadge: 'Auto-stop in 295s',
      notice: 'In-memory gateway feed only; static CDN cache hits are excluded.',
      searchValue: 'api.acme.internal',
      categoryFilterValue: 'http2',
      categoryFilterOptions: [
        { value: 'all', label: 'All' },
        { value: 'http2', label: 'HTTP/2' },
        { value: 'grpc', label: 'gRPC' },
      ],
      privacyMasked: true,
      onModeChange: () => {},
      onStopCapture: () => {},
      onTogglePause: () => {},
      onClear: () => {},
      onSearchChange: () => {},
      onCategoryFilterChange: () => {},
      onTogglePrivacyMask: () => {},
    }),
  )
  assert.match(html, /dc-live-stream-toolbar/)
  assert.match(html, /Auto-stop in 295s/)
  assert.match(html, /dc-live-stop-btn/)
  assert.match(html, /dc-live-pause-btn/)
  assert.match(html, /dc-live-clear-btn/)
  assert.match(html, /dc-live-mask-btn/)
  assert.match(html, /api\.acme\.internal/)
  assert.doesNotMatch(html, /ftlnav|outpost|hysteria|vless/i)
})

test('LiveStreamToolbar renders start CTA when on_demand is idle', () => {
  const html = renderToStaticMarkup(
    createElement(LiveStreamToolbar, {
      status: 'unknown',
      statusLabel: 'Idle',
      mode: 'on_demand',
      modeOptions: [
        { value: 'off', label: 'Off' },
        { value: 'on_demand', label: 'On-demand' },
        { value: 'always_on', label: 'Always on' },
      ],
      capturing: false,
      onModeChange: () => {},
      onStartCapture: () => {},
    }),
  )
  assert.match(html, /dc-live-start-btn/)
  assert.doesNotMatch(html, /dc-live-stop-btn/)
})
