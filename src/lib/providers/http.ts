/**
 * Shared upstream fetch helpers for providers: cached, coalesced, timeout-safe.
 * Auth tokens are only read from server env and are never returned in results.
 */
import { cachedFetch } from "@/lib/server/cache";
import { SsrfError, USER_AGENT, safeFetchText } from "@/lib/server/guard";
import { ProviderError } from "./types";

export interface FetchJsonOptions {
  /** Cache key; defaults to the URL. */
  key?: string;
  ttlSeconds: number;
  staleSeconds?: number;
  headers?: Record<string, string>;
  timeoutMs?: number;
  /** Optional validator; throw ProviderError when data is not usable. */
  validate?: (data: unknown) => void;
}

export async function fetchJson<T = unknown>(url: string, options: FetchJsonOptions): Promise<T> {
  const key = options.key ?? `http:${url}`;
  const stale = options.staleSeconds ?? Math.max(options.ttlSeconds * 4, 3600);
  return cachedFetch<T>(key, options.ttlSeconds, stale, async () => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), Math.min(options.timeoutMs ?? 6000, 10000));
    let response: Response;
    try {
      response = await fetch(url, {
        headers: {
          "User-Agent": USER_AGENT,
          Accept: "application/json",
          ...options.headers,
        },
        cache: "no-store",
        signal: controller.signal,
      });
    } catch (error) {
      clearTimeout(timeout);
      if (error instanceof Error && (error.name === "AbortError" || error.name === "TimeoutError")) {
        throw new ProviderError("upstream timeout", 504);
      }
      throw new ProviderError("upstream unreachable", 502);
    }
    clearTimeout(timeout);

    if (!response.ok) {
      if (response.status === 404) throw new ProviderError("not found", 404);
      if (response.status === 401 || response.status === 403) {
        throw new ProviderError(response.status === 403 ? "rate limited" : "access denied", 502);
      }
      if (response.status === 429) throw new ProviderError("rate limited", 503);
      throw new ProviderError("upstream error", 502);
    }

    let data: unknown;
    try {
      const text = await response.text();
      // GitHub release lists with many assets can reach several MB.
      if (text.length > 8_000_000) throw new Error("too large");
      data = JSON.parse(text);
    } catch {
      throw new ProviderError("invalid upstream response", 502);
    }

    if (options.validate) options.validate(data);
    return data as T;
  });
}

/**
 * Fetch JSON from a user-controlled host (custom Gitea, Mastodon instances).
 * Runs SSRF checks on the URL and every redirect hop, with caching.
 */
export async function fetchGuardedJson<T = unknown>(
  url: string,
  options: { key?: string; ttlSeconds: number; staleSeconds?: number; headers?: Record<string, string>; timeoutMs?: number },
): Promise<T> {
  const key = options.key ?? `gjson:${url}`;
  const stale = options.staleSeconds ?? Math.max(options.ttlSeconds * 4, 3600);
  return cachedFetch<T>(key, options.ttlSeconds, stale, async () => {
    let result;
    try {
      result = await safeFetchText(url, {
        timeoutMs: options.timeoutMs ?? 6000,
        maxBytes: 512 * 1024,
        headers: options.headers,
      });
    } catch (error) {
      if (error instanceof SsrfError) {
        if (/timed out/i.test(error.message)) throw new ProviderError("upstream timeout", 504);
        if (/^Request failed/i.test(error.message)) throw new ProviderError("upstream unreachable", 502);
        throw error;
      }
      throw error;
    }
    if (result.status === 404) throw new ProviderError("not found", 404);
    if (result.status === 401 || result.status === 403) throw new ProviderError("access denied", 502);
    if (result.status === 429) throw new ProviderError("rate limited", 503);
    if (result.status < 200 || result.status >= 300) throw new ProviderError("upstream error", 502);
    try {
      return JSON.parse(result.text) as T;
    } catch {
      throw new ProviderError("invalid upstream response", 502);
    }
  });
}

