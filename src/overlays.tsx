import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Clock,
  HelpCircle,
  Info,
  Loader2,
  Lock,
  MinusCircle,
  Slash,
  X,
} from 'lucide-react'
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
} from 'react'

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

function useFocusTrap(active: boolean, containerRef: React.RefObject<HTMLElement | null>, onEscape?: () => void) {
  const previousFocus = useRef<HTMLElement | null>(null)

  useEffect(() => {
    if (!active) return
    previousFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const container = containerRef.current
    const focusables = container ? Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)) : []
    ;(focusables[0] ?? container)?.focus()

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && onEscape) {
        event.preventDefault()
        onEscape()
        return
      }
      if (event.key !== 'Tab' || !container) return
      const current = Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR))
      if (current.length === 0) {
        event.preventDefault()
        container.focus()
        return
      }
      const first = current[0]!
      const last = current[current.length - 1]!
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }

    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      previousFocus.current?.focus()
    }
  }, [active, containerRef, onEscape])
}

export interface ModalProps {
  open: boolean
  title: string
  subtitle?: string
  onClose?: () => void
  closeOnEscape?: boolean
  closeOnBackdrop?: boolean
  closeLabel?: string
  size?: 'sm' | 'md' | 'lg'
  footer?: ReactNode
  children: ReactNode
}

export function Modal({
  open,
  title,
  subtitle,
  onClose,
  closeOnEscape = true,
  closeOnBackdrop = true,
  closeLabel = 'Close dialog',
  size = 'md',
  footer,
  children,
}: ModalProps) {
  const titleId = useId()
  const panelRef = useRef<HTMLDivElement>(null)
  useFocusTrap(open, panelRef, closeOnEscape ? onClose : undefined)

  if (!open) return null
  return (
    <div
      className="dc-modal-backdrop"
      onClick={() => { if (closeOnBackdrop) onClose?.() }}
      data-testid="dc-modal-backdrop"
    >
      <div
        ref={panelRef}
        className={['dc-modal', `dc-modal-${size}`].join(' ')}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="dc-modal-header">
          <div>
            <h2 id={titleId} className="dc-modal-title">{title}</h2>
            {subtitle && <p className="dc-modal-subtitle">{subtitle}</p>}
          </div>
          {onClose && (
            <button type="button" className="dc-icon-button" onClick={onClose} aria-label={closeLabel}>
              <X size={16} />
            </button>
          )}
        </div>
        <div className="dc-modal-body">{children}</div>
        {footer && <div className="dc-modal-footer">{footer}</div>}
      </div>
    </div>
  )
}

export interface DrawerProps {
  open: boolean
  title: string
  side?: 'right' | 'left'
  size?: 'sm' | 'md' | 'lg'
  onClose?: () => void
  closeOnEscape?: boolean
  closeLabel?: string
  footer?: ReactNode
  children: ReactNode
}

export function Drawer({
  open,
  title,
  side = 'right',
  size = 'md',
  onClose,
  closeOnEscape = true,
  closeLabel = 'Close panel',
  footer,
  children,
}: DrawerProps) {
  const titleId = useId()
  const panelRef = useRef<HTMLDivElement>(null)
  useFocusTrap(open, panelRef, closeOnEscape ? onClose : undefined)

  if (!open) return null
  return (
    <div className="dc-drawer-backdrop" onClick={() => onClose?.()}>
      <div
        ref={panelRef}
        className={['dc-drawer', `dc-drawer-${side}`, `dc-drawer-${size}`].join(' ')}
        data-drawer-size={size}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="dc-drawer-header">
          <h2 id={titleId} className="dc-modal-title">{title}</h2>
          {onClose && (
            <button type="button" className="dc-icon-button" onClick={onClose} aria-label={closeLabel}>
              <X size={16} />
            </button>
          )}
        </div>
        <div className="dc-drawer-body">{children}</div>
        {footer && <div className="dc-drawer-footer">{footer}</div>}
      </div>
    </div>
  )
}

