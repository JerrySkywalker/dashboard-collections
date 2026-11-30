import type { Observation, ObservationQuality, ReadModel, StatusValue } from "./contracts.js";

type JsonRecord = Record<string, unknown>;

const qualities: readonly ObservationQuality[] = ["measured", "estimated", "stale", "unavailable", "unsupported"];
const statuses: readonly StatusValue[] = ["healthy", "degraded", "offline", "unknown", "pending"];
const MAX_ROWS = 1000;
const MAX_SAMPLES = 2000;
const MAX_TEXT = 4096;

function invalid(): never {
  throw new TypeError("Invalid observation payload");
}

export function record(value: unknown): JsonRecord {
  if (typeof value !== "object" || value === null || Array.isArray(value)) invalid();
  const prototype = Object.getPrototypeOf(value);
  if (prototype !== Object.prototype && prototype !== null) invalid();
  return value as JsonRecord;
}

export function text(value: unknown, maxLength = MAX_TEXT): string {
  if (typeof value !== "string" || value.length > maxLength) invalid();
  return value;
}

function label(value: unknown): string {
  return text(value, 256);
}

export function identifier(value: unknown): string {
  const result = text(value, 128);
  if (!result || result.trim() !== result || /[\x00-\x1f\x7f]/.test(result)) invalid();
  return result;
}

export function amount(value: unknown): number | null {
  if (value === null) return value;
  if (typeof value !== "number" || !Number.isFinite(value)) invalid();
  return value;
}

export function parseTime(value: unknown): number | undefined {
  if (typeof value !== "string" || value.length > 35) return undefined;
  const match = /^(\d{4})-(\d\d)-(\d\d)T(\d\d):(\d\d):(\d\d)(?:\.\d{1,9})?(?:Z|[+-]\d\d:\d\d)$/.exec(value);
  if (!match) return undefined;
  const [year, month, day, hour, minute, second] = match.slice(1).map(Number);
  const lastDay = new Date(Date.UTC(2000 + (year - 2000) % 400, month, 0)).getUTCDate();
  if (month < 1 || month > 12 || day < 1 || day > lastDay || hour > 23 || minute > 59 || second > 59) return undefined;
  const result = Date.parse(value);
  return Number.isFinite(result) ? result : undefined;
}

export function timestamp(value: unknown): string {
  const parsed = parseTime(value);
  if (parsed === undefined) invalid();
  return new Date(parsed).toISOString();
}

function timeZone(value: unknown): string {
  const name = text(value, 100);
  return new Intl.DateTimeFormat("en", { timeZone: name }).resolvedOptions().timeZone;
}

function choice<T extends string>(value: unknown, allowed: readonly T[]): T {
  if (typeof value !== "string" || !allowed.includes(value as T)) invalid();
  return value as T;
}

export function list(value: unknown, max = MAX_ROWS): unknown[] {
  if (!Array.isArray(value) || value.length > max) invalid();
  return value;
}

function opt(input: JsonRecord, key: string, parse: (value: unknown) => unknown): JsonRecord {
  return input[key] === undefined ? {} : { [key]: parse(input[key]) };
}

function unique<T>(values: T[], getKey: (value: T) => string): T[] {
  if (new Set(values.map(getKey)).size !== values.length) invalid();
  return values;
}

function safeLink(value: unknown): string {
  const href = text(value, 2048);
  if (href.trim() !== href || /[\\\x00-\x20\x7f]/.test(href)) invalid();
  if (href.startsWith("/") && !href.startsWith("//")) return href;
  const url = new URL(href);
  if (url.protocol !== "https:" || url.username || url.password) invalid();
  return href;
}

function scalar(value: unknown): string | number | boolean | null {
  if (typeof value === "boolean") return value;
  if (typeof value === "string") return text(value, 1024);
  return amount(value);
}

function validateWorkflow(nodes: { id: string }[], edges: { from: string; to: string }[]) {
  const graph = new Map(nodes.map(({ id }) => [id, { incoming: 0, outgoing: [] as string[] }]));
  for (const { from, to } of edges) {
    const origin = graph.get(from);
    const target = graph.get(to);
    if (!origin || !target) invalid();
    origin.outgoing.push(to);
    target.incoming += 1;
  }
  const queue: string[] = [];
  for (const [id, { incoming }] of graph) {
    if (!incoming) queue.push(id);
  }
  for (let head = 0; head < queue.length; head += 1) {
    for (const next of graph.get(queue[head])!.outgoing) {
      const target = graph.get(next)!;
      target.incoming -= 1;
      if (target.incoming === 0) queue.push(next);
    }
  }
  if (queue.length !== nodes.length) invalid();
}

