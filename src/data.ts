import type { Observation, SourceCapability } from "./contracts.js";
import { decodeObservation, parseTime } from "./observation.js";

export interface SourceRange {
  start: string;
  end: string;
  limit?: number;
}

export interface SourceQuery {
  sourceId: string;
  capability: SourceCapability;
  range?: SourceRange;
}

export interface SourceDescriptor {
  id: string;
  version: string;
  capabilities: readonly SourceCapability[];
}

export interface SourceReadContext {
  signal: AbortSignal;
  ifNoneMatch?: string;
}

export type SourceReadResponse =
  | { kind: "observation"; payload: unknown; etag?: string }
  | { kind: "not-modified"; etag?: string };

export interface SourceAdapter {
  descriptor: SourceDescriptor;
  read(query: SourceQuery, context: SourceReadContext): Promise<SourceReadResponse>;
}

export type SourceFailureKind = "denied" | "invalid" | "rate-limit" | "timeout" | "unavailable" | "unsupported";

export class SourceFailure extends Error {
  readonly reason: SourceFailureKind;
  readonly retryAfterMs: number | undefined;

  constructor(reason: SourceFailureKind, retryAfterMs?: number) {
    super("Source read failed: " + reason);
    this.name = "SourceFailure";
    this.reason = reason;
    this.retryAfterMs = retryAfterMs;
  }
}

export class SourceRegistry {
  private readonly adapters = new Map<string, SourceAdapter>();

  register(adapter: SourceAdapter): this {
    const { id, version, capabilities } = adapter.descriptor;
    if (id.trim() !== id || !id || id.length > 128 || !version.trim() || capabilities.length === 0) {
      throw new TypeError("A source requires a stable ID, version and capabilities");
    }
    if (this.adapters.has(id) || new Set(capabilities).size !== capabilities.length) {
      throw new TypeError("Duplicate source ID or capability");
    }
    this.adapters.set(id, {
      descriptor: Object.freeze({ id, version, capabilities: Object.freeze([...capabilities]) }),
      read: adapter.read.bind(adapter),
    });
    return this;
  }

  get(id: string): SourceAdapter | undefined {
    return this.adapters.get(id);
  }

  list(): SourceDescriptor[] {
    return Array.from(this.adapters.values(), ({ descriptor }) => descriptor);
  }
}

export interface QueryOptions {
  freshMs?: number;
  staleMs?: number;
  timeoutMs?: number;
  retryBaseMs?: number;
  retryMaxMs?: number;
  maxEntries?: number;
  maxInFlight?: number;
  now?: () => number;
}

interface CachedObservation {
  observation?: Observation;
  etag?: string;
  lastGoodAt?: number;
  retryAt: number;
  failures: number;
}

interface PendingQuery {
  controller: AbortController;
  users: number;
  promise: Promise<Observation>;
}

export const MAX_RANGE_MS = 31 * 24 * 60 * 60 * 1000;
export const MAX_RANGE_POINTS = 2000;

export function normalizeRange(range: SourceRange): SourceRange {
  const start = parseTime(range.start);
  const end = parseTime(range.end);
  if (start === undefined || end === undefined || end <= start || end - start > MAX_RANGE_MS) {
    throw new RangeError("Source range must be ordered and at most 31 days");
  }
  if (range.limit !== undefined && (!Number.isSafeInteger(range.limit) || range.limit < 1 || range.limit > MAX_RANGE_POINTS)) {
    throw new RangeError("Source point limit is out of bounds");
  }
  return {
    start: new Date(start).toISOString(),
    end: new Date(end).toISOString(),
    ...(range.limit === undefined ? {} : { limit: range.limit }),
  };
}

function keyFor(query: SourceQuery): string {
  return JSON.stringify([query.sourceId, query.capability, query.range ?? null]);
}

function unavailable(sourceId: string): Observation {
  return { sourceId, quality: "unavailable" };
}

