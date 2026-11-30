import type { Observation, ReadModel, SourceCapability, StatusValue } from "./contracts.js";
import { normalizeEtag, normalizeRange, SourceFailure } from "./data.js";
import type { SourceAdapter, SourceQuery, SourceReadContext, SourceReadResponse, SourceRange } from "./data.js";
import { amount, decodeObservation, decodeReadModel, identifier, list, record, text, timestamp } from "./observation.js";

export interface ReadTransportRequest extends SourceReadContext {
  path: string;
  query?: Readonly<Record<string, string>>;
}

export interface ReadTransportResponse {
  status: number;
  headers: { get(name: string): string | null };
  body?: unknown;
}

// The host injects an already-authorized, read-only transport for each adapter.
export type ReadTransport = (request: ReadTransportRequest) => Promise<ReadTransportResponse>;

function responseHeader(response: ReadTransportResponse, name: string) {
  return response.headers.get(name) ?? undefined;
}

function checkResponse(response: ReadTransportResponse, now = Date.now()): void {
  if (response.status === 200 || response.status === 304) return;
  const retry = responseHeader(response, "retry-after");
  const retryDate = retry ? Date.parse(retry) : NaN;
  const reset = responseHeader(response, "x-ratelimit-reset");
  const remaining = responseHeader(response, "x-ratelimit-remaining");
  const limited = response.status === 429 || (response.status === 403 && (remaining === "0" || retry !== undefined));
  if (limited) {
    const retryAfter = retry && /^\d{1,10}$/.test(retry) ? Number(retry) * 1000 : retryDate - now;
    const resetAfter = reset && /^\d{1,10}$/.test(reset) ? Number(reset) * 1000 - now : 0;
    const retryDelay = Number.isFinite(retryAfter) ? retryAfter : 0;
    throw new SourceFailure("rate-limit", Math.max(0, retryDelay, resetAfter));
  }
  if (response.status === 401 || response.status === 403 || response.status === 404) throw new SourceFailure("denied");
  if (response.status === 501) throw new SourceFailure("unsupported");
  throw new SourceFailure("unavailable");
}

function observation(sourceId: string, model: ReadModel, observedAt?: string, etag?: string, quality: "measured" | "stale" = "measured"): SourceReadResponse {
  return { kind: "observation",
    payload: { sourceId, quality, model, ...(observedAt === undefined ? {} : { observedAt }) },
    ...(etag === undefined ? {} : { etag }) };
}

function unchanged(response: ReadTransportResponse): SourceReadResponse {
  const etag = safeEtag(response);
  return { kind: "not-modified", ...(etag === undefined ? {} : { etag }) };
}

function safeEtag(response: ReadTransportResponse): string | undefined {
  return normalizeEtag(responseHeader(response, "etag"));
}

function validated<T extends SourceCapability>(model: T, value: unknown): Extract<ReadModel, { kind: T }> {
  const result = decodeReadModel(value);
  if (result.kind !== model) throw new SourceFailure("invalid");
  return result as Extract<ReadModel, { kind: T }>;
}

function rangeQuery(range: SourceRange | undefined): Readonly<Record<string, string>> {
  if (!range) throw new SourceFailure("invalid");
  const { start, end, limit } = normalizeRange(range);
  return { start, end, ...(limit === undefined ? {} : { limit: String(limit) }) };
}

interface AdapterOptions {
  sourceId: string;
  version: string;
  transport: ReadTransport;
}

export interface TokenUsageOptions extends AdapterOptions {
  measure: "tokens" | "cost";
  currency?: string;
  period?: "today" | "week" | "month" | "allTime";
  wire?: "hub" | "projection-v1";
  now?: () => number;
}

function usageUnit(options: TokenUsageOptions): string {
  if (options.measure === "tokens") return "tokens";
  if (!options.currency || !/^[A-Z]{3}$/.test(options.currency)) throw new TypeError("Cost reads require an ISO currency code");
  return options.currency;
}

function decodeUsageNumber(value: unknown): number | null {
  const parsed = amount(value);
  if (parsed !== null && parsed < 0) throw new SourceFailure("invalid");
  return parsed;
}

function requireProjectionVersion(body: Record<string, unknown>) {
  if (body.version !== 1) throw new SourceFailure("unsupported");
}

function observedUsageFreshness(body: Record<string, unknown>, observedAt: string | undefined, now: number): "measured" | "stale" {
  const staleAfter = body.staleAfterMs;
  if (staleAfter === undefined || observedAt === undefined) return "measured";
  if (typeof staleAfter !== "number" || !Number.isSafeInteger(staleAfter) || staleAfter <= 0) {
    throw new SourceFailure("invalid");
  }
  return now - Date.parse(observedAt) >= staleAfter ? "stale" : "measured";
}