export function decodeReadModel(value: unknown): ReadModel {
  const input = record(value);
  switch (input.kind) {
    case "metric":
      return { kind: input.kind, value: amount(input.value), ...opt(input, "unit", label),
        ...opt(input, "previous", amount), ...opt(input, "label", label) };
    case "series": {
      let pointsLeft = MAX_SAMPLES;
      const series = list(input.series, 32).map((row) => {
        const entry = record(row);
        const samples = list(entry.points, pointsLeft);
        pointsLeft -= samples.length;
        const points = samples.map((point) => {
          const sample = record(point);
          return { at: timestamp(sample.at), value: amount(sample.value), ...opt(sample, "label", label) };
        });
        return { id: identifier(entry.id), label: label(entry.label), points: unique(points, ({ at }) => at) };
      });
      return { kind: input.kind, series: unique(series, ({ id }) => id),
        ...opt(input, "unit", label), ...opt(input, "timeZone", timeZone) };
    }
    case "quota": {
      const windows = list(input.windows, 32).map((row) => {
        const entry = record(row);
        const used = amount(entry.used);
        const limit = amount(entry.limit);
        if ((used !== null && used < 0) || (limit !== null && limit < 0)) invalid();
        return { id: identifier(entry.id), label: label(entry.label), used, limit,
          unit: identifier(entry.unit), ...opt(entry, "resetsAt", timestamp) };
      });
      return { kind: input.kind, windows: unique(windows, ({ id }) => id) };
    }
    case "status": {
      const rows = list(input.items).map((row) => {
        const entry = record(row);
        return { id: identifier(entry.id), label: label(entry.label), status: choice(entry.status, statuses),
          ...opt(entry, "detail", text), ...opt(entry, "href", safeLink) };
      });
      return { kind: input.kind, items: unique(rows, ({ id }) => id) };
    }
    case "events": {
      const rows = list(input.items).map((row) => {
        const entry = record(row);
        return { id: identifier(entry.id), title: label(entry.title), at: timestamp(entry.at),
          ...opt(entry, "detail", text), ...opt(entry, "status", (v) => choice(v, statuses)) };
      });
      return { kind: input.kind, items: unique(rows, ({ id }) => id), ...opt(input, "timeZone", timeZone) };
    }
    case "goal": {
      const rows = list(input.items).map((row) => {
        const entry = record(row);
        const progress = amount(entry.progress);
        if (progress !== null && (progress < 0 || progress > 100)) invalid();
        return { id: identifier(entry.id), title: label(entry.title), status: choice(entry.status, statuses),
          progress, ...opt(entry, "detail", text) };
      });
      return { kind: input.kind, items: unique(rows, ({ id }) => id) };
    }
    case "workflow": {
      const nodes = unique(list(input.nodes).map((row) => {
        const entry = record(row);
        return { id: identifier(entry.id), label: label(entry.label), status: choice(entry.status, statuses) };
      }), ({ id }) => id);
      const edges = unique(list(input.edges, 2000).map((row) => {
        const entry = record(row);
        return { from: identifier(entry.from), to: identifier(entry.to) };
      }), ({ from, to }) => JSON.stringify([from, to]));
      validateWorkflow(nodes, edges);
      return { kind: input.kind, nodes, edges };
    }
    case "links": {
      const rows = list(input.items).map((row) => {
        const entry = record(row);
        return { id: identifier(entry.id), label: label(entry.label), href: safeLink(entry.href), ...opt(entry, "detail", text) };
      });
      return { kind: input.kind, items: unique(rows, ({ id }) => id) };
    }
    case "table": {
      const columns = unique(list(input.columns, 32).map((row) => {
        const entry = record(row);
        const key = identifier(entry.key);
        if (key === "__proto__" || key === "constructor" || key === "prototype") invalid();
        return { key, label: label(entry.label) };
      }), ({ key }) => key);
      const rows = list(input.rows).map((row) => {
        const entry = record(row);
        return Object.fromEntries(columns.map(({ key }) => [key, Object.hasOwn(entry, key) ? scalar(entry[key]) : null]));
      });
      return { kind: input.kind, columns, rows };
    }
    case "markdown":
      return { kind: input.kind, text: text(input.text, 16_384) };
    default:
      return invalid();
  }
}

export function decodeObservation(value: unknown): Observation | undefined {
  try {
    const input = record(value);
    const quality = choice(input.quality, qualities);
    const sourceId = identifier(input.sourceId);
    const observedAt = input.observedAt === undefined ? {} : { observedAt: timestamp(input.observedAt) };
    const receivedAt = input.receivedAt === undefined ? {} : { receivedAt: timestamp(input.receivedAt) };
    const issue = input.issue && record(input.issue).code === "synthetic-fixture" ? { issue: { code: "synthetic-fixture" } } : {};
    if (quality === "unsupported" || quality === "unavailable") {
      return { sourceId, quality, ...observedAt, ...receivedAt };
    }
    return { sourceId, quality, ...observedAt, ...receivedAt, ...issue, model: decodeReadModel(input.model) };
  } catch {
    return undefined;
  }
}
