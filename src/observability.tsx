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
  | 'unauthorized'
  | 'error'
  | 'closed'

export type LiveEventKind =
  | 'snapshot'
  | 'delta'
  | 'health'
  | 'alert'
  | 'operation_status'
  | 'resync_required'
  | 'status'

export interface LiveEnvelope<TPayload = unknown> {
  kind: LiveEventKind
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

export interface ParsedSseEvent {
  event: string
  id: string | null
  data: string
  retryMs: number | null
  commentOnly: boolean
}

export class SseLineParser {
  private buffer = ''
  private eventType = 'message'
  private eventId: string | null = null
  private dataLines: string[] = []
  private retryMs: number | null = null
  private sawComment = false

  feed(chunk: string): ParsedSseEvent[] {
    this.buffer += chunk
    const dispatched: ParsedSseEvent[] = []
    for (;;) {
      const nl = this.buffer.indexOf('\n')
      if (nl === -1) break
      let line = this.buffer.slice(0, nl)
      this.buffer = this.buffer.slice(nl + 1)
      if (line.endsWith('\r')) line = line.slice(0, -1)

      if (line === '') {
        if (this.dataLines.length > 0) {
          dispatched.push({
            event: this.eventType || 'message',
            id: this.eventId,
            data: this.dataLines.join('\n'),
            retryMs: this.retryMs,
            commentOnly: false,
          })
        } else if (this.sawComment) {
          dispatched.push({
            event: 'keepalive',
            id: null,
            data: '',
            retryMs: this.retryMs,
            commentOnly: true,
          })
        }
        this.eventType = 'message'
        this.dataLines = []
        this.retryMs = null
        this.sawComment = false
        continue
      }

      if (line.startsWith(':')) {
        this.sawComment = true
        continue
      }

      const colon = line.indexOf(':')
      const field = colon === -1 ? line : line.slice(0, colon)
      let value = colon === -1 ? '' : line.slice(colon + 1)
      if (value.startsWith(' ')) value = value.slice(1)

      if (field === 'event') {
        this.eventType = value
      } else if (field === 'data') {
        this.dataLines.push(value)
      } else if (field === 'id') {
        if (!value.includes('\0')) this.eventId = value
      } else if (field === 'retry') {
        if (/^\d+$/.test(value)) {
          this.retryMs = Math.min(60_000, Math.max(500, Number(value)))
        }
      }
    }
    return dispatched
  }