export interface TooltipProps {
  content: string
  children: ReactNode
}

export function Tooltip({ content, children }: TooltipProps) {
  const tipId = useId()
  const [visible, setVisible] = useState(false)
  return (
    <span
      className="dc-tooltip-wrap"
      onMouseEnter={() => setVisible(true)}
      onMouseLeave={() => setVisible(false)}
      onFocus={() => setVisible(true)}
      onBlur={() => setVisible(false)}
      aria-describedby={visible ? tipId : undefined}
    >
      {children}
      {visible && (
        <span id={tipId} role="tooltip" className="dc-tooltip-bubble">
          {content}
        </span>
      )}
    </span>
  )
}

export interface PopoverProps {
  trigger: ReactNode
  ariaLabel: string
  children: ReactNode
}

export function Popover({ trigger, ariaLabel, children }: PopoverProps) {
  const [open, setOpen] = useState(false)
  const wrapRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const onClickOutside = (event: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(event.target as Node)) setOpen(false)
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onClickOutside)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onClickOutside)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  return (
    <div ref={wrapRef} className="dc-popover-wrap">
      <button
        type="button"
        className="dc-button"
        aria-expanded={open}
        aria-label={ariaLabel}
        onClick={() => setOpen((v) => !v)}
      >
        {trigger}
      </button>
      {open && (
        <div className="dc-popover-panel" role="dialog" aria-label={ariaLabel}>
          {children}
        </div>
      )}
    </div>
  )
}

export type ToastTone = 'info' | 'success' | 'warning' | 'critical'

export interface ToastItem {
  id: string
  tone: ToastTone
  title: string
  detail?: string
  durationMs?: number
}

interface ToastContextValue {
  push: (toast: Omit<ToastItem, 'id'>) => string
  dismiss: (id: string) => void
}

