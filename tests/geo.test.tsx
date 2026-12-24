import assert from 'node:assert/strict'
import test from 'node:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import {
  COMMON_GEO_CITIES,
  GeoFlowMap,
  MAX_2D_ZOOM,
  MIN_2D_ZOOM,
  WORLD_LAND_POLYGONS,
  buildGeoArcPath,
  classifySolarPhase,
  computeSubsolarPoint,
  formatGeoNodeLocalTime,
  projectGeoPoint,
  projectGlobePoint,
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

test('GeoFlowMap supports 3D globe projection, real-time solar terminator, bounded 2D zoom, and local-time formatting', () => {
  assert.ok(MIN_2D_ZOOM === 1 && MAX_2D_ZOOM <= 2.5, '2D zoom strictly bounded to prevent vector coarseness')

  // Winter solstice 18:00 UTC -> Sun over ~90W (Americas day, East Asia night)
  const solstice = new Date('2026-12-21T18:00:00Z')
  const sub = computeSubsolarPoint(solstice)
  assert.ok(sub.lat < -20 && sub.lat > -24, `expected winter declination, got ${sub.lat}`)
  assert.ok(sub.lon < -80 && sub.lon > -100, `expected ~-90W noon meridian, got ${sub.lon}`)
  assert.equal(classifySolarPhase(34.05, -118.24, sub), 'day', 'Los Angeles is in daylight at 18:00 UTC')
  assert.equal(classifySolarPhase(35.68, 139.69, sub), 'night', 'Tokyo is in night at 18:00 UTC')

  const tokyoTime = formatGeoNodeLocalTime(
    { lat: 35.68, lon: 139.69, timeZone: 'Asia/Tokyo' },
    solstice,
    sub,
  )
  assert.equal(tokyoTime.clock, '03:00')
  assert.equal(tokyoTime.phase, 'night')

  const front = projectGlobePoint(139.69, 35.68, 172, 24)
  const back = projectGlobePoint(0, 51.5, 172, 24)
  assert.equal(front.visible, true, 'Tokyo visible on Pacific-centered 3D globe')
  assert.equal(back.visible, false, 'London occluded on far side of Pacific-centered 3D globe')

  const globeHtml = renderToStaticMarkup(
    createElement(GeoFlowMap, {
      title: '3D Orbital Hop Map',
      defaultProjection: 'globe',
      now: solstice,
      nodes: [
        { id: 'c1', label: 'Client CN', kind: 'client', lat: 31.23, lon: 121.47, timeZone: 'Asia/Shanghai', active: true },
        { id: 'o1', label: 'Bay 94', kind: 'outpost', lat: 34.05, lon: -118.24, timeZone: 'America/Los_Angeles', status: 'healthy', active: true },
      ],
      arcs: [
        { id: 'h1', fromId: 'c1', toId: 'o1', kind: 'data', status: 'healthy', rateBps: 4096, active: true },
      ],
    }),
  )
  assert.ok(globeHtml.includes('data-projection="globe"'))
  assert.ok(globeHtml.includes('geo-solar-terminator-3d'))
  assert.ok(globeHtml.includes('geo-proj-globe'))
})
