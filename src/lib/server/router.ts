/**
 * API router for /api/v1/*. All endpoints live under one catch-all route so
 * every URL shape (including ".svg" suffixes and scoped package names) is
 * parsed in one testable function: handleApiRequest(request).
 */
import { createHash, timingSafeEqual } from "node:crypto";
import { renderBadge } from "@/lib/badge/renderer";
import { renderBadgeRow } from "@/lib/badge/row";
import type { BadgeConfig } from "@/lib/badge/types";
import { resolveProviderBadge } from "@/lib/providers/resolve";
import { PROVIDER_ALIASES, getProvider, listProviderMeta, totalMetricCount } from "@/lib/providers/registry";
import { ProviderError, ProviderParamError } from "@/lib/providers/types";
import { updateCounter } from "@/lib/providers/custom";
import { parseBadgeRowQuery } from "./badge-row";
import { cacheDelete, cacheGet, cacheSet, rawGet, rawIncrBy } from "./cache";
import { SsrfError } from "./guard";
import { ApiError, CACHE, corsPreflight, errorSvgResponse, jsonResponse, sendSvg } from "./http";
import { apiRateLimit, clientIp, rateLimit } from "./rate-limit";
import {
  createSavedBadge,
  deleteSavedBadge,
  getSavedBadge,
  getSavedBadgeForOwner,
  getUsageSummary,
  hashWorkspaceToken,
  isValidBadgeId,
  isValidWorkspaceToken,
  listSavedBadges,
  recordUsage,
  toOwnerView,
  updateSavedBadge,
  WEBHOOK_HEADER,
  WORKSPACE_HEADER,
  type LiveSource,
  type SavedBadgeDefinition,
  type UpdateBadgeInput,
} from "./saved-badges";
import {
  counterPostSchema,
  createSavedBadgeSchema,
  formatZodError,
  isZodError,
  parseBadgeQuery,
  toBadgeConfig,
  updateSavedBadgeSchema,
  type ParsedBadgeQuery,
} from "./validation";

// ---------------------------------------------------------------------------
// helpers
// ---------------------------------------------------------------------------

function stripSvg(segment: string): string {
  return segment.toLowerCase().endsWith(".svg") ? segment.slice(0, -4) : segment;
}

function parsePath(pathname: string): string[] {
  const prefix = "/api/v1/";
  let rest = pathname;
  if (rest.startsWith(prefix)) rest = rest.slice(prefix.length);
  else if (rest === "/api/v1") rest = "";
  else rest = rest.replace(/^\/+/, "");
  if (!rest) return [];
  return rest
    .split("/")
    .filter((segment) => segment.length > 0)
    .map((segment) => {
      try {
        return decodeURIComponent(segment);
      } catch {
        throw new ApiError(400, "Malformed URL encoding");
      }
    });
}

async function readJsonBody(request: Request): Promise<unknown> {
  const text = await request.text();
  if (text.length > 100_000) throw new ApiError(413, "Request body is too large");
  if (!text.trim()) return {};
  try {
    return JSON.parse(text);
  } catch {
    throw new ApiError(400, "Invalid JSON body");
  }
}

function tokensEqual(a: string, b: string): boolean {
  const ha = createHash("sha256").update(a).digest();
  const hb = createHash("sha256").update(b).digest();
  return timingSafeEqual(ha, hb);
}

interface RequestContext {
  owner: string | null;
  track: (endpoint: string) => Promise<void>;
}

function toDefinition(definition: {
  config: unknown;
  source?: { provider: string; metric: string; params: Record<string, string> } | null;
}): SavedBadgeDefinition {
  const config = toBadgeConfig(definition.config as ParsedBadgeQuery);
  let source: LiveSource | null = null;
  if (definition.source) {
    const provider = getProvider(definition.source.provider);
    if (!provider) throw new ApiError(400, `Unknown provider: ${definition.source.provider}`);
    const metric =
      provider.metric(definition.source.metric) ??
      (provider.defaultMetric ? provider.metric(provider.defaultMetric) : null);
    if (!metric) throw new ApiError(400, `Unknown metric: ${definition.source.provider}/${definition.source.metric}`);
    const params: Record<string, string> = {};
    for (const [key, value] of Object.entries(definition.source.params)) {
      if (/^[A-Za-z0-9_.-]{1,40}$/.test(key)) params[key] = String(value).slice(0, 2048);
    }
    source = { provider: provider.meta.id, metric: metric.id, params };
  }
  return { config, source };
}

