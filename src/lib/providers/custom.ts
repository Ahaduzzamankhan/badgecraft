/**
 * Custom integration providers: JSON endpoint, status indicator and counters.
 * User-supplied URLs go through SSRF protection (see server/guard.ts).
 */
import { cachedFetch, rawGet, rawIncrBy, rawSet } from "@/lib/server/cache";
import { SsrfError, safeFetchText } from "@/lib/server/guard";
import { optionalColor, sanitizeText } from "@/lib/badge/sanitizer";
import type { MetricMeta, MetricResult, Provider, ProviderMeta } from "./types";
import { ProviderError, ProviderParamError, requireParam } from "./types";
import { formatCount, formatInteger } from "./http";
import { probeTarget } from "./monitoring";

// ---------------------------------------------------------------------------
// JSON endpoint
// ---------------------------------------------------------------------------

const JSON_META: ProviderMeta = {
  id: "json",
  name: "Custom JSON API",
  category: "custom",
  description: "Render any value from a public JSON endpoint. SSRF-protected and cached.",
  docsUrl: "/docs#json",
  metrics: [
    {
      id: "json",
      name: "JSON value",
      description: "Pick a scalar value with a JSON pointer (or dot path).",
      params: [
        { name: "url", description: "Public http(s) URL of the JSON document.", example: "https://api.example.com/stats.json", required: true },
        { name: "pointer", description: "JSON pointer like /data/stars or dot path data.stars.", example: "/stargazers_count" },
        { name: "prefix", description: "Text before the value (max 8 chars).", example: "v" },
        { name: "suffix", description: "Text after the value (max 8 chars).", example: "+" },
        { name: "format", description: "auto, compact, integer or raw.", example: "compact" },
        { name: "color", description: "Value color as hex.", example: "#149B6B" },
        { name: "ttl", description: "Cache seconds, 30 to 86400. Default 300.", example: "300" },
      ],
      defaultLabel: "json",
      icon: "code",
      cacheSeconds: 300,
      example: [],
      exampleValue: "42",
    },
  ],
};

const POINTER_RE = /^[/.A-Za-z0-9_~@:-]{0,200}$/;
const FORMATS = new Set(["auto", "compact", "integer", "raw"]);

/** Extract a value using RFC 6901 JSON pointer or a simple dot path. */
export function extractPointer(data: unknown, pointer: string): unknown {
  if (!pointer) return data;
  const path = pointer.startsWith("/")
    ? pointer
        .split("/")
        .slice(1)
        .map((part) => part.replace(/~1/g, "/").replace(/~0/g, "~"))
    : pointer.split(".");
  let current: unknown = data;
  for (const key of path) {
    if (current === null || current === undefined) return undefined;
    if (Array.isArray(current)) {
      const index = Number(key);
      if (!Number.isInteger(index) || index < 0 || index >= current.length) return undefined;
      current = current[index];
    } else if (typeof current === "object") {
      current = (current as Record<string, unknown>)[key];
    } else {
      return undefined;
    }
  }
  return current;
}

/** Convert a JSON scalar into compact badge text. */
export function formatJsonScalar(value: unknown, format: string): string | null {
  if (value === null || value === undefined) return null;
  if (typeof value === "number" && Number.isFinite(value)) {
    if (format === "raw") return String(value);
    if (format === "compact") return formatCount(value);
    if (format === "integer") return formatInteger(value);
    return Math.abs(value) >= 10_000 ? formatCount(value) : formatInteger(value);
  }
  if (typeof value === "string") {
    const clean = sanitizeText(value, 64);
    return clean.length > 0 ? clean : null;
  }
  if (typeof value === "boolean") return value ? "true" : "false";
  return null;
}

