import { deepEqual, equal, ok, rejects, throws } from "node:assert/strict";
import { test } from "node:test";
import type { Observation } from "../src/contracts.js";
import { normalizeRange, QueryClient, SourceFailure, SourceRegistry } from "../src/data.js";
import type { SourceAdapter, SourceReadContext, SourceReadResponse } from "../src/data.js";
import { createBeszelAdapter, createGenericAdapter, createGithubAdapter, createNotificationFixtureAdapter,
  createNotificationSummaryAdapter, createTokenUsageAdapter } from "../src/integrations.js";
import type { ReadTransportRequest } from "../src/integrations.js";
import { decodeObservation } from "../src/observation.js";
import { createServerReadTransport } from "../src/server.js";
import { parseServerEvents, watchSource } from "../src/stream.js";
import type { ServerEvent } from "../src/stream.js";

const iso = "2026-01-01T09:00:00.000Z";
const start = "2026-01-01T00:00:00.000Z";
const end = "2026-02-01T00:00:00.000Z";
const signal = () => new AbortController().signal;
const response = (body: unknown, headers: Record<string, string> = {}, status = 200) => ({ status, headers: new Headers(headers), body });

function metric(sourceId = "sample", value: number | null = 4): Observation {
  return { sourceId, quality: "measured", observedAt: iso, model: { kind: "metric", value, unit: "count" } };
}

function source(id: string, read: SourceAdapter["read"]): SourceAdapter {
  return { descriptor: { id, version: "fixture-v1", capabilities: ["metric"] }, read };
}

function query(sourceId = "sample") {
  return { sourceId, capability: "metric" } as const;
}

test("validates all supported read-model variants and preserves explicit unknown values", () => {
  const models = [
    { kind: "metric", value: null, previous: 0 },
    { kind: "series", timeZone: "UTC", series: [{ id: "one", label: "Series", points: [{ at: iso, value: null }] }] },
    { kind: "quota", windows: [{ id: "month", label: "Month", limit: null, used: 0, unit: "requests" }] },
    { kind: "status", items: [{ id: "server", label: "Sample", status: "unknown" }] },
    { kind: "events", items: [{ id: "pr", title: "Build", at: iso }] },
    { kind: "goal", items: [{ id: "demo-goal", title: "Demo", progress: null, status: "pending" }] },
    { kind: "workflow", nodes: [{ id: "one", label: "Node", status: "unknown" }], edges: [] },
    { kind: "links", items: [{ id: "one", label: "Support", href: "/docs" }] },
    { kind: "table", columns: [{ key: "count", label: "Count" }], rows: [{ count: 0 }, {}] },
    { kind: "markdown", text: "Ordinary text" },
  ];
  for (const model of models) {
    equal(decodeObservation({ ...metric(), model })?.model?.kind, model.kind);
  }
  deepEqual(decodeObservation({ ...metric("sample", null), unexpected: "ignore-me" }), metric("sample", null));
  deepEqual(decodeObservation({ ...metric(), model: models[8] })?.model, { ...models[8], rows: [{ count: 0 }, { count: null }] });
});

test("rejects malformed observations, duplicate metrics, unbounded ranges and invalid dates", () => {
  equal(decodeObservation(metric("sample", Infinity)), undefined);
  equal(decodeObservation({ ...metric(), observedAt: "2026-02-30T00:00:00Z" }), undefined);
  equal(decodeObservation({ ...metric(), model: { kind: "series", series: [
    { id: "usage", label: "Usage", points: [{ at: iso, value: 0 }, { at: iso, value: 1 }] },
  ] } }), undefined);
  equal(decodeObservation({ ...metric(), model: { kind: "workflow",
    nodes: [{ id: "task", label: "Task", status: "pending" }], edges: [{ from: "task", to: "task" }],
  } }), undefined);
  throws(() => normalizeRange({ start, end: "2026-02-02T00:00:00.000Z" }), RangeError);
  throws(() => normalizeRange({ start, end, limit: 0 }), RangeError);
  deepEqual(normalizeRange({ start: "2026-01-01T01:00:00.000+01:00", end, limit: 2 }), { start, end, limit: 2 });
});

