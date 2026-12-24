import { Maximize2, Minus, Plus, Table2, Network } from 'lucide-react'
import { useMemo, useState, type KeyboardEvent, type ReactNode } from 'react'
import { EmptyState, StatusBadge, type SemanticStatus } from './overlays.js'

export interface GraphNode {
  id: string
  label: string
  kind: string
  status: SemanticStatus
  statusLabel?: string
  subtitle?: string
  badge?: string
  /** Optional explicit column layer (0, 1, 2, ...). Keeps even zero-degree nodes aligned in their semantic column. */
  layer?: number
  /** Optional intra-column row sort priority (lower renders higher). */
  order?: number
  metadata?: Readonly<Record<string, string | number | boolean | null | undefined>>
}

export interface GraphGroup {
  id: string
  label: string
  subtitle?: string
  badge?: string
  status?: SemanticStatus
  nodeIds: readonly string[]
}

export interface PositionedGroup {
  group: GraphGroup
  x: number
  y: number
  width: number
  height: number
}

export interface GraphEdge {
  id: string
  from: string
  to: string
  directed?: boolean
  kind?: 'solid' | 'dashed' | 'control' | 'data'
  status: SemanticStatus
  label?: string
  weight?: number
  /** Only > 0 enables subtle flow pulse when motion is 'standard'. Zero/null/undefined stays static. */
  flow?: number | null
  quality?: 'measured' | 'partial' | 'missing' | 'stale' | 'unsupported'
  metadata?: Readonly<Record<string, string | number | boolean | null | undefined>>
}

export interface PositionedNode {
  node: GraphNode
  x: number
  y: number
  width: number
  height: number
  layer: number
}

export interface PositionedEdge {
  edge: GraphEdge
  from: PositionedNode
  to: PositionedNode
  /** Parallel multi-edge offset index (-1, 0, +1, ...) so parallel edges never overlap. */
  curveOffset: number
}

export interface GraphLayoutResult {
  nodes: PositionedNode[]
  edges: PositionedEdge[]
  groups: PositionedGroup[]
  width: number
  height: number
  hasCycles: boolean
  truncatedNodes: number
  truncatedEdges: number
}

export interface GraphLayoutOptions {
  maxNodes?: number
  maxEdges?: number
  nodeWidth?: number
  nodeHeight?: number
  horizontalGap?: number
  verticalGap?: number
  groups?: readonly GraphGroup[]
}

/**
 * Deterministic, bounded graph layout engine supporting:
 * - DAGs (topological longest-path layering)
 * - Cyclic graphs (back-edge detection with cycle-safe fallback ordering)
 * - Parallel / multi-edges (distinct quadratic Bezier curve offsets)
 * - Isolated nodes (placed cleanly in a dedicated bottom band)
 */
