import { useId, type ReactNode } from 'react'
import { ChevronRight, RefreshCw } from 'lucide-react'
import type { SemanticStatus } from './overlays.js'

export interface CockpitTag {
  label: string
  tone?: SemanticStatus | 'neutral'
}

export interface CockpitMetaItem {
  label: string
  value: string
}

export interface HeroStatusCardProps {
  title: string
  icon?: ReactNode
  statusLabel: string
  statusTone?: SemanticStatus
  badgeText?: string
  primaryValue: string
  tags?: readonly CockpitTag[]
  metaItems?: readonly CockpitMetaItem[]
  headerActions?: ReactNode
  primaryAction?: ReactNode
  testId?: string
}

export function HeroStatusCard({
  title,
  icon,
  statusLabel,
  statusTone = 'unknown',
  badgeText,
  primaryValue,
  tags = [],
  metaItems = [],
  headerActions,
  primaryAction,
  testId,
}: HeroStatusCardProps) {
  return (
    <section className="dc-ck-card dc-ck-hero" data-tone={statusTone} data-testid={testId}>
      <div className="dc-ck-hero-main">
        <div className="dc-ck-hero-head">
          <span className="dc-ck-card-title">
            {icon}
            <span>{title}</span>
          </span>
          <span className="dc-ck-status-pill" data-tone={statusTone}>
            <span className="dc-ck-dot" aria-hidden="true" />
            {statusLabel}
          </span>
          {headerActions && <div className="dc-ck-hero-head-actions">{headerActions}</div>}
        </div>

        <div className="dc-ck-hero-identity">
          {badgeText && <div className="dc-ck-region-badge">{badgeText}</div>}
          <div className="dc-ck-hero-id-col">
            <div className="dc-ck-hero-primary">{primaryValue}</div>
            {tags.length > 0 && (
              <div className="dc-ck-tag-row">
                {tags.map((tag, i) => (
                  <span key={`${tag.label}-${i}`} className="dc-ck-chip" data-tone={tag.tone ?? 'neutral'}>
                    {tag.label}
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>

        {metaItems.length > 0 && (
          <div className="dc-ck-hero-meta">
            {metaItems.map((m, i) => (
              <div key={`${m.label}-${i}`} className="dc-ck-meta-item">
                <span className="dc-ck-meta-label">{m.label}</span>
                <span className="dc-ck-meta-value">{m.value}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      {primaryAction && <div className="dc-ck-hero-action">{primaryAction}</div>}
    </section>
  )
}

export interface SparklineStatCardProps {
  label: string
  icon?: ReactNode
  peakLabel?: string
  value: string
  unit?: string
  subtext?: string
  points: readonly number[]
  color?: string
  testId?: string
}

function buildSmoothSparklinePaths(values: readonly number[], width: number, height: number): {
  line: string
  area: string
} {
  const safe = values.length >= 2 ? values : [0, 0]
  const maxVal = Math.max(...safe, 1)
  const padTop = 6
  const padBottom = 2
  const usableH = Math.max(height - padTop - padBottom, 4)
  const stepX = width / Math.max(safe.length - 1, 1)

  const coords = safe.map((v, idx) => {
    const x = idx * stepX
    const ratio = Math.max(0, Math.min(1, v / maxVal))
    const y = padTop + (1 - ratio) * usableH
    return [x, y] as const
  })

  let d = `M ${coords[0][0].toFixed(1)} ${coords[0][1].toFixed(1)}`
  for (let i = 1; i < coords.length; i += 1) {
    const [x0, y0] = coords[i - 1]
    const [x1, y1] = coords[i]
    const cx = ((x0 + x1) / 2).toFixed(1)
    d += ` C ${cx} ${y0.toFixed(1)}, ${cx} ${y1.toFixed(1)}, ${x1.toFixed(1)} ${y1.toFixed(1)}`
  }
  const area = `${d} L ${width.toFixed(1)} ${height.toFixed(1)} L 0 ${height.toFixed(1)} Z`
  return { line: d, area }
}

export function SparklineStatCard({
  label,
  icon,
  peakLabel,
  value,
  unit,
  subtext,
  points,
  color = 'var(--dc-accent)',
  testId,
}: SparklineStatCardProps) {
  const gradId = useId()
  const { line, area } = buildSmoothSparklinePaths(points, 240, 52)
  return (
    <section className="dc-ck-card dc-ck-spark-card" data-testid={testId}>
      <div className="dc-ck-card-head">
        <span className="dc-ck-card-title">
          {icon}
          <span>{label}</span>
        </span>
        {peakLabel && <span className="dc-ck-subtle-num">{peakLabel}</span>}
      </div>
      <div className="dc-ck-spark-body">
        <div className="dc-ck-big-num">
          <span>{value}</span>
          {unit && <span className="dc-ck-big-unit">{unit}</span>}
        </div>
        {subtext && <div className="dc-ck-subtext">{subtext}</div>}
      </div>
      <svg
        className="dc-ck-spark-svg"
        viewBox="0 0 240 52"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity="0.34" />
            <stop offset="100%" stopColor={color} stopOpacity="0.0" />
          </linearGradient>
        </defs>
        <path d={area} fill={`url(#${gradId})`} />
        <path d={line} fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" />
      </svg>
    </section>
  )
}

export interface SegmentedOption {
  id: string
  label: string
  icon?: ReactNode
}

export interface SegmentedControlBarProps {
  label: string
  icon?: ReactNode
  options: readonly SegmentedOption[]
  value: string
  onChange: (id: string) => void
  disabled?: boolean
  testId?: string
}

export function SegmentedControlBar({
  label,
  icon,
  options,
  value,
  onChange,
  disabled = false,
  testId,
}: SegmentedControlBarProps) {
  return (
    <div className="dc-ck-card dc-ck-seg-bar" role="group" aria-label={label} data-testid={testId}>
      <span className="dc-ck-seg-label">
        {icon}
        <span>{label}</span>
      </span>
      <div className="dc-ck-seg-track">
        {options.map(opt => {
          const active = opt.id === value
          return (
            <button
              key={opt.id}
              type="button"
              className="dc-ck-seg-btn"
              data-active={active}
              aria-pressed={active}
              disabled={disabled}
              onClick={() => onChange(opt.id)}
            >
              {opt.icon}
              <span>{opt.label}</span>
            </button>
          )
        })}
      </div>
    </div>
  )
}

export interface ControlToggleTileProps {
  label: string
  subtext?: string
  icon?: ReactNode
  checked: boolean
  disabled?: boolean
  onChange: (next: boolean) => void
  nested?: boolean
  testId?: string
}

export function ControlToggleTile({
  label,
  subtext,
  icon,
  checked,
  disabled = false,
  onChange,
  nested = false,
  testId,
}: ControlToggleTileProps) {
  return (
    <div
      className={nested ? 'dc-ck-toggle-nested' : 'dc-ck-card dc-ck-toggle-tile'}
      data-checked={checked}
      data-disabled={disabled}
      data-testid={testId}
    >
      <div className="dc-ck-toggle-left">
        {icon && (
          <span className="dc-ck-icon-pill" data-active={checked}>
            {icon}
          </span>
        )}
        <div className="dc-ck-toggle-text">
          <span className="dc-ck-toggle-title">{label}</span>
          {subtext && <span className="dc-ck-toggle-sub">{subtext}</span>}
        </div>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        disabled={disabled}
        className="dc-ck-switch"
        data-checked={checked}
        onClick={() => onChange(!checked)}
      >
        <span className="dc-ck-switch-thumb" />
      </button>
    </div>
  )
}

export interface ServiceProbeItem {
  id: string
  label: string
  badgeText?: string
  latencyMs?: number | null
  status: 'ok' | 'slow' | 'fail' | 'pending'
  statusText?: string
}

export interface ServiceProbeCardProps {
  title: string
  icon?: ReactNode
  items: readonly ServiceProbeItem[]
  onRefresh?: () => void
  onOpenDrawer?: () => void
  refreshing?: boolean
  refreshLabel?: string
  testId?: string
}

export function ServiceProbeCard({
  title,
  icon,
  items,
  onRefresh,
  onOpenDrawer,
  refreshing = false,
  refreshLabel = 'Probe',
  testId,
}: ServiceProbeCardProps) {
  return (
    <section className="dc-ck-card dc-ck-probe-card" data-testid={testId}>
      <div className="dc-ck-card-head">
        <span className="dc-ck-card-title">
          {icon}
          <span>{title}</span>
        </span>
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
          {onRefresh && (
            <button
              type="button"
              className="dc-ck-icon-btn"
              aria-label={refreshLabel}
              title={refreshLabel}
              disabled={refreshing}
              onClick={onRefresh}
            >
              <RefreshCw size={13} className={refreshing ? 'dc-ck-spin' : ''} />
            </button>
          )}
          {onOpenDrawer && (
            <button
              type="button"
              className="dc-ck-icon-btn"
              aria-label={title}
              title={title}
              data-testid="service-probe-open-drawer"
              onClick={onOpenDrawer}
            >
              <ChevronRight size={14} />
            </button>
          )}
        </div>
      </div>
      <div className="dc-ck-probe-list">
        {items.map(item => (
          <div key={item.id} className="dc-ck-probe-row" data-status={item.status}>
            <span className="dc-ck-probe-badge">{item.badgeText ?? item.label.slice(0, 1)}</span>
            <span className="dc-ck-probe-name">{item.label}</span>
            <span className="dc-ck-probe-val" data-status={item.status}>
              <span className="dc-ck-dot" aria-hidden="true" />
              {item.status === 'pending'
                ? item.statusText ?? '…'
                : item.status === 'fail'
                  ? item.statusText ?? 'FAIL'
                  : typeof item.latencyMs === 'number'
                    ? `${item.latencyMs} ms`
                    : item.statusText ?? 'OK'}
            </span>
          </div>
        ))}
      </div>
    </section>
  )
}

export interface ResourceSegment {
  id: string
  label: string
  valueText: string
  value: number
  color: string
}

export interface SplitResourceCardProps {
  title: string
  icon?: ReactNode
  totalLabel: string
  segments: readonly ResourceSegment[]
  footer?: ReactNode
  onHeaderAction?: () => void
  testId?: string
}

export function SplitResourceCard({
  title,
  icon,
  totalLabel,
  segments,
  footer,
  onHeaderAction,
  testId,
}: SplitResourceCardProps) {
  const sum = Math.max(
    segments.reduce((acc, s) => acc + Math.max(0, s.value), 0),
    1,
  )
  return (
    <section className="dc-ck-card dc-ck-resource-card" data-testid={testId}>
      <div className="dc-ck-card-head">
        <span className="dc-ck-card-title">
          {icon}
          <span>{title}</span>
        </span>
        {onHeaderAction && (
          <button type="button" className="dc-ck-icon-btn" onClick={onHeaderAction} aria-label={title}>
            <ChevronRight size={14} />
          </button>
        )}
      </div>
      <div className="dc-ck-big-num dc-ck-big-num-sm">{totalLabel}</div>
      <div className="dc-ck-split-bar" aria-hidden="true">
        {segments.map(seg => (
          <div
            key={seg.id}
            className="dc-ck-split-seg"
            style={{
              width: `${Math.max(3, (Math.max(0, seg.value) / sum) * 100)}%`,
              backgroundColor: seg.color,
            }}
          />
        ))}
      </div>
      <div className="dc-ck-split-legend">
        {segments.map(seg => (
          <span key={seg.id} className="dc-ck-legend-item">
            <span className="dc-ck-dot" style={{ backgroundColor: seg.color }} aria-hidden="true" />
            <span>
              {seg.label} <strong>{seg.valueText}</strong>
            </span>
          </span>
        ))}
      </div>
      {footer && <div className="dc-ck-resource-footer">{footer}</div>}
    </section>
  )
}

export interface StrategyGroupMiniItem {
  id: string
  monogram: string
  name: string
  selected: string
  slotTag?: string
  delayMs?: number | null
  active?: boolean
}

export interface StrategyGroupMiniGridProps {
  title: string
  count?: number
  icon?: ReactNode
  items: readonly StrategyGroupMiniItem[]
  onSelectItem?: (id: string) => void
  onHeaderAction?: () => void
  emptyText?: string
  testId?: string
}

export function StrategyGroupMiniGrid({
  title,
  count,
  icon,
  items,
  onSelectItem,
  onHeaderAction,
  emptyText = '—',
  testId,
}: StrategyGroupMiniGridProps) {
  return (
    <section className="dc-ck-card dc-ck-groups-card" data-testid={testId}>
      <div className="dc-ck-card-head">
        <span className="dc-ck-card-title">
          {icon}
          <span>{title}</span>
          {typeof count === 'number' && <span className="dc-ck-count-badge">{count}</span>}
        </span>
        {onHeaderAction && (
          <button type="button" className="dc-ck-icon-btn" onClick={onHeaderAction} aria-label={title}>
            <ChevronRight size={14} />
          </button>
        )}
      </div>
      {items.length === 0 ? (
        <div className="dc-ck-empty">{emptyText}</div>
      ) : (
        <div className="dc-ck-groups-grid">
          {items.map(item => (
            <button
              key={item.id}
              type="button"
              className="dc-ck-group-pill"
              data-active={Boolean(item.active)}
              onClick={() => onSelectItem?.(item.id)}
            >
              <span className="dc-ck-group-mono">{item.monogram}</span>
              <span className="dc-ck-group-meta">
                <span className="dc-ck-group-top">
                  <span className="dc-ck-group-name">{item.name}</span>
                  {item.slotTag && <span className="dc-ck-slot-tag">{item.slotTag}</span>}
                </span>
                <span className="dc-ck-group-sub">
                  <span className="dc-ck-group-sel">{item.selected}</span>
                  {typeof item.delayMs === 'number' && (
                    <span className="dc-ck-group-delay">{item.delayMs}ms</span>
                  )}
                </span>
              </span>
            </button>
          ))}
        </div>
      )}
    </section>
  )
}