test("coalesces simultaneous requests, revalidates with ETag, and protects the cache from caller mutation", async () => {
  let requests = 0;
  let now = Date.parse(iso);
  const contexts: SourceReadContext[] = [];
  const registry = new SourceRegistry().register(source("sample", async (_input, context) => {
    requests += 1;
    contexts.push(context);
    return requests === 1 ? { kind: "observation", payload: metric(), etag: '"etag-one"' } : { kind: "not-modified" };
  }));
  const client = new QueryClient(registry, { now: () => now, freshMs: 10 });
  const [a, b] = await Promise.all([client.query(query()), client.query(query())]);
  equal(requests, 1);
  deepEqual(a, b);
  if (a.model?.kind === "metric") a.model.value = 999;
  deepEqual((await client.query(query())).model, metric().model);
  now += 10;
  const revalidated = await client.query(query());
  equal(requests, 2);
  equal(contexts[1].ifNoneMatch, '"etag-one"');
  equal(revalidated.receivedAt, iso);
  deepEqual(revalidated.model, metric().model);
});

test("bounds stale last-known data, honors retry-after, and isolates outage from another source", async () => {
  let requests = 0;
  let now = Date.parse(iso);
  const registry = new SourceRegistry()
    .register(source("sample", async () => {
      requests += 1;
      if (requests > 1) throw new SourceFailure("rate-limit", 100);
      return { kind: "observation", payload: metric(), etag: '"etag-one"' };
    }))
    .register(source("independent", async () => ({ kind: "observation", payload: metric("independent") })));
  const client = new QueryClient(registry, { now: () => now, freshMs: 10, staleMs: 50, retryBaseMs: 20 });
  equal((await client.query(query())).quality, "measured");
  now += 10;
  equal((await client.query(query())).quality, "stale");
  equal((await client.query(query("independent"))).quality, "measured");
  now += 41;
  deepEqual(await client.query(query()), { sourceId: "sample", quality: "unavailable" });
  equal(requests, 2);
  now += 59;
  equal((await client.query(query())).quality, "unavailable");
  equal(requests, 3);
});

test("authorization loss evicts stale data, and unsupported differs from unavailable", async () => {
  let denied = false;
  const registry = new SourceRegistry().register(source("sample", async () => {
    if (denied) throw new SourceFailure("denied");
    return { kind: "observation", payload: metric() };
  }));
  const client = new QueryClient(registry, { freshMs: 0 });
  equal((await client.query(query())).quality, "measured");
  denied = true;
  deepEqual(await client.query(query()), { sourceId: "sample", quality: "unavailable" });
  deepEqual(await client.query({ sourceId: "sample", capability: "series" }), { sourceId: "sample", quality: "unsupported" });
});

test("one widget cancellation preserves another subscriber while last cancellation releases pending work", async () => {
  let finish!: (value: SourceReadResponse) => void;
  let connection: AbortSignal | undefined;
  const registry = new SourceRegistry().register(source("sample", async (_query, context) => {
    connection = context.signal;
    return new Promise((resolve) => { finish = resolve; });
  }));
  const client = new QueryClient(registry, { freshMs: 0 });
  const one = new AbortController();
  const two = new AbortController();
  const first = client.query(query(), one.signal);
  const second = client.query(query(), two.signal);
  await Promise.resolve();
  one.abort();
  await rejects(first, { name: "AbortError" });
  equal(connection?.aborted, false);
  finish({ kind: "observation", payload: metric() });
  equal((await second).quality, "measured");
  const lone = new AbortController();
  const third = client.query(query(), lone.signal);
  await Promise.resolve();
  lone.abort();
  await rejects(third, { name: "AbortError" });
  equal(connection?.aborted, true);
  equal(client.stats.inFlight, 0);
});

