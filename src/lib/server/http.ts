/** HTTP helpers: errors, SVG responses, ETags, conditional requests, security headers. */
import { createHash } from "node:crypto";
import { renderErrorBadge } from "@/lib/badge/renderer";

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly label = "error",
  ) {
    super(message);
    this.name = "ApiError";
  }
}

/** Strong ETag from the exact response body. */
export function makeEtag(payload: string): string {
  const hash = createHash("sha1").update(payload).digest("base64url").slice(0, 20);
  return `"${hash}"`;
}

/** Compare an If-None-Match header against an ETag (weak comparison per RFC 9110). */
export function matchesEtag(header: string | null, etag: string): boolean {
  if (!header) return false;
  const trimmed = header.trim();
  if (trimmed === "*") return true;
  const bare = etag.replace(/^W\//, "");
  return trimmed.split(",").some((part) => part.trim().replace(/^W\//, "") === bare);
}

/** Headers shared by all SVG responses. */
export function svgHeaders(cacheControl: string): Headers {
  return new Headers({
    "Content-Type": "image/svg+xml; charset=utf-8",
    "Cache-Control": cacheControl,
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; img-src data:",
    "Cross-Origin-Resource-Policy": "cross-origin",
    "Access-Control-Allow-Origin": "*",
  });
}

export interface SvgResponseOptions {
  status?: number;
  cacheControl?: string;
}

/**
 * Send an SVG body with ETag and conditional request support.
 * Returns 304 Not Modified when If-None-Match matches a 200 response.
 */
export function sendSvg(request: Request, svg: string, options: SvgResponseOptions = {}): Response {
  const status = options.status ?? 200;
  const cacheControl = options.cacheControl ?? "no-store";
  const etag = makeEtag(svg);
  const headers = svgHeaders(cacheControl);
  headers.set("ETag", etag);

  if (status === 200 && matchesEtag(request.headers.get("if-none-match"), etag)) {
    const notModified = new Headers({
      ETag: etag,
      "Cache-Control": cacheControl,
      "Access-Control-Allow-Origin": "*",
      "Cross-Origin-Resource-Policy": "cross-origin",
      "X-Content-Type-Options": "nosniff",
    });
    return new Response(null, { status: 304, headers: notModified });
  }

  if (request.method === "HEAD") {
    headers.set("Content-Length", String(new TextEncoder().encode(svg).byteLength));
    return new Response(null, { status, headers });
  }

  return new Response(svg, { status, headers });
}

/** Error responses are valid SVG badges so they still render inside README images. */
export function errorSvgResponse(request: Request, status: number, label: string, message: string): Response {
  const svg = renderErrorBadge(label, message);
  return sendSvg(request, svg, { status, cacheControl: "no-store" });
}

export function jsonResponse(data: unknown, status = 200, extraHeaders: Record<string, string> = {}): Response {
  const headers = new Headers({
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Workspace-Token, X-Webhook-Token, If-None-Match",
    "Access-Control-Allow-Methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS",
  });
  for (const [key, value] of Object.entries(extraHeaders)) headers.set(key, value);
  const body = status === 204 ? null : JSON.stringify(data);
  return new Response(body, { status, headers });
}

export function corsPreflight(): Response {
  return new Response(null, {
    status: 204,
    headers: {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Workspace-Token, X-Webhook-Token, If-None-Match",
      "Access-Control-Max-Age": "86400",
    },
  });
}

/**
 * Cache-Control presets.
 *
 * Long shared-cache lifetimes are deliberate: badge responses are embedded
 * as images in READMEs, so every cache miss is a billable CDN/origin
 * request. A badge URL fully determines its content (static badges) or its
 * freshness window (provider/live TTLs), so browsers and CDNs can safely
 * reuse a response for the whole window instead of revalidating per view.
 * Stale serving covers upstream/CDN outages.
 */
export const CACHE = {
  /** Static custom badges (and static rows): identical for every caller. */
  custom: "public, max-age=3600, s-maxage=604800, stale-while-revalidate=604800, stale-if-error=86400",
  /** Generated error responses: never cache. */
  none: "no-store",
  /** Provider badges: fresh for ttl everywhere, then stale-while-revalidate. */
  provider(ttlSeconds: number): string {
    const ttl = Math.max(15, Math.round(ttlSeconds));
    const swr = Math.min(ttl * 4, 86400);
    return `public, max-age=${ttl}, s-maxage=${ttl}, stale-while-revalidate=${swr}, stale-if-error=86400`;
  },
  /** Live saved badges: CDN caches for the configured refresh interval. */
  live(refreshSeconds: number): string {
    const ttl = Math.max(15, Math.round(refreshSeconds));
    return `public, max-age=${ttl}, s-maxage=${ttl}, stale-while-revalidate=${Math.min(ttl * 2, 3600)}, stale-if-error=86400`;
  },
} as const;
