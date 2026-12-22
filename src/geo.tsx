import { Globe, Maximize2, Minus, Plus, Table2 } from 'lucide-react'
import { useMemo, useState, type ReactNode } from 'react'
import { COMMON_GEO_CITIES, WORLD_LAND_POLYGONS, type GeoCityPreset } from './geo-world-data.js'
import { EmptyState, StatusBadge, type SemanticStatus } from './overlays.js'

export { COMMON_GEO_CITIES, WORLD_LAND_POLYGONS, type GeoCityPreset }

export type GeoProjectionMode = 'pacific' | 'global'

export interface GeoFlowNode {
  id: string
  label: string
  kind: 'client' | 'hub' | 'outpost' | 'target' | string
  lat: number
  lon: number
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

export interface GeoFlowMapProps {
  title: string
  subtitle?: string
  notice?: string
  nodes: readonly GeoFlowNode[]
  arcs: readonly GeoFlowArc[]
  projection?: GeoProjectionMode
  defaultProjection?: GeoProjectionMode
  motion?: 'off' | 'standard'
  height?: number
  headerActions?: ReactNode
  legend?: readonly GeoFlowLegendItem[]
  emptyTitle?: string
  listToggleLabel?: string
  mapToggleLabel?: string
  pacificLabel?: string
  globalLabel?: string
  onSelectNode?: (node: GeoFlowNode) => void
  className?: string
}

const VIEW_W = 1000
const VIEW_H = 440
const LAT_MIN = -58
const LAT_MAX = 82

/**
 * Projects [lon, lat] degrees to SVG [x, y] in either:
 * - 'pacific': Pacific-centered (-30 deg .. +330 deg, placing Asia left-center, Pacific center, Americas right)
 * - 'global':  Standard Atlantic-centered (-180 deg .. +180 deg)
 */
export function projectGeoPoint(
  lon: number,
  lat: number,
  projection: GeoProjectionMode = 'pacific',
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
 * Builds a clean quadratic Bezier arc path between two projected points with natural curvature.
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
  // Curve gently northward (negative Y) for horizontal trans-oceanic arcs; nudge perpendicular for vertical hops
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

export function GeoFlowMap({
  title,
  subtitle,
  notice,
  nodes,
  arcs,
  projection: controlledProjection,
  defaultProjection = 'pacific',
  motion = 'standard',
  height = 320,
  headerActions,
  legend,
  emptyTitle = 'No geographic flow nodes configured',
  listToggleLabel = 'Table view',
  mapToggleLabel = 'Map view',
  pacificLabel = 'Pacific',
  globalLabel = 'Global',
  onSelectNode,
  className = '',
}: GeoFlowMapProps) {
  const [internalProj, setInternalProj] = useState<GeoProjectionMode>(defaultProjection)
  const [viewMode, setViewMode] = useState<'map' | 'list'>('map')
  const [zoom, setZoom] = useState(1)
  const [hoveredId, setHoveredId] = useState<string | null>(null)
  const projection = controlledProjection ?? internalProj

  const landPaths = useMemo(() => {
    return WORLD_LAND_POLYGONS.map(poly => {
      const pts = poly.ring.map(([lon, lat]) => projectGeoPoint(lon, lat, projection))
      const d = pts.map(([x, y], idx) => `${idx === 0 ? 'M' : 'L'} ${x} ${y}`).join(' ') + ' Z'
      return { id: poly.id, d }
    })
  }, [projection])

  const projectedNodes = useMemo(() => {
    // Disambiguate co-located nodes (e.g. two Outposts in Los Angeles) with subtle deterministic ring offset
    const bucketCount = new Map<string, number>()
    const bucketIndex = new Map<string, number>()
    for (const n of nodes) {
      const k = `${n.lat.toFixed(1)},${n.lon.toFixed(1)}`
      bucketCount.set(k, (bucketCount.get(k) ?? 0) + 1)
    }
    return nodes.map(n => {
      const k = `${n.lat.toFixed(1)},${n.lon.toFixed(1)}`
      const total = bucketCount.get(k) ?? 1
      const idx = bucketIndex.get(k) ?? 0
      bucketIndex.set(k, idx + 1)
      const [bx, by] = projectGeoPoint(n.lon, n.lat, projection)
      let x = bx
      let y = by
      if (total > 1) {
        const angle = (idx / total) * Math.PI * 2 - Math.PI / 4
        const radius = 14
        x = Number((bx + Math.cos(angle) * radius).toFixed(1))
        y = Number((by + Math.sin(angle) * radius).toFixed(1))
      }
      return { node: n, x, y }
    })
  }, [nodes, projection])

  const nodeById = useMemo(() => {
    const m = new Map<string, { node: GeoFlowNode; x: number; y: number }>()
    for (const item of projectedNodes) m.set(item.node.id, item)
    return m
  }, [projectedNodes])

  const renderedArcs = useMemo(() => {
    return arcs
      .map((arc, idx) => {
        const from = nodeById.get(arc.fromId)
        const to = nodeById.get(arc.toId)
        if (!from || !to) return null
        const dir = arc.kind === 'control' ? -0.65 : idx % 2 === 0 ? 1 : 0.72
        const { path, labelPos } = buildGeoArcPath([from.x, from.y], [to.x, to.y], dir)
        const isFlowActive =
          Boolean(arc.active) &&
          arc.kind !== 'control' &&
          ((arc.rateBps ?? 0) > 0 || (arc.count ?? 0) > 0)
        return { arc, from, to, path, labelPos, isFlowActive }
      })
      .filter((x): x is NonNullable<typeof x> => x !== null)
  }, [arcs, nodeById])

  const hoveredNode = hoveredId ? nodeById.get(hoveredId)?.node ?? null : null
  const graticuleLats = [-30, 0, 30, 60]
  const graticuleLons = projection === 'pacific' ? [0, 60, 120, 180, 240, 300] : [-120, -60, 0, 60, 120]

  return (
    <section className={`dc-geo-card ${className}`.trim()} data-testid="dc-geo-flow-map" aria-label={title}>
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
            </div>
          )}
          {viewMode === 'map' && (
            <>
              <button
                type="button"
                aria-label="Zoom out"
                onClick={() => setZoom(z => Math.max(0.85, Number((z - 0.15).toFixed(2))))}
              >
                <Minus size={13} aria-hidden="true" />
              </button>
              <button type="button" aria-label="Reset zoom" onClick={() => setZoom(1)}>
                <Maximize2 size={13} aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label="Zoom in"
                onClick={() => setZoom(z => Math.min(2.2, Number((z + 0.2).toFixed(2))))}
              >
                <Plus size={13} aria-hidden="true" />
              </button>
            </>
          )}
          <button
            type="button"
            data-testid="geo-view-toggle"
            onClick={() => setViewMode(m => (m === 'map' ? 'list' : 'map'))}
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
                <th>Coordinates</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {nodes.map(n => (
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
                      {n.lat.toFixed(2)}, {n.lon.toFixed(2)}
                    </code>
                  </td>
                  <td>
                    <StatusBadge status={n.status ?? 'unknown'} label={n.statusLabel ?? n.status ?? 'unknown'} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="dc-geo-canvas-wrap" style={{ height }}>
          <svg
            className="dc-geo-svg"
            viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
            preserveAspectRatio="xMidYMid meet"
            role="img"
            aria-label={title}
            style={{ transform: `scale(${zoom})`, transformOrigin: 'center center' }}
          >
            <defs>
              <filter id="dc-geo-glow" x="-30%" y="-30%" width="160%" height="160%">
                <feGaussianBlur stdDeviation="2.5" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>

            {/* Subtle lat/lon graticule */}
            <g className="dc-geo-graticule" aria-hidden="true">
              {graticuleLats.map(lat => {
                const [, y] = projectGeoPoint(0, lat, projection)
                return <line key={`lat-${lat}`} x1={0} y1={y} x2={VIEW_W} y2={y} />
              })}
              {graticuleLons.map(lon => {
                const rawLon = lon > 180 ? lon - 360 : lon
                const [x] = projectGeoPoint(rawLon, 0, projection)
                return <line key={`lon-${lon}`} x1={x} y1={0} x2={x} y2={VIEW_H} />
              })}
            </g>

            {/* Offline Natural Earth 110m landmass vector */}
            <g className="dc-geo-land" aria-hidden="true">
              {landPaths.map(p => (
                <path key={p.id} d={p.d} />
              ))}
            </g>

            {/* Traffic & Control Arcs */}
            <g className="dc-geo-arcs">
              {renderedArcs.map(({ arc, path, labelPos, isFlowActive }) => {
                const stroke = statusStroke(arc.status, arc.kind)
                const isControl = arc.kind === 'control'
                const strokeWidth = isControl ? 1.3 : isFlowActive ? 2.4 : 1.5
                return (
                  <g key={arc.id} data-arc-kind={arc.kind} data-arc-active={isFlowActive ? 'true' : 'false'}>
                    <path
                      d={path}
                      fill="none"
                      stroke={stroke}
                      strokeWidth={strokeWidth}
                      strokeOpacity={isControl ? 0.55 : isFlowActive ? 0.92 : 0.42}
                      strokeDasharray={isControl ? '5 5' : undefined}
                      filter={isFlowActive ? 'url(#dc-geo-glow)' : undefined}
                    />
                    {isFlowActive && motion !== 'off' && (
                      <circle r="3.4" fill={stroke} filter="url(#dc-geo-glow)">
                        <animateMotion
                          dur={arc.kind === 'target_hop' ? '2.4s' : '2.8s'}
                          repeatCount="indefinite"
                          path={path}
                        />
                      </circle>
                    )}
                    {arc.label && (
                      <text
                        x={labelPos[0]}
                        y={labelPos[1] - 4}
                        textAnchor="middle"
                        className="dc-geo-arc-label"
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
              {projectedNodes.map(({ node, x, y }) => {
                const fill = nodeFill(node.kind, node.status)
                const isTarget = node.kind === 'target'
                const r = isTarget ? 4.5 : node.kind === 'outpost' ? 6 : 5.2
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
                    onMouseLeave={() => setHoveredId(prev => (prev === node.id ? null : prev))}
                    onFocus={() => setHoveredId(node.id)}
                    onBlur={() => setHoveredId(prev => (prev === node.id ? null : prev))}
                    onClick={() => onSelectNode?.(node)}
                    onKeyDown={e => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault()
                        onSelectNode?.(node)
                      }
                    }}
                  >
                    {isActivePulse && (
                      <circle r={r + 5} fill="none" stroke={fill} strokeWidth="1.4" className="dc-geo-pulse-ring" />
                    )}
                    <circle r={r + 2.5} fill={fill} fillOpacity={0.18} />
                    <circle r={r} fill={fill} stroke="var(--dc-canvas, #101114)" strokeWidth="1.5" />
                    <text y={y > VIEW_H - 36 ? -11 : 16} textAnchor="middle" className="dc-geo-node-label">
                      {node.label}
                    </text>
                  </g>
                )
              })}
            </g>
          </svg>

          {hoveredNode && (
            <div className="dc-geo-tooltip" role="status">
              <strong>{hoveredNode.label}</strong>
              {hoveredNode.regionLabel && <span>{hoveredNode.regionLabel}</span>}
              {hoveredNode.subtitle && <span className="dc-muted">{hoveredNode.subtitle}</span>}
              <code className="dc-muted">
                {hoveredNode.lat.toFixed(2)}, {hoveredNode.lon.toFixed(2)}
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
                  borderColor: statusStroke(item.status, item.kind === 'dashed' ? 'control' : item.kind === 'target' ? 'target_hop' : 'data'),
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
