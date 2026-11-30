/**
 * Server-only transport assembly. A deployment supplies the HTTPS sender that
 * enforces DNS and egress policy at connection time, plus any request headers.
 */
import { normalizeEtag, SourceFailure, withAbort } from "./data.js";
import { relativeSourcePath } from "./integrations.js";
import type { ReadTransport } from "./integrations.js";

export interface ServerRoute {
  path: string;
  parameters?: readonly string[];
}

export interface ServerTransportOptions {
  origin: string;
  routes: readonly ServerRoute[];
  maxResponseBytes?: number;
  // The sender owns trusted credential references and must deny redirects before following them.
  send(url: URL, init: { method: "GET"; headers: Headers; signal: AbortSignal; redirect: "error" }): Promise<Response>;
}

const responseHeaders = ["etag", "retry-after", "x-ratelimit-reset", "x-ratelimit-remaining", "link"] as const;

async function readJson(response: Response, maximum: number, signal: AbortSignal): Promise<unknown> {
  const contentType = response.headers.get("content-type")?.split(";", 1)[0]?.trim();
  if (!contentType || !/^\s*application\/(?:json|[\w.+-]+\+json)\s*$/i.test(contentType)) throw new SourceFailure("invalid");
  const contentLength = response.headers.get("content-length");
  if (contentLength && (!/^\d+$/.test(contentLength) || Number(contentLength) > maximum)) throw new SourceFailure("invalid");
  if (!response.body) throw new SourceFailure("invalid");

  const reader = response.body.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let raw = "";
  let length = 0;
  let finished = false;
  try {
    while (true) {
      const next = await withAbort(reader.read(), signal);
      if (next.done) break;
      length += next.value.byteLength;
      if (length > maximum) throw new SourceFailure("invalid");
      raw += decoder.decode(next.value, { stream: true });
    }
    raw += decoder.decode();
    finished = true;
    return JSON.parse(raw);
  } catch (error) {
    signal.throwIfAborted();
    if (error instanceof SourceFailure) throw error;
    throw new SourceFailure("invalid");
  } finally {
    if (finished) reader.releaseLock();
    else void reader.cancel().catch(() => undefined).finally(() => reader.releaseLock());
  }
}

export function createServerReadTransport(options: ServerTransportOptions): ReadTransport {
  if (typeof window !== "undefined") throw new TypeError("This transport can only run on the server");
  const base = new URL(options.origin);
  if (base.protocol !== "https:" || base.username || base.password || base.pathname !== "/" || base.search || base.hash) {
    throw new TypeError("Source origin must be a single approved HTTPS origin");
  }
  const maxResponseBytes = options.maxResponseBytes ?? 512_000;
  if (!Number.isSafeInteger(maxResponseBytes) || maxResponseBytes < 1 || maxResponseBytes > 2_000_000) {
    throw new RangeError("Invalid source response budget");
  }
  const allowed = new Map<string, Set<string>>();
  for (const route of options.routes) {
    const path = relativeSourcePath(route.path);
    const parameters = route.parameters ?? [];
    if (allowed.has(path) || parameters.some((key) => !/^[A-Za-z][A-Za-z0-9_-]{0,39}$/.test(key))) {
      throw new TypeError("Invalid or duplicate source route");
    }
    allowed.set(path, new Set(parameters));
  }

  return async ({ path, query, ifNoneMatch, signal }) => {
    signal.throwIfAborted();
    const allowedParameters = allowed.get(path);
    if (!allowedParameters) throw new SourceFailure("denied");
    const url = new URL(path, base);
    for (const [key, value] of Object.entries(query ?? {})) {
      if (!allowedParameters.has(key) || typeof value !== "string" || value.length > 1024 || /[\x00-\x1f\x7f]/.test(value)) {
        throw new SourceFailure("denied");
      }
      url.searchParams.set(key, value);
    }
    const headers = new Headers({ accept: "application/json" });
    const tag = normalizeEtag(ifNoneMatch);
    if (tag) headers.set("if-none-match", tag);
    const response = await withAbort(options.send(url, { method: "GET", headers, redirect: "error", signal }), signal);
    try {
      if (response.redirected || (response.url && response.url !== url.href)) throw new SourceFailure("denied");
      const selectedHeaders = new Headers();
      for (const key of responseHeaders) {
        const value = response.headers.get(key);
        if (value !== null && value.length <= 8192) selectedHeaders.set(key, value);
      }
      if (response.status !== 200) return { status: response.status, headers: selectedHeaders };
      const body = await readJson(response, maxResponseBytes, signal);
      return { status: response.status, headers: selectedHeaders, body };
    } finally {
      if (response.body && !response.body.locked) void response.body.cancel().catch(() => undefined);
    }
  };
}