export const jsonProvider: Provider = {
  meta: JSON_META,
  defaultMetric: "json",
  metric: (id) => (id === "json" ? JSON_META.metrics[0] ?? null : null),
  async fetch(_metricId, params): Promise<MetricResult> {
    const url = requireParam(params, "url");
    const pointer = (params.pointer ?? "").trim();
    if (pointer && !POINTER_RE.test(pointer)) throw new ProviderParamError("invalid pointer");
    const format = (params.format ?? "auto").trim().toLowerCase();
    if (!FORMATS.has(format)) throw new ProviderParamError("format must be auto, compact, integer or raw");
    const prefix = sanitizeText(params.prefix ?? "", 8);
    const suffix = sanitizeText(params.suffix ?? "", 8);
    const color = params.color ? optionalColor(params.color) : null;
    if (params.color && !color) throw new ProviderParamError("invalid color");
    const rawTtl = params.ttl !== undefined && params.ttl !== "" ? Number(params.ttl) : 300;
    if (!Number.isFinite(rawTtl)) throw new ProviderParamError("invalid ttl");
    const ttl = Math.min(86400, Math.max(30, Math.round(rawTtl)));

    const cached = await cachedFetch<{ value: string; color: string | null }>(
      `json:${url}:${pointer}:${format}:${prefix}:${suffix}`,
      ttl,
      ttl * 4,
      async () => {
        let response;
        try {
          response = await safeFetchText(url, { timeoutMs: 5000, maxBytes: 256 * 1024 });
        } catch (error) {
          if (error instanceof SsrfError) {
            if (/timed out/i.test(error.message)) throw new ProviderError("upstream timeout", 504);
            if (/^Request failed/i.test(error.message)) throw new ProviderError("upstream unreachable", 502);
            throw new ProviderParamError(error.message);
          }
          throw error;
        }
        if (response.status === 404) throw new ProviderError("not found", 404);
        if (response.status < 200 || response.status >= 300) {
          throw new ProviderError(`upstream http ${response.status}`, 502);
        }
        let data: unknown;
        try {
          data = JSON.parse(response.text);
        } catch {
          throw new ProviderError("invalid json", 502);
        }
        const scalar = extractPointer(data, pointer);
        const formatted = formatJsonScalar(scalar, format);
        if (formatted === null) throw new ProviderError("value not found", 404);
        return { value: `${prefix}${formatted}${suffix}`, color };
      },
    );

    return {
      label: "json",
      value: cached.value,
      color: cached.color ?? undefined,
      icon: "code",
      cacheSeconds: ttl,
    };
  },
};

// ---------------------------------------------------------------------------
// Status indicator
// ---------------------------------------------------------------------------

const STATUS_COLORS: Record<string, { value: string; color: string }> = {
  up: { value: "up", color: "#149B6B" },
  operational: { value: "operational", color: "#149B6B" },
  online: { value: "online", color: "#149B6B" },
  ok: { value: "ok", color: "#149B6B" },
  degraded: { value: "degraded", color: "#D97706" },
  partial: { value: "degraded", color: "#D97706" },
  down: { value: "down", color: "#DC2626" },
  outage: { value: "down", color: "#DC2626" },
  offline: { value: "offline", color: "#DC2626" },
  maintenance: { value: "maintenance", color: "#2563EB" },
};

const STATUS_META: ProviderMeta = {
  id: "status",
  name: "Status Indicator",
  category: "custom",
  description: "Static or probed status badge (up, degraded, down, maintenance).",
  docsUrl: "/docs#status",
  metrics: [
    {
      id: "status",
      name: "Status",
      description: "Set a status value, or pass url to probe a live endpoint.",
      params: [
        { name: "status", description: "up, operational, degraded, down or maintenance.", example: "operational" },
        { name: "url", description: "Optional URL to probe instead of a fixed status.", example: "https://example.com/health" },
        { name: "color", description: "Override color for custom status text.", example: "#149B6B" },
        { name: "ttl", description: "Cache seconds, 30 to 86400.", example: "300" },
      ],
      defaultLabel: "status",
      icon: "circle-dot",
      cacheSeconds: 300,
      example: [],
      exampleValue: "operational",
    },
  ],
};

export const statusProvider: Provider = {
  meta: STATUS_META,
  defaultMetric: "status",
  metric: (id) => (id === "status" ? STATUS_META.metrics[0] ?? null : null),
  async fetch(_metricId, params): Promise<MetricResult> {
    const rawTtl = params.ttl !== undefined && params.ttl !== "" ? Number(params.ttl) : 300;
    if (!Number.isFinite(rawTtl)) throw new ProviderParamError("invalid ttl");
    const ttl = Math.min(86400, Math.max(30, Math.round(rawTtl)));
    const colorOverride = params.color ? optionalColor(params.color) : null;
    if (params.color && !colorOverride) throw new ProviderParamError("invalid color");

    const url = (params.url ?? "").trim();
    if (url) {
      const { probe } = await probeTarget(url);
      if (!probe.ok) {
        return { label: "status", value: "unreachable", color: "#DC2626", icon: "circle-dot", cacheSeconds: 60 };
      }
      const color = probe.status < 400 ? "#149B6B" : probe.status < 500 ? "#D97706" : "#DC2626";
      return { label: "status", value: String(probe.status), color, icon: "circle-dot", cacheSeconds: 60 };
    }

    const raw = (params.status ?? "operational").trim().toLowerCase();
    if (!/^[a-z0-9 _-]{1,24}$/.test(raw)) throw new ProviderParamError("invalid status value");
    const mapped = STATUS_COLORS[raw];
    if (mapped) {
      return {
        label: "status",
        value: mapped.value,
        color: colorOverride ?? mapped.color,
        icon: "circle-dot",
        cacheSeconds: ttl,
      };
    }
    const custom = sanitizeText(raw, 24);
    if (!custom) throw new ProviderParamError("invalid status value");
    return {
      label: "status",
      value: custom,
      color: colorOverride ?? "#6B7280",
      icon: "circle-dot",
      cacheSeconds: ttl,
    };
  },
};