function nonnegative(value: number, field: string): number {
  if (!Number.isSafeInteger(value) || value < 0 || value > 2_147_483_647) throw new RangeError("Invalid " + field);
  return value;
}

export function withAbort<T>(operation: Promise<T>, signal: AbortSignal): Promise<T> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      void operation.catch(() => undefined);
      reject(signal.reason);
      return;
    }
    const onAbort = () => reject(signal.reason);
    signal.addEventListener("abort", onAbort, { once: true });
    void operation.then(resolve, reject).finally(() => signal.removeEventListener("abort", onAbort));
  });
}

// Scope one client to one authorization principal because its cache is shared by widget instances.
export class QueryClient {
  private readonly cache = new Map<string, CachedObservation>();
  private readonly pending = new Map<string, PendingQuery>();
  private readonly options: Required<QueryOptions>;

  private readonly registry: SourceRegistry;

  constructor(registry: SourceRegistry, options: QueryOptions = {}) {
    this.registry = registry;
    this.options = {
      freshMs: nonnegative(options.freshMs ?? 15_000, "freshMs"),
      staleMs: nonnegative(options.staleMs ?? 90_000, "staleMs"),
      timeoutMs: nonnegative(options.timeoutMs ?? 8_000, "timeoutMs"),
      retryBaseMs: nonnegative(options.retryBaseMs ?? 500, "retryBaseMs"),
      retryMaxMs: nonnegative(options.retryMaxMs ?? 30_000, "retryMaxMs"),
      maxEntries: nonnegative(options.maxEntries ?? 128, "maxEntries"),
      maxInFlight: nonnegative(options.maxInFlight ?? 16, "maxInFlight"),
      now: options.now ?? Date.now,
    };
    const settings = this.options;
    if (settings.freshMs > settings.staleMs || settings.timeoutMs === 0 || settings.retryBaseMs === 0 ||
        settings.retryBaseMs > settings.retryMaxMs || settings.maxEntries === 0 || settings.maxInFlight === 0) {
      throw new RangeError("Invalid source cache or retry limits");
    }
  }

  async query(input: SourceQuery, signal?: AbortSignal): Promise<Observation> {
    signal?.throwIfAborted();
    const adapter = this.registry.get(input.sourceId);
    if (!adapter || !adapter.descriptor.capabilities.includes(input.capability)) {
      return { sourceId: input.sourceId, quality: "unsupported" };
    }
    const query = input.range === undefined ? input : { ...input, range: normalizeRange(input.range) };
    const key = keyFor(query);
    const cached = this.cache.get(key);
    const now = this.options.now();

    if (cached !== undefined) {
      this.put(key, cached);
      if (cached.retryAt > now) return this.fallback(query, cached, now);
      if (cached.observation && cached.lastGoodAt !== undefined && now - cached.lastGoodAt < this.options.freshMs) {
        return structuredClone(cached.observation);
      }
    }

    let work = this.pending.get(key);
    if (!work) {
      if (this.pending.size >= this.options.maxInFlight) return this.fallback(query, cached, now);
      const controller = new AbortController();
      const promise = Promise.resolve().then(() => this.refresh(adapter, query, key, cached, controller.signal));
      work = { controller, promise, users: 0 };
      this.pending.set(key, work);
      const entry = work;
      const clear = () => {
        if (this.pending.get(key) === entry) this.pending.delete(key);
      };
      void promise.then(clear, clear);
    }

    work.users += 1;
    try {
      return structuredClone(await (signal ? withAbort(work.promise, signal) : work.promise));
    } finally {
      work.users -= 1;
      if (work.users === 0 && this.pending.get(key) === work) {
        this.pending.delete(key);
        work.controller.abort();
      }
    }
  }

  clear(): void {
    for (const work of this.pending.values()) work.controller.abort();
    this.pending.clear();
    this.cache.clear();
  }