export function computeGraphLayout(
  rawNodes: readonly GraphNode[],
  rawEdges: readonly GraphEdge[],
  options: GraphLayoutOptions = {},
): GraphLayoutResult {
  const maxNodes = options.maxNodes ?? 80
  const maxEdges = options.maxEdges ?? 240
  const nodeWidth = options.nodeWidth ?? 186
  const nodeHeight = options.nodeHeight ?? 62
  const horizontalGap = options.horizontalGap ?? 164
  const verticalGap = options.verticalGap ?? 54
  const pad = 32
  const hasGroupDefs = Boolean(options.groups && options.groups.length > 0)
  const topPad = hasGroupDefs ? pad + 36 : pad

  const sortedNodes = [...rawNodes].sort((a, b) => a.id.localeCompare(b.id))
  const truncatedNodes = Math.max(0, sortedNodes.length - maxNodes)
  const keptNodes = sortedNodes.slice(0, maxNodes)
  const nodeSet = new Set(keptNodes.map((n) => n.id))

  const validEdges = [...rawEdges]
    .filter((e) => nodeSet.has(e.from) && nodeSet.has(e.to))
    .sort((a, b) => a.id.localeCompare(b.id))
  const truncatedEdges = Math.max(0, validEdges.length - maxEdges)
  const keptEdges = validEdges.slice(0, maxEdges)

  // Track degree to separate isolated nodes cleanly (unless pinned to an explicit semantic layer).
  const degree = new Map<string, number>()
  const outgoing = new Map<string, string[]>()
  const incoming = new Map<string, number>()
  for (const n of keptNodes) {
    degree.set(n.id, 0)
    outgoing.set(n.id, [])
    incoming.set(n.id, 0)
  }
  for (const e of keptEdges) {
    degree.set(e.from, (degree.get(e.from) ?? 0) + 1)
    degree.set(e.to, (degree.get(e.to) ?? 0) + 1)
    if (e.from !== e.to) {
      outgoing.get(e.from)!.push(e.to)
      incoming.set(e.to, (incoming.get(e.to) ?? 0) + 1)
    }
  }

  const hasExplicitLayer = (n: GraphNode) =>
    typeof n.layer === 'number' && Number.isFinite(n.layer) && n.layer >= 0

  const layeredOrConnected = keptNodes.filter(
    (n) => hasExplicitLayer(n) || (degree.get(n.id) ?? 0) > 0,
  )
  const isolated = keptNodes.filter(
    (n) => !hasExplicitLayer(n) && (degree.get(n.id) ?? 0) === 0,
  )

  // Kahn's topological layering for acyclic core + deterministic fallback for cycles.
  const inDeg = new Map(incoming)
  const layerMap = new Map<string, number>()
  for (const n of layeredOrConnected) {
    if (hasExplicitLayer(n)) {
      layerMap.set(n.id, Math.floor(n.layer!))
    }
  }
  const queue = layeredOrConnected
    .filter((n) => (inDeg.get(n.id) ?? 0) === 0)
    .map((n) => n.id)
    .sort()
  const visited = new Set<string>()
  for (const id of queue) {
    if (!layerMap.has(id)) layerMap.set(id, 0)
  }

  while (queue.length > 0) {
    const id = queue.shift()!
    visited.add(id)
    const curLayer = layerMap.get(id) ?? 0
    for (const nxt of outgoing.get(id) ?? []) {
      const nodeObj = keptNodes.find((x) => x.id === nxt)
      if (!nodeObj || !hasExplicitLayer(nodeObj)) {
        layerMap.set(nxt, Math.max(layerMap.get(nxt) ?? 0, curLayer + 1))
      }
      const rem = (inDeg.get(nxt) ?? 1) - 1
      inDeg.set(nxt, rem)
      if (rem === 0) queue.push(nxt)
    }
  }

  const remaining = layeredOrConnected.filter((n) => !visited.has(n.id) && !hasExplicitLayer(n))
  const hasCycles =
    layeredOrConnected.some((n) => !visited.has(n.id) && (degree.get(n.id) ?? 0) > 0) ||
    keptEdges.some((e) => e.from === e.to)
  if (remaining.length > 0) {
    const baseLayer = layerMap.size > 0 ? Math.max(...layerMap.values()) + 1 : 0
    remaining.forEach((n, idx) => {
      layerMap.set(n.id, baseLayer + (idx % 3))
    })
  }

  const columns = new Map<number, GraphNode[]>()
  for (const n of layeredOrConnected) {
    const col = layerMap.get(n.id) ?? 0
    const list = columns.get(col) ?? []
    list.push(n)
    columns.set(col, list)
  }

  const sortedColKeys = Array.from(columns.keys()).sort((a, b) => a - b)
  const positioned = new Map<string, PositionedNode>()
  let maxX = pad
  let maxY = topPad

  sortedColKeys.forEach((colKey, colIdx) => {
    const list = columns.get(colKey)!
    list.sort(
      (a, b) =>
        (a.order ?? 0) - (b.order ?? 0) ||
        a.label.localeCompare(b.label) ||
        a.id.localeCompare(b.id),
    )
    list.forEach((node, rowIdx) => {
      const x = pad + colIdx * (nodeWidth + horizontalGap)
      const y = topPad + rowIdx * (nodeHeight + verticalGap)
      positioned.set(node.id, { node, x, y, width: nodeWidth, height: nodeHeight, layer: colIdx })
      maxX = Math.max(maxX, x + nodeWidth)
      maxY = Math.max(maxY, y + nodeHeight)
    })
  })

  // Place isolated nodes neatly in a bottom row.
  if (isolated.length > 0) {
    const baseY = layeredOrConnected.length > 0 ? maxY + verticalGap * 1.5 : topPad
    const colsPerRow = Math.max(2, sortedColKeys.length || 3)
    isolated.forEach((node, idx) => {
      const col = idx % colsPerRow
      const row = Math.floor(idx / colsPerRow)
      const x = pad + col * (nodeWidth + horizontalGap * 0.5)
      const y = baseY + row * (nodeHeight + verticalGap)
      positioned.set(node.id, { node, x, y, width: nodeWidth, height: nodeHeight, layer: -1 })
      maxX = Math.max(maxX, x + nodeWidth)
      maxY = Math.max(maxY, y + nodeHeight)
    })
  }

  const positionedGroups: PositionedGroup[] = []
  for (const g of options.groups ?? []) {
    const members = g.nodeIds
      .map((id) => positioned.get(id))
      .filter((m): m is PositionedNode => Boolean(m))
    if (members.length === 0) continue
    const gx = Math.max(8, Math.min(...members.map((m) => m.x)) - 18)
    const gy = Math.max(8, Math.min(...members.map((m) => m.y)) - 38)
    const gx2 = Math.max(...members.map((m) => m.x + m.width)) + 18
    const gy2 = Math.max(...members.map((m) => m.y + m.height)) + 16
    positionedGroups.push({
      group: g,
      x: gx,
      y: gy,
      width: gx2 - gx,
      height: gy2 - gy,
    })
    maxX = Math.max(maxX, gx2)
    maxY = Math.max(maxY, gy2)
  }

  // Group multi-edges between same unordered pair for curve offsets.
  const pairGroups = new Map<string, GraphEdge[]>()
  for (const e of keptEdges) {
    const pairKey = e.from <= e.to ? `${e.from}::${e.to}` : `${e.to}::${e.from}`
    const arr = pairGroups.get(pairKey) ?? []
    arr.push(e)
    pairGroups.set(pairKey, arr)
  }

  const positionedEdges: PositionedEdge[] = []
  for (const e of keptEdges) {
    const from = positioned.get(e.from)
    const to = positioned.get(e.to)
    if (!from || !to) continue
    const pairKey = e.from <= e.to ? `${e.from}::${e.to}` : `${e.to}::${e.from}`
    const siblings = pairGroups.get(pairKey) ?? [e]
    const idx = siblings.indexOf(e)
    const mid = (siblings.length - 1) / 2
    // Canonical sign ensures opposing bidirectional edges (A->B and B->A) curve apart instead of collapsing onto each other.
    const dirSign = e.from <= e.to ? 1 : -1
    const curveOffset = (idx - mid) * 48 * dirSign
    positionedEdges.push({ edge: e, from, to, curveOffset })
  }

  return {
    nodes: Array.from(positioned.values()),
    edges: positionedEdges,
    groups: positionedGroups,
    width: Math.max(360, maxX + pad),
    height: Math.max(200, maxY + pad),
    hasCycles,
    truncatedNodes,
    truncatedEdges,
  }
}