// ---------------------------------------------------------------------------
// Counter
// ---------------------------------------------------------------------------

const COUNTER_META: ProviderMeta = {
  id: "counter",
  name: "Counter",
  category: "custom",
  description: "Persistent counters: read, increment or set via URL or POST.",
  docsUrl: "/docs#counter",
  metrics: [
    {
      id: "counter",
      name: "Counter",
      description: "Read a counter. Add delta=1 to increment, or value=N to set it.",
      params: [
        { name: "id", description: "Counter id (letters, digits, _ and -).", example: "page-views", required: true },
        { name: "delta", description: "Integer to add to the counter (mutating).", example: "1" },
        { name: "value", description: "Set the counter to this non-negative integer (mutating).", example: "0" },
        { name: "color", description: "Value color as hex.", example: "#149B6B" },
        { name: "ttl", description: "Cache seconds, 15 to 3600. Default 30.", example: "30" },
      ],
      defaultLabel: "counter",
      icon: "chart-column",
      cacheSeconds: 30,
      example: [],
      exampleValue: "1,284",
    },
  ],
};

const COUNTER_ID_RE = /^[A-Za-z0-9_-]{1,48}$/;

export interface CounterUpdate {
  id: string;
  value: number;
}

/** Shared counter logic for GET /badge/counter.svg and POST /badge/counter. */
export async function updateCounter(input: {
  id: string;
  value?: number;
  delta?: number;
}): Promise<CounterUpdate> {
  if (!COUNTER_ID_RE.test(input.id)) throw new ProviderParamError("invalid counter id");
  const key = `counter:${input.id}`;
  if (input.value !== undefined) {
    await rawSet(key, String(input.value));
    return { id: input.id, value: input.value };
  }
  if (input.delta !== undefined) {
    let next = await rawIncrBy(key, input.delta);
    if (next < 0) {
      next = 0;
      await rawSet(key, "0");
    }
    return { id: input.id, value: next };
  }
  const current = Number((await rawGet(key)) ?? "0");
  return { id: input.id, value: Number.isFinite(current) ? current : 0 };
}

export const counterProvider: Provider = {
  meta: COUNTER_META,
  defaultMetric: "counter",
  metric: (id) => (id === "counter" ? COUNTER_META.metrics[0] ?? null : null),
  async fetch(_metricId, params): Promise<MetricResult> {
    const id = requireParam(params, "id");
    if (!COUNTER_ID_RE.test(id)) throw new ProviderParamError("invalid counter id");

    let value: number | undefined;
    if (params.value !== undefined && params.value !== "") {
      value = Number(params.value);
      if (!Number.isInteger(value) || value < 0 || value > 1e12) {
        throw new ProviderParamError("value must be a non-negative integer");
      }
    }
    let delta: number | undefined;
    if (params.delta !== undefined && params.delta !== "") {
      delta = Number(params.delta);
      if (!Number.isInteger(delta) || delta === 0 || Math.abs(delta) > 1e6) {
        throw new ProviderParamError("delta must be a non-zero integer");
      }
    }
    if (value !== undefined && delta !== undefined) {
      throw new ProviderParamError("use either value or delta, not both");
    }

    const color = params.color ? optionalColor(params.color) : null;
    if (params.color && !color) throw new ProviderParamError("invalid color");
    const rawTtl = params.ttl !== undefined && params.ttl !== "" ? Number(params.ttl) : 30;
    if (!Number.isFinite(rawTtl)) throw new ProviderParamError("invalid ttl");
    const ttl = Math.min(3600, Math.max(15, Math.round(rawTtl)));

    const updated = await updateCounter({ id, value, delta });
    return {
      label: "counter",
      value: formatInteger(updated.value),
      color: color ?? undefined,
      icon: "chart-column",
      cacheSeconds: ttl,
    };
  },
};

export const customProviders: Provider[] = [jsonProvider, statusProvider, counterProvider];
