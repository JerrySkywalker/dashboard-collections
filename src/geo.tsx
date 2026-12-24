import { Globe, Maximize2, Minus, Moon, Plus, Sun, Table2 } from 'lucide-react'
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  type WheelEvent as ReactWheelEvent,
} from 'react'
import { COMMON_GEO_CITIES, WORLD_LAND_POLYGONS, type GeoCityPreset } from './geo-world-data.js'
import { EmptyState, StatusBadge, type SemanticStatus } from './overlays.js'

export { COMMON_GEO_CITIES, WORLD_LAND_POLYGONS, type GeoCityPreset }

export type GeoProjectionMode = 'pacific' | 'global' | 'globe'

export const MIN_2D_ZOOM = 1
export const MAX_2D_ZOOM = 2.4
export const MIN_3D_ZOOM = 0.85
export const MAX_3D_ZOOM = 1.85

export interface SubsolarPoint {
  lat: number
  lon: number
}

export type SolarPhase = 'day' | 'twilight' | 'night'

export interface GeoNodeLocalTimeInfo {
  clock: string
  utcOffset: string
  phase: SolarPhase
  elevationDeg: number
}

export interface GeoFlowNode {
  id: string
  label: string
  kind: 'client' | 'hub' | 'outpost' | 'target' | string
  lat: number
  lon: number
  /** Optional IANA time zone (e.g. 'Asia/Tokyo', 'America/Los_Angeles'); falls back to solar longitude UTC offset. */
  timeZone?: string
  regionLabel?: string
  status?: SemanticStatus
  statusLabel?: string
  subtitle?: string
  badge?: string
  active?: boolean
  count?: number
}

export interface GeoFlowArc {
  id: string
  fromId: string
  toId: string
  kind: 'data' | 'control' | 'target_hop'
  status?: SemanticStatus
  label?: string
  /** Strictly real measured rate (B/s) or flow count; 0/null/undefined stays static (zero fabricated animation). */
  rateBps?: number | null
  count?: number | null
  active?: boolean
  quality?: 'measured' | 'partial' | 'stale' | 'missing'
}

export interface GeoFlowLegendItem {
  label: string
  kind: 'solid' | 'dashed' | 'target'
  status?: SemanticStatus
}

export interface GeoSolarLabels {
  toggle?: string
  day?: string
  twilight?: string
  night?: string
  localTime?: string
}

export interface GeoFlowMapProps {
  title: string
  subtitle?: string
  notice?: string
  nodes: readonly GeoFlowNode[]
  arcs: readonly GeoFlowArc[]
  projection?: GeoProjectionMode
  defaultProjection?: GeoProjectionMode
  /** Whether real-time astronomical solar day/night illumination is enabled by default (defaults to true). */
  defaultShowSolar?: boolean
  /** Optional pinned reference clock (defaults to live system UTC clock updating every 60s). */
  now?: Date
  motion?: 'off' | 'standard'
  height?: number
  headerActions?: ReactNode
  legend?: readonly GeoFlowLegendItem[]
  emptyTitle?: string
  listToggleLabel?: string
  mapToggleLabel?: string
  pacificLabel?: string
  globalLabel?: string
  globeLabel?: string
  solarLabels?: GeoSolarLabels
  onSelectNode?: (node: GeoFlowNode) => void
  className?: string
}

const VIEW_W = 1000
const VIEW_H = 440
const LAT_MIN = -58
const LAT_MAX = 82
const GLOBE_CX = 500
const GLOBE_CY = 220
const GLOBE_BASE_R = 186
const DEG2RAD = Math.PI / 180
const RAD2DEG = 180 / Math.PI

/**
 * Computes the astronomical subsolar point (latitude = solar declination, longitude = solar noon meridian)
 * from any UTC Date with <0.25 deg accuracy, zero network calls.
 */
export function computeSubsolarPoint(date: Date = new Date()): SubsolarPoint {
  const jd = date.getTime() / 86_400_000 + 2440587.5
  const n = jd - 2451545.0
  const meanLon = (((280.460 + 0.9856474 * n) % 360) + 360) % 360
  const meanAnom = ((((357.528 + 0.9856003 * n) % 360) + 360) % 360) * DEG2RAD
  const eclipticLon = (meanLon + 1.915 * Math.sin(meanAnom) + 0.020 * Math.sin(2 * meanAnom)) * DEG2RAD
  const obliquity = (23.439 - 0.0000004 * n) * DEG2RAD
  const sinDec = Math.max(-1, Math.min(1, Math.sin(obliquity) * Math.sin(eclipticLon)))
  const lat = Math.asin(sinDec) * RAD2DEG
  const ra = Math.atan2(Math.cos(obliquity) * Math.sin(eclipticLon), Math.cos(eclipticLon)) * RAD2DEG
  const gmst = (((280.46061837 + 360.98564736629 * n) % 360) + 360) % 360
  let lon = (((ra - gmst) % 360) + 540) % 360 - 180
  if (!Number.isFinite(lon)) lon = 0
  return { lat: Number(lat.toFixed(3)), lon: Number(lon.toFixed(3)) }
}

export function computeSolarElevationDeg(lat: number, lon: number, subsolar: SubsolarPoint): number {
  const sinEl =
    Math.sin(lat * DEG2RAD) * Math.sin(subsolar.lat * DEG2RAD) +
    Math.cos(lat * DEG2RAD) * Math.cos(subsolar.lat * DEG2RAD) * Math.cos((lon - subsolar.lon) * DEG2RAD)
  return Math.asin(Math.max(-1, Math.min(1, sinEl))) * RAD2DEG
}

export function classifySolarPhase(lat: number, lon: number, subsolar: SubsolarPoint): SolarPhase {
  const el = computeSolarElevationDeg(lat, lon, subsolar)
  if (el >= -0.83) return 'day'
  if (el >= -6) return 'twilight'
  return 'night'
}