function knownUsage(value: unknown): number | null {
  return value === undefined ? null : decodeUsageNumber(value);
}

function measuredHubUsage(row: Record<string, unknown>, measure: TokenUsageOptions["measure"], history: boolean) {
  if (measure === "tokens") return knownUsage(history ? row.tokens ?? row.totalTokens : row.totalTokens);
  const unpriced = knownUsage(row.unpricedTokens);
  if (unpriced !== null && unpriced > 0) return null;
  return knownUsage(history ? row.cost ?? row.costUsd : row.costUsd);
}

function hubQuota(body: Record<string, unknown>): ReadModel {
  if (body.limits === undefined || body.limits === null) throw new SourceFailure("unsupported");
  const limits = record(body.limits);
  const windows = new Map<string, Record<string, unknown>>();
  for (const value of list(limits.providers, 32)) {
    const provider = record(value);
    const providerId = identifier(provider.provider);
    for (const item of list(provider.windows ?? [], 32)) {
      const window = record(item);
      const kind = identifier(window.kind);
      const id = [providerId, kind, window.limitId, window.productId].filter((part) => part !== undefined).join("/");
      const usedPercent = knownUsage(window.usedPercent);
      const remainingPercent = knownUsage(window.remainingPercent);
      const isPercent = (window.unit === "%" || window.unit === undefined) && (usedPercent !== null || remainingPercent !== null);
      const used = isPercent ? usedPercent ?? 100 - remainingPercent! : knownUsage(window.used);
      if (isPercent && (used === null || used < 0 || used > 100 || (remainingPercent !== null && remainingPercent > 100))) {
        throw new SourceFailure("invalid");
      }
      if (!windows.has(id)) windows.set(id, {
        id,
        label: window.label === undefined ? kind : text(window.label, 256),
        used,
        limit: isPercent ? 100 : knownUsage(window.limit),
        unit: isPercent ? "%" : window.currency ?? window.unit ?? "unknown",
        ...(window.resetsAt === undefined ? {} : { resetsAt: window.resetsAt }),
      });
    }
  }
  return validated("quota", { kind: "quota", windows: Array.from(windows.values()) });
}

function decodeHubUsage(options: TokenUsageOptions, capability: SourceCapability,
  body: Record<string, unknown>, range: SourceRange | undefined, etag?: string): SourceReadResponse {
  const unit = usageUnit(options);
  if (capability === "series") {
    if (!range) throw new SourceFailure("invalid");
    const bounds = normalizeRange(range);
    const sources = [body.dailyTotals, body.daily].filter((part) => part !== undefined);
    if (!sources.length) throw new SourceFailure("unsupported");
    const days = new Map<string, { at: string; value: number | null }>();
    for (const rows of sources) {
      for (const row of list(rows, 1000)) {
        const day = record(row);
        const date = text(day.date, 10);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new SourceFailure("invalid");
        const at = timestamp(date + "T00:00:00.000Z");
        if (at >= bounds.start && at < bounds.end) days.set(at, { at, value: measuredHubUsage(day, options.measure, true) });
      }
    }
    const points = Array.from(days.values()).sort((left, right) => left.at.localeCompare(right.at)).slice(-(bounds.limit ?? 2000));
    const model = validated("series", { kind: "series", unit, timeZone: "UTC", series: [
      { id: options.measure, label: options.measure, points },
    ] });
    return observation(options.sourceId, model, undefined, etag);
  }

  const observedAt = body.updatedAt === undefined ? undefined : timestamp(body.updatedAt);
  const now = (options.now ?? Date.now)();
  const quality = observedUsageFreshness(body, observedAt, now);
  if (capability === "quota") return observation(options.sourceId, hubQuota(body), observedAt, etag, quality);
  if (capability !== "metric") throw new SourceFailure("unsupported");
  const bucket = record(body.periods)[options.period ?? "today"];
  const value = bucket === undefined ? null : measuredHubUsage(record(bucket), options.measure, false);
  return observation(options.sourceId, {kind: "metric", value, unit}, observedAt, etag, quality);
}
// The documented Hub field family and explicit host projection have separate decoders.
export function createTokenUsageAdapter(options: TokenUsageOptions): SourceAdapter {
  const unit = usageUnit(options);
  if ((options.wire ?? "hub") === "hub" && unit !== "USD" && unit !== "tokens") throw new TypeError("Hub cost uses USD");
  return {
    descriptor: { id: options.sourceId, version: options.version, capabilities: ["metric", "series", "quota"] },
    async read(query, context) {
      const capability = query.capability;
      const path = capability === "series" ? "/api/history" : "/api/stats";
      const response = await options.transport({
        ...context, path,
        ...(options.wire === "projection-v1" ? { query: capability === "series" ? { ...rangeQuery(query.range), measure: options.measure } : { measure: options.measure } } : {}),
      });
      checkResponse(response);
      if (response.status === 304) return unchanged(response);
      const body = record(response.body);
      if (options.wire !== "projection-v1") return decodeHubUsage(options, capability, body, query.range, safeEtag(response));
      requireProjectionVersion(body);
      const observedAt = body.observedAt === undefined ? undefined : timestamp(body.observedAt);
      const etag = safeEtag(response);
      if (capability === "quota") {
        return observation(options.sourceId, validated("quota", { kind: "quota", windows: body.quotaWindows }), observedAt, etag);
      }
      if (body.unit !== unit) throw new SourceFailure("invalid");
      if (capability === "metric") {
        return observation(options.sourceId, {
          kind: "metric", value: decodeUsageNumber(body.value), unit,
          ...(body.previous === undefined ? {} : { previous: decodeUsageNumber(body.previous) }),
        }, observedAt, etag);
      }
      if (capability !== "series") throw new SourceFailure("unsupported");
      const bounds = normalizeRange(query.range!);
      const points = list(body.points, bounds.limit ?? 2000).map((entry) => {
        const stored = record(entry);
        const at = timestamp(stored.at);
        if (at < bounds.start || at >= bounds.end) throw new SourceFailure("invalid");
        return { at, value: decodeUsageNumber(stored.value) };
      });
      const model = validated("series", { kind: "series", unit, timeZone: "UTC",
        series: [{ id: options.measure, label: options.measure, points }] });
      return observation(options.sourceId, model, observedAt, etag);
    },
  };
}