  get stats(): { entries: number; inFlight: number } {
    return { entries: this.cache.size, inFlight: this.pending.size };
  }

  private put(key: string, value: CachedObservation): void {
    this.cache.delete(key);
    this.cache.set(key, value);
    while (this.cache.size > this.options.maxEntries) {
      const oldest = this.cache.keys().next();
      if (!oldest.done) this.cache.delete(oldest.value);
    }
  }

  private fallback(query: SourceQuery, cached: CachedObservation | undefined, now: number): Observation {
    if (cached?.observation?.model && cached.lastGoodAt !== undefined && now - cached.lastGoodAt <= this.options.staleMs) {
      return { ...structuredClone(cached.observation), quality: "stale" };
    }
    return unavailable(query.sourceId);
  }

  private async refresh(
    adapter: SourceAdapter,
    query: SourceQuery,
    key: string,
    cached: CachedObservation | undefined,
    callerSignal: AbortSignal,
  ): Promise<Observation> {
    callerSignal.throwIfAborted();
    const deadline = AbortSignal.timeout(this.options.timeoutMs);
    const signal = AbortSignal.any([callerSignal, deadline]);
    try {
      const response = await withAbort(adapter.read(query, { signal, ifNoneMatch: cached?.etag }), signal);
      callerSignal.throwIfAborted();
      const now = this.options.now();
      let observation: Observation;
      if (response.kind === "not-modified") {
        if (!cached?.observation?.model || cached.etag === undefined) throw new SourceFailure("invalid");
        observation = cached.observation;
      } else {
        const decoded = decodeObservation(response.payload);
        if (!decoded || decoded.sourceId !== query.sourceId || (decoded.model && decoded.model.kind !== query.capability)) throw new SourceFailure("invalid");
        if (decoded.quality === "unsupported") {
          this.cache.delete(key);
          return decoded;
        }
        if (decoded.quality === "unavailable") throw new SourceFailure("unavailable");
        if (decoded.quality === "stale") {
          // Repeated reports of stale source data must not reset its lifetime.
          const observed = parseTime(decoded.observedAt);
          const lastGoodAt = observed !== undefined && observed <= now ? observed : cached?.lastGoodAt;
          const entry = { observation: decoded, etag: undefined, lastGoodAt, retryAt: now + this.options.retryBaseMs, failures: 0 };
          this.put(key, entry);
          return this.fallback(query, entry, now);
        }
        observation = { ...decoded, receivedAt: new Date(now).toISOString() };
      }

      this.put(key, {
        observation,
        etag: normalizeEtag(response.etag) ?? (response.kind === "not-modified" ? cached?.etag : undefined),
        lastGoodAt: now,
        failures: 0,
        retryAt: 0,
      });
      return observation;
    } catch (error) {
      callerSignal.throwIfAborted();
      const now = this.options.now();
      if (error instanceof SourceFailure && error.reason === "unsupported") {
        this.cache.delete(key);
        return { sourceId: query.sourceId, quality: "unsupported" };
      }
      const failures = (cached?.failures ?? 0) + 1;
      const backoff = Math.min(this.options.retryBaseMs * 2 ** Math.min(failures - 1, 20), this.options.retryMaxMs);
      const duration = error instanceof SourceFailure && Number.isFinite(error.retryAfterMs) ? Math.max(0, error.retryAfterMs!) : 0;
      // Permission loss must evict data even when it would otherwise be eligible for stale delivery.
      const previous = error instanceof SourceFailure && error.reason === "denied" ? undefined : cached;
      this.put(key, { ...previous, failures, retryAt: now + Math.max(backoff, duration) });
      return this.fallback(query, previous, now);
    }
  }
}

export function normalizeEtag(value: string | undefined): string | undefined {
  return typeof value === "string" && value.length <= 256 && /^(?:W\/)?"[\x21\x23-\x7e]*"$/.test(value) ? value : undefined;
}