async function resolveDefinitionConfig(definition: SavedBadgeDefinition): Promise<BadgeConfig> {
  if (definition.source) {
    const resolveQuery = new URLSearchParams();
    for (const [key, value] of Object.entries(definition.source.params)) resolveQuery.set(key, value);
    const resolved = await resolveProviderBadge({
      providerId: definition.source.provider,
      metricId: definition.source.metric,
      query: resolveQuery,
      style: definition.config,
    });
    return resolved.config;
  }
  return definition.config;
}

async function renderDefinition(definition: SavedBadgeDefinition): Promise<string> {
  return renderBadge(await resolveDefinitionConfig(definition));
}

/** Error slot used inside a badge row when one item's upstream fails. */
function rowErrorConfig(message: string): BadgeConfig {
  return {
    label: "error",
    value: message.replace(/\s+/g, " ").trim().slice(0, 48) || "error",
    valueColor: "#B91C1C",
    borderColor: "#FFFFFF",
    icon: "triangle-alert",
    iconColor: "#FEE2E2",
  };
}

/** Apply row/item style overrides on top of a saved badge's resolved config. */
function applyRowStyle(base: BadgeConfig, style: BadgeConfig): BadgeConfig {
  const out: BadgeConfig = { ...base };
  for (const [key, value] of Object.entries(style)) {
    if (value === undefined) continue;
    if ((key === "label" || key === "value") && (typeof value !== "string" || value.trim() === "")) continue;
    (out as unknown as Record<string, unknown>)[key] = value;
  }
  return out;
}

// ---------------------------------------------------------------------------
// live badges
// ---------------------------------------------------------------------------

async function renderLiveBadge(request: Request, id: string): Promise<Response> {
  const cacheKey = `live:badge:${id}`;
  let cached = await cacheGet<{ svg: string; refreshSeconds: number }>(cacheKey);
  if (cached === null) {
    const record = await getSavedBadge(id);
    if (!record) throw new ApiError(404, "Badge not found");
    const refreshSeconds = Math.min(86400, Math.max(15, record.refreshSeconds || 300));
    const svg = await renderDefinition(record.definition);
    cached = { svg, refreshSeconds };
    await cacheSet(cacheKey, cached, refreshSeconds, refreshSeconds);
  }
  return sendSvg(request, cached.svg, { cacheControl: CACHE.live(cached.refreshSeconds) });
}

async function handleLiveRefresh(request: Request, url: URL, id: string): Promise<Response> {
  if (!isValidBadgeId(id)) throw new ApiError(400, "Invalid badge id");
  const record = await getSavedBadge(id);
  if (!record) throw new ApiError(404, "Badge not found");

  const ownerToken = request.headers.get(WORKSPACE_HEADER);
  const webhookToken = request.headers.get(WEBHOOK_HEADER) ?? url.searchParams.get("token");
  const isOwner = isValidWorkspaceToken(ownerToken) && tokensEqual(hashWorkspaceToken(ownerToken), record.owner);
  const isWebhook = webhookToken !== null && webhookToken.length > 0 && tokensEqual(webhookToken, record.webhookToken);
  if (!isOwner && !isWebhook) throw new ApiError(403, "Not authorized to refresh this badge");

  await cacheDelete(`live:badge:${id}`);
  await rawIncrBy(`live:ver:${id}`, 1);
  return jsonResponse({ ok: true, id, refreshedAt: new Date().toISOString() });
}

