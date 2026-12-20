import type { ReactNode } from 'react'
import { StatusBadge, type SemanticStatus } from './overlays.js'

export interface HudFrameProps {
  title: string
  subtitle?: string
  status?: SemanticStatus
  statusLabel?: string
  actions?: ReactNode
  accent?: 'primary' | 'success' | 'warning' | 'critical'
  children: ReactNode
  className?: string
}

/**
 * Original geometric HUD container with chamfered corner reticles.
 * Strictly CSS-driven, respects light/dark/OLED contrast and reduced-motion.
 */
export function HudFrame({
  title,
  subtitle,
  status,
  statusLabel,
  actions,
  accent = 'primary',
  children,
  className,
}: HudFrameProps) {
  return (
    <section
      className={['dc-hud-frame', `dc-hud-accent-${accent}`, className ?? ''].filter(Boolean).join(' ')}
      aria-label={title}
    >
      <span className="dc-hud-corner dc-hud-tl" aria-hidden="true" />
      <span className="dc-hud-corner dc-hud-tr" aria-hidden="true" />
      <span className="dc-hud-corner dc-hud-bl" aria-hidden="true" />
      <span className="dc-hud-corner dc-hud-br" aria-hidden="true" />
      <header className="dc-hud-frame-header">
        <div className="dc-hud-frame-title">
          <h3>{title}</h3>
          {subtitle && <span className="dc-hud-subtitle">{subtitle}</span>}
        </div>
        <div className="dc-hud-frame-right">
          {status && statusLabel && <StatusBadge status={status} label={statusLabel} />}
          {actions}
        </div>
      </header>
      <div className="dc-hud-frame-body">{children}</div>
    </section>
  )
}

export interface SegmentedGaugeProps {
  label: string
  /** 0..1 ratio; `null` or `undefined` renders an explicit unobserved/empty bar with zero fake fill. */
  ratio: number | null | undefined
  valueText?: string
  segments?: number
  status?: SemanticStatus
  missingLabel?: string
}

export function SegmentedGauge({
  label,
  ratio,
  valueText,
  segments = 12,
  status = 'healthy',
  missingLabel = '—',
}: SegmentedGaugeProps) {
  const isMissing = ratio === null || ratio === undefined || Number.isNaN(ratio)
  const clamped = isMissing ? 0 : Math.max(0, Math.min(1, ratio))
  const lit = isMissing ? 0 : Math.round(clamped * segments)

  return (
    <div
      className={['dc-hud-gauge', isMissing ? 'dc-hud-gauge-missing' : `dc-hud-gauge-${status}`].join(' ')}
      role="meter"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={isMissing ? undefined : Math.round(clamped * 100)}
      aria-valuetext={isMissing ? missingLabel : valueText ?? `${Math.round(clamped * 100)}%`}
    >
      <div className="dc-hud-gauge-head">
        <span className="dc-hud-gauge-label">{label}</span>
        <span className="dc-hud-gauge-val">{isMissing ? missingLabel : valueText ?? `${Math.round(clamped * 100)}%`}</span>
      </div>
      <div className="dc-hud-gauge-track" aria-hidden="true">
        {Array.from({ length: segments }).map((_, i) => (
          <span key={i} className={['dc-hud-seg', i < lit ? 'dc-hud-seg-lit' : ''].filter(Boolean).join(' ')} />
        ))}
      </div>
    </div>
  )
}

export interface TelemetryReadoutProps {
  label: string
  value: string | number | null | undefined
  unit?: string
  meta?: string
  status?: SemanticStatus
  missingLabel?: string
}

export function TelemetryReadout({
  label,
  value,
  unit,
  meta,
  status,
  missingLabel = '—',
}: TelemetryReadoutProps) {
  const isMissing = value === null || value === undefined || (typeof value === 'number' && Number.isNaN(value))
  return (
    <div className={['dc-hud-readout', status ? `dc-hud-readout-${status}` : ''].filter(Boolean).join(' ')}>
      <span className="dc-hud-readout-label">{label}</span>
      <div className="dc-hud-readout-val-row">
        <strong className="dc-hud-readout-val">{isMissing ? missingLabel : String(value)}</strong>
        {!isMissing && unit && <span className="dc-hud-readout-unit">{unit}</span>}
      </div>
      {meta && <span className="dc-hud-readout-meta">{meta}</span>}
    </div>
  )
}

export function HudReticle({ label, value }: { label: string; value?: string }) {
  return (
    <div className="dc-hud-reticle">
      <span className="dc-hud-reticle-mark" aria-hidden="true">┌</span>
      <span className="dc-hud-reticle-label">{label}</span>
      {value && <strong className="dc-hud-reticle-val">{value}</strong>}
      <span className="dc-hud-reticle-mark" aria-hidden="true">┘</span>
    </div>
  )
}

export function TechGridBackdrop({ children, subtle = true }: { children: ReactNode; subtle?: boolean }) {
  return (
    <div className={['dc-hud-grid-bg', subtle ? 'dc-hud-grid-subtle' : ''].filter(Boolean).join(' ')}>
      {children}
    </div>
  )
}

export interface SignalPulseProps {
  label: string
  /** Strictly > 0 activates data-driven pulse (when motion !== 'off'). Zero/null/undefined stays static. */
  rate: number | null | undefined
  valueText?: string
  direction?: 'up' | 'down' | 'bidi'
  motion?: 'off' | 'standard'
  inactiveLabel?: string
}

export function SignalPulse({
  label,
  rate,
  valueText,
  direction = 'bidi',
  motion = 'standard',
  inactiveLabel = 'Idle',
}: SignalPulseProps) {
  const active = typeof rate === 'number' && Number.isFinite(rate) && rate > 0
  const arrow = direction === 'up' ? '↑' : direction === 'down' ? '↓' : '⇅'
  return (
    <div
      className={[
        'dc-signal-pulse',
        active && motion !== 'off' ? 'dc-signal-pulse-active' : '',
      ].filter(Boolean).join(' ')}
      data-signal-active={active ? 'true' : 'false'}
    >
      <span className="dc-signal-dot" aria-hidden="true" />
      <span className="dc-muted">{label}</span>
      <strong>{active ? `${arrow} ${valueText ?? rate}` : inactiveLabel}</strong>
    </div>
  )
}