function edgeStrokeColor(status: SemanticStatus): string {
  switch (status) {
    case 'healthy': return 'var(--dc-success, #52c7a5)'
    case 'warning':
    case 'stale':
    case 'partial': return 'var(--dc-warning, #e9c46a)'
    case 'critical':
    case 'unavailable': return 'var(--dc-critical, #ef777e)'
    case 'info': return 'var(--dc-blue, #7cc8ef)'
    default: return 'var(--dc-muted, #a3a9b6)'
  }
}

export interface GraphLegendItem {
  label: string
  kind: 'solid' | 'dashed'
  status?: SemanticStatus
}

export interface GraphViewProps {
  title?: string
  nodes: readonly GraphNode[]
  edges: readonly GraphEdge[]
  groups?: readonly GraphGroup[]
  selectedNodeId?: string | null
  selectedEdgeId?: string | null
  onSelectNode?: (node: GraphNode) => void
  onSelectEdge?: (edge: GraphEdge) => void
  legend?: readonly GraphLegendItem[]
  motion?: 'off' | 'standard'
  maxNodes?: number
  maxEdges?: number
  emptyTitle?: string
  emptyDescription?: string
  listToggleLabel?: string
  graphToggleLabel?: string
  notice?: string
  headerActions?: ReactNode
  maxHeight?: number
}