  reset(): void {
    this.buffer = ''
    this.eventType = 'message'
    this.dataLines = []
    this.retryMs = null
    this.sawComment = false
  }
}

export interface SseLiveDataSourceOptions<TState, TDelta = unknown> {
  /** Same-origin URL returning `text/event-stream`. */
  url: string
  /** Optional initial state before the first `snapshot` event arrives. */
  initial?: TState | null
  /** Parse/apply an incoming SSE event (`snapshot`, `delta`, `health`, `alert`, `operation_status`, etc.). */
  applyEvent: (
    current: TState | null,
    eventType: string,
    payload: TDelta,
    cursor: string | null,
  ) => TState | null
  /** Optional parser for event `data` (defaults to `JSON.parse`). */
  parseData?: (raw: string, eventType: string) => TDelta
  /** Base exponential backoff delay in ms (default 1000). */
  baseRetryMs?: number
  /** Maximum backoff delay in ms (default 30000). */
  maxRetryMs?: number
  /** Mark connection `stale` if no event or keepalive arrives within this window (default 35000). Set 0 to disable. */
  staleAfterMs?: number
  /** Optional custom `fetch` implementation for tests or virtual fixtures. */
  fetchImpl?: typeof fetch
  /** Optional callback fired when HTTP 401/403 is received (stops automatic reconnect). */
  onUnauthorized?: (status: number) => void
  /** Optional callback fired when the server emits `resync_required`. */
  onResyncRequired?: (reason: string) => void
}

function parseCursorParts(cursor: string | null): { epoch: string; seq: number } {
  if (!cursor) return { epoch: '', seq: 0 }
  const idx = cursor.lastIndexOf(':')
  if (idx === -1) return { epoch: cursor, seq: 0 }
  const seq = Number(cursor.slice(idx + 1))
  return { epoch: cursor.slice(0, idx), seq: Number.isFinite(seq) ? seq : 0 }
}

/**
 * Generic same-origin Server-Sent Events (`text/event-stream`) implementation of `LiveDataSource`.
 * Supports `Last-Event-ID` cursor resume, `snapshot`/`delta`/`health`/`alert`/`operation_status`/`resync_required`,
 * `: keepalive` heartbeat liveness, stale watchdog, bounded exponential backoff with jitter,
 * immediate stop on HTTP 401/403 (`unauthorized`), and strict AbortController cleanup.
 */
export function createSseLiveDataSource<TState, TDelta = unknown>(
  options: SseLiveDataSourceOptions<TState, TDelta>,
): LiveDataSource<TState, TDelta> {
  const baseRetryMs = Math.max(100, options.baseRetryMs ?? 1_000)
  const maxRetryMs = Math.max(baseRetryMs, options.maxRetryMs ?? 30_000)
  const staleAfterMs = options.staleAfterMs ?? 35_000
  const parseData = options.parseData ?? ((raw: string) => JSON.parse(raw) as TDelta)

  let state: LiveDataSnapshot<TState> = {
    connectionState: 'idle',
    data: options.initial ?? null,
    epoch: null,
    cursor: null,
    lastEventAt: null,
    error: null,
    backpressureDropped: 0,
  }

  const listeners = new Set<
    (s: LiveDataSnapshot<TState>, env?: LiveEnvelope<TState | TDelta>) => void
  >()
  let active = false
  let paused = false
  let attempt = 0
  let serverRetryHintMs: number | null = null
  let abortCtrl: AbortController | null = null
  let reconnectTimer: ReturnType<typeof setTimeout> | null = null
  let staleTimer: ReturnType<typeof setTimeout> | null = null
  let runToken = 0

  const notify = (env?: LiveEnvelope<TState | TDelta>) => {
    for (const fn of listeners) fn(state, env)
  }

  const clearReconnectTimer = () => {
    if (reconnectTimer !== null) {
      clearTimeout(reconnectTimer)
      reconnectTimer = null
    }
  }

  const clearStaleTimer = () => {
    if (staleTimer !== null) {
      clearTimeout(staleTimer)
      staleTimer = null
    }
  }

  const armStaleWatchdog = () => {
    clearStaleTimer()
    if (staleAfterMs <= 0 || !active || paused) return
    staleTimer = setTimeout(() => {
      if (active && !paused && state.connectionState === 'live') {
        state = { ...state, connectionState: 'stale' }
        notify()
      }
    }, staleAfterMs)
  }

  const scheduleReconnect = (token: number, immediate = false) => {
    if (!active || paused || token !== runToken) return
    clearReconnectTimer()
    clearStaleTimer()
    let delay = immediate ? 50 : Math.min(maxRetryMs, baseRetryMs * Math.pow(2, Math.min(attempt, 8)))
    if (!immediate && serverRetryHintMs !== null) {
      delay = Math.max(delay, serverRetryHintMs)
    }
    if (!immediate) {
      // Deterministic-bounded jitter (+0..20%) to prevent thundering herd.
      const jitter = Math.round(delay * 0.2 * ((attempt % 5) / 5))
      delay = Math.min(maxRetryMs, delay + jitter)
    }
    attempt += 1
    state = { ...state, connectionState: 'reconnecting' }
    notify()
    reconnectTimer = setTimeout(() => {
      reconnectTimer = null
      if (active && !paused && token === runToken) {
        void openStream(token)
      }
    }, delay)
  }

  const openStream = async (token: number) => {
    if (!active || paused || token !== runToken) return
    clearReconnectTimer()
    abortCtrl?.abort()
    const ctrl = new AbortController()
    abortCtrl = ctrl

    state = {
      ...state,
      connectionState: state.data === null && attempt === 0 ? 'connecting' : 'reconnecting',
      error: null,
    }
    notify()

    const fetchFn = options.fetchImpl ?? globalThis.fetch
    if (typeof fetchFn !== 'function') {
      state = { ...state, connectionState: 'error', error: 'fetch unavailable for SSE' }
      notify()
      return
    }

    const headers: Record<string, string> = {
      Accept: 'text/event-stream',
      'Cache-Control': 'no-cache',
    }
    if (state.cursor) {
      headers['Last-Event-ID'] = state.cursor
    }

    try {
      const response = await fetchFn(options.url, {
        method: 'GET',
        credentials: 'same-origin',
        headers,
        signal: ctrl.signal,
      })

      if (!active || paused || token !== runToken) return

      if (response.status === 401 || response.status === 403) {
        active = false
        clearStaleTimer()
        clearReconnectTimer()
        state = {
          ...state,
          connectionState: 'unauthorized',
          error: `HTTP ${response.status}`,
        }
        notify()
        options.onUnauthorized?.(response.status)
        return
      }

      if (!response.ok || !response.body) {
        state = {
          ...state,
          connectionState: 'reconnecting',
          error: `HTTP ${response.status}`,
        }
        notify()
        scheduleReconnect(token)
        return
      }

      attempt = 0
      const parser = new SseLineParser()
      const reader = response.body.getReader()
      const decoder = new TextDecoder()

      state = {
        ...state,
        connectionState: 'live',
        error: null,
      }
      notify()
      armStaleWatchdog()

      let forceResync = false
      for (;;) {
        const { done, value } = await reader.read()
        if (!active || paused || token !== runToken) {
          try {
            await reader.cancel()
          } catch {
            // ignore cancel error on closed stream
          }
          return
        }
        if (done) break

        const text = decoder.decode(value, { stream: true })
        const events = parser.feed(text)
        for (const ev of events) {
          if (ev.retryMs !== null) {
            serverRetryHintMs = ev.retryMs
          }
          const observedAt = new Date().toISOString()
          armStaleWatchdog()

          if (ev.commentOnly) {
            state = {
              ...state,
              connectionState: 'live',
              lastEventAt: observedAt,
            }
            notify()
            continue
          }

          if (ev.event === 'resync_required') {
            let reason = 'resync_required'
            let droppedInc = 0
            try {
              const parsed = JSON.parse(ev.data) as { reason?: string; dropped?: number }
              if (typeof parsed.reason === 'string') reason = parsed.reason
              if (typeof parsed.dropped === 'number' && parsed.dropped > 0) droppedInc = parsed.dropped
              else if (reason.includes('backpressure') || reason.includes('overflow')) droppedInc = 1
            } catch {
              // raw string reason
            }
            const nextCursor = null
            state = {
              ...state,
              connectionState: 'reconnecting',
              cursor: nextCursor,
              lastEventAt: observedAt,
              error: reason,
              backpressureDropped: state.backpressureDropped + droppedInc,
            }
            notify({
              kind: 'resync_required',
              epoch: state.epoch ?? '',
              seq: 0,
              cursor: '',
              observedAt,
              payload: reason as unknown as TDelta,
            })
            options.onResyncRequired?.(reason)
            forceResync = true
            try {
              await reader.cancel()
            } catch {
              // ignore
            }
            break
          }

          let parsedPayload: TDelta
          try {
            parsedPayload = parseData(ev.data, ev.event)
          } catch {
            continue
          }

          const nextCursor = ev.id ?? state.cursor
          const { epoch, seq } = parseCursorParts(nextCursor)
          const nextData = options.applyEvent(state.data, ev.event, parsedPayload, nextCursor)
          const kind: LiveEventKind =
            ev.event === 'snapshot' ||
            ev.event === 'delta' ||
            ev.event === 'health' ||
            ev.event === 'alert' ||
            ev.event === 'operation_status' ||
            ev.event === 'status'
              ? ev.event
              : 'delta'

          state = {
            ...state,
            connectionState: 'live',
            data: nextData,
            epoch: epoch || state.epoch,
            cursor: nextCursor,
            lastEventAt: observedAt,
            error: null,
          }
          notify({
            kind,
            epoch: state.epoch ?? '',
            seq,
            cursor: nextCursor ?? '',
            observedAt,
            payload: parsedPayload,
          })
        }
        if (forceResync) break
      }

      if (active && !paused && token === runToken) {
        scheduleReconnect(token, forceResync)
      }
    } catch (err) {
      if (!active || paused || token !== runToken) return
      const isAbort = err instanceof DOMException && err.name === 'AbortError'
      if (isAbort) return
      state = {
        ...state,
        connectionState: 'reconnecting',
        error: err instanceof Error ? err.message : 'SSE connection error',
      }
      notify()
      scheduleReconnect(token)
    }
  }

  const api: LiveDataSource<TState, TDelta> = {
    connect() {
      if (active && !paused) return
      active = true
      paused = false
      attempt = 0
      runToken += 1
      void openStream(runToken)
    },
    disconnect() {
      active = false
      paused = false
      runToken += 1
      clearReconnectTimer()
      clearStaleTimer()
      abortCtrl?.abort()
      abortCtrl = null
      state = { ...state, connectionState: 'closed' }
      notify()
    },
    pause() {
      if (!active) return
      paused = true
      runToken += 1
      clearReconnectTimer()
      clearStaleTimer()
      abortCtrl?.abort()
      abortCtrl = null
      state = { ...state, connectionState: 'paused' }
      notify()
    },
    resume() {
      if (!active) {
        api.connect()
        return
      }
      paused = false
      attempt = 0
      runToken += 1
      void openStream(runToken)
    },
    reconnect() {
      active = true
      paused = false
      attempt = 0
      runToken += 1
      clearReconnectTimer()
      clearStaleTimer()
      abortCtrl?.abort()
      abortCtrl = null
      void openStream(runToken)
    },
    getSnapshot() {
      return state
    },
    subscribe(listener) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
  }

  return api
}

export type LiveCaptureMode = 'off' | 'on_demand' | 'always_on'

export interface LiveStreamModeOption {
  value: LiveCaptureMode
  label: string
}

export interface LiveStreamFilterOption {
  value: string
  label: string
}

export interface LiveStreamToolbarProps {
  status: SemanticStatus
  statusLabel: string
  mode: LiveCaptureMode
  modeOptions: readonly LiveStreamModeOption[]
  modeLabel?: string
  capturing: boolean
  paused?: boolean
  leaseBadge?: string
  notice?: string
  searchValue?: string
  searchPlaceholder?: string
  categoryFilterValue?: string
  categoryFilterLabel?: string
  categoryFilterOptions?: readonly LiveStreamFilterOption[]
  privacyMasked?: boolean
  labels?: {
    start?: string
    stop?: string
    pause?: string
    resume?: string
    clear?: string
    maskOn?: string
    maskOff?: string
  }
  busy?: boolean
  onModeChange?: (mode: LiveCaptureMode) => void
  onStartCapture?: () => void
  onStopCapture?: () => void
  onTogglePause?: () => void
  onClear?: () => void
  onSearchChange?: (value: string) => void
  onCategoryFilterChange?: (value: string) => void
  onTogglePrivacyMask?: () => void
  extra?: ReactNode
}

export function LiveStreamToolbar({
  status,
  statusLabel,
  mode,
  modeOptions,
  modeLabel = 'Capture mode',
  capturing,
  paused = false,
  leaseBadge,
  notice,
  searchValue = '',
  searchPlaceholder = 'Filter live events…',
  categoryFilterValue = 'all',
  categoryFilterLabel = 'Category',
  categoryFilterOptions,
  privacyMasked = false,
  labels,
  busy = false,
  onModeChange,
  onStartCapture,
  onStopCapture,
  onTogglePause,
  onClear,
  onSearchChange,
  onCategoryFilterChange,
  onTogglePrivacyMask,
  extra,
}: LiveStreamToolbarProps) {
  return (
    <section className="dc-live-toolbar" data-testid="dc-live-stream-toolbar" aria-label={modeLabel}>
      <div className="dc-live-toolbar-row">
        <StatusBadge status={status} label={statusLabel} />
        {leaseBadge && (
          <span className="dc-live-lease-pill" data-testid="dc-live-lease-badge">
            {leaseBadge}
          </span>
        )}
        {onModeChange && (
          <label className="dc-live-mode-field">
            <span className="dc-muted">{modeLabel}</span>
            <select
              className="dc-input"
              data-testid="dc-live-mode-select"
              value={mode}
              disabled={busy}
              onChange={(e) => onModeChange(e.target.value as LiveCaptureMode)}
            >
              {modeOptions.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>
        )}
        {mode === 'on_demand' && !capturing && onStartCapture && (
          <button
            type="button"
            className="dc-button dc-button-primary"
            data-testid="dc-live-start-btn"
            disabled={busy}
            onClick={onStartCapture}
          >
            {labels?.start ?? 'Start capture'}
          </button>
        )}
        {mode === 'on_demand' && capturing && onStopCapture && (
          <button
            type="button"
            className="dc-button"
            data-testid="dc-live-stop-btn"
            disabled={busy}
            onClick={onStopCapture}
          >
            {labels?.stop ?? 'Stop now'}
          </button>
        )}
        {capturing && onTogglePause && (
          <button
            type="button"
            className="dc-button"
            data-testid="dc-live-pause-btn"
            aria-pressed={paused}
            onClick={onTogglePause}
          >
            {paused ? (labels?.resume ?? 'Resume') : (labels?.pause ?? 'Pause')}
          </button>
        )}
        {onClear && (
          <button
            type="button"
            className="dc-button"
            data-testid="dc-live-clear-btn"
            disabled={busy}
            onClick={onClear}
          >
            {labels?.clear ?? 'Clear'}
          </button>
        )}
        {onTogglePrivacyMask && (
          <button
            type="button"
            className="dc-button"
            data-testid="dc-live-mask-btn"
            aria-pressed={privacyMasked}
            onClick={onTogglePrivacyMask}
          >
            {privacyMasked ? (labels?.maskOn ?? 'Masked') : (labels?.maskOff ?? 'Mask hosts')}
          </button>
        )}
        {extra}
      </div>
      {(onSearchChange || (categoryFilterOptions && onCategoryFilterChange)) && (
        <div className="dc-live-toolbar-row dc-live-toolbar-filters">
          {onSearchChange && (
            <input
              type="search"
              className="dc-input dc-live-search"
              data-testid="dc-live-search-input"
              value={searchValue}
              placeholder={searchPlaceholder}
              aria-label={searchPlaceholder}
              onChange={(e) => onSearchChange(e.target.value)}
            />
          )}
          {categoryFilterOptions && onCategoryFilterChange && (
            <label className="dc-live-mode-field">
              <span className="dc-muted">{categoryFilterLabel}</span>
              <select
                className="dc-input"
                data-testid="dc-live-category-select"
                value={categoryFilterValue}
                onChange={(e) => onCategoryFilterChange(e.target.value)}
              >
                {categoryFilterOptions.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
      )}
      {notice && (
        <p className="dc-live-notice" data-testid="dc-live-notice">
          {notice}
        </p>
      )}
    </section>
  )
}
