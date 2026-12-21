import { GitBranch, List, Maximize2, Minus, Plus, CheckCircle2, XCircle, Slash, HelpCircle, AlertTriangle, CircleDot } from 'lucide-react'
import { useMemo, useState, type KeyboardEvent, type ReactNode } from 'react'
import { EmptyState, StatusBadge, type SemanticStatus } from './overlays.js'

export type DecisionStepStatus =
  | 'evaluated'
  | 'matched'
  | 'not_matched'
  | 'skipped'
  | 'disabled'
  | 'not_evaluated'
  | 'unknown'
  | 'partial'

export interface DecisionFlowStep {
  id: string
  order: number
  stage: string
  kind: string
  label: string
  subtitle?: string
  status: DecisionStepStatus
  statusLabel?: string
  matchedSummary?: string
  outcome?: string
  reasonCode?: string
  coverage?: 'full' | 'partial' | 'unknown'
  metadata?: Readonly<Record<string, string | number | boolean | null | undefined>>
}

export interface DecisionFlowEdge {
  id: string
  from: string
  to: string
  branch?: 'next' | 'match' | 'fallback' | 'skip'
  label?: string
  active: boolean
}

export interface DecisionFlowTerminal {
  outcome: string | null
  label: string
  completeness: 'complete' | 'partial' | 'unknown'
  reasonCode?: string
  detail?: string
}

export interface DecisionFlowProps {
  title?: string
  subtitle?: string
  /** 'schema' shows static structure; 'trace' highlights the live active path. */
  mode: 'schema' | 'trace'
  modeLabel?: string
  steps: readonly DecisionFlowStep[]
  edges?: readonly DecisionFlowEdge[]
  terminal?: DecisionFlowTerminal | null
  selectedStepId?: string | null
  onSelectStep?: (step: DecisionFlowStep | null) => void
  statusLabels?: Partial<Record<DecisionStepStatus, string>>
  listToggleLabel?: string
  diagramToggleLabel?: string
  inspectorTitle?: string
  emptyTitle?: string
  emptyDescription?: string
  motion?: 'off' | 'standard'
  headerActions?: ReactNode
}

export interface PositionedDecisionStep {
  step: DecisionFlowStep
  x: number
  y: number
  width: number
  height: number
  row: number
  col: number
}

export interface DecisionFlowLayout {
  steps: PositionedDecisionStep[]
  terminalBox: { x: number; y: number; width: number; height: number } | null
  width: number
  height: number
}

const DEFAULT_STATUS_LABELS: Record<DecisionStepStatus, string> = {
  evaluated: 'Evaluated',
  matched: 'Matched',
  not_matched: 'Not matched',
  skipped: 'Skipped',
  disabled: 'Disabled',
  not_evaluated: 'Not evaluated',
  unknown: 'Unknown',
  partial: 'Partial',
}

export function statusToSemantic(status: DecisionStepStatus): SemanticStatus {
  switch (status) {
    case 'matched':
      return 'healthy'
    case 'evaluated':
      return 'info'
    case 'partial':
      return 'partial'
    case 'unknown':
      return 'warning'
    case 'disabled':
      return 'unsupported'
    case 'skipped':
    case 'not_evaluated':
    case 'not_matched':
    default:
      return 'unknown'
  }
}

export function isStepActiveInTrace(status: DecisionStepStatus): boolean {
  return status === 'matched' || status === 'evaluated' || status === 'partial'
}

/**
 * Deterministic multi-row serpentine layout for ordered decision pipelines.
 * Keeps steps readable in a single horizontal sweep (or clean wrapped rows)
 * without node/label collisions.
 */
