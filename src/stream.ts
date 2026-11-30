import type { Observation } from "./contracts.js";
import { decodeObservation } from "./observation.js";
import { SourceFailure, withAbort } from "./data.js";

export interface ServerEvent {
  event: string;
  data: string;
  id?: string;
  retry?: number;
}

export type EventSourceTransport = (options: {
  lastEventId?: string;
  signal: AbortSignal;
}) => Promise<AsyncIterable<ServerEvent>>;

export interface SourceStreamOptions {
  sourceId: string;
  signal: AbortSignal;
  open: EventSourceTransport;
  onObservation(observation: Observation): void;
  onReset(): void;
  baseDelayMs?: number;
  maxDelayMs?: number;
  idleMs?: number;
  wait?: (ms: number, signal: AbortSignal) => Promise<void>;
}

const MAX_REPLAY_IDS = 256;
const MAX_EVENT_LENGTH = 262_144;

function validId(value: string): boolean {
  return value.length <= 128 && !/[\x00-\x1f\x7f]/.test(value);
}

function validDelay(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0 && value <= 2_147_483_647;
}

function pause(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(signal.reason);
      return;
    }
    const onAbort = () => {
      clearTimeout(timer);
      reject(signal.reason);
    };
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    signal.addEventListener("abort", onAbort, { once: true });
  });
}

// The injected transport must pass Last-Event-ID when present and honor AbortSignal.
export async function watchSource(options: SourceStreamOptions): Promise<void> {
  const baseDelay = options.baseDelayMs ?? 500;
  const maxDelay = options.maxDelayMs ?? 30_000;
  const idleMs = options.idleMs ?? 60_000;
  if (!validDelay(baseDelay) || !validDelay(maxDelay) || baseDelay > maxDelay || !validDelay(idleMs)) {
    throw new RangeError("Invalid source stream timeout or backoff");
  }

  let lastEventId: string | undefined;
  let serverDelay = 0;
  let backoff = baseDelay;
  const wait = options.wait ?? pause;
  const seen = new Set<string>();

  while (!options.signal.aborted) {
    const connection = new AbortController();
    const signal = AbortSignal.any([options.signal, connection.signal]);
    let iterator: AsyncIterator<ServerEvent> | undefined;
    try {
      const stream = await withAbort(options.open({ ...(lastEventId === undefined ? {} : { lastEventId }), signal }),
        AbortSignal.any([signal, AbortSignal.timeout(idleMs)]));
      iterator = stream[Symbol.asyncIterator]();
      while (!signal.aborted) {
        const result = await withAbort(iterator.next(), AbortSignal.any([signal, AbortSignal.timeout(idleMs)]));
        if (result.done) break;
        const frame = result.value;
        if (validDelay(frame.retry)) serverDelay = frame.retry;
        // Retain no replay cursor after a replay gap. The client re-reads its snapshot.
        if (frame.event === "reset" || frame.event === "gap") {
          lastEventId = undefined;
          seen.clear();
          options.onReset();
          break;
        }
        if (frame.event !== "observation" && frame.event !== "message") continue;
        if (typeof frame.data !== "string" || frame.data.length === 0 || frame.data.length > MAX_EVENT_LENGTH) continue;
        const id = frame.id;
        if (id !== undefined && !validId(id)) continue;
        if (id && seen.has(id)) continue;
        let observation: Observation | undefined;
        try {
          observation = decodeObservation(JSON.parse(frame.data));
        } catch {
          // A malformed event cannot advance the cursor.
          continue;
        }
        if (!observation || observation.sourceId !== options.sourceId) continue;
        if (id !== undefined) {
          lastEventId = id || undefined;
          if (id) seen.add(id);
          else seen.clear();
          if (seen.size > MAX_REPLAY_IDS) {
            const oldest = seen.values().next();
            if (!oldest.done) seen.delete(oldest.value);
          }
        }
        backoff = baseDelay;
        options.onObservation(observation);
      }
    } catch (error) {
      if (error instanceof SourceFailure) {
        if (error.reason === "denied" || error.reason === "unsupported") throw error;
        if (validDelay(error.retryAfterMs)) serverDelay = Math.max(serverDelay, error.retryAfterMs);
      }
    } finally {
      connection.abort();
      // Closing the stream must not block reconnect when a host does not honor cancellation.
      void Promise.resolve(iterator?.return?.()).catch(() => undefined);
    }
    if (options.signal.aborted) break;
    try {
      await wait(Math.max(backoff, serverDelay), options.signal);
    } catch (error) {
      if (!options.signal.aborted) throw error;
    }
    backoff = Math.min(backoff * 2, maxDelay);
  }
}

// Parse UTF-8-decoded chunks from an SSE response. Reading and decoding bytes belongs to
// the transport, which can impose a network payload budget before passing chunks here.
export async function* parseServerEvents(chunks: AsyncIterable<string>): AsyncGenerator<ServerEvent> {
  let line = "";
  let kind = "message";
  let lines: string[] = [];
  let length = 0;
  let id: string | undefined;
  let retry: number | undefined;
  let skipLf = false;
  let initial = true;

  const readLine = (value: string): ServerEvent | undefined => {
    if (value === "") {
      const result = (lines.length || retry !== undefined || kind === "reset" || kind === "gap")
        ? { event: kind, data: lines.join("\n"), ...(id === undefined ? {} : { id }),
            ...(retry === undefined ? {} : { retry }) }
        : undefined;
      kind = "message";
      lines = [];
      length = 0;
      id = undefined;
      retry = undefined;
      return result;
    }
    if (value.startsWith(":")) return { event: "heartbeat", data: "" };

    const colon = value.indexOf(":");
    const field = colon === -1 ? value : value.slice(0, colon);
    const raw = colon === -1 ? "" : value.slice(colon + 1);
    const content = raw.startsWith(" ") ? raw.slice(1) : raw;
    switch (field) {
      case "event":
        kind = content || "message";
        break;
      case "data":
        length += content.length + 1;
        if (length > MAX_EVENT_LENGTH) throw new RangeError("SSE frame exceeded its limit");
        lines.push(content);
        break;
      case "id":
        if (validId(content)) id = content;
        break;
      case "retry":
        if (/^\d{1,10}$/.test(content) && validDelay(Number(content))) retry = Number(content);
        break;
    }
    return undefined;
  };

  for await (const chunk of chunks) {
    for (const character of chunk) {
      if (initial) {
        initial = false;
        if (character === "\uFEFF") continue;
      }
      if (skipLf) {
        skipLf = false;
        if (character === "\n") continue;
      }
      if (character === "\r" || character === "\n") {
        const frame = readLine(line);
        line = "";
        skipLf = character === "\r";
        if (frame !== undefined) yield frame;
      } else {
        line += character;
        if (line.length > MAX_EVENT_LENGTH) throw new RangeError("SSE line exceeded its limit");
      }
    }
  }
}