export interface BeszelOptions extends AdapterOptions {
  systemId?: string;
  measure?: "cpu" | "memory";
  statusPageSize?: number;
  sampleType?: "1m" | "10m" | "20m" | "120m" | "480m";
}

function beszelState(value: unknown): StatusValue {
  if (value === "up") return "healthy";
  if (value === "down") return "offline";
  if (value === "pending") return "pending";
  if (value === "paused") return "unknown";
  return "unknown";
}

function pocketBaseTime(value: unknown): string {
  const raw = text(value, 35);
  return timestamp(raw.replace(" ", "T"));
}

function pocketBaseRecordList(response: ReadTransportResponse) {
  checkResponse(response);
  return list(record(response.body).items, 200);
}

function beszelPercent(value: unknown): number | null {
  if (value === undefined) return null;
  const result = amount(value);
  if (result !== null && (result < 0 || result > 100)) throw new SourceFailure("invalid");
  return result;
}

// Beszel exposes read-only PocketBase records. Minor versions may change field shape.
export function createBeszelAdapter(options: BeszelOptions): SourceAdapter {
  const { systemId } = options;
  if (systemId !== undefined && !/^[A-Za-z0-9]{1,32}$/.test(systemId)) throw new TypeError("Invalid Beszel record ID");
  const statusPageSize = options.statusPageSize ?? 30;
  if (!Number.isSafeInteger(statusPageSize) || statusPageSize < 1 || statusPageSize > 200) throw new RangeError("Invalid status page size");
  const measure = options.measure ?? "cpu";
  const sampleType = options.sampleType ?? "1m";
  if (!["1m", "10m", "20m", "120m", "480m"].includes(sampleType)) throw new TypeError("Invalid Beszel sample type");
  return {
    descriptor: { id: options.sourceId, version: options.version, capabilities: systemId ? ["status", "series"] : ["status"] },
    async read(query, context) {
      if (query.capability === "status") {
        const response = await options.transport({ ...context, path: "/api/collections/systems/records", query: {
          page: "1", perPage: String(statusPageSize), fields: "id,name,status,updated", sort: "id"
        } });
        if (response.status === 304) return unchanged(response);
        let observedAt: string | undefined;
        const items = pocketBaseRecordList(response).map((value) => {
          const row = record(value);
          if (row.updated !== undefined) {
            const updated = pocketBaseTime(row.updated);
            if (!observedAt || updated > observedAt) observedAt = updated;
          }
          return { id: identifier(row.id), label: text(row.name, 256), status: beszelState(row.status) };
        });
        return observation(options.sourceId, validated("status", { kind: "status", items }), observedAt, safeEtag(response));
      }
      if (query.capability !== "series" || systemId === undefined) throw new SourceFailure("unsupported");
      if (!query.range) throw new SourceFailure("invalid");
      const range = normalizeRange(query.range);
      const start = range.start.replace("T", " ");
      const end = range.end.replace("T", " ");
      const response = await options.transport({ ...context, path: "/api/collections/system_stats/records", query: {
        page: "1", perPage: String(Math.min(range.limit ?? 200, 200)), fields: "created,stats,type", sort: "-created",
        filter: 'system = "' + systemId + '" && type = "' + sampleType + '" && created >= "' + start + '" && created < "' + end + '"',
      } });
      if (response.status === 304) return unchanged(response);
      const points = pocketBaseRecordList(response).map((value) => {
        const row = record(value);
        if (row.type !== sampleType) throw new SourceFailure("invalid");
        const stats = record(row.stats);
        const at = pocketBaseTime(row.created);
        if (at < range.start || at >= range.end) throw new SourceFailure("invalid");
        return { at, value: beszelPercent(measure === "cpu" ? stats.cpu : stats.mp) };
      }).sort((left, right) => left.at.localeCompare(right.at));
      const model = validated("series", { kind: "series", unit: "%", timeZone: "UTC",
        series: [{ id: measure, label: measure, points }] });
      return observation(options.sourceId, model, points.at(-1)?.at, safeEtag(response));
    },
  };
}