export function formatGeoNodeLocalTime(
  node: Pick<GeoFlowNode, 'lat' | 'lon' | 'timeZone'>,
  now: Date = new Date(),
  subsolar: SubsolarPoint = computeSubsolarPoint(now),
): GeoNodeLocalTimeInfo {
  const elevationDeg = Number(computeSolarElevationDeg(node.lat, node.lon, subsolar).toFixed(1))
  const phase = classifySolarPhase(node.lat, node.lon, subsolar)
  if (node.timeZone) {
    try {
      const parts = new Intl.DateTimeFormat('en-GB', {
        timeZone: node.timeZone,
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
        timeZoneName: 'shortOffset',
      }).formatToParts(now)
      const hh = parts.find((p) => p.type === 'hour')?.value ?? '00'
      const mm = parts.find((p) => p.type === 'minute')?.value ?? '00'
      const tzRaw = parts.find((p) => p.type === 'timeZoneName')?.value ?? 'UTC'
      const utcOffset = tzRaw.replace(/^GMT/, 'UTC')
      return { clock: `${hh === '24' ? '00' : hh}:${mm}`, utcOffset, phase, elevationDeg }
    } catch {
      // Fall back to longitude solar UTC offset if runtime lacks the IANA zone
    }
  }
  const offsetHours = Math.max(-12, Math.min(14, Math.round(node.lon / 15)))
  const localMs = now.getTime() + offsetHours * 3_600_000
  const d = new Date(localMs)
  const hh = String(d.getUTCHours()).padStart(2, '0')
  const mm = String(d.getUTCMinutes()).padStart(2, '0')
  const sign = offsetHours >= 0 ? `+${offsetHours}` : `${offsetHours}`
  return { clock: `${hh}:${mm}`, utcOffset: `UTC${sign}`, phase, elevationDeg }
}

/**
 * Projects [lon, lat] degrees to 2D SVG [x, y] in either:
 * - 'pacific': Pacific-centered (-26 deg .. +334 deg, placing Asia left-center, Pacific center, Americas right)
 * - 'global':  Standard Atlantic-centered (-180 deg .. +180 deg)
 */
export function projectGeoPoint(
  lon: number,
  lat: number,
  projection: 'pacific' | 'global' = 'pacific',
  width: number = VIEW_W,
  height: number = VIEW_H,
): [number, number] {
  const clampedLat = Math.max(LAT_MIN, Math.min(LAT_MAX, lat))
  let shiftedLon = lon
  if (projection === 'pacific') {
    while (shiftedLon < -26) shiftedLon += 360
    while (shiftedLon > 334) shiftedLon -= 360
    const x = ((shiftedLon + 26) / 360) * width
    const y = ((LAT_MAX - clampedLat) / (LAT_MAX - LAT_MIN)) * height
    return [Number(x.toFixed(1)), Number(y.toFixed(1))]
  }
  while (shiftedLon < -180) shiftedLon += 360
  while (shiftedLon > 180) shiftedLon -= 360
  const x = ((shiftedLon + 180) / 360) * width
  const y = ((LAT_MAX - clampedLat) / (LAT_MAX - LAT_MIN)) * height
  return [Number(x.toFixed(1)), Number(y.toFixed(1))]
}

/**
 * Orthographic 3D sphere projection with camera center (centerLon, centerLat).
 * z >= 0 indicates front-hemisphere visibility.
 */
export function projectGlobePoint(
  lon: number,
  lat: number,
  centerLon: number = 172,
  centerLat: number = 22,
  radius: number = GLOBE_BASE_R,
  cx: number = GLOBE_CX,
  cy: number = GLOBE_CY,
): { x: number; y: number; z: number; visible: boolean } {
  const phi = lat * DEG2RAD
  const phi0 = centerLat * DEG2RAD
  const dLambda = (lon - centerLon) * DEG2RAD
  const cosPhi = Math.cos(phi)
  const sinPhi = Math.sin(phi)
  const cosPhi0 = Math.cos(phi0)
  const sinPhi0 = Math.sin(phi0)
  const cosDL = Math.cos(dLambda)
  const sinDL = Math.sin(dLambda)

  const ux = cosPhi * sinDL
  const uy = cosPhi0 * sinPhi - sinPhi0 * cosPhi * cosDL
  const uz = sinPhi0 * sinPhi + cosPhi0 * cosPhi * cosDL
  return {
    x: Number((cx + radius * ux).toFixed(1)),
    y: Number((cy - radius * uy).toFixed(1)),
    z: uz,
    visible: uz >= -0.02,
  }
}

function build2DSolarTerminator(
  subsolar: SubsolarPoint,
  proj: 'pacific' | 'global',
): { curvePath: string; nightPath: string; sunPos: [number, number] } {
  const effDec = Math.abs(subsolar.lat) < 0.18 ? (subsolar.lat >= 0 ? 0.18 : -0.18) : subsolar.lat
  const tanDec = Math.tan(effDec * DEG2RAD)
  const steps = 120
  const pts: Array<[number, number]> = []
  for (let i = 0; i <= steps; i++) {
    const x = (i / steps) * VIEW_W
    const lon = proj === 'pacific' ? -26 + (i / steps) * 360 : -180 + (i / steps) * 360
    const termLat = Math.atan(-Math.cos((lon - subsolar.lon) * DEG2RAD) / tanDec) * RAD2DEG
    const clampedLat = Math.max(LAT_MIN, Math.min(LAT_MAX, termLat))
    const y = ((LAT_MAX - clampedLat) / (LAT_MAX - LAT_MIN)) * VIEW_H
    pts.push([Number(x.toFixed(1)), Number(y.toFixed(1))])
  }
  const curvePath = pts.map(([x, y], i) => `${i === 0 ? 'M' : 'L'} ${x} ${y}`).join(' ')
  const nightPoleY = effDec < 0 ? 0 : VIEW_H
  const nightPath = `${curvePath} L ${VIEW_W} ${nightPoleY} L 0 ${nightPoleY} Z`
  const sunPos = projectGeoPoint(subsolar.lon, subsolar.lat, proj)
  return { curvePath, nightPath, sunPos }
}