export function computeDecisionFlowLayout(
  steps: readonly DecisionFlowStep[],
  hasTerminal: boolean,
  maxPerRow = 4,
): DecisionFlowLayout {
  const ordered = [...steps].sort((a, b) => a.order - b.order || a.id.localeCompare(b.id))
  const nodeW = 196
  const nodeH = 74
  const gapX = 52
  const gapY = 58
  const pad = 24
  const cols = Math.max(1, Math.min(maxPerRow, ordered.length + (hasTerminal ? 1 : 0)))

  const positioned: PositionedDecisionStep[] = []
  let maxX = pad
  let maxY = pad

  ordered.forEach((step, idx) => {
    const row = Math.floor(idx / cols)
    const rawCol = idx % cols
    const col = row % 2 === 0 ? rawCol : cols - 1 - rawCol
    const x = pad + col * (nodeW + gapX)
    const y = pad + row * (nodeH + gapY)
    positioned.push({ step, x, y, width: nodeW, height: nodeH, row, col })
    maxX = Math.max(maxX, x + nodeW)
    maxY = Math.max(maxY, y + nodeH)
  })

  let terminalBox: DecisionFlowLayout['terminalBox'] = null
  if (hasTerminal) {
    const idx = ordered.length
    const row = Math.floor(idx / cols)
    const rawCol = idx % cols
    const col = row % 2 === 0 ? rawCol : cols - 1 - rawCol
    const x = pad + col * (nodeW + gapX)
    const y = pad + row * (nodeH + gapY)
    terminalBox = { x, y, width: nodeW, height: nodeH }
    maxX = Math.max(maxX, x + nodeW)
    maxY = Math.max(maxY, y + nodeH)
  }

  return {
    steps: positioned,
    terminalBox,
    width: Math.max(360, maxX + pad),
    height: Math.max(132, maxY + pad),
  }
}

function StatusGlyph({ status }: { status: DecisionStepStatus }) {
  switch (status) {
    case 'matched':
      return <CheckCircle2 size={13} aria-hidden="true" />
    case 'partial':
      return <AlertTriangle size={13} aria-hidden="true" />
    case 'disabled':
      return <Slash size={13} aria-hidden="true" />
    case 'unknown':
      return <HelpCircle size={13} aria-hidden="true" />
    case 'not_matched':
      return <XCircle size={13} aria-hidden="true" />
    default:
      return <CircleDot size={13} aria-hidden="true" />
  }
}

