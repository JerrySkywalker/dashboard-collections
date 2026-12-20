import { useCallback, useEffect, useRef, useState } from 'react'

export type ResourceStatus = 'idle' | 'loading' | 'fresh' | 'stale' | 'paused' | 'error'

export interface ResourceState<T> {
  status: ResourceStatus
  data: T | null
  error: string | null
  /** Last time the underlying data sample was observed (distinct from lastSuccessAt). */
  lastSampleAt: number | null
  /** Display-only timestamp of last successful readback; never used as an effect trigger. */
  lastSuccessAt: number | null
  /** Monotonic request generation for this scopeKey+resourceKey pair. */
  generation: number
  scopeKey: string
  resourceKey: string
  isRefreshing: boolean
}

export interface FetchOptions<T> {
  scopeKey: string
  resourceKey: string
  fetcher: (signal: AbortSignal) => Promise<T>
  /** Optional extractor for underlying sample timestamp (ms). */
  extractSampleAt?: (data: T) => number | null
  /** Bypass freshness window when true; still coalesces identical in-flight fetches. */
  force?: boolean
  /** Freshness TTL in ms (default 15_000). */
  ttlMs?: number
}

interface CacheEntry<T = unknown> {
  state: ResourceState<T>
  controller: AbortController | null
  inFlight: Promise<ResourceState<T>> | null
  listeners: Set<() => void>
  lastAccessed: number
}

function makeCompositeKey(scopeKey: string, resourceKey: string): string {
  return `${scopeKey}\u0000${resourceKey}`
}

function initialState<T>(scopeKey: string, resourceKey: string): ResourceState<T> {
  return {
    status: 'idle',
    data: null,
    error: null,
    lastSampleAt: null,
    lastSuccessAt: null,
    generation: 0,
    scopeKey,
    resourceKey,
    isRefreshing: false,
  }
}

/**
 * Generic async resource coordinator with:
 * - Stable composite keys (`scopeKey` + `resourceKey`)
 * - Single-flight request coalescing
 * - AbortController cancellation & scope invalidation
 * - Monotonic request generation guards preventing out-of-order stale overwrites
 * - Previous-data preservation across background refreshes
 * - Bounded LRU cache
 */
export class ResourceCoordinator {
  private readonly entries = new Map<string, CacheEntry>()
  private readonly maxEntries: number

  constructor(maxEntries = 128) {
    this.maxEntries = Math.max(8, maxEntries)
  }

  private getOrCreate<T>(scopeKey: string, resourceKey: string): CacheEntry<T> {
    const key = makeCompositeKey(scopeKey, resourceKey)
    let entry = this.entries.get(key) as CacheEntry<T> | undefined
    if (!entry) {
      entry = {
        state: initialState<T>(scopeKey, resourceKey),
        controller: null,
        inFlight: null,
        listeners: new Set(),
        lastAccessed: Date.now(),
      }
      this.entries.set(key, entry as CacheEntry)
      this.evictIfNeeded()
    } else {
      entry.lastAccessed = Date.now()
    }
    return entry
  }

  private evictIfNeeded(): void {
    if (this.entries.size <= this.maxEntries) return
    const candidates = Array.from(this.entries.entries())
      .filter(([, e]) => e.listeners.size === 0 && !e.inFlight)
      .sort((a, b) => a[1].lastAccessed - b[1].lastAccessed)
    for (const [k] of candidates) {
      if (this.entries.size <= this.maxEntries) break
      this.entries.delete(k)
    }
  }

  private notify(entry: CacheEntry): void {
    for (const listener of entry.listeners) {
      listener()
    }
  }

  getState<T>(scopeKey: string, resourceKey: string): ResourceState<T> {
    const key = makeCompositeKey(scopeKey, resourceKey)
    const entry = this.entries.get(key) as CacheEntry<T> | undefined
    return entry ? entry.state : initialState<T>(scopeKey, resourceKey)
  }

  subscribe(scopeKey: string, resourceKey: string, listener: () => void): () => void {
    const entry = this.getOrCreate(scopeKey, resourceKey)
    entry.listeners.add(listener)
    return () => {
      entry.listeners.delete(listener)
      this.evictIfNeeded()
    }
  }

  /** Push fresh data from a live stream (e.g. SSE) without triggering a redundant HTTP fetch. */
  setExternalData<T>(
    scopeKey: string,
    resourceKey: string,
    data: T,
    sampleAt: number | null = null,
  ): void {
    const entry = this.getOrCreate<T>(scopeKey, resourceKey)
    const now = Date.now()
    entry.state = {
      ...entry.state,
      status: 'fresh',
      data,
      error: null,
      lastSampleAt: sampleAt ?? entry.state.lastSampleAt,
      lastSuccessAt: now,
      generation: entry.state.generation + 1,
      isRefreshing: false,
    }
    this.notify(entry as CacheEntry)
  }

  markStale(scopeKey: string, resourceKey?: string): void {
    for (const entry of this.entries.values()) {
      if (entry.state.scopeKey !== scopeKey) continue
      if (resourceKey && entry.state.resourceKey !== resourceKey) continue
      if (entry.state.status === 'fresh') {
        entry.state = { ...entry.state, status: 'stale' }
        this.notify(entry)
      }
    }
  }