test("bounded cache, connection budget and client clearing preserve principal isolation", async () => {
  const registry = new SourceRegistry()
    .register(source("one", async () => new Promise(() => undefined)))
    .register(source("two", async () => ({ kind: "observation", payload: metric("two") })))
    .register(source("three", async () => ({ kind: "observation", payload: metric("three") })));
  const client = new QueryClient(registry, { maxEntries: 1, maxInFlight: 1 });
  const pending = client.query(query("one"));
  equal((await client.query(query("two"))).quality, "unavailable");
  client.clear();
  await rejects(pending, { name: "AbortError" });
  await client.query(query("two"));
  await client.query(query("three"));
  deepEqual(client.stats, { entries: 1, inFlight: 0 });
});

test("query times out even when the transport neglects cancellation", async () => {
  const keepProcessAlive = setInterval(() => undefined, 50);
  try {
    const registry = new SourceRegistry().register(source("sample", async () => new Promise(() => undefined)));
    const client = new QueryClient(registry, { timeoutMs: 10 });
    deepEqual(await client.query(query()), { sourceId: "sample", quality: "unavailable" });
  } finally {
    clearInterval(keepProcessAlive);
  }
});

test("normalizes SSE framing across chunk boundaries and stops replay on reset", async () => {
  async function* chunks() {
    yield "\uFEFF: ping\r";
    yield "\nid: event-1\r\nevent: observation\r\ndata: line one\r\n";
    yield "data: line two\r\nretry: 17\r\n\r\nevent: reset\n\n";
  }
  const frames: ServerEvent[] = [];
  for await (const frame of parseServerEvents(chunks())) frames.push(frame);
  deepEqual(frames, [
    { event: "heartbeat", data: "" },
    { event: "observation", id: "event-1", data: "line one\nline two", retry: 17 },
    { event: "reset", data: "" },
  ]);

  const cursor: Array<string | undefined> = [];
  const observations: Observation[] = [];
  const delays: number[] = [];
  const done = new AbortController();
  let resets = 0;
  const valid = { event: "observation", id: "event-1", data: JSON.stringify(metric()) };

  await watchSource({ sourceId: "sample", signal: done.signal, baseDelayMs: 2, maxDelayMs: 20,
    open: async ({ lastEventId }) => {
      cursor.push(lastEventId);
      return (async function* () {
        if (cursor.length === 1) yield valid;
        else if (cursor.length === 2) {
          yield valid;
          yield { ...valid, id: "malformed", data: "{" };
          yield { event: "reset", data: "" };
        } else {
          yield { ...valid, id: "event-2" };
          done.abort();
        }
      })();
    },
    wait: async (ms) => { delays.push(ms); },
    onObservation: (value) => observations.push(value),
    onReset: () => { resets += 1; },
  });
  deepEqual(cursor, [undefined, "event-1", undefined]);
  deepEqual(delays, [2, 4]);
  equal(resets, 1);
  equal(observations.length, 2);
});

test("GitHub uses bounded same-path paging, deduplicates, and handles retry metadata", async () => {
  const calls: ReadTransportRequest[] = [];
  const adapter = createGithubAdapter({ sourceId: "sample", version: "test", repository: { owner: "sample", name: "project" },
    maxPages: 2,
    transport: async (request) => {
      calls.push(request);
      if (calls.length > 2) return response(null, { "retry-after": "10" }, 429);
      const one = { id: 1, title: "Draft", updated_at: iso, state: "open" };
      const rows = calls.length === 1 ? [one] : [one, { ...one, id: 2, title: "Review" }];
      return response(rows, { link: '<https://api.github.com/repositories/123/pulls?page=2>; rel="next"' });
    },
  });
  const result = await adapter.read({ sourceId: "sample", capability: "events" }, { signal: signal() });
  ok(result.kind === "observation");
  const model = decodeObservation(result.payload)?.model;
  ok(model?.kind === "events");
  equal(model.items.length, 2);
  deepEqual(calls.map(({ path, query }) => [path, query?.page]), [["/repos/sample/project/pulls", "1"], ["/repos/sample/project/pulls", "2"]]);
  await rejects(adapter.read({ sourceId: "sample", capability: "events" }, { signal: signal() }),
    (error) => error instanceof SourceFailure && error.reason === "rate-limit" && error.retryAfterMs === 10_000);
});