function build3DSolarShadow(
  subsolar: SubsolarPoint,
  centerLon: number,
  centerLat: number,
  radius: number,
  cx: number = GLOBE_CX,
  cy: number = GLOBE_CY,
): { curvePath: string; nightPath: string; sunPoint: { x: number; y: number; visible: boolean } } {
  const phi = subsolar.lat * DEG2RAD
  const phi0 = centerLat * DEG2RAD
  const dLambda = (subsolar.lon - centerLon) * DEG2RAD
  const sx = Math.cos(phi) * Math.sin(dLambda)
  const sy = Math.cos(phi0) * Math.sin(phi) - Math.sin(phi0) * Math.cos(phi) * Math.cos(dLambda)
  const sz = Math.sin(phi0) * Math.sin(phi) + Math.cos(phi0) * Math.cos(phi) * Math.cos(dLambda)
  const sunPoint = {
    x: Number((cx + radius * sx).toFixed(1)),
    y: Number((cy - radius * sy).toFixed(1)),
    visible: sz > 0.02,
  }

  const h = Math.hypot(sx, sy)
  if (h < 1e-4) {
    if (sz >= 0) {
      return { curvePath: '', nightPath: '', sunPoint }
    }
    const full = `M ${cx - radius} ${cy} A ${radius} ${radius} 0 1 0 ${cx + radius} ${cy} A ${radius} ${radius} 0 1 0 ${cx - radius} ${cy} Z`
    return { curvePath: '', nightPath: full, sunPoint }
  }

  // Orthonormal basis in 3D camera space (X right, Y up, Z toward viewer):
  // t = (-sy/h, sx/h, 0), v = (-sz*sx/h, -sz*sy/h, h) with v.z = h >= 0 (front terminator arc)
  const tx = -sy / h
  const ty = sx / h
  const vx = (-sz * sx) / h
  const vy = (-sz * sy) / h
  const nx = sx / h
  const ny = sy / h

  const curvePts: Array<[number, number]> = []
  const segs = 44
  for (let i = 0; i <= segs; i++) {
    const a = (i / segs) * Math.PI
    const ca = Math.cos(a)
    const sa = Math.sin(a)
    const qx = ca * tx + sa * vx
    const qy = ca * ty + sa * vy
    curvePts.push([Number((cx + radius * qx).toFixed(1)), Number((cy - radius * qy).toFixed(1))])
  }
  const curvePath = curvePts.map(([x, y], i) => `${i === 0 ? 'M' : 'L'} ${x} ${y}`).join(' ')

  // Close along the night horizon rim from -t (a=pi) through -n back to +t (a=0)
  const rimPts: string[] = []
  const rimSegs = 32
  for (let j = 1; j <= rimSegs; j++) {
    const b = (j / rimSegs) * Math.PI
    const cb = Math.cos(b)
    const sb = Math.sin(b)
    const rx = cb * -tx + sb * -nx
    const ry = cb * -ty + sb * -ny
    rimPts.push(`L ${(cx + radius * rx).toFixed(1)} ${(cy - radius * ry).toFixed(1)}`)
  }
  const nightPath = `${curvePath} ${rimPts.join(' ')} Z`
  return { curvePath, nightPath, sunPoint }
}

function latLonToVec3(lon: number, lat: number): [number, number, number] {
  const p = lat * DEG2RAD
  const l = lon * DEG2RAD
  return [Math.cos(p) * Math.cos(l), Math.cos(p) * Math.sin(l), Math.sin(p)]
}

function vec3ToLatLon([x, y, z]: [number, number, number]): [number, number] {
  const hyp = Math.hypot(x, y)
  return [Math.atan2(y, x) * RAD2DEG, Math.atan2(z, hyp) * RAD2DEG]
}

function build3DGlobeArcPath(
  fromNode: Pick<GeoFlowNode, 'lon' | 'lat'>,
  toNode: Pick<GeoFlowNode, 'lon' | 'lat'>,
  centerLon: number,
  centerLat: number,
  radius: number,
  altitudeScale: number = 0.14,
): { path: string; labelPos: [number, number] | null } | null {
  const v1 = latLonToVec3(fromNode.lon, fromNode.lat)
  const v2 = latLonToVec3(toNode.lon, toNode.lat)
  const dot = Math.max(-1, Math.min(1, v1[0] * v2[0] + v1[1] * v2[1] + v1[2] * v2[2]))
  const omega = Math.acos(dot)
  const sinOmega = Math.sin(omega)
  const steps = 32
  const liftPeak = Math.min(0.22, Math.max(0.04, (omega / Math.PI) * altitudeScale * 1.8))

  const commands: string[] = []
  let penDown = false
  let midPos: [number, number] | null = null
  let visibleCount = 0

  for (let i = 0; i <= steps; i++) {
    const t = i / steps
    let vx: number
    let vy: number
    let vz: number
    if (sinOmega < 1e-4) {
      vx = v1[0]
      vy = v1[1]
      vz = v1[2]
    } else {
      const a = Math.sin((1 - t) * omega) / sinOmega
      const b = Math.sin(t * omega) / sinOmega
      vx = a * v1[0] + b * v2[0]
      vy = a * v1[1] + b * v2[1]
      vz = a * v1[2] + b * v2[2]
    }
    const [lon, lat] = vec3ToLatLon([vx, vy, vz])
    const altRadius = radius * (1 + liftPeak * 4 * t * (1 - t))
    const p = projectGlobePoint(lon, lat, centerLon, centerLat, altRadius)
    if (p.z >= -0.08) {
      visibleCount += 1
      commands.push(`${penDown ? 'L' : 'M'} ${p.x} ${p.y}`)
      penDown = true
      if (i === Math.floor(steps / 2)) {
        midPos = [p.x, p.y]
      }
    } else {
      penDown = false
    }
  }
  if (visibleCount < 2) return null
  return { path: commands.join(' '), labelPos: midPos }
}

/**
 * Builds a clean quadratic Bezier arc path between two projected 2D points with natural curvature.
 */
export function buildGeoArcPath(
  from: readonly [number, number],
  to: readonly [number, number],
  curveDirection: number = 1,
): { path: string; labelPos: [number, number] } {
  const [x1, y1] = from
  const [x2, y2] = to
  const dx = x2 - x1
  const dy = y2 - y1
  const dist = Math.hypot(dx, dy)
  const lift = Math.min(110, Math.max(18, dist * 0.22))
  const mx = (x1 + x2) / 2
  const my = (y1 + y2) / 2
  const nx = dist > 1 ? (-dy / dist) * lift * 0.25 * curveDirection : 0
  const cy = Math.max(18, my - lift * 0.85 * curveDirection)
  const cx = mx + nx
  const lx = 0.25 * x1 + 0.5 * cx + 0.25 * x2
  const ly = 0.25 * y1 + 0.5 * cy + 0.25 * y2
  return {
    path: `M ${x1} ${y1} Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${x2} ${y2}`,
    labelPos: [Number(lx.toFixed(1)), Number(ly.toFixed(1))],
  }
}