  setPaused(scopeKey: string, paused: boolean): void {
    for (const entry of this.entries.values()) {
      if (entry.state.scopeKey !== scopeKey) continue
      if (paused && entry.controller) {
        entry.controller.abort()
        entry.controller = null
        entry.inFlight = null
      }
      entry.state = {
        ...entry.state,
        status: paused ? 'paused' : entry.state.data !== null ? 'stale' : 'idle',
        isRefreshing: false,
      }
      this.notify(entry)
    }
  }

  /** Abort all in-flight requests for a scope and bump generation so late responses are discarded. */
  abortScope(scopeKey: string): void {
    for (const entry of this.entries.values()) {
      if (entry.state.scopeKey !== scopeKey) continue
      if (entry.controller) {
        entry.controller.abort()
        entry.controller = null
        entry.inFlight = null
      }
      entry.state = {
        ...entry.state,
        generation: entry.state.generation + 1,
        isRefreshing: false,
      }
      this.notify(entry)
    }
  }

  /** Clear all cached data and abort in-flight work (e.g. on logout or session expiry). */
  clearAll(): void {
    for (const entry of this.entries.values()) {
      if (entry.controller) entry.controller.abort()
      entry.controller = null
      entry.inFlight = null
      entry.state = initialState(entry.state.scopeKey, entry.state.resourceKey)
      this.notify(entry)
    }
    this.entries.clear()
  }

  async fetch<T>(options: FetchOptions<T>): Promise<ResourceState<T>> {
    const { scopeKey, resourceKey, fetcher, extractSampleAt, force = false, ttlMs = 15_000 } = options
    const entry = this.getOrCreate<T>(scopeKey, resourceKey)
    const now = Date.now()

    if (entry.inFlight) {
      return entry.inFlight
    }

    if (
      !force &&
      entry.state.status === 'fresh' &&
      entry.state.data !== null &&
      entry.state.lastSuccessAt !== null &&
      now - entry.state.lastSuccessAt < ttlMs
    ) {
      return entry.state
    }

    const gen = entry.state.generation + 1
    const controller = new AbortController()
    entry.controller = controller
    entry.state = {
      ...entry.state,
      status: entry.state.data !== null ? entry.state.status : 'loading',
      isRefreshing: true,
      generation: gen,
      error: null,
    }
    this.notify(entry as CacheEntry)

    const task = (async (): Promise<ResourceState<T>> => {
      try {
        const result = await fetcher(controller.signal)
        if (controller.signal.aborted || entry.state.generation !== gen) {
          return entry.state
        }
        const doneAt = Date.now()
        entry.state = {
          ...entry.state,
          status: 'fresh',
          data: result,
          error: null,
          lastSampleAt: extractSampleAt ? extractSampleAt(result) : entry.state.lastSampleAt,
          lastSuccessAt: doneAt,
          isRefreshing: false,
        }
        this.notify(entry as CacheEntry)
        return entry.state
      } catch (err) {
        if (controller.signal.aborted || entry.state.generation !== gen) {
          return entry.state
        }
        const msg = err instanceof Error ? err.message : String(err)
        entry.state = {
          ...entry.state,
          status: entry.state.data !== null ? 'stale' : 'error',
          error: msg,
          isRefreshing: false,
        }
        this.notify(entry as CacheEntry)
        return entry.state
      } finally {
        if (entry.controller === controller) {
          entry.controller = null
          entry.inFlight = null
        }
      }
    })()

    entry.inFlight = task
    return task
  }
}

export interface UseResourceStateOptions<T> {
  coordinator: ResourceCoordinator
  scopeKey: string
  resourceKey: string
  fetcher: (signal: AbortSignal) => Promise<T>
  extractSampleAt?: (data: T) => number | null
  enabled?: boolean
  paused?: boolean
  ttlMs?: number
}

export interface UseResourceStateResult<T> extends ResourceState<T> {
  refresh: (force?: boolean) => Promise<ResourceState<T>>
}

/**
 * React hook backed by `ResourceCoordinator`.
 * Intentionally excludes `lastSuccessAt` from effect dependencies to eliminate
 * self-exciting refresh feedback loops.
 */
export function useResourceState<T>({
  coordinator,
  scopeKey,
  resourceKey,
  fetcher,
  extractSampleAt,
  enabled = true,
  paused = false,
  ttlMs = 15_000,
}: UseResourceStateOptions<T>): UseResourceStateResult<T> {
  const fetcherRef = useRef(fetcher)
  fetcherRef.current = fetcher
  const extractRef = useRef(extractSampleAt)
  extractRef.current = extractSampleAt

  const [state, setState] = useState<ResourceState<T>>(() =>
    coordinator.getState<T>(scopeKey, resourceKey),
  )

  useEffect(() => {
    setState(coordinator.getState<T>(scopeKey, resourceKey))
    return coordinator.subscribe(scopeKey, resourceKey, () => {
      setState(coordinator.getState<T>(scopeKey, resourceKey))
    })
  }, [coordinator, scopeKey, resourceKey])

  const refresh = useCallback(
    (force = true) =>
      coordinator.fetch<T>({
        scopeKey,
        resourceKey,
        fetcher: (sig) => fetcherRef.current(sig),
        extractSampleAt: (d) => (extractRef.current ? extractRef.current(d) : null),
        force,
        ttlMs,
      }),
    [coordinator, scopeKey, resourceKey, ttlMs],
  )

  useEffect(() => {
    if (!enabled || paused) return
    void refresh(false)
  }, [enabled, paused, refresh])

  return { ...state, refresh }
}