test("Beszel selects only normalized fields and explicitly shows a missing metric", async () => {
  let request: ReadTransportRequest | undefined;
  const adapter = createBeszelAdapter({ sourceId: "sample", version: "test", systemId: "system01",
    transport: async (value) => {
      request = value;
      return response({ items: [{ id: "system01", name: "Sample", status: "up", updated: "2026-01-01 09:00:00.000Z",
        privateField: "private payload" }] });
    },
  });
  const value = await adapter.read({ sourceId: "sample", capability: "status" }, { signal: signal() });
  ok(value.kind === "observation");
  deepEqual(decodeObservation(value.payload)?.model, { kind: "status", items: [{ id: "system01", label: "Sample", status: "healthy" }] });
  equal(request?.path, "/api/collections/systems/records");
  equal(request?.query?.fields, "id,name,status,updated");

  const history = createBeszelAdapter({ sourceId: "sample", version: "test", systemId: "system01",
    transport: async () => response({ items: [{ created: "2026-01-01 09:00:00.000Z", type: "1m", stats: {} }] }),
  });
  const series = await history.read({ sourceId: "sample", capability: "series", range: { start, end } }, { signal: signal() });
  ok(series.kind === "observation");
  const model = decodeObservation(series.payload)?.model;
  ok(model?.kind === "series");
  equal(model.series[0].points[0].value, null);
});

test("notification v1 projects metadata only and v2 is marked synthetic without a transport", async () => {
  const summary = createNotificationSummaryAdapter({ sourceId: "sample", version: "fixture-v1",
    transport: async () => response({ version: 1, items: [{ id: "item", at: iso, body: "do not project", title: "do not project" }] }),
  });
  const result = await summary.read({ sourceId: "sample", capability: "events" }, { signal: signal() });
  ok(result.kind === "observation");
  const summaryModel = decodeObservation(result.payload)?.model;
  ok(summaryModel?.kind === "events");
  deepEqual(summaryModel.items, [{ id: "item", at: iso, title: "Notification", status: "unknown" }]);

  const fixture = createNotificationFixtureAdapter("fixture", { mode: "synthetic", observedAt: iso,
    models: { goal: { kind: "goal", items: [{ id: "task", title: "Fixture", status: "pending", progress: null }] } },
  });
  const client = new QueryClient(new SourceRegistry().register(fixture));
  const value = await client.query({ sourceId: "fixture", capability: "goal" });
  equal(value.quality, "estimated");
  equal(value.issue?.code, "synthetic-fixture");
  equal((await client.query({ sourceId: "fixture", capability: "events" })).quality, "unsupported");
});

test("Token usage keeps currency, tokens and subscription windows separate", async () => {
  const calls: ReadTransportRequest[] = [];
  const adapter = createTokenUsageAdapter({ sourceId: "sample", version: "test", measure: "tokens", wire: "projection-v1",
    transport: async (request) => {
      calls.push(request);
      return response({ version: 1, unit: "tokens", value: null, previous: 0, observedAt: iso,
        quotaWindows: [{ id: "month", label: "Month", used: 2, limit: null, unit: "requests" }],
        points: [{ at: iso, value: 42 }] });
    },
  });
  const stat = await adapter.read(query(), { signal: signal() });
  const quota = await adapter.read({ sourceId: "sample", capability: "quota" }, { signal: signal() });
  await adapter.read({ sourceId: "sample", capability: "series", range: { start, end } }, { signal: signal() });
  ok(stat.kind === "observation" && quota.kind === "observation");
  deepEqual(decodeObservation(stat.payload)?.model, { kind: "metric", value: null, previous: 0, unit: "tokens" });
  equal(decodeObservation(quota.payload)?.model?.kind, "quota");
  deepEqual(calls.map(({ path }) => path), ["/api/stats", "/api/stats", "/api/history"]);
});