function statusStroke(status?: SemanticStatus, kind?: GeoFlowArc['kind']): string {
  if (kind === 'control') return 'var(--dc-info, var(--dc-accent, #8c9eff))'
  if (kind === 'target_hop') {
    if (status === 'warning') return 'var(--dc-warning, #f59e0b)'
    if (status === 'critical') return 'var(--dc-critical, #ef4444)'
    return 'var(--dc-accent, #8c9eff)'
  }
  switch (status) {
    case 'healthy':
      return 'var(--dc-success, #10b981)'
    case 'warning':
    case 'stale':
      return 'var(--dc-warning, #f59e0b)'
    case 'critical':
      return 'var(--dc-critical, #ef4444)'
    default:
      return 'var(--dc-muted, #9aa4b2)'
  }
}

function nodeFill(kind: GeoFlowNode['kind'], status?: SemanticStatus): string {
  if (status === 'critical') return 'var(--dc-critical, #ef4444)'
  if (status === 'warning') return 'var(--dc-warning, #f59e0b)'
  if (kind === 'client') return 'var(--dc-accent, #8c9eff)'
  if (kind === 'outpost') return 'var(--dc-success, #10b981)'
  if (kind === 'hub') return 'var(--dc-info, #38bdf8)'
  return 'var(--dc-warning, #f59e0b)'
}

function densifyRing(ring: ReadonlyArray<readonly [number, number]>): Array<[number, number]> {
  const out: Array<[number, number]> = []
  for (let i = 0; i < ring.length; i++) {
    const [lon1, lat1] = ring[i]!
    const [lon2, lat2] = ring[(i + 1) % ring.length]!
    out.push([lon1, lat1])
    let dLon = lon2 - lon1
    if (dLon > 180) dLon -= 360
    if (dLon < -180) dLon += 360
    const dLat = lat2 - lat1
    const steps = Math.min(12, Math.max(1, Math.ceil(Math.hypot(dLon, dLat) / 10)))
    for (let s = 1; s < steps; s++) {
      const t = s / steps
      out.push([lon1 + dLon * t, lat1 + dLat * t])
    }
  }
  return out
}

const DENSE_LAND_POLYGONS = WORLD_LAND_POLYGONS.map((poly) => ({
  id: poly.id,
  ring: densifyRing(poly.ring),
}))