export interface GithubOptions extends AdapterOptions {
  repository: { owner: string; name: string };
  feed?: "pulls" | "workflow-runs";
  maxPages?: number;
}

function githubBase(repository: GithubOptions["repository"]): string {
  const { owner, name } = repository;
  if (!/^[A-Za-z0-9-]{1,100}$/.test(owner) || !/^[A-Za-z0-9_.-]{1,100}$/.test(name) || name === "." || name === "..") {
    throw new TypeError("Invalid GitHub repository identity");
  }
  return "/repos/" + owner + "/" + name;
}

function hasNext(response: ReadTransportResponse): boolean {
  const link = responseHeader(response, "link");
  return !!link && link.length < 8192 && /(?:^|,)\s*<[^>]+>\s*;\s*rel="next"/.test(link);
}

function eventState(row: Record<string, unknown>): StatusValue {
  if (row.conclusion === "success") return "healthy";
  if (row.conclusion === "failure" || row.conclusion === "timed_out") return "degraded";
  if (row.status === "queued" || row.status === "in_progress" || row.state === "open") return "pending";
  return "unknown";
}

export function createGithubAdapter(options: GithubOptions): SourceAdapter {
  const base = githubBase(options.repository);
  const maxPages = options.maxPages ?? 2;
  if (!Number.isSafeInteger(maxPages) || maxPages < 1 || maxPages > 5) throw new RangeError("Invalid GitHub page budget");
  const mode = options.feed ?? "pulls";
  return {
    descriptor: { id: options.sourceId, version: options.version, capabilities: ["status", "events"] },
    async read(query, context) {
      if (query.capability === "status") {
        const response = await options.transport({ ...context, path: base });
        checkResponse(response);
        if (response.status === 304) return unchanged(response);
        const row = record(response.body);
        const id = amount(row.id);
        if (id === null || !Number.isSafeInteger(id)) throw new SourceFailure("invalid");
        const status = row.archived === true ? "offline" : "unknown";
        const model = validated("status", { kind: "status", items: [{ id: String(id), label: options.repository.name, status }] });
        return observation(options.sourceId, model, undefined, safeEtag(response));
      }
      if (query.capability !== "events") throw new SourceFailure("unsupported");
      const bounds = query.range === undefined ? undefined : normalizeRange(query.range);
      const limit = Math.min(bounds?.limit ?? maxPages * 30, maxPages * 30);
      const pages = bounds ? maxPages : Math.ceil(limit / 30);
      const conditional = pages === 1;
      const eventMap = new Map<string, { id: string; title: string; at: string; status: StatusValue }>();
      let etag: string | undefined;
      for (let page = 1; page <= pages; page += 1) {
        const response = await options.transport({ signal: context.signal,
          ...(conditional && context.ifNoneMatch ? { ifNoneMatch: context.ifNoneMatch } : {}),
          path: base + (mode === "pulls" ? "/pulls" : "/actions/runs"),
          query: {
            page: String(page), per_page: "30",
            ...(mode === "pulls" ? { state: "all", sort: "updated", direction: "desc" } : {}),
          },
        });
        checkResponse(response);
        if (response.status === 304) {
          if (!conditional) throw new SourceFailure("invalid");
          return unchanged(response);
        }
        etag = conditional ? safeEtag(response) : undefined;
        const body = mode === "pulls" ? response.body : record(response.body).workflow_runs;
        for (const entry of list(body, 30)) {
          const row = record(entry);
          const rawId = amount(row.id);
          if (rawId === null || !Number.isSafeInteger(rawId)) throw new SourceFailure("invalid");
          const id = String(rawId);
          const at = timestamp(row.updated_at ?? row.created_at);
          if (bounds && (at < bounds.start || at >= bounds.end)) continue;
          const title = text(mode === "pulls" ? row.title : row.display_title ?? row.name, 256);
          if (!eventMap.has(id)) eventMap.set(id, { id, title, at, status: eventState(row) });
        }
        if (!hasNext(response) || eventMap.size >= limit) break;
      }
      const items = [...eventMap.values()].sort((left, right) => right.at.localeCompare(left.at)).slice(0, limit);
      return observation(options.sourceId, validated("events", { kind: "events", timeZone: "UTC", items }), undefined, etag);
    },
  };
}

