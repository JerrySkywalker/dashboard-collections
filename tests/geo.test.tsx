import assert from 'node:assert/strict'
import test from 'node:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import {
  COMMON_GEO_CITIES,
  GeoFlowMap,
  WORLD_LAND_POLYGONS,
  buildGeoArcPath,
  projectGeoPoint,
} from '../src/geo.js'

test('projectGeoPoint projects Beijing and Los Angeles cleanly in pacific & global modes', () => {
  const [bjPacX, bjPacY] = projectGeoPoint(116.4, 39.9, 'pacific')
  const [laPacX, laPacY] = projectGeoPoint(-118.24, 34.05, 'pacific')
  assert.ok(bjPacX > 300 && bjPacX < 450, `Beijing pacific x=${bjPacX}`)
  assert.ok(laPacX > 650 && laPacX < 800, `LA pacific x=${laPacX}`)
  assert.ok(laPacX > bjPacX, 'In Pacific view, Los Angeles sits east/right of Beijing for a short trans-Pacific arc')
  assert.ok(bjPacY > 80 && bjPacY < 200 && laPacY > 80 && laPacY < 220)

  const [laGlobX] = projectGeoPoint(-118.24, 34.05, 'global')
  const [bjGlobX] = projectGeoPoint(116.4, 39.9, 'global')
  assert.ok(laGlobX < bjGlobX, 'In Global Atlantic view, Americas sit west/left of Asia')
  assert.ok(WORLD_LAND_POLYGONS.length >= 15)
  assert.ok(COMMON_GEO_CITIES.length >= 10)
})

test('GeoFlowMap renders offline world map, respects reduced motion, and never animates idle/control arcs', () => {
  const htmlActive = renderToStaticMarkup(
    createElement(GeoFlowMap, {
      title: 'World Traffic Hops',
      motion: 'standard',
      nodes: [
        { id: 'client', label: 'Beijing', kind: 'client', lat: 39.9, lon: 116.4, active: true },
        { id: 'out1', label: 'bay-94', kind: 'outpost', lat: 34.05, lon: -118.24, status: 'healthy', active: true },
        { id: 'hub1', label: 'mos-eisley', kind: 'hub', lat: 34.05, lon: -118.24, status: 'healthy' },
        { id: 'tgt1', label: 'Tokyo', kind: 'target', lat: 35.68, lon: 139.69, status: 'healthy', active: true },
      ],
      arcs: [
        { id: 'a1', fromId: 'client', toId: 'out1', kind: 'data', status: 'healthy', rateBps: 1024, active: true, label: '1 KiB/s' },
        { id: 'a2', fromId: 'hub1', toId: 'out1', kind: 'control', status: 'healthy', active: true },
        { id: 'a3', fromId: 'out1', toId: 'tgt1', kind: 'target_hop', status: 'healthy', count: 3, active: true, label: '3 flows' },
      ],
    }),
  )
  assert.ok(htmlActive.includes('dc-geo-flow-map'))
  assert.ok(htmlActive.includes('animateMotion'), 'Active measured data/target arcs animate in standard motion')
  assert.ok(htmlActive.includes('data-arc-kind="control" data-arc-active="false"'), 'Control arc never animates as data')

  const htmlReduced = renderToStaticMarkup(
    createElement(GeoFlowMap, {
      title: 'Reduced Motion',
      motion: 'off',
      nodes: [
        { id: 'client', label: 'Beijing', kind: 'client', lat: 39.9, lon: 116.4, active: true },
        { id: 'out1', label: 'bay-94', kind: 'outpost', lat: 34.05, lon: -118.24, active: true },
      ],
      arcs: [{ id: 'a1', fromId: 'client', toId: 'out1', kind: 'data', rateBps: 1024, active: true }],
    }),
  )
  assert.ok(!htmlReduced.includes('animateMotion'), 'Reduced motion suppresses all SVG animations')

  const arc = buildGeoArcPath([395, 130], [744, 150])
  assert.ok(arc.path.startsWith('M 395 130 Q '))
})