export interface FetchTextOptions {
  key?: string;
  ttlSeconds: number;
  staleSeconds?: number;
  headers?: Record<string, string>;
  timeoutMs?: number;
  method?: string;
}

export interface FetchTextResult {
  status: number;
  headers: Headers;
  elapsedMs: number;
}

/** Raw HTTP probe used by monitoring providers. */
export async function fetchProbe(url: string, options: FetchTextOptions): Promise<FetchTextResult> {
  const key = options.key ?? `probe:${options.method ?? "GET"}:${url}`;
  const stale = options.staleSeconds ?? Math.max(options.ttlSeconds * 4, 120);
  return cachedFetch<{ status: number; elapsedMs: number }>(key, options.ttlSeconds, stale, async () => {
    const started = Date.now();
    const controller = new AbortController();
    const timeoutMs = Math.min(options.timeoutMs ?? 6000, 10000);
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    let status = 0;
    try {
      const response = await fetch(url, {
        method: options.method ?? "GET",
        headers: {
          "User-Agent": USER_AGENT,
          Accept: "*/*",
          ...options.headers,
        },
        redirect: "follow",
        cache: "no-store",
        signal: controller.signal,
      });
      status = response.status;
      // Drain a small amount of the body so the connection closes cleanly.
      try {
        await response.body?.cancel();
      } catch {
        // ignore
      }
    } catch (error) {
      if (error instanceof Error && (error.name === "AbortError" || error.name === "TimeoutError")) {
        throw new ProviderError("timeout", 504);
      }
      throw new ProviderError("unreachable", 502);
    } finally {
      clearTimeout(timer);
    }
    return { status, elapsedMs: Date.now() - started };
  }).then((result) => ({ status: result.status, elapsedMs: result.elapsedMs, headers: new Headers() }));
}

// ---------------------------------------------------------------------------
// Formatting helpers
// ---------------------------------------------------------------------------

/** 1284 -> "1,284"; 12840 -> "12.8k"; 1284000 -> "1.28m". */
export function formatCount(value: number): string {
  if (!Number.isFinite(value)) return "n/a";
  const abs = Math.abs(value);
  if (abs < 1000) return String(Math.round(value));
  if (abs < 10_000) return `${(value / 1000).toFixed(2).replace(/\.?0+$/, "")}k`;
  if (abs < 1_000_000) return `${(value / 1000).toFixed(1).replace(/\.0$/, "")}k`;
  if (abs < 10_000_000) return `${(value / 1_000_000).toFixed(2).replace(/\.?0+$/, "")}m`;
  if (abs < 1_000_000_000) return `${(value / 1_000_000).toFixed(1).replace(/\.0$/, "")}m`;
  return `${(value / 1_000_000_000).toFixed(1).replace(/\.0$/, "")}b`;
}

/** Exact integer with thousand separators, e.g. "1,284". */
export function formatInteger(value: number): string {
  if (!Number.isFinite(value)) return "n/a";
  return Math.round(value).toLocaleString("en-US");
}

export function formatDuration(ms: number): string {
  if (!Number.isFinite(ms) || ms < 0) return "n/a";
  if (ms < 1000) return `${Math.round(ms)}ms`;
  if (ms < 60_000) return `${(ms / 1000).toFixed(ms < 10_000 ? 2 : 1).replace(/\.?0+$/, "")}s`;
  return `${(ms / 60_000).toFixed(1).replace(/\.0$/, "")}m`;
}

export function asRecord(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

export function asNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "") {
    const n = Number(value);
    if (Number.isFinite(n)) return n;
  }
  return null;
}

export function asString(value: unknown): string | null {
  return typeof value === "string" ? value : null;
}

/** Read an env var as a trimmed string, or null. */
export function envValue(name: string): string | null {
  const value = process.env[name]?.trim();
  return value ? value : null;
}