export function DecisionFlow({
  title,
  subtitle,
  mode,
  modeLabel,
  steps,
  edges,
  terminal,
  selectedStepId: controlledSelectedId,
  onSelectStep,
  statusLabels,
  listToggleLabel = 'Step list',
  diagramToggleLabel = 'Flow diagram',
  inspectorTitle = 'Step details',
  emptyTitle = 'No decision steps',
  emptyDescription,
  motion = 'standard',
  headerActions,
}: DecisionFlowProps) {
  const [internalSelectedId, setInternalSelectedId] = useState<string | null>(null)
  const [showList, setShowList] = useState(false)
  const [zoom, setZoom] = useState(1)

  const selectedId = controlledSelectedId !== undefined ? controlledSelectedId : internalSelectedId
  const labels = useMemo(() => ({ ...DEFAULT_STATUS_LABELS, ...statusLabels }), [statusLabels])

  const layout = useMemo(
    () => computeDecisionFlowLayout(steps, Boolean(terminal)),
    [steps, terminal],
  )

  const posById = useMemo(() => {
    const m = new Map<string, PositionedDecisionStep>()
    for (const p of layout.steps) m.set(p.step.id, p)
    return m
  }, [layout.steps])

  const effectiveEdges = useMemo<DecisionFlowEdge[]>(() => {
    if (edges && edges.length > 0) return [...edges]
    const auto: DecisionFlowEdge[] = []
    for (let i = 0; i < layout.steps.length - 1; i += 1) {
      const a = layout.steps[i]!.step
      const b = layout.steps[i + 1]!.step
      auto.push({
        id: `auto-${a.id}-${b.id}`,
        from: a.id,
        to: b.id,
        branch: 'next',
        active: mode === 'trace' && isStepActiveInTrace(a.status) && isStepActiveInTrace(b.status),
      })
    }
    if (terminal && layout.steps.length > 0) {
      const matched = layout.steps.find((p) => p.step.status === 'matched' || p.step.status === 'partial')
      const last = matched ?? layout.steps[layout.steps.length - 1]!
      auto.push({
        id: `auto-${last.step.id}-terminal`,
        from: last.step.id,
        to: '__terminal__',
        branch: matched ? 'match' : 'fallback',
        active: mode === 'trace' && Boolean(matched || last.step.status === 'evaluated'),
      })
    }
    return auto
  }, [edges, layout.steps, terminal, mode])

  const selectedStep = useMemo(
    () => layout.steps.find((p) => p.step.id === selectedId)?.step ?? null,
    [layout.steps, selectedId],
  )

  const handleSelect = (step: DecisionFlowStep | null) => {
    if (controlledSelectedId === undefined) setInternalSelectedId(step?.id ?? null)
    onSelectStep?.(step)
  }

  const handleKeyNav = (e: KeyboardEvent<Element>, idx: number) => {
    if (layout.steps.length === 0) return
    let nextIdx = idx
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') nextIdx = (idx + 1) % layout.steps.length
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') nextIdx = (idx - 1 + layout.steps.length) % layout.steps.length
    else if (e.key === 'Home') nextIdx = 0
    else if (e.key === 'End') nextIdx = layout.steps.length - 1
    else if (e.key === 'Escape') {
      handleSelect(null)
      return
    } else {
      return
    }
    e.preventDefault()
    handleSelect(layout.steps[nextIdx]!.step)
  }

  const terminalSemantic: SemanticStatus = !terminal
    ? 'unknown'
    : terminal.completeness === 'complete'
      ? 'healthy'
      : terminal.completeness === 'partial'
        ? 'partial'
        : 'warning'

  return (
    <section
      className={['dc-decision-flow', `dc-df-mode-${mode}`, motion === 'off' ? 'dc-df-no-motion' : ''].filter(Boolean).join(' ')}
      data-flow-mode={mode}
      aria-label={title ?? 'Decision flow'}
    >
      <header className="dc-df-header">
        <div className="dc-df-title-group">
          {title && <h3>{title}</h3>}
          <StatusBadge
            status={mode === 'trace' ? 'info' : 'unknown'}
            label={modeLabel ?? (mode === 'trace' ? 'Trace active' : 'Structure schema')}
          />
          {terminal && (
            <StatusBadge
              status={terminalSemantic}
              label={terminal.outcome ? `${terminal.label}: ${terminal.outcome}` : terminal.label}
            />
          )}
          {subtitle && <span className="dc-muted">{subtitle}</span>}
        </div>
        <div className="dc-df-controls">
          {headerActions}
          {!showList && (
            <div className="dc-df-zoom" role="group" aria-label="Zoom">
              <button type="button" className="dc-icon-button" aria-label="Zoom out" onClick={() => setZoom((z) => Math.max(0.65, Number((z - 0.15).toFixed(2))))}>
                <Minus size={13} aria-hidden="true" />
              </button>
              <button type="button" className="dc-icon-button" aria-label="Reset zoom" onClick={() => setZoom(1)}>
                <Maximize2 size={13} aria-hidden="true" />
              </button>
              <button type="button" className="dc-icon-button" aria-label="Zoom in" onClick={() => setZoom((z) => Math.min(1.5, Number((z + 0.15).toFixed(2))))}>
                <Plus size={13} aria-hidden="true" />
              </button>
            </div>
          )}
          <button
            type="button"
            className="dc-button"
            aria-pressed={showList}
            onClick={() => setShowList((v) => !v)}
          >
            {showList ? <GitBranch size={13} aria-hidden="true" /> : <List size={13} aria-hidden="true" />}
            <span>{showList ? diagramToggleLabel : listToggleLabel}</span>
          </button>
        </div>
      </header>

      {layout.steps.length === 0 ? (
        <EmptyState title={emptyTitle} description={emptyDescription} />
      ) : showList ? (
        <ol className="dc-df-list" role="list">
          {layout.steps.map(({ step }, idx) => {
            const active = mode === 'trace' && isStepActiveInTrace(step.status)
            const selected = step.id === selectedId
            return (
              <li key={step.id} className="dc-df-list-item">
                <button
                  type="button"
                  className={[
                    'dc-df-list-btn',
                    `dc-df-status-${step.status}`,
                    active ? 'dc-df-active' : '',
                    selected ? 'dc-df-selected' : '',
                  ].filter(Boolean).join(' ')}
                  aria-pressed={selected}
                  data-step-id={step.id}
                  data-step-status={step.status}
                  onClick={() => handleSelect(selected ? null : step)}
                  onKeyDown={(e) => handleKeyNav(e, idx)}
                >
                  <span className="dc-df-order">#{step.order}</span>
                  <span className="dc-df-list-main">
                    <strong>{step.label}</strong>
                    {step.subtitle && <span className="dc-muted">{step.subtitle}</span>}
                  </span>
                  <span className="dc-df-status-chip">
                    <StatusGlyph status={step.status} />
                    <span>{step.statusLabel ?? labels[step.status]}</span>
                  </span>
                </button>
              </li>
            )
          })}
          {terminal && (
            <li className="dc-df-list-item dc-df-list-terminal">
              <div className={`dc-df-terminal-row dc-df-term-${terminal.completeness}`}>
                <strong>{terminal.label}</strong>
                <span>{terminal.outcome ?? '—'}</span>
                {terminal.detail && <span className="dc-muted">{terminal.detail}</span>}
              </div>
            </li>
          )}
        </ol>
      ) : (
        <div className="dc-df-canvas-wrap">
          <svg
            className="dc-df-svg"
            viewBox={`0 0 ${layout.width} ${layout.height}`}
            style={{ width: `${Math.round(layout.width * zoom)}px`, maxWidth: '100%', height: 'auto' }}
            role="group"
            aria-label={title ?? 'Decision flow diagram'}
          >
            <defs>
              <marker id="dc-df-arrow-idle" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                <path d="M 0 1.5 L 8.5 5 L 0 8.5 z" fill="var(--dc-border-strong, #556)" />
              </marker>
              <marker id="dc-df-arrow-active" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto-start-reverse">
                <path d="M 0 1.5 L 8.5 5 L 0 8.5 z" fill="var(--dc-accent, #8c9eff)" />
              </marker>
            </defs>

            {effectiveEdges.map((edge) => {
              const fromPos = posById.get(edge.from)
              const toBox = edge.to === '__terminal__'
                ? layout.terminalBox
                : posById.get(edge.to)
              if (!fromPos || !toBox) return null

              const sameRow = Math.abs(fromPos.y - toBox.y) < 10
              const leftToRight = toBox.x >= fromPos.x
              let d = ''
              let lx = 0
              let ly = 0
              if (sameRow) {
                const x1 = leftToRight ? fromPos.x + fromPos.width : fromPos.x
                const x2 = leftToRight ? toBox.x : toBox.x + toBox.width
                const y = fromPos.y + fromPos.height / 2
                const midX = (x1 + x2) / 2
                d = `M ${x1} ${y} C ${midX} ${y}, ${midX} ${y}, ${x2} ${y}`
                lx = midX
                ly = y - 8
              } else {
                const x1 = fromPos.x + fromPos.width / 2
                const y1 = fromPos.y + fromPos.height
                const x2 = toBox.x + toBox.width / 2
                const y2 = toBox.y
                const midY = (y1 + y2) / 2
                d = `M ${x1} ${y1} C ${x1} ${midY}, ${x2} ${midY}, ${x2} ${y2}`
                lx = (x1 + x2) / 2
                ly = midY - 4
              }
              const isEdgeActive = mode === 'trace' && edge.active
              return (
                <g
                  key={edge.id}
                  className={['dc-df-edge', isEdgeActive ? 'dc-df-edge-active' : 'dc-df-edge-idle'].join(' ')}
                  data-edge-id={edge.id}
                  data-edge-active={isEdgeActive ? 'true' : 'false'}
                >
                  <path
                    d={d}
                    fill="none"
                    strokeWidth={isEdgeActive ? 2.5 : 1.5}
                    strokeDasharray={edge.branch === 'skip' ? '5 4' : undefined}
                    markerEnd={isEdgeActive ? 'url(#dc-df-arrow-active)' : 'url(#dc-df-arrow-idle)'}
                  />
                  {edge.label && (
                    <text x={lx} y={ly} textAnchor="middle" className="dc-df-edge-label">
                      {edge.label}
                    </text>
                  )}
                </g>
              )
            })}

            {layout.steps.map(({ step, x, y, width, height }, idx) => {
              const active = mode === 'trace' && isStepActiveInTrace(step.status)
              const selected = step.id === selectedId
              const statusTxt = step.statusLabel ?? labels[step.status]
              return (
                <g
                  key={step.id}
                  transform={`translate(${x}, ${y})`}
                  className={[
                    'dc-df-node',
                    `dc-df-status-${step.status}`,
                    active ? 'dc-df-node-active' : 'dc-df-node-dim',
                    selected ? 'dc-df-node-selected' : '',
                  ].filter(Boolean).join(' ')}
                  role="button"
                  tabIndex={0}
                  aria-label={`#${step.order} ${step.label} (${statusTxt})`}
                  aria-pressed={selected}
                  data-step-id={step.id}
                  data-step-status={step.status}
                  data-step-active={active ? 'true' : 'false'}
                  onClick={() => handleSelect(selected ? null : step)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault()
                      handleSelect(selected ? null : step)
                    } else {
                      handleKeyNav(e, idx)
                    }
                  }}
                >
                  <rect width={width} height={height} rx={7} ry={7} className="dc-df-node-rect" />
                  <text x={11} y={19} className="dc-df-node-order">
                    #{step.order} · {step.stage}
                  </text>
                  <text x={11} y={40} className="dc-df-node-label">
                    {step.label.length > 22 ? `${step.label.slice(0, 21)}…` : step.label}
                  </text>
                  <text x={11} y={59} className="dc-df-node-status">
                    {statusTxt}{step.outcome ? ` → ${step.outcome}` : ''}
                  </text>
                </g>
              )
            })}

            {terminal && layout.terminalBox && (
              <g
                transform={`translate(${layout.terminalBox.x}, ${layout.terminalBox.y})`}
                className={['dc-df-terminal', `dc-df-term-${terminal.completeness}`].join(' ')}
                data-terminal-completeness={terminal.completeness}
              >
                <rect
                  width={layout.terminalBox.width}
                  height={layout.terminalBox.height}
                  rx={10}
                  ry={10}
                  className="dc-df-terminal-rect"
                />
                <text x={12} y={22} className="dc-df-node-order">
                  {terminal.label}
                </text>
                <text x={12} y={44} className="dc-df-terminal-outcome">
                  {terminal.outcome ?? '—'}
                </text>
                <text x={12} y={62} className="dc-df-node-status">
                  {terminal.completeness}
                </text>
              </g>
            )}
          </svg>
        </div>
      )}

      {selectedStep && (
        <aside className="dc-df-inspector" aria-label={inspectorTitle} data-testid="dc-df-inspector">
          <div className="dc-df-inspector-head">
            <strong>#{selectedStep.order} {selectedStep.label}</strong>
            <StatusBadge
              status={statusToSemantic(selectedStep.status)}
              label={selectedStep.statusLabel ?? labels[selectedStep.status]}
            />
          </div>
          <dl className="dc-df-inspector-grid">
            <div><dt>Stage</dt><dd>{selectedStep.stage}</dd></div>
            <div><dt>Kind</dt><dd><code>{selectedStep.kind}</code></dd></div>
            {selectedStep.outcome && <div><dt>Outcome</dt><dd><code>{selectedStep.outcome}</code></dd></div>}
            {selectedStep.coverage && <div><dt>Coverage</dt><dd>{selectedStep.coverage}</dd></div>}
            {selectedStep.reasonCode && <div><dt>Reason</dt><dd><code>{selectedStep.reasonCode}</code></dd></div>}
            {selectedStep.matchedSummary && (
              <div className="dc-df-span-full"><dt>Match</dt><dd><code>{selectedStep.matchedSummary}</code></dd></div>
            )}
            {selectedStep.metadata && Object.entries(selectedStep.metadata).map(([k, v]) => (
              <div key={k}><dt>{k}</dt><dd>{String(v ?? '—')}</dd></div>
            ))}
          </dl>
        </aside>
      )}
    </section>
  )
}