async function handleLiveEvents(request: Request, id: string, owner: string | null): Promise<Response> {
  if (!isValidBadgeId(id)) throw new ApiError(400, "Invalid badge id");
  const record = await getSavedBadge(id);
  if (!record) throw new ApiError(404, "Badge not found");
  if (!owner || owner !== record.owner) throw new ApiError(403, "Not authorized to watch this badge");

  const encoder = new TextEncoder();
  const started = Date.now();
  const MAX_DURATION_MS = 55_000;
  let updatedAt = record.updatedAt;
  let version = (await rawGet(`live:ver:${id}`)) ?? "0";

  let closeStream: (() => void) | null = null;
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      let closed = false;
      let interval: ReturnType<typeof setInterval> | null = null;

      const close = () => {
        if (closed) return;
        closed = true;
        if (interval) clearInterval(interval);
        closeStream = null;
        try {
          controller.close();
        } catch {
          // already closed
        }
      };
      closeStream = close;

      const send = (event: string, data: unknown) => {
        if (closed) return;
        controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
      };

      send("ready", { id, updatedAt });

      interval = setInterval(async () => {
        if (closed) return;
        if (Date.now() - started > MAX_DURATION_MS) {
          send("end", { reason: "timeout" });
          close();
          return;
        }
        try {
          const current = await getSavedBadge(id);
          if (!current) {
            send("deleted", { id });
            close();
            return;
          }
          const nextVersion = (await rawGet(`live:ver:${id}`)) ?? "0";
          if (current.updatedAt !== updatedAt || nextVersion !== version) {
            updatedAt = current.updatedAt;
            version = nextVersion;
            send("update", { id, updatedAt });
          } else {
            send("ping", { t: Date.now() });
          }
        } catch {
          // keep the stream alive on transient store errors
        }
      }, 1500);

      request.signal.addEventListener("abort", close);
    },
    cancel() {
      closeStream?.();
    },
  });

  return new Response(stream, {
    status: 200,
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
      "Access-Control-Allow-Origin": "*",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

// ---------------------------------------------------------------------------
// Badge rows: many badges, one request
// ---------------------------------------------------------------------------

/**
 * GET /api/v1/badge-row.svg (alias /api/v1/badge/row.svg)
 *
 * Renders up to 20 badges into ONE SVG document with ONE ETag and ONE CDN
 * cache entry. That is the whole point: a README with eight badge images
 * costs eight requests to the image proxy and eight origin cache entries;
 * the same content as a row costs one of each. Provider items resolve in
 * parallel through the same cached providers as single badges, and the
 * row's cache TTL is the minimum item TTL so no item outlives its own
 * freshness window. An upstream failure degrades only its own slot to an
 * error badge instead of failing the whole strip.
 */
async function handleBadgeRow(request: Request, url: URL, ctx: RequestContext): Promise<Response> {
  if (request.method !== "GET" && request.method !== "HEAD") throw new ApiError(405, "Method not allowed");
  if (url.toString().length > 8192) throw new ApiError(414, "badge row URL is too long", "invalid");

  const parsed = parseBadgeRowQuery(url.searchParams);
  const configs: BadgeConfig[] = new Array(parsed.items.length) as BadgeConfig[];
  const ttls: number[] = [];

  await Promise.all(
    parsed.items.map(async (item, index) => {
      if (item.kind === "custom") {
        configs[index] = item.config;
        return;
      }
      if (item.kind === "live") {
        try {
          const record = await getSavedBadge(item.id);
          if (!record) {
            configs[index] = rowErrorConfig("live badge not found");
            ttls.push(60);
            return;
          }
          const resolved = await resolveDefinitionConfig(record.definition);
          configs[index] = applyRowStyle(resolved, item.style);
          ttls.push(Math.min(86400, Math.max(15, record.refreshSeconds || 300)));
        } catch (error) {
          if (error instanceof ProviderParamError || error instanceof SsrfError) throw error;
          configs[index] = rowErrorConfig(error instanceof Error ? error.message : "live badge error");
          ttls.push(60);
        }
        return;
      }
      // Provider item.
      try {
        const resolved = await resolveProviderBadge({
          providerId: item.providerId,
          metricId: item.metricId,
          query: item.params,
          style: item.style,
        });
        configs[index] = resolved.config;
        ttls.push(resolved.cacheSeconds);
      } catch (error) {
        // Invalid parameters fail the row (400); upstream failures only
        // degrade their own slot so the rest of the strip still renders.
        if (error instanceof ProviderParamError || error instanceof SsrfError) throw error;
        if (error instanceof ProviderError) {
          configs[index] = rowErrorConfig(error.message);
          ttls.push(60);
          return;
        }
        throw error;
      }
    }),
  );

  const svg = renderBadgeRow(configs, { gap: parsed.gap, rowGap: parsed.rowGap, cols: parsed.cols });
  await ctx.track("badge/badge-row");
  const cacheControl = ttls.length > 0 ? CACHE.provider(Math.min(...ttls)) : CACHE.custom;
  return sendSvg(request, svg, { cacheControl });
}

// ---------------------------------------------------------------------------
// /api/v1/badge/*
// ---------------------------------------------------------------------------

async function handleBadge(
  request: Request,
  url: URL,
  segs: string[],
  method: string,
  ctx: RequestContext,
): Promise<Response> {
  if (segs.length === 0) throw new ApiError(404, "Missing badge endpoint");
  const first = stripSvg(segs[0] as string);
  const isLast = (index: number) => index === segs.length - 1;
  const clean = (index: number, segment: string) => (isLast(index) ? stripSvg(segment) : segment);

  // Badge row: /api/v1/badge/row.svg?... (alias of /api/v1/badge-row.svg)
  if (first === "row" && segs.length === 1) {
    return handleBadgeRow(request, url, ctx);
  }

  // Custom designed badge: /api/v1/badge/custom.svg?label=...&value=...
  if (first === "custom" && segs.length === 1) {
    if (method !== "GET" && method !== "HEAD") throw new ApiError(405, "Method not allowed");
    const config = parseBadgeQuery(url.searchParams);
    const svg = renderBadge(config);
    await ctx.track("badge/custom");
    return sendSvg(request, svg, { cacheControl: CACHE.custom });
  }

  // Saved live badges: /api/v1/badge/live/:id.svg | /refresh | /events
  if (first === "live") {
    const id = segs[1] !== undefined ? clean(1, segs[1]) : "";
    const sub = segs[2] ?? "";
    if (!id) throw new ApiError(400, "Missing badge id");
    if (sub === "refresh") {
      if (method !== "POST") throw new ApiError(405, "Method not allowed");
      return handleLiveRefresh(request, url, id);
    }
    if (sub === "events") {
      if (method !== "GET") throw new ApiError(405, "Method not allowed");
      return handleLiveEvents(request, id, ctx.owner);
    }
    if (segs.length > 2) throw new ApiError(404, "Unknown endpoint");
    if (method !== "GET" && method !== "HEAD") throw new ApiError(405, "Method not allowed");
    return renderLiveBadge(request, id);
  }

  // Counter updates over POST: /api/v1/badge/counter
  if (first === "counter" && segs.length === 1 && method === "POST") {
    const limiter = await rateLimit(`counter:${clientIp(request)}`, 30, 60);
    if (!limiter.allowed) throw new ApiError(429, "rate limit exceeded");
    const body = counterPostSchema.parse(await readJsonBody(request));
    const updated = await updateCounter(body);
    await ctx.track("counter/update");
    return jsonResponse({
      id: updated.id,
      value: updated.value,
      badgeUrl: `${url.origin}/api/v1/badge/counter.svg?id=${encodeURIComponent(updated.id)}`,
    });
  }

  if (method !== "GET" && method !== "HEAD") throw new ApiError(405, "Method not allowed");

  // Provider badges
  let providerId = first;
  let metricSegment: string | undefined = segs[1] !== undefined ? clean(1, segs[1]) : undefined;
  let trailing: string[] = segs.slice(2).map((segment, index) => clean(index + 2, segment));

  // Aliases like /badge/ssl/example.com.svg: the alias fixes the metric and
  // the next path segment becomes the first parameter.
  const alias = PROVIDER_ALIASES[providerId];
  if (alias) {
    const aliasProvider = getProvider(alias.provider);
    if (!aliasProvider || !aliasProvider.metric(alias.metric)) {
      throw new ApiError(404, `Unknown provider: ${providerId}`);
    }
    if (metricSegment !== undefined) trailing = [metricSegment, ...trailing];
    providerId = alias.provider;
    metricSegment = alias.metric;
  }

  const provider = getProvider(providerId);
  if (!provider) throw new ApiError(404, `Unknown provider: ${providerId}`);
  const metricId = metricSegment ?? provider.defaultMetric ?? "";
  if (!metricId) throw new ApiError(400, "Missing metric");

  // Parses style overrides (theme, colors, icon, animation, label override...).
  const style: BadgeConfig = parseBadgeQuery(url.searchParams);

  // Mutating counter reads get a stricter rate limit.
  if (providerId === "counter" && (url.searchParams.has("value") || url.searchParams.has("delta"))) {
    const limiter = await rateLimit(`counter:${clientIp(request)}`, 30, 60);
    if (!limiter.allowed) throw new ApiError(429, "rate limit exceeded");
  }

  const resolved = await resolveProviderBadge({
    providerId,
    metricId,
    segments: trailing,
    query: url.searchParams,
    style,
  });

  const svg = renderBadge(resolved.config);
  await ctx.track(`badge/${resolved.providerId}/${resolved.metricId}`);
  return sendSvg(request, svg, { cacheControl: CACHE.provider(resolved.cacheSeconds) });
}

// ---------------------------------------------------------------------------
// /api/v1/badges/* (saved badge management, owner-authenticated)
// ---------------------------------------------------------------------------

async function handleSaved(
  request: Request,
  url: URL,
  segs: string[],
  method: string,
  ctx: RequestContext,
): Promise<Response> {
  if (!ctx.owner) throw new ApiError(401, "Missing or invalid X-Workspace-Token header");
  const owner = ctx.owner;

  if (segs.length === 0) {
    if (method === "GET") {
      const badges = await listSavedBadges(owner);
      return jsonResponse({ badges });
    }
    if (method === "POST") {
      const body = createSavedBadgeSchema.parse(await readJsonBody(request));
      const definition = toDefinition(body.definition);
      const badge = await createSavedBadge(owner, {
        name: (body.name ?? "").trim(),
        definition,
        refreshSeconds: body.refreshSeconds ?? 300,
      });
      await ctx.track("badges/create");
      return jsonResponse({ badge }, 201);
    }
    throw new ApiError(405, "Method not allowed");
  }

  if (segs.length > 1) throw new ApiError(404, "Unknown endpoint");
  const id = stripSvg(segs[0] as string);
  if (!isValidBadgeId(id)) throw new ApiError(400, "Invalid badge id");

  if (method === "GET") {
    const record = await getSavedBadgeForOwner(id, owner);
    if (!record) throw new ApiError(404, "Badge not found");
    return jsonResponse({ badge: toOwnerView(record) });
  }

  if (method === "PUT" || method === "PATCH") {
    const body = updateSavedBadgeSchema.parse(await readJsonBody(request));
    const patch: UpdateBadgeInput = {};
    if (body.name !== undefined) patch.name = body.name.trim();
    if (body.refreshSeconds !== undefined) patch.refreshSeconds = body.refreshSeconds;
    if (body.definition !== undefined) patch.definition = toDefinition(body.definition);
    const badge = await updateSavedBadge(owner, id, patch);
    if (!badge) throw new ApiError(404, "Badge not found");
    await cacheDelete(`live:badge:${id}`);
    await rawIncrBy(`live:ver:${id}`, 1);
    await ctx.track("badges/update");
    return jsonResponse({ badge });
  }

  if (method === "DELETE") {
    const ok = await deleteSavedBadge(owner, id);
    if (!ok) throw new ApiError(404, "Badge not found");
    await cacheDelete(`live:badge:${id}`);
    await rawIncrBy(`live:ver:${id}`, 1);
    await ctx.track("badges/delete");
    return jsonResponse({ ok: true });
  }

  throw new ApiError(405, "Method not allowed");
}

// ---------------------------------------------------------------------------
// error mapping
// ---------------------------------------------------------------------------

function toErrorResponse(request: Request, url: URL, error: unknown): Response {
  const wantsSvg = url.pathname.startsWith("/api/v1/badge");

  if (isZodError(error)) {
    const message = formatZodError(error);
    return wantsSvg ? errorSvgResponse(request, 400, "invalid", message) : jsonResponse({ error: message }, 400);
  }
  if (error instanceof ProviderParamError || error instanceof SsrfError) {
    return wantsSvg
      ? errorSvgResponse(request, 400, "invalid", error.message)
      : jsonResponse({ error: error.message }, 400);
  }
  if (error instanceof ProviderError) {
    return wantsSvg
      ? errorSvgResponse(request, error.status, "error", error.message)
      : jsonResponse({ error: error.message }, error.status);
  }
  if (error instanceof ApiError) {
    return wantsSvg
      ? errorSvgResponse(request, error.status, error.label, error.message)
      : jsonResponse({ error: error.message }, error.status);
  }

  console.error("[api] unhandled error:", error);
  return wantsSvg
    ? errorSvgResponse(request, 500, "error", "internal error")
    : jsonResponse({ error: "internal error" }, 500);
}

// ---------------------------------------------------------------------------
// entry point
// ---------------------------------------------------------------------------

export async function handleApiRequest(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const method = request.method.toUpperCase();

  try {
    if (method === "OPTIONS") return corsPreflight();

    const segments = parsePath(url.pathname);
    const endpoint = segments[0] ?? "";

    // Global rate limit per client IP.
    const limiter = await rateLimit(`api:${clientIp(request)}`, apiRateLimit(), 60);
    if (!limiter.allowed) {
      const retryAfter = Math.max(1, Math.ceil((limiter.resetAt - Date.now()) / 1000));
      if (url.pathname.startsWith("/api/v1/badge")) {
        const response = errorSvgResponse(request, 429, "rate limit", `retry in ${retryAfter}s`);
        response.headers.set("Retry-After", String(retryAfter));
        return response;
      }
      return jsonResponse({ error: "rate limit exceeded", retryAfter }, 429, {
        "Retry-After": String(retryAfter),
      });
    }

    const workspaceHeader = request.headers.get(WORKSPACE_HEADER);
    const owner = isValidWorkspaceToken(workspaceHeader) ? hashWorkspaceToken(workspaceHeader) : null;
    const ctx: RequestContext = {
      owner,
      track: async (endpointName: string) => {
        if (owner) await recordUsage(owner, endpointName);
      },
    };

    if (endpoint === "badge") {
      return await handleBadge(request, url, segments.slice(1), method, ctx);
    }

    if (stripSvg(endpoint) === "badge-row") {
      return await handleBadgeRow(request, url, ctx);
    }

    if (endpoint === "badges") {
      return await handleSaved(request, url, segments.slice(1), method, ctx);
    }

    if (endpoint === "usage") {
      if (method !== "GET") throw new ApiError(405, "Method not allowed");
      if (!owner) throw new ApiError(401, "Missing or invalid X-Workspace-Token header");
      return jsonResponse({ usage: await getUsageSummary(owner) });
    }

    if (endpoint === "providers") {
      if (method !== "GET") throw new ApiError(405, "Method not allowed");
      return jsonResponse(
        { providers: listProviderMeta(), metrics: totalMetricCount() },
        200,
        { "Cache-Control": "public, max-age=600, s-maxage=3600" },
      );
    }

    throw new ApiError(404, "Unknown endpoint");
  } catch (error) {
    return toErrorResponse(request, url, error);
  }
}