export function GeoFlowMap({
  title,
  subtitle,
  notice,
  nodes,
  arcs,
  projection: controlledProjection,
  defaultProjection = 'pacific',
  defaultShowSolar = true,
  now: pinnedNow,
  motion = 'standard',
  height = 340,
  headerActions,
  legend,
  emptyTitle = 'No geographic flow nodes configured',
  listToggleLabel = 'Table view',
  mapToggleLabel = 'Map view',
  pacificLabel = '2D Pacific',
  globalLabel = '2D Global',
  globeLabel = '3D Globe',
  solarLabels,
  onSelectNode,
  className = '',
}: GeoFlowMapProps) {
  const [internalProj, setInternalProj] = useState<GeoProjectionMode>(defaultProjection)
  const [viewMode, setViewMode] = useState<'map' | 'list'>('map')
  const [showSolar, setShowSolar] = useState<boolean>(defaultShowSolar)
  const [zoom2d, setZoom2d] = useState(1)
  const [pan2d, setPan2d] = useState<{ x: number; y: number }>({ x: 0, y: 0 })
  const [zoom3d, setZoom3d] = useState(1)
  const [globeCenter, setGlobeCenter] = useState<{ lon: number; lat: number }>({ lon: 172, lat: 24 })
  const [hoveredId, setHoveredId] = useState<string | null>(null)
  const [clockTick, setClockTick] = useState<number>(() => Date.now())

  const dragRef = useRef<{
    active: boolean
    startX: number
    startY: number
    baseLon: number
    baseLat: number
    basePanX: number
    basePanY: number
  } | null>(null)

  useEffect(() => {
    if (pinnedNow) return
    const timer = setInterval(() => setClockTick(Date.now()), 30_000)
    return () => clearInterval(timer)
  }, [pinnedNow])

  const effectiveNow = useMemo(() => pinnedNow ?? new Date(clockTick), [pinnedNow, clockTick])
  const subsolar = useMemo(() => computeSubsolarPoint(effectiveNow), [effectiveNow])

  const projection = controlledProjection ?? internalProj
  const isGlobe = projection === 'globe'
  const proj2d: 'pacific' | 'global' = projection === 'global' ? 'global' : 'pacific'
  const globeRadius = Number((GLOBE_BASE_R * zoom3d).toFixed(1))

  // Bounded 2D viewBox (strictly clamped to [1.0x .. 2.4x] so 110m vector coastlines stay razor-sharp!)
  const viewBox2d = useMemo(() => {
    const z = Math.max(MIN_2D_ZOOM, Math.min(MAX_2D_ZOOM, zoom2d))
    const vw = VIEW_W / z
    const vh = VIEW_H / z
    const maxPanX = (VIEW_W - vw) / 2
    const maxPanY = (VIEW_H - vh) / 2
    const cx = Math.max(-maxPanX, Math.min(maxPanX, pan2d.x))
    const cy = Math.max(-maxPanY, Math.min(maxPanY, pan2d.y))
    const vx = (VIEW_W - vw) / 2 + cx
    const vy = (VIEW_H - vh) / 2 + cy
    return {
      str: `${vx.toFixed(1)} ${vy.toFixed(1)} ${vw.toFixed(1)} ${vh.toFixed(1)}`,
      scaleInv: 1 / Math.sqrt(z),
      vx,
      vy,
      vw,
      vh,
    }
  }, [zoom2d, pan2d])

  const landPaths2d = useMemo(() => {
    if (isGlobe) return []
    return WORLD_LAND_POLYGONS.map((poly) => {
      const pts = poly.ring.map(([lon, lat]) => projectGeoPoint(lon, lat, proj2d))
      const d = pts.map(([x, y], idx) => `${idx === 0 ? 'M' : 'L'} ${x} ${y}`).join(' ') + ' Z'
      return { id: poly.id, d }
    })
  }, [isGlobe, proj2d])

  const landPaths3d = useMemo(() => {
    if (!isGlobe) return []
    const out: Array<{ id: string; d: string }> = []
    for (const poly of DENSE_LAND_POLYGONS) {
      const proj = poly.ring.map(([lon, lat]) =>
        projectGlobePoint(lon, lat, globeCenter.lon, globeCenter.lat, globeRadius),
      )
      if (!proj.some((p) => p.z > -0.02)) continue
      const clamped = proj.map((p) => {
        if (p.z >= 0) return [p.x, p.y] as const
        const dx = p.x - GLOBE_CX
        const dy = p.y - GLOBE_CY
        const d = Math.hypot(dx, dy) || 1
        return [
          Number((GLOBE_CX + (dx / d) * globeRadius).toFixed(1)),
          Number((GLOBE_CY + (dy / d) * globeRadius).toFixed(1)),
        ] as const
      })
      const d = clamped.map(([x, y], idx) => `${idx === 0 ? 'M' : 'L'} ${x} ${y}`).join(' ') + ' Z'
      out.push({ id: poly.id, d })
    }
    return out
  }, [isGlobe, globeCenter.lon, globeCenter.lat, globeRadius])

  const graticule3dPaths = useMemo(() => {
    if (!isGlobe) return []
    const paths: string[] = []
    for (const lat of [-60, -30, 0, 30, 60]) {
      const cmds: string[] = []
      let pen = false
      for (let lon = -180; lon <= 180; lon += 6) {
        const p = projectGlobePoint(lon, lat, globeCenter.lon, globeCenter.lat, globeRadius)
        if (p.z >= 0) {
          cmds.push(`${pen ? 'L' : 'M'} ${p.x} ${p.y}`)
          pen = true
        } else {
          pen = false
        }
      }
      if (cmds.length > 1) paths.push(cmds.join(' '))
    }
    for (let lon = -180; lon < 180; lon += 30) {
      const cmds: string[] = []
      let pen = false
      for (let lat = -84; lat <= 84; lat += 6) {
        const p = projectGlobePoint(lon, lat, globeCenter.lon, globeCenter.lat, globeRadius)
        if (p.z >= 0) {
          cmds.push(`${pen ? 'L' : 'M'} ${p.x} ${p.y}`)
          pen = true
        } else {
          pen = false
        }
      }
      if (cmds.length > 1) paths.push(cmds.join(' '))
    }
    return paths
  }, [isGlobe, globeCenter.lon, globeCenter.lat, globeRadius])

  const solar2d = useMemo(
    () => (!isGlobe && showSolar ? build2DSolarTerminator(subsolar, proj2d) : null),
    [isGlobe, showSolar, subsolar, proj2d],
  )

  const solar3d = useMemo(
    () =>
      isGlobe && showSolar
        ? build3DSolarShadow(subsolar, globeCenter.lon, globeCenter.lat, globeRadius)
        : null,
    [isGlobe, showSolar, subsolar, globeCenter.lon, globeCenter.lat, globeRadius],
  )

  const projectedNodes = useMemo(() => {
    const bucketCount = new Map<string, number>()
    const bucketIndex = new Map<string, number>()
    for (const n of nodes) {
      const k = `${n.lat.toFixed(1)},${n.lon.toFixed(1)}`
      bucketCount.set(k, (bucketCount.get(k) ?? 0) + 1)
    }
    return nodes.map((n) => {
      const k = `${n.lat.toFixed(1)},${n.lon.toFixed(1)}`
      const total = bucketCount.get(k) ?? 1
      const idx = bucketIndex.get(k) ?? 0
      bucketIndex.set(k, idx + 1)
      let bx: number
      let by: number
      let visible = true
      if (isGlobe) {
        const gp = projectGlobePoint(n.lon, n.lat, globeCenter.lon, globeCenter.lat, globeRadius)
        bx = gp.x
        by = gp.y
        visible = gp.visible
      } else {
        ;[bx, by] = projectGeoPoint(n.lon, n.lat, proj2d)
      }
      let x = bx
      let y = by
      if (total > 1) {
        const angle = (idx / total) * Math.PI * 2 - Math.PI / 4
        const radius = isGlobe ? 11 : 13 * viewBox2d.scaleInv
        x = Number((bx + Math.cos(angle) * radius).toFixed(1))
        y = Number((by + Math.sin(angle) * radius).toFixed(1))
      }
      return { node: n, x, y, visible }
    })
  }, [nodes, isGlobe, globeCenter.lon, globeCenter.lat, globeRadius, proj2d, viewBox2d.scaleInv])

  const nodeById = useMemo(() => {
    const m = new Map<string, { node: GeoFlowNode; x: number; y: number; visible: boolean }>()
    for (const item of projectedNodes) m.set(item.node.id, item)
    return m
  }, [projectedNodes])

  const renderedArcs = useMemo(() => {
    return arcs
      .map((arc, idx) => {
        const from = nodeById.get(arc.fromId)
        const to = nodeById.get(arc.toId)
        if (!from || !to) return null
        let path: string
        let labelPos: [number, number] | null
        if (isGlobe) {
          const gArc = build3DGlobeArcPath(
            from.node,
            to.node,
            globeCenter.lon,
            globeCenter.lat,
            globeRadius,
            arc.kind === 'control' ? 0.06 : 0.14,
          )
          if (!gArc) return null
          path = gArc.path
          labelPos = gArc.labelPos
        } else {
          const dir = arc.kind === 'control' ? -0.65 : idx % 2 === 0 ? 1 : 0.72
          const built = buildGeoArcPath([from.x, from.y], [to.x, to.y], dir)
          path = built.path
          labelPos = built.labelPos
        }
        const isFlowActive =
          Boolean(arc.active) &&
          arc.kind !== 'control' &&
          ((arc.rateBps ?? 0) > 0 || (arc.count ?? 0) > 0)
        return { arc, from, to, path, labelPos, isFlowActive }
      })
      .filter((x): x is NonNullable<typeof x> => x !== null)
  }, [arcs, nodeById, isGlobe, globeCenter.lon, globeCenter.lat, globeRadius])

  const hoveredEntry = hoveredId ? nodeById.get(hoveredId) ?? null : null
  const hoveredNode = hoveredEntry?.node ?? null
  const hoveredTime = useMemo(
    () => (hoveredNode ? formatGeoNodeLocalTime(hoveredNode, effectiveNow, subsolar) : null),
    [hoveredNode, effectiveNow, subsolar],
  )

  const graticuleLats = [-30, 0, 30, 60]
  const graticuleLons = proj2d === 'pacific' ? [0, 60, 120, 180, 240, 300] : [-120, -60, 0, 60, 120]

  const handleZoomStep = (delta: number) => {
    if (isGlobe) {
      setZoom3d((z) => Math.max(MIN_3D_ZOOM, Math.min(MAX_3D_ZOOM, Number((z + delta * 0.75).toFixed(2)))))
    } else {
      setZoom2d((z) => {
        const next = Math.max(MIN_2D_ZOOM, Math.min(MAX_2D_ZOOM, Number((z + delta).toFixed(2))))
        if (next <= 1.01) setPan2d({ x: 0, y: 0 })
        return next
      })
    }
  }

  const handleResetView = () => {
    if (isGlobe) {
      setZoom3d(1)
      setGlobeCenter({ lon: 172, lat: 24 })
    } else {
      setZoom2d(1)
      setPan2d({ x: 0, y: 0 })
    }
  }

  const handleWheel = (e: ReactWheelEvent<HTMLDivElement>) => {
    if (!e.ctrlKey && !isGlobe && zoom2d === 1) return
    e.preventDefault()
    handleZoomStep(e.deltaY < 0 ? 0.2 : -0.2)
  }

  const handlePointerDown = (e: ReactPointerEvent<SVGSVGElement>) => {
    if (e.button !== 0) return
    const target = e.target as Element | null
    if (target?.closest?.('.dc-geo-node')) return
    if (!isGlobe && zoom2d <= 1.01) return
    dragRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      baseLon: globeCenter.lon,
      baseLat: globeCenter.lat,
      basePanX: pan2d.x,
      basePanY: pan2d.y,
    }
    e.currentTarget.setPointerCapture?.(e.pointerId)
  }

  const handlePointerMove = (e: ReactPointerEvent<SVGSVGElement>) => {
    const st = dragRef.current
    if (!st?.active) return
    const dx = e.clientX - st.startX
    const dy = e.clientY - st.startY
    if (isGlobe) {
      const nextLon = (((st.baseLon - dx * 0.35) % 360) + 540) % 360 - 180
      const nextLat = Math.max(-68, Math.min(68, st.baseLat + dy * 0.28))
      setGlobeCenter({ lon: Number(nextLon.toFixed(2)), lat: Number(nextLat.toFixed(2)) })
    } else {
      const rect = e.currentTarget.getBoundingClientRect()
      const sx = rect.width > 0 ? viewBox2d.vw / rect.width : 1
      const sy = rect.height > 0 ? viewBox2d.vh / rect.height : 1
      setPan2d({ x: st.basePanX - dx * sx, y: st.basePanY - dy * sy })
    }
  }

  const handlePointerUp = (e: ReactPointerEvent<SVGSVGElement>) => {
    if (dragRef.current) {
      dragRef.current = null
      e.currentTarget.releasePointerCapture?.(e.pointerId)
    }
  }

  const currentZoom = isGlobe ? zoom3d : zoom2d
  const phaseLabel = (p: SolarPhase) =>
    p === 'day'
      ? solarLabels?.day ?? 'DAY'
      : p === 'twilight'
        ? solarLabels?.twilight ?? 'TWILIGHT'
        : solarLabels?.night ?? 'NIGHT'

  return (
    <section
      className={`dc-geo-card ${className}`.trim()}
      data-testid="dc-geo-flow-map"
      data-projection={projection}
      data-solar={showSolar ? 'on' : 'off'}
      aria-label={title}
    >
      <header className="dc-geo-header">
        <div>
          <h3>
            <Globe size={15} aria-hidden="true" style={{ verticalAlign: '-2px', marginRight: 6 }} />
            {title}
          </h3>
          {subtitle && <p className="dc-muted">{subtitle}</p>}
        </div>
        <div className="dc-geo-controls">
          {headerActions}
          {!controlledProjection && (
            <div className="dc-geo-proj-toggle" role="group" aria-label="Map projection">
              <button
                type="button"
                className={projection === 'pacific' ? 'active' : ''}
                data-testid="geo-proj-pacific"
                onClick={() => setInternalProj('pacific')}
              >
                {pacificLabel}
              </button>
              <button
                type="button"
                className={projection === 'global' ? 'active' : ''}
                data-testid="geo-proj-global"
                onClick={() => setInternalProj('global')}
              >
                {globalLabel}
              </button>
              <button
                type="button"
                className={projection === 'globe' ? 'active' : ''}
                data-testid="geo-proj-globe"
                onClick={() => setInternalProj('globe')}
              >
                {globeLabel}
              </button>
            </div>
          )}
          {viewMode === 'map' && (
            <>
              <button
                type="button"
                className={showSolar ? 'dc-geo-btn-active' : ''}
                data-testid="geo-solar-toggle"
                aria-pressed={showSolar}
                onClick={() => setShowSolar((s) => !s)}
              >
                {showSolar ? <Sun size={13} aria-hidden="true" /> : <Moon size={13} aria-hidden="true" />}
                <span>{solarLabels?.toggle ?? 'Solar'}</span>
              </button>
              <button
                type="button"
                aria-label="Zoom out"
                data-testid="geo-zoom-out"
                disabled={isGlobe ? zoom3d <= MIN_3D_ZOOM : zoom2d <= MIN_2D_ZOOM}
                onClick={() => handleZoomStep(-0.25)}
              >
                <Minus size={13} aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label="Reset zoom"
                data-testid="geo-zoom-reset"
                onClick={handleResetView}
              >
                <Maximize2 size={12} aria-hidden="true" />
                <span className="dc-geo-zoom-readout">{currentZoom.toFixed(1)}x</span>
              </button>
              <button
                type="button"
                aria-label="Zoom in"
                data-testid="geo-zoom-in"
                disabled={isGlobe ? zoom3d >= MAX_3D_ZOOM : zoom2d >= MAX_2D_ZOOM}
                onClick={() => handleZoomStep(0.25)}
              >
                <Plus size={13} aria-hidden="true" />
              </button>
            </>
          )}
          <button
            type="button"
            data-testid="geo-view-toggle"
            onClick={() => setViewMode((m) => (m === 'map' ? 'list' : 'map'))}
          >
            {viewMode === 'map' ? (
              <>
                <Table2 size={13} aria-hidden="true" /> {listToggleLabel}
              </>
            ) : (
              <>
                <Globe size={13} aria-hidden="true" /> {mapToggleLabel}
              </>
            )}
          </button>
        </div>
      </header>

      {notice && <p className="dc-geo-notice">{notice}</p>}

      {nodes.length === 0 ? (
        <EmptyState title={emptyTitle} />
      ) : viewMode === 'list' ? (
        <div className="dc-table-scroll">
          <table className="dc-table">
            <thead>
              <tr>
                <th>Node / Hop</th>
                <th>Role</th>
                <th>Region</th>
                <th>Local Time</th>
                <th>Coordinates</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {nodes.map((n) => {
                const lt = formatGeoNodeLocalTime(n, effectiveNow, subsolar)
                return (
                  <tr key={n.id}>
                    <td>
                      <strong>{n.label}</strong>
                      {n.subtitle && <div className="dc-muted">{n.subtitle}</div>}
                    </td>
                    <td>
                      <code>{n.kind.toUpperCase()}</code>
                    </td>
                    <td>{n.regionLabel ?? '—'}</td>
                    <td>
                      <code>
                        {lt.clock} {lt.utcOffset} · {phaseLabel(lt.phase)}
                      </code>
                    </td>
                    <td>
                      <code>
                        {n.lat.toFixed(2)}, {n.lon.toFixed(2)}
                      </code>
                    </td>
                    <td>
                      <StatusBadge status={n.status ?? 'unknown'} label={n.statusLabel ?? n.status ?? 'unknown'} />
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div
          className={[
            'dc-geo-canvas-wrap',
            isGlobe || zoom2d > 1.01 ? 'dc-geo-draggable' : '',
          ]
            .filter(Boolean)
            .join(' ')}
          style={{ height }}
          onWheel={handleWheel}
        >
          <svg
            className="dc-geo-svg"
            viewBox={isGlobe ? `0 0 ${VIEW_W} ${VIEW_H}` : viewBox2d.str}
            preserveAspectRatio="xMidYMid meet"
            role="img"
            aria-label={title}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
          >
            <defs>
              <filter id="dc-geo-glow" x="-30%" y="-30%" width="160%" height="160%">
                <feGaussianBlur stdDeviation="2.4" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
              <clipPath id="dc-globe-clip">
                <circle cx={GLOBE_CX} cy={GLOBE_CY} r={globeRadius} />
              </clipPath>
              <radialGradient id="dc-globe-ocean" cx="42%" cy="36%" r="68%">
                <stop offset="0%" stopColor="var(--dc-elevated, #182235)" stopOpacity="0.92" />
                <stop offset="72%" stopColor="var(--dc-canvas, #0d121d)" stopOpacity="0.98" />
                <stop offset="100%" stopColor="#050811" stopOpacity="1" />
              </radialGradient>
            </defs>

            {isGlobe ? (
              <>
                {/* 3D Orbital Atmosphere Rim & Ocean Sphere */}
                <circle
                  cx={GLOBE_CX}
                  cy={GLOBE_CY}
                  r={globeRadius + 5}
                  className="dc-geo-globe-atmo"
                  aria-hidden="true"
                />
                <circle
                  cx={GLOBE_CX}
                  cy={GLOBE_CY}
                  r={globeRadius}
                  fill="url(#dc-globe-ocean)"
                  className="dc-geo-globe-sphere"
                  aria-hidden="true"
                />
                <g clipPath="url(#dc-globe-clip)" aria-hidden="true">
                  <g className="dc-geo-graticule">
                    {graticule3dPaths.map((d, idx) => (
                      <path key={`g3d-${idx}`} d={d} fill="none" />
                    ))}
                  </g>
                  <g className="dc-geo-land">
                    {landPaths3d.map((p) => (
                      <path key={p.id} d={p.d} />
                    ))}
                  </g>
                  {solar3d && solar3d.nightPath && (
                    <g className="dc-geo-solar-layer" data-testid="geo-solar-terminator-3d">
                      <path d={solar3d.nightPath} className="dc-geo-night-shade" />
                      {solar3d.curvePath && (
                        <path d={solar3d.curvePath} className="dc-geo-terminator-line" />
                      )}
                      {solar3d.sunPoint.visible && (
                        <g transform={`translate(${solar3d.sunPoint.x}, ${solar3d.sunPoint.y})`} className="dc-geo-subsolar-mark">
                          <circle r="7" fill="none" stroke="#fbbf24" strokeOpacity="0.45" strokeWidth="1" />
                          <circle r="2.6" fill="#fbbf24" />
                        </g>
                      )}
                    </g>
                  )}
                </g>
                <circle
                  cx={GLOBE_CX}
                  cy={GLOBE_CY}
                  r={globeRadius}
                  fill="none"
                  className="dc-geo-globe-rim"
                  aria-hidden="true"
                />
              </>
            ) : (
              <>
                {/* 2D Subtle lat/lon graticule */}
                <g className="dc-geo-graticule" aria-hidden="true">
                  {graticuleLats.map((lat) => {
                    const [, y] = projectGeoPoint(0, lat, proj2d)
                    return <line key={`lat-${lat}`} x1={0} y1={y} x2={VIEW_W} y2={y} />
                  })}
                  {graticuleLons.map((lon) => {
                    const rawLon = lon > 180 ? lon - 360 : lon
                    const [x] = projectGeoPoint(rawLon, 0, proj2d)
                    return <line key={`lon-${lon}`} x1={x} y1={0} x2={x} y2={VIEW_H} />
                  })}
                </g>

                {/* Offline Natural Earth 110m landmass vector */}
                <g className="dc-geo-land" aria-hidden="true">
                  {landPaths2d.map((p) => (
                    <path key={p.id} d={p.d} vectorEffect="non-scaling-stroke" />
                  ))}
                </g>

                {/* Real-time 2D Astronomical Solar Terminator & Night Hemisphere */}
                {solar2d && (
                  <g className="dc-geo-solar-layer" data-testid="geo-solar-terminator-2d" aria-hidden="true">
                    <path d={solar2d.nightPath} className="dc-geo-night-shade" />
                    <path
                      d={solar2d.curvePath}
                      className="dc-geo-terminator-line"
                      vectorEffect="non-scaling-stroke"
                    />
                    <g transform={`translate(${solar2d.sunPos[0]}, ${solar2d.sunPos[1]})`} className="dc-geo-subsolar-mark">
                      <circle r={6 * viewBox2d.scaleInv} fill="none" stroke="#fbbf24" strokeOpacity="0.45" strokeWidth={viewBox2d.scaleInv} />
                      <circle r={2.3 * viewBox2d.scaleInv} fill="#fbbf24" />
                    </g>
                  </g>
                )}
              </>
            )}

            {/* Traffic & Control Arcs */}
            <g className="dc-geo-arcs">
              {renderedArcs.map(({ arc, path, labelPos, isFlowActive }) => {
                const stroke = statusStroke(arc.status, arc.kind)
                const isControl = arc.kind === 'control'
                const scaleInv = isGlobe ? 1 : viewBox2d.scaleInv
                const strokeWidth = (isControl ? 1.3 : isFlowActive ? 2.3 : 1.5) * scaleInv
                return (
                  <g key={arc.id} data-arc-kind={arc.kind} data-arc-active={isFlowActive ? 'true' : 'false'}>
                    <path
                      d={path}
                      fill="none"
                      stroke={stroke}
                      strokeWidth={strokeWidth}
                      strokeOpacity={isControl ? 0.55 : isFlowActive ? 0.92 : 0.42}
                      strokeDasharray={isControl ? `${5 * scaleInv} ${5 * scaleInv}` : undefined}
                      filter={isFlowActive ? 'url(#dc-geo-glow)' : undefined}
                    />
                    {isFlowActive && motion !== 'off' && (
                      <circle r={3.3 * scaleInv} fill={stroke} filter="url(#dc-geo-glow)">
                        <animateMotion
                          dur={arc.kind === 'target_hop' ? '2.4s' : '2.8s'}
                          repeatCount="indefinite"
                          path={path}
                        />
                      </circle>
                    )}
                    {arc.label && labelPos && (
                      <text
                        x={labelPos[0]}
                        y={labelPos[1] - 4 * scaleInv}
                        textAnchor="middle"
                        className="dc-geo-arc-label"
                        style={!isGlobe ? { fontSize: `${(10 * scaleInv).toFixed(2)}px` } : undefined}
                      >
                        {arc.label}
                      </text>
                    )}
                  </g>
                )
              })}
            </g>

            {/* Geographic Nodes */}
            <g className="dc-geo-nodes">
              {projectedNodes.map(({ node, x, y, visible }) => {
                if (!visible) return null
                const fill = nodeFill(node.kind, node.status)
                const isTarget = node.kind === 'target'
                const scaleInv = isGlobe ? 1 : viewBox2d.scaleInv
                const r = (isTarget ? 4.4 : node.kind === 'outpost' ? 5.8 : 5.0) * scaleInv
                const isActivePulse = Boolean(node.active) && motion !== 'off'
                return (
                  <g
                    key={node.id}
                    className="dc-geo-node"
                    transform={`translate(${x}, ${y})`}
                    tabIndex={0}
                    role="button"
                    aria-label={`${node.label}${node.regionLabel ? ` (${node.regionLabel})` : ''}`}
                    onMouseEnter={() => setHoveredId(node.id)}
                    onMouseLeave={() => setHoveredId((prev) => (prev === node.id ? null : prev))}
                    onFocus={() => setHoveredId(node.id)}
                    onBlur={() => setHoveredId((prev) => (prev === node.id ? null : prev))}
                    onClick={() => onSelectNode?.(node)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault()
                        onSelectNode?.(node)
                      }
                    }}
                  >
                    {isActivePulse && (
                      <circle
                        r={r + 5 * scaleInv}
                        fill="none"
                        stroke={fill}
                        strokeWidth={1.3 * scaleInv}
                        className="dc-geo-pulse-ring"
                      />
                    )}
                    <circle r={r + 2.4 * scaleInv} fill={fill} fillOpacity={0.2} />
                    <circle
                      r={r}
                      fill={fill}
                      stroke="var(--dc-canvas, #101114)"
                      strokeWidth={1.4 * scaleInv}
                    />
                    <text
                      y={y > VIEW_H - 36 ? -10 * scaleInv : 15 * scaleInv}
                      textAnchor="middle"
                      className="dc-geo-node-label"
                      style={!isGlobe ? { fontSize: `${(10.5 * scaleInv).toFixed(2)}px` } : undefined}
                    >
                      {node.label}
                    </text>
                  </g>
                )
              })}
            </g>
          </svg>

          {/* Minimal Sci-Fi HUD Status Stamp (UTC + Solar Noon) */}
          {showSolar && (
            <div className="dc-geo-hud-stamp" aria-hidden="true">
              <span>UTC {effectiveNow.toISOString().slice(11, 16)}</span>
              <span>·</span>
              <span>
                ☉ {Math.abs(subsolar.lat).toFixed(1)}°{subsolar.lat >= 0 ? 'N' : 'S'}{' '}
                {Math.abs(subsolar.lon).toFixed(1)}°{subsolar.lon >= 0 ? 'E' : 'W'}
              </span>
            </div>
          )}

          {hoveredNode && hoveredTime && (
            <div className="dc-geo-tooltip" role="status" data-testid="geo-node-tooltip">
              <div className="dc-geo-tooltip-head">
                <span className="dc-geo-tooltip-role">{hoveredNode.kind.toUpperCase()}</span>
                <strong>{hoveredNode.label}</strong>
                <span className={`dc-geo-solar-pill dc-solar-${hoveredTime.phase}`}>
                  {hoveredTime.phase === 'day' ? '☀' : hoveredTime.phase === 'twilight' ? '◐' : '☾'}{' '}
                  {phaseLabel(hoveredTime.phase)}
                </span>
              </div>
              <div className="dc-geo-tooltip-time">
                <span className="dc-geo-tooltip-time-label">{solarLabels?.localTime ?? 'LOCAL'}</span>
                <code>
                  {hoveredTime.clock} · {hoveredTime.utcOffset}
                </code>
              </div>
              {hoveredNode.regionLabel && <span className="dc-geo-tooltip-region">{hoveredNode.regionLabel}</span>}
              {hoveredNode.subtitle && <span className="dc-muted">{hoveredNode.subtitle}</span>}
              <code className="dc-geo-tooltip-coords">
                {hoveredNode.lat.toFixed(2)}°, {hoveredNode.lon.toFixed(2)}°
                {hoveredNode.timeZone ? ` · ${hoveredNode.timeZone}` : ''}
              </code>
            </div>
          )}
        </div>
      )}

      {legend && legend.length > 0 && (
        <footer className="dc-geo-legend">
          {legend.map((item, idx) => (
            <span key={idx} className="dc-geo-legend-item">
              <i
                className={`dc-geo-swatch dc-geo-swatch-${item.kind}`}
                style={{
                  borderColor: statusStroke(
                    item.status,
                    item.kind === 'dashed' ? 'control' : item.kind === 'target' ? 'target_hop' : 'data',
                  ),
                }}
              />
              {item.label}
            </span>
          ))}
        </footer>
      )}
    </section>
  )
}
