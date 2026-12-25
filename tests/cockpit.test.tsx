import assert from 'node:assert/strict'
import test from 'node:test'
import { renderToStaticMarkup } from 'react-dom/server'
import { createElement } from 'react'
import {
  ControlToggleTile,
  HeroStatusCard,
  SegmentedControlBar,
  ServiceProbeCard,
  SparklineStatCard,
  SplitResourceCard,
  StrategyGroupMiniGrid,
} from '../src/cockpit.js'

test('cockpit bento primitives render cleanly with real semantic markup', () => {
  const hero = renderToStaticMarkup(
    createElement(HeroStatusCard, {
      title: 'Status',
      statusLabel: 'Running',
      statusTone: 'healthy',
      badgeText: 'US',
      primaryValue: '198.51.100.42',
      tags: [{ label: 'Business' }, { label: 'Quality Good', tone: 'healthy' }],
      metaItems: [
        { label: 'Uptime', value: '01:23:45' },
        { label: 'Org', value: 'Example Transit' },
      ],
    }),
  )
  assert.match(hero, /198\.51\.100\.42/)
  assert.match(hero, /01:23:45/)

  const spark = renderToStaticMarkup(
    createElement(SparklineStatCard, {
      label: 'Download',
      peakLabel: 'Peak 298.9 KB/s',
      value: '24',
      unit: 'KB/s',
      subtext: 'Total 5.4 GB',
      points: [0, 12, 48, 20, 64],
    }),
  )
  assert.match(spark, /Peak 298\.9 KB\/s/)
  assert.match(spark, /<svg/)

  const seg = renderToStaticMarkup(
    createElement(SegmentedControlBar, {
      label: 'Mode',
      value: 'rule',
      onChange: () => {},
      options: [
        { id: 'rule', label: 'Rule' },
        { id: 'global', label: 'Global' },
      ],
    }),
  )
  assert.match(seg, /aria-pressed="true"/)

  const tog = renderToStaticMarkup(
    createElement(ControlToggleTile, {
      label: 'System Proxy',
      subtext: 'Port 17890',
      checked: true,
      onChange: () => {},
    }),
  )
  assert.match(tog, /role="switch"/)
  assert.match(tog, /aria-checked="true"/)

  const probes = renderToStaticMarkup(
    createElement(ServiceProbeCard, {
      title: 'Service Status',
      items: [
        { id: 'g', label: 'Google', latencyMs: 142, status: 'ok' },
        { id: 'gh', label: 'GitHub', status: 'fail', statusText: 'Failed' },
      ],
    }),
  )
  assert.match(probes, /142 ms/)
  assert.match(probes, /Failed/)

  const mem = renderToStaticMarkup(
    createElement(SplitResourceCard, {
      title: 'Memory',
      totalLabel: '88.4 MB',
      segments: [
        { id: 'app', label: 'App', valueText: '37.2 MB', value: 37.2, color: '#38bdf8' },
        { id: 'core', label: 'Core', valueText: '51.2 MB', value: 51.2, color: '#818cf8' },
      ],
    }),
  )
  assert.match(mem, /88\.4 MB/)
  assert.match(mem, /51\.2 MB/)

  const groups = renderToStaticMarkup(
    createElement(StrategyGroupMiniGrid, {
      title: 'Groups',
      count: 2,
      items: [
        { id: 'proxy', monogram: 'P', name: 'PROXY', selected: 'Node-A', slotTag: 'proxy', delayMs: 85 },
        { id: 'cn', monogram: 'C', name: 'CN', selected: 'DIRECT', slotTag: 'cn' },
      ],
    }),
  )
  assert.match(groups, /Node-A/)
  assert.match(groups, /85ms/)
})