test("server-only transport reads configured HTTPS paths and rejects unconfigured requests and oversized data", async () => {
  const sent: string[] = [];
  const transport = createServerReadTransport({ origin: "https://source.example", routes: [{ path: "/metrics", parameters: ["capability"] }],
    maxResponseBytes: 256,
    send: async (url, init) => {
      sent.push(url.href);
      equal(init.method, "GET");
      equal(init.redirect, "error");
      equal(init.headers.has("authorization"), false);
      return Response.json(metric(), { headers: { etag: '"one"', "x-internal": "keep private" } });
    },
  });
  const adapter = createGenericAdapter({ sourceId: "sample", version: "1", path: "/metrics", capabilities: ["metric"], transport });
  ok((await adapter.read(query(), { signal: signal() })).kind === "observation");
  await rejects(transport({ path: "/different", signal: signal() }), { name: "SourceFailure" });
  await rejects(transport({ path: "/metrics", query: { unrecognized: "value" }, signal: signal() }), { name: "SourceFailure" });
  deepEqual(sent, ["https://source.example/metrics?capability=metric"]);
  const oversized = createServerReadTransport({ origin: "https://source.example", routes: [{ path: "/metrics" }], maxResponseBytes: 2,
    send: async () => Response.json(metric()) });
  await rejects(oversized({ path: "/metrics", signal: signal() }), { name: "SourceFailure" });
});

test("Hub usage adapter keeps unpriced totals unknown and overlays day labels without summing", async () => {
  const requests: ReadTransportRequest[] = [];
  const adapter = createTokenUsageAdapter({ sourceId: "sample", version: "fixture", measure: "cost", currency: "USD",
    now: () => Date.parse(iso) + 501,
    transport: async (request) => {
      requests.push(request);
      if (request.path.endsWith("/history")) return response({
        dailyTotals: [{ date: "2026-01-01", cost: 1 }],
        daily: [{ date: "2026-01-01", costUsd: 4 }, { date: "2026-01-02" }],
      });
      return response({
        updatedAt: iso, staleAfterMs: 500, periods: { today: { totalTokens: 120, costUsd: 0.42, unpricedTokens: 4 } },
        limits: { providers: [{ provider: "sample", windows: [
          { kind: "weekly", label: "Weekly", limitId: "requests", remainingPercent: 75, resetsAt: iso },
        ] }] },
      });
    },
  });
  const stats = await adapter.read(query(), { signal: signal() });
  ok(stats.kind === "observation");
  const stale = decodeObservation(stats.payload);
  equal(stale?.quality, "stale");
  deepEqual(stale?.model, { kind: "metric", unit: "USD", value: null });

  const range = { start, end };
  const history = await adapter.read({ sourceId: "sample", capability: "series", range }, { signal: signal() });
  ok(history.kind === "observation");
  const model = decodeObservation(history.payload)?.model;
  ok(model?.kind === "series");
  deepEqual(model.series[0].points, [
    { at: start, value: 4 },
    { at: "2026-01-02T00:00:00.000Z", value: null },
  ]);

  const quota = await adapter.read({ sourceId: "sample", capability: "quota" }, { signal: signal() });
  ok(quota.kind === "observation");
  const limit = decodeObservation(quota.payload)?.model;
  ok(limit?.kind === "quota");
  deepEqual(limit.windows[0], { id: "sample/weekly/requests", label: "Weekly", used: 25, limit: 100, unit: "%", resetsAt: iso });

  deepEqual(requests.map(({ query }) => query), [undefined, undefined, undefined]);
});