const ToastContext = createContext<ToastContextValue>({
  push: () => '',
  dismiss: () => undefined,
})

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([])
  const seqRef = useRef(0)

  const dismiss = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id))
  }, [])

  const push = useCallback(
    (toast: Omit<ToastItem, 'id'>) => {
      const id = `dc-toast-${++seqRef.current}`
      const next: ToastItem = { ...toast, id }
      setToasts((prev) => [...prev.slice(-4), next])
      const duration = toast.durationMs ?? (toast.tone === 'critical' ? 8000 : 4500)
      if (duration > 0) {
        window.setTimeout(() => dismiss(id), duration)
      }
      return id
    },
    [dismiss],
  )

  return (
    <ToastContext.Provider value={{ push, dismiss }}>
      {children}
      <div className="dc-toast-region" aria-live="polite" aria-atomic="false">
        {toasts.map((item) => (
          <div
            key={item.id}
            className={['dc-toast', `dc-toast-${item.tone}`].join(' ')}
            role={item.tone === 'critical' ? 'alert' : 'status'}
          >
            <div className="dc-toast-content">
              <strong>{item.title}</strong>
              {item.detail && <p>{item.detail}</p>}
            </div>
            <button
              type="button"
              className="dc-icon-button"
              onClick={() => dismiss(item.id)}
              aria-label="Dismiss notification"
            >
              <X size={14} />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  )
}

export function useToast() {
  return useContext(ToastContext)
}

export interface SkeletonProps {
  variant?: 'text' | 'card' | 'table'
  lines?: number
  label?: string
}

export function Skeleton({ variant = 'text', lines = 3, label = 'Loading' }: SkeletonProps) {
  return (
    <div className={['dc-skeleton', `dc-skeleton-${variant}`].join(' ')} role="status" aria-label={label}>
      {Array.from({ length: Math.max(1, lines) }).map((_, i) => (
        <span key={i} className="dc-skeleton-bar" style={{ width: i === lines - 1 && lines > 1 ? '68%' : '100%' }} />
      ))}
    </div>
  )
}

export interface AsyncActionProps {
  label: string
  busyLabel?: string
  busy?: boolean
  disabled?: boolean
  variant?: 'default' | 'primary' | 'danger'
  onClick: () => void | Promise<void>
  title?: string
}

export function AsyncAction({
  label,
  busyLabel,
  busy = false,
  disabled = false,
  variant = 'default',
  onClick,
  title,
}: AsyncActionProps) {
  const [internalBusy, setInternalBusy] = useState(false)
  const isBusy = busy || internalBusy

  const handleClick = async () => {
    if (isBusy || disabled) return
    setInternalBusy(true)
    try {
      await onClick()
    } finally {
      setInternalBusy(false)
    }
  }

  return (
    <button
      type="button"
      className={['dc-button', variant === 'primary' ? 'dc-primary' : '', variant === 'danger' ? 'dc-danger' : ''].filter(Boolean).join(' ')}
      disabled={disabled || isBusy}
      aria-busy={isBusy}
      title={title}
      onClick={() => { void handleClick() }}
    >
      {isBusy && <Loader2 size={14} className="dc-spin" aria-hidden="true" />}
      <span>{isBusy && busyLabel ? busyLabel : label}</span>
    </button>
  )
}

export type SemanticStatus =
  | 'healthy'
  | 'loading'
  | 'empty'
  | 'partial'
  | 'stale'
  | 'unavailable'
  | 'unsupported'
  | 'permission-denied'
  | 'unknown'
  | 'warning'
  | 'critical'
  | 'info'

export interface StatusBadgeProps {
  status: SemanticStatus
  label: string
  title?: string
}

function statusIcon(status: SemanticStatus) {
  switch (status) {
    case 'healthy': return <CheckCircle2 size={13} aria-hidden="true" />
    case 'loading': return <Loader2 size={13} className="dc-spin" aria-hidden="true" />
    case 'empty': return <MinusCircle size={13} aria-hidden="true" />
    case 'partial':
    case 'warning': return <AlertTriangle size={13} aria-hidden="true" />
    case 'stale': return <Clock size={13} aria-hidden="true" />
    case 'unavailable':
    case 'critical': return <AlertCircle size={13} aria-hidden="true" />
    case 'unsupported': return <Slash size={13} aria-hidden="true" />
    case 'permission-denied': return <Lock size={13} aria-hidden="true" />
    case 'info': return <Info size={13} aria-hidden="true" />
    default: return <HelpCircle size={13} aria-hidden="true" />
  }
}

export function StatusBadge({ status, label, title }: StatusBadgeProps) {
  return (
    <span className={['dc-status-badge', `dc-status-${status}`].join(' ')} data-status={status} title={title}>
      {statusIcon(status)}
      <span>{label}</span>
    </span>
  )
}

export interface StateBlockProps {
  title: string
  description?: string
  action?: ReactNode
  code?: string
}

export function EmptyState({ title, description, action }: StateBlockProps) {
  return (
    <div className="dc-state-block dc-state-empty" role="status">
      <MinusCircle size={20} aria-hidden="true" />
      <h3>{title}</h3>
      {description && <p>{description}</p>}
      {action && <div className="dc-state-actions">{action}</div>}
    </div>
  )
}

export function ErrorState({ title, description, action, code }: StateBlockProps) {
  return (
    <div className="dc-state-block dc-state-error" role="alert">
      <AlertCircle size={20} aria-hidden="true" />
      <h3>{title}</h3>
      {description && <p>{description}</p>}
      {code && (
        <details className="dc-raw-disclosure">
          <summary>Diagnostics</summary>
          <code>{code}</code>
        </details>
      )}
      {action && <div className="dc-state-actions">{action}</div>}
    </div>
  )
}

export interface PermissionBoundaryProps {
  allowed: boolean
  title: string
  reason: string
  fallbackAction?: ReactNode
  children: ReactNode
}

export function PermissionBoundary({ allowed, title, reason, fallbackAction, children }: PermissionBoundaryProps) {
  if (allowed) return <>{children}</>
  return (
    <div className="dc-state-block dc-state-permission" role="status">
      <Lock size={18} aria-hidden="true" />
      <h3>{title}</h3>
      <p>{reason}</p>
      {fallbackAction && <div className="dc-state-actions">{fallbackAction}</div>}
    </div>
  )
}

export type CalloutTone = 'info' | 'success' | 'warning' | 'critical'

export interface CalloutProps {
  tone?: CalloutTone
  title?: ReactNode
  icon?: ReactNode
  actions?: ReactNode
  role?: 'alert' | 'status'
  testId?: string
  className?: string
  children?: ReactNode
}

function defaultCalloutIcon(tone: CalloutTone) {
  switch (tone) {
    case 'success':
      return <CheckCircle2 size={16} aria-hidden="true" />
    case 'warning':
      return <AlertTriangle size={16} aria-hidden="true" />
    case 'critical':
      return <AlertCircle size={16} aria-hidden="true" />
    default:
      return <Info size={16} aria-hidden="true" />
  }
}

export function Callout({
  tone = 'info',
  title,
  icon,
  actions,
  role,
  testId,
  className,
  children,
}: CalloutProps) {
  const effectiveRole = role ?? (tone === 'critical' || tone === 'warning' ? 'alert' : 'status')
  return (
    <div
      className={['dc-callout', `dc-callout-${tone}`, className ?? ''].filter(Boolean).join(' ')}
      role={effectiveRole}
      data-tone={tone}
      data-testid={testId}
    >
      <span className="dc-callout-icon" aria-hidden="true">
        {icon ?? defaultCalloutIcon(tone)}
      </span>
      <div className="dc-callout-body">
        {title && <strong className="dc-callout-title">{title}</strong>}
        {children && <div className="dc-callout-content">{children}</div>}
      </div>
      {actions && <div className="dc-callout-actions">{actions}</div>}
    </div>
  )
}

export interface CheckboxFieldProps {
  checked: boolean
  onChange: (checked: boolean) => void
  label: ReactNode
  description?: ReactNode
  variant?: 'inline' | 'chip' | 'card'
  disabled?: boolean
  testId?: string
  inputTestId?: string
  className?: string
}

export function CheckboxField({
  checked,
  onChange,
  label,
  description,
  variant = 'inline',
  disabled = false,
  testId,
  inputTestId,
  className,
}: CheckboxFieldProps) {
  return (
    <label
      className={[
        'dc-checkbox-field',
        `dc-checkbox-${variant}`,
        checked ? 'is-checked' : '',
        disabled ? 'is-disabled' : '',
        className ?? '',
      ]
        .filter(Boolean)
        .join(' ')}
      data-testid={testId}
    >
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        data-testid={inputTestId}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span className="dc-checkbox-copy">
        <span className="dc-checkbox-label">{label}</span>
        {description && <small className="dc-checkbox-desc">{description}</small>}
      </span>
    </label>
  )
}

export interface PlanSummaryRow {
  id?: string
  label: ReactNode
  value: ReactNode
  mono?: boolean
}

export interface PlanSummaryListProps {
  rows: readonly PlanSummaryRow[]
  testId?: string
  className?: string
}

export function PlanSummaryList({ rows, testId, className }: PlanSummaryListProps) {
  return (
    <dl
      className={['dc-plan-card', className ?? ''].filter(Boolean).join(' ')}
      data-testid={testId}
    >
      {rows.map((row, idx) => (
        <div key={row.id ?? String(idx)} className="dc-plan-row">
          <dt>{row.label}</dt>
          <dd className={row.mono ? 'dc-plan-mono' : undefined}>{row.value}</dd>
        </div>
      ))}
    </dl>
  )
}