export function GraphView({
  title,
  nodes,
  edges,
  groups,
  selectedNodeId,
  selectedEdgeId,
  onSelectNode,
  onSelectEdge,
  legend,
  motion = 'standard',
  maxNodes = 80,
  maxEdges = 240,
  emptyTitle = 'No graph entities',
  emptyDescription,
  listToggleLabel = 'List view',
  graphToggleLabel = 'Graph view',
  notice,
  headerActions,
  maxHeight = 340,
}: GraphViewProps) {
  const [zoom, setZoom] = useState(1)
  const [listMode, setListMode] = useState(false)

  // Decouple stable geometry from live telemetry/status updates:
  // recompute layout coordinates ONLY when topology (node IDs, layers, groups, or edge endpoints) changes.
  const topologyKey = useMemo(() => {
    const nKey = nodes.map((n) => `${n.id}@${n.layer ?? ''}:${n.order ?? ''}`).sort().join('|')
    const eKey = edges.map((e) => `${e.id}:${e.from}->${e.to}`).sort().join('|')
    const gKey = (groups ?? [])
      .map((g) => `${g.id}:[${[...g.nodeIds].sort().join(',')}]`)
      .sort()
      .join('|')
    return `${maxNodes}:${maxEdges}::${nKey}::${eKey}::${gKey}`
  }, [nodes, edges, groups, maxNodes, maxEdges])

  const baseLayout = useMemo(
    () => computeGraphLayout(nodes, edges, { maxNodes, maxEdges, groups }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [topologyKey],
  )

  // Re-hydrate latest node/edge/group data (rates, status, labels, metadata) onto frozen geometry.
  const layout = useMemo(() => {
    const nodeById = new Map(nodes.map((n) => [n.id, n]))
    const edgeById = new Map(edges.map((e) => [e.id, e]))
    const groupById = new Map((groups ?? []).map((g) => [g.id, g]))
    const hydratedNodes = baseLayout.nodes.map((pn) => ({
      ...pn,
      node: nodeById.get(pn.node.id) ?? pn.node,
    }))
    const posById = new Map(hydratedNodes.map((pn) => [pn.node.id, pn]))
    const hydratedEdges = baseLayout.edges.map((pe) => ({
      ...pe,
      edge: edgeById.get(pe.edge.id) ?? pe.edge,
      from: posById.get(pe.from.node.id) ?? pe.from,
      to: posById.get(pe.to.node.id) ?? pe.to,
    }))
    const hydratedGroups = baseLayout.groups.map((pg) => ({
      ...pg,
      group: groupById.get(pg.group.id) ?? pg.group,
    }))
    return {
      ...baseLayout,
      nodes: hydratedNodes,
      edges: hydratedEdges,
      groups: hydratedGroups,
    }
  }, [baseLayout, nodes, edges, groups])

  const handleNodeKey = (event: KeyboardEvent<SVGGElement>, idx: number) => {
    const count = layout.nodes.length
    if (count === 0) return
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      onSelectNode?.(layout.nodes[idx]!.node)
    }
  }

  return (
    <section className="dc-graph-card" aria-label={title ?? 'Relationship graph'}>
      <header className="dc-graph-header">
        <div className="dc-graph-title-row">
          {title && <h3>{title}</h3>}
          {notice && <span className="dc-muted">{notice}</span>}
          {(layout.truncatedNodes > 0 || layout.truncatedEdges > 0) && (
            <StatusBadge
              status="partial"
              label={`Bounded view (+${layout.truncatedNodes} nodes, +${layout.truncatedEdges} edges omitted)`}
            />
          )}
        </div>
        <div className="dc-graph-controls">
          {headerActions}
          {!listMode && (
            <>
              <button type="button" className="dc-icon-button" aria-label="Zoom out" onClick={() => setZoom((z) => Math.max(0.5, +(z - 0.15).toFixed(2)))}>
                <Minus size={14} />
              </button>
              <button type="button" className="dc-icon-button" aria-label="Reset zoom" onClick={() => setZoom(1)}>
                <Maximize2 size={14} />
              </button>
              <button type="button" className="dc-icon-button" aria-label="Zoom in" onClick={() => setZoom((z) => Math.min(2, +(z + 0.15).toFixed(2)))}>
                <Plus size={14} />
              </button>
            </>
          )}
          <button
            type="button"
            className="dc-button"
            aria-pressed={listMode}
            onClick={() => setListMode((v) => !v)}
          >
            {listMode ? <Network size={14} /> : <Table2 size={14} />}
            <span>{listMode ? graphToggleLabel : listToggleLabel}</span>
          </button>
        </div>
      </header>

      {legend && legend.length > 0 && (
        <div className="dc-graph-legend">
          {legend.map((item) => (
            <span key={item.label} className="dc-graph-legend-item">
              <span
                className={['dc-graph-legend-line', item.kind === 'dashed' ? 'dc-line-dashed' : ''].join(' ')}
                style={{ borderColor: edgeStrokeColor(item.status ?? 'info') }}
                aria-hidden="true"
              />
              <span>{item.label}</span>
            </span>
          ))}
        </div>
      )}

      {layout.nodes.length === 0 ? (
        <EmptyState title={emptyTitle} description={emptyDescription} />
      ) : listMode ? (
        <div className="dc-table-scroll">
          <table className="dc-data-table">
            <thead>
              <tr>
                <th>Node</th>
                <th>Kind</th>
                <th>Status</th>
                <th>Connections</th>
              </tr>
            </thead>
            <tbody>
              {layout.nodes.map(({ node }) => {
                const relEdges = layout.edges.filter((pe) => pe.edge.from === node.id || pe.edge.to === node.id)
                return (
                  <tr
                    key={node.id}
                    className={selectedNodeId === node.id ? 'dc-row-selected' : 'dc-row-clickable'}
                    onClick={() => onSelectNode?.(node)}
                  >
                    <td><strong>{node.label}</strong>{node.subtitle ? <div className="dc-muted">{node.subtitle}</div> : null}</td>
                    <td>{node.kind}</td>
                    <td><StatusBadge status={node.status} label={node.statusLabel ?? node.status} /></td>
                    <td>
                      {relEdges.length === 0
                        ? '—'
                        : relEdges.map((pe) => `${pe.edge.from} → ${pe.edge.to}${pe.edge.label ? ` (${pe.edge.label})` : ''}`).join(', ')}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="dc-graph-viewport">
          <svg
            className="dc-graph-svg"
            width={zoom === 1 ? '100%' : Math.round(layout.width * zoom)}
            height={zoom === 1 ? undefined : Math.round(layout.height * zoom)}
            style={zoom === 1 ? { width: '100%', height: 'auto', maxHeight } : undefined}
            viewBox={`0 0 ${layout.width} ${layout.height}`}
            preserveAspectRatio="xMidYMid meet"
            role="group"
            aria-label={title ?? 'Graph canvas'}
          >
            <defs>
              <marker id="dc-arrow-default" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                <path d="M 0 1 L 10 5 L 0 9 z" fill="currentColor" />
              </marker>
            </defs>

            {layout.groups.map(({ group, x, y, width, height }) => {
              const gStroke = edgeStrokeColor(group.status ?? 'info')
              return (
                <g
                  key={group.id}
                  className="dc-graph-group"
                  data-group-id={group.id}
                  transform={`translate(${x}, ${y})`}
                >
                  <rect
                    width={width}
                    height={height}
                    rx={12}
                    className="dc-graph-group-box"
                    stroke={gStroke}
                    strokeWidth={1.4}
                    strokeDasharray="7 4"
                  />
                  <line
                    x1={10}
                    y1={28}
                    x2={width - 10}
                    y2={28}
                    stroke={gStroke}
                    strokeOpacity={0.28}
                    strokeWidth={1}
                  />
                  <circle cx={15} cy={15} r={4} fill={gStroke} />
                  <text x={25} y={19} className="dc-graph-group-title">
                    {group.label}
                  </text>
                  {group.badge && (
                    <text x={width - 12} y={19} textAnchor="end" className="dc-graph-group-badge">
                      {group.badge}
                    </text>
                  )}
                </g>
              )
            })}

            {layout.edges.map(({ edge, from, to, curveOffset }) => {
              const x1 = from.x + from.width / 2
              const y1 = from.y + from.height / 2
              const x2 = to.x + to.width / 2
              const y2 = to.y + to.height / 2
              const isSelf = edge.from === edge.to
              const leftToRight = !isSelf && from.x + from.width < to.x
              const sx1 = leftToRight ? from.x + from.width : x1
              const sx2 = leftToRight ? to.x : x2
              const mx = (sx1 + sx2) / 2
              const my = (y1 + y2) / 2
              const dx = sx2 - sx1
              const dy = y2 - y1
              const len = Math.hypot(dx, dy) || 1
              const nx = -dy / len
              const ny = dx / len
              const effectiveCurve =
                curveOffset !== 0
                  ? curveOffset
                  : edge.kind === 'control' && Math.abs(dy) > 10
                    ? 24
                    : 0
              const cx = mx + nx * effectiveCurve
              const cy = my + ny * effectiveCurve
              const path = isSelf
                ? `M ${from.x + from.width - 10} ${from.y + 8} C ${from.x + from.width + 44} ${from.y - 30}, ${from.x + from.width + 44} ${from.y + from.height + 30}, ${from.x + from.width - 10} ${from.y + from.height - 8}`
                : `M ${sx1} ${y1} Q ${cx} ${cy} ${sx2} ${y2}`
              const stroke = edgeStrokeColor(edge.status)
              const isDashed = edge.kind === 'dashed' || edge.kind === 'control' || edge.quality === 'stale' || edge.quality === 'missing'
              const animateFlow = motion === 'standard' && typeof edge.flow === 'number' && edge.flow > 0 && edge.quality !== 'stale' && edge.quality !== 'missing'
              const isSelected = selectedEdgeId === edge.id
              // Place labels strictly inside the open inter-column gap, staggered cleanly so crossing upward/downward diagonals never collide.
              const tPos = edge.kind === 'control' ? 0.26 : dy > 10 ? 0.72 : dy < -10 ? 0.34 : 0.5
              const omt = 1 - tPos
              const lx = isSelf ? from.x + from.width + 36 : omt * omt * sx1 + 2 * omt * tPos * cx + tPos * tPos * sx2
              const ly = isSelf
                ? from.y + from.height / 2
                : omt * omt * y1 + 2 * omt * tPos * cy + tPos * tPos * y2 + (edge.kind === 'control' ? 14 : -10)

              return (
                <g
                  key={edge.id}
                  className={['dc-graph-edge', isSelected ? 'dc-graph-edge-selected' : ''].filter(Boolean).join(' ')}
                  style={{ color: stroke }}
                  onClick={() => onSelectEdge?.(edge)}
                >
                  <path
                    d={path}
                    fill="none"
                    stroke={stroke}
                    strokeWidth={isSelected ? 3 : Math.min(4, Math.max(1.5, edge.weight ?? 1.8))}
                    strokeDasharray={isDashed ? '6 4' : animateFlow ? '8 5' : undefined}
                    className={animateFlow ? 'dc-graph-edge-flowing' : undefined}
                    markerEnd={edge.directed !== false ? 'url(#dc-arrow-default)' : undefined}
                  />
                  {edge.label && (
                    <text
                      x={lx}
                      y={ly}
                      textAnchor="middle"
                      className="dc-graph-edge-label"
                      style={{ paintOrder: 'stroke', stroke: 'var(--dc-canvas, #0d1117)', strokeWidth: 5, strokeLinejoin: 'round' }}
                    >
                      {edge.label}
                    </text>
                  )}
                </g>
              )
            })}

            {layout.nodes.map(({ node, x, y, width, height }, idx) => {
              const selected = selectedNodeId === node.id
              const accent = edgeStrokeColor(node.status)
              return (
                <g
                  key={node.id}
                  className={['dc-graph-node', selected ? 'dc-graph-node-selected' : ''].filter(Boolean).join(' ')}
                  transform={`translate(${x}, ${y})`}
                  tabIndex={0}
                  role="button"
                  aria-pressed={selected}
                  aria-label={`${node.label} (${node.kind}, ${node.statusLabel ?? node.status})`}
                  onClick={() => onSelectNode?.(node)}
                  onKeyDown={(e) => handleNodeKey(e, idx)}
                >
                  <rect
                    width={width}
                    height={height}
                    rx={8}
                    className="dc-graph-node-box"
                    stroke={selected ? 'var(--dc-accent, #8c9eff)' : accent}
                    strokeWidth={selected ? 2.2 : 1.3}
                  />
                  <circle cx={14} cy={18} r={4.5} fill={accent} />
                  <text x={26} y={22} className="dc-graph-node-title">
                    {node.label.length > 23 ? `${node.label.slice(0, 22)}…` : node.label}
                  </text>
                  <text x={14} y={40} className="dc-graph-node-sub">
                    {(() => {
                      const sub = node.subtitle ?? node.kind
                      return sub.length > 25 ? `${sub.slice(0, 24)}…` : sub
                    })()}
                  </text>
                  {node.badge && (
                    <text x={width - 10} y={54} textAnchor="end" className="dc-graph-node-badge">
                      {node.badge}
                    </text>
                  )}
                </g>
              )
            })}
          </svg>
        </div>
      )}
    </section>
  )
}
