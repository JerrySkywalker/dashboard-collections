import { Check, RefreshCw } from 'lucide-react'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { EmptyState, StatusBadge, type SemanticStatus } from './overlays.js'

export interface TimelineEvent {
  id: string
  timestamp: string
  category: string
  title: string
  actor?: string
  status: SemanticStatus
  statusLabel?: string
  summary?: string
  metadata?: Readonly<Record<string, string | number | boolean | null | undefined>>
}

export interface EventTimelineProps {
  events: readonly TimelineEvent[]
  title?: string
  emptyTitle?: string
  emptyDescription?: string
  filterPlaceholder?: string
  statusFilterLabels?: {
    all?: string
    healthy?: string
    warning?: string
    critical?: string
    unknown?: string
  }
  detailsLabel?: string
  onSelectEvent?: (event: TimelineEvent) => void
}

export function EventTimeline({
  events,
  title,
  emptyTitle = 'No events recorded',
  emptyDescription,
  filterPlaceholder = 'Filter events…',
  statusFilterLabels,
  detailsLabel = 'Details',
  onSelectEvent,
}: EventTimelineProps) {
  const [query, setQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState<string>('__all__')

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return events.filter((ev) => {
      if (statusFilter !== '__all__' && ev.status !== statusFilter) return false
      if (!q) return true
      return (
        ev.title.toLowerCase().includes(q) ||
        ev.category.toLowerCase().includes(q) ||
        (ev.actor?.toLowerCase().includes(q) ?? false) ||
        (ev.summary?.toLowerCase().includes(q) ?? false)
      )
    })
  }, [events, query, statusFilter])

  return (
    <section className="dc-timeline" aria-label={title ?? 'Event timeline'}>
      <header className="dc-timeline-header">
        {title && <h3>{title}</h3>}
        <div className="dc-timeline-filters">
          <input
            type="search"
            className="dc-input"
            value={query}
            placeholder={filterPlaceholder}
            aria-label={filterPlaceholder}
            onChange={(e) => setQuery(e.target.value)}
          />
          <select
            className="dc-input"
            value={statusFilter}
            aria-label="Filter by status"
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="__all__">{statusFilterLabels?.all ?? 'All'}</option>
            <option value="healthy">{statusFilterLabels?.healthy ?? 'OK'}</option>
            <option value="warning">{statusFilterLabels?.warning ?? 'Warning'}</option>
            <option value="critical">{statusFilterLabels?.critical ?? 'Error'}</option>
            <option value="unknown">{statusFilterLabels?.unknown ?? 'Unknown'}</option>
          </select>
        </div>
      </header>
      {filtered.length === 0 ? (
        <EmptyState title={emptyTitle} description={emptyDescription} />
      ) : (
        <ol className="dc-timeline-list">
          {filtered.map((ev) => (
            <li
              key={ev.id}
              className={['dc-timeline-item', onSelectEvent ? 'dc-row-clickable' : ''].filter(Boolean).join(' ')}
              onClick={onSelectEvent ? () => onSelectEvent(ev) : undefined}
            >
              <div className="dc-timeline-row">
                <StatusBadge status={ev.status} label={ev.statusLabel ?? ev.status} />
                <strong className="dc-timeline-title">{ev.title}</strong>
                <span className="dc-muted">{ev.category}</span>
                <time className="dc-timeline-time" dateTime={ev.timestamp}>{ev.timestamp}</time>
              </div>
              {(ev.summary || ev.actor) && (
                <p className="dc-timeline-summary">
                  {ev.actor && <span className="dc-muted">{ev.actor} · </span>}
                  {ev.summary}
                </p>
              )}
              {ev.metadata && Object.keys(ev.metadata).length > 0 && (
                <details className="dc-raw-disclosure" onClick={(e) => e.stopPropagation()}>
                  <summary>{detailsLabel}</summary>
                  <pre>{JSON.stringify(ev.metadata, null, 2)}</pre>
                </details>
              )}
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}

export interface AlertItem {
  id: string
  severity: 'info' | 'warning' | 'critical'
  severityLabel?: string
  source: string
  timestamp: string
  title: string
  guidance?: string
  action?: ReactNode
}

export interface AlertListProps {
  alerts: readonly AlertItem[]
  acknowledgedIds?: ReadonlySet<string>
  onAcknowledge?: (id: string) => void
  acknowledgeLabel?: string
  acknowledgedLabel?: string
  emptyTitle?: string
  emptyDescription?: string
}

export function AlertList({
  alerts,
  acknowledgedIds,
  onAcknowledge,
  acknowledgeLabel = 'Acknowledge (local UI)',
  acknowledgedLabel = 'Acknowledged locally',
  emptyTitle = 'No active alerts',
  emptyDescription,
}: AlertListProps) {
  if (alerts.length === 0) {
    return <EmptyState title={emptyTitle} description={emptyDescription} />
  }
  return (
    <ul className="dc-alert-list">
      {alerts.map((alert) => {
        const acked = Boolean(acknowledgedIds?.has(alert.id))
        return (
          <li key={alert.id} className={['dc-alert-item', `dc-alert-${alert.severity}`, acked ? 'dc-alert-acked' : ''].filter(Boolean).join(' ')}>
            <div className="dc-alert-head">
              <StatusBadge status={alert.severity} label={alert.severityLabel ?? alert.severity} />
              <strong>{alert.title}</strong>
              <span className="dc-muted">{alert.source}</span>
              <time className="dc-timeline-time" dateTime={alert.timestamp}>{alert.timestamp}</time>
            </div>
            {alert.guidance && <p className="dc-alert-guidance">{alert.guidance}</p>}
            <div className="dc-alert-actions">
              {alert.action}
              {onAcknowledge && (
                <button
                  type="button"
                  className="dc-button"
                  disabled={acked}
                  onClick={() => onAcknowledge(alert.id)}
                >
                  {acked && <Check size={13} aria-hidden="true" />}
                  <span>{acked ? acknowledgedLabel : acknowledgeLabel}</span>
                </button>
              )}
            </div>
          </li>
        )
      })}
    </ul>
  )
}

export interface DiagnosticCheck {
  id: string
  label: string
  status: SemanticStatus
  statusLabel: string
  summary: string
  rawCode?: string
}

export interface DiagnosticsPanelProps {
  title?: string
  checks: readonly DiagnosticCheck[]
  rawPayload?: unknown
  rawLabel?: string
  onRefresh?: () => void
  refreshLabel?: string
}

export function DiagnosticsPanel({
  title = 'Diagnostics',
  checks,
  rawPayload,
  rawLabel = 'Raw diagnostics',
  onRefresh,
  refreshLabel = 'Refresh',
}: DiagnosticsPanelProps) {
  return (
    <section className="dc-diagnostics-panel" aria-label={title}>
      <header className="dc-diagnostics-header">
        <h3>{title}</h3>
        {onRefresh && (
          <button type="button" className="dc-button" onClick={onRefresh}>
            <RefreshCw size={13} aria-hidden="true" />
            <span>{refreshLabel}</span>
          </button>
        )}
      </header>
      <ul className="dc-diagnostics-list">
        {checks.map((check) => (
          <li key={check.id} className="dc-diagnostics-row">
            <div className="dc-diagnostics-main">
              <strong>{check.label}</strong>
              <StatusBadge status={check.status} label={check.statusLabel} />
            </div>
            <p className="dc-muted">{check.summary}</p>
            {check.rawCode && (
              <details className="dc-raw-disclosure">
                <summary>{rawLabel}</summary>
                <code>{check.rawCode}</code>
              </details>
            )}
          </li>
        ))}
      </ul>
      {rawPayload !== undefined && (
        <details className="dc-raw-disclosure">
          <summary>{rawLabel}</summary>
          <pre>{JSON.stringify(rawPayload, null, 2)}</pre>
        </details>
      )}
    </section>
  )
}

export type LiveConnectionState =
  | 'idle'
  | 'connecting'
  | 'live'
  | 'stale'
  | 'reconnecting'
  | 'paused'
  | 'error'
  | 'closed'

export interface LiveEnvelope<TPayload = unknown> {
  kind: 'snapshot' | 'delta' | 'resync_required' | 'status'
  epoch: string
  seq: number
  cursor: string
  observedAt: string
  payload: TPayload
}

export interface LiveDataSnapshot<TState> {
  connectionState: LiveConnectionState
  data: TState | null
  epoch: string | null
  cursor: string | null
  lastEventAt: string | null
  error: string | null
  backpressureDropped: number
}

export interface LiveDataSource<TState, TDelta = Partial<TState>> {
  connect(): void
  disconnect(): void
  pause(): void
  resume(): void
  reconnect(): void
  getSnapshot(): LiveDataSnapshot<TState>
  subscribe(listener: (state: LiveDataSnapshot<TState>, envelope?: LiveEnvelope<TState | TDelta>) => void): () => void
}

export function useLiveDataSource<TState, TDelta = Partial<TState>>(
  source: LiveDataSource<TState, TDelta> | null,
  autoConnect = true,
): LiveDataSnapshot<TState> {
  const [snap, setSnap] = useState<LiveDataSnapshot<TState>>(() =>
    source
      ? source.getSnapshot()
      : {
          connectionState: 'idle',
          data: null,
          epoch: null,
          cursor: null,
          lastEventAt: null,
          error: null,
          backpressureDropped: 0,
        },
  )

  useEffect(() => {
    if (!source) return
    setSnap(source.getSnapshot())
    const unsub = source.subscribe((next) => setSnap(next))
    if (autoConnect) source.connect()
    return () => {
      unsub()
      if (autoConnect) source.disconnect()
    }
  }, [source, autoConnect])

  return snap
}

/**
 * Generic deterministic in-memory LiveDataSource for Framework fixtures and unit tests.
 * Real network transports (such as SSE in downstream apps) implement the same LiveDataSource interface.
 */
export function createFixtureLiveDataSource<TState, TDelta>(options: {
  initial: TState
  applyDelta: (current: TState, delta: TDelta) => TState
  produceDelta?: (current: TState, seq: number) => TDelta
  intervalMs?: number
  epoch?: string
}): LiveDataSource<TState, TDelta> & {
  injectFault(message: string): void
  injectStale(): void
  emitDelta(delta: TDelta): void
  resetEpoch(newEpoch: string, snapshot: TState): void
} {
  let state: LiveDataSnapshot<TState> = {
    connectionState: 'idle',
    data: null,
    epoch: null,
    cursor: null,
    lastEventAt: null,
    error: null,
    backpressureDropped: 0,
  }
  let seq = 0
  let epoch = options.epoch ?? 'fixture-epoch-1'
  let timer: ReturnType<typeof setInterval> | null = null
  const listeners = new Set<(s: LiveDataSnapshot<TState>, env?: LiveEnvelope<TState | TDelta>) => void>()

  const notify = (env?: LiveEnvelope<TState | TDelta>) => {
    for (const fn of listeners) fn(state, env)
  }

  const clearTimer = () => {
    if (timer !== null) {
      clearInterval(timer)
      timer = null
    }
  }

  const startTimer = () => {
    clearTimer()
    if (!options.produceDelta || !options.intervalMs || options.intervalMs <= 0) return
    timer = setInterval(() => {
      if (state.connectionState !== 'live' || state.data === null) return
      const delta = options.produceDelta!(state.data, seq + 1)
      api.emitDelta(delta)
    }, options.intervalMs)
  }

  const api = {
    connect() {
      seq = 1
      const now = new Date().toISOString()
      state = {
        connectionState: 'live',
        data: options.initial,
        epoch,
        cursor: `${epoch}:${seq}`,
        lastEventAt: now,
        error: null,
        backpressureDropped: 0,
      }
      notify({ kind: 'snapshot', epoch, seq, cursor: state.cursor!, observedAt: now, payload: options.initial })
      startTimer()
    },
    disconnect() {
      clearTimer()
      state = { ...state, connectionState: 'closed' }
      notify()
    },
    pause() {
      clearTimer()
      state = { ...state, connectionState: 'paused' }
      notify()
    },
    resume() {
      if (state.data === null) {
        api.connect()
        return
      }
      state = { ...state, connectionState: 'live', error: null }
      notify()
      startTimer()
    },
    reconnect() {
      clearTimer()
      state = { ...state, connectionState: 'reconnecting', error: null }
      notify()
      api.connect()
    },
    getSnapshot() {
      return state
    },
    subscribe(listener: (s: LiveDataSnapshot<TState>, env?: LiveEnvelope<TState | TDelta>) => void) {
      listeners.add(listener)
      return () => { listeners.delete(listener) }
    },
    injectFault(message: string) {
      clearTimer()
      state = { ...state, connectionState: 'error', error: message }
      notify()
    },
    injectStale() {
      state = { ...state, connectionState: 'stale' }
      notify()
    },
    emitDelta(delta: TDelta) {
      if (state.data === null) return
      seq += 1
      const now = new Date().toISOString()
      const nextData = options.applyDelta(state.data, delta)
      state = {
        ...state,
        connectionState: 'live',
        data: nextData,
        cursor: `${epoch}:${seq}`,
        lastEventAt: now,
        error: null,
      }
      notify({ kind: 'delta', epoch, seq, cursor: state.cursor!, observedAt: now, payload: delta })
    },
    resetEpoch(newEpoch: string, snapshot: TState) {
      epoch = newEpoch
      seq = 1
      const now = new Date().toISOString()
      state = {
        ...state,
        connectionState: 'live',
        data: snapshot,
        epoch,
        cursor: `${epoch}:${seq}`,
        lastEventAt: now,
        error: null,
      }
      notify({ kind: 'snapshot', epoch, seq, cursor: state.cursor!, observedAt: now, payload: snapshot })
    },
  }

  return api
}