// A versioned summary is the only notification service v1 surface here. The adapter
// never asks for notification body, previews, replies, device records, or actions.
export function createNotificationSummaryAdapter(options: AdapterOptions): SourceAdapter {
  return {
    descriptor: { id: options.sourceId, version: options.version, capabilities: ["events"] },
    async read(query, context) {
      if (query.capability !== "events") throw new SourceFailure("unsupported");
      const response = await options.transport({
        ...context, path: "/v1/notification-summary",
        ...(query.range ? { query: rangeQuery(query.range) } : {}),
      });
      checkResponse(response);
      if (response.status === 304) return unchanged(response);
      const body = record(response.body);
      requireProjectionVersion(body);
      const items = list(body.items, 200).map((value) => {
        const row = record(value);
        return { id: identifier(row.id), title: "Notification", at: timestamp(row.at), status: eventState(row) };
      });
      return observation(options.sourceId, validated("events", { kind: "events", timeZone: "UTC", items }),
        body.observedAt === undefined ? undefined : timestamp(body.observedAt), safeEtag(response));
    },
  };
}

export interface NotificationV2Fixture {
  mode: "synthetic";
  observedAt: string;
  models: Partial<Record<"events" | "goal" | "workflow", ReadModel>>;
}

// There is deliberately no transport on the V2 fixture path.
export function createNotificationFixtureAdapter(sourceId: string, fixture: NotificationV2Fixture): SourceAdapter {
  if (fixture.mode !== "synthetic") throw new TypeError("Expected an explicitly synthetic notification fixture");
  const models = new Map<SourceCapability, ReadModel>();
  for (const kind of ["events", "goal", "workflow"] as const) {
    const value = fixture.models[kind];
    if (value !== undefined) models.set(kind, validated(kind, value));
  }
  const observedAt = timestamp(fixture.observedAt);
  return {
    descriptor: { id: sourceId, version: "2.0-synthetic", capabilities: [...models.keys()] },
    async read(query) {
      const model = models.get(query.capability);
      if (!model) throw new SourceFailure("unsupported");
      const payload: Observation = {
        sourceId, quality: "estimated", observedAt, model: structuredClone(model), issue: { code: "synthetic-fixture" },
      };
      return { kind: "observation", payload };
    },
  };
}

export interface GenericAdapterOptions extends AdapterOptions {
  path: string;
  capabilities: readonly SourceCapability[];
}

// Accept only a deploy-time relative path. No request fields can select a URL.
export function relativeSourcePath(path: string): string {
  if (!/^\/[A-Za-z0-9/_.-]{1,255}$/.test(path) || path.includes("//") ||
      path.split("/").some((segment) => segment === "." || segment === "..")) throw new TypeError("Invalid source path");
  return path;
}

export function createGenericAdapter(options: GenericAdapterOptions): SourceAdapter {
  const path = relativeSourcePath(options.path);
  return {
    descriptor: { id: options.sourceId, version: options.version, capabilities: options.capabilities },
    async read(query: SourceQuery, context) {
      const response = await options.transport({
        ...context, path,
        query: { capability: query.capability, ...(query.range ? rangeQuery(query.range) : {}) },
      });
      checkResponse(response);
      if (response.status === 304) return unchanged(response);
      const decoded = decodeObservation(response.body);
      if (!decoded || decoded.sourceId !== options.sourceId || (decoded.model && decoded.model.kind !== query.capability)) {
        throw new SourceFailure("invalid");
      }
      const etag = safeEtag(response);
      return { kind: "observation", payload: decoded, ...(etag === undefined ? {} : { etag }) };
    },
  };
}
