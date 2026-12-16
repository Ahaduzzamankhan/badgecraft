/** Simple fixed-window rate limiting backed by Redis (or memory for local dev). */
import { cacheIncrWindow } from "./cache";

export interface RateLimitResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  resetAt: number;
}

export async function rateLimit(bucket: string, limit: number, windowSeconds = 60): Promise<RateLimitResult> {
  const windowId = Math.floor(Date.now() / (windowSeconds * 1000));
  const resetAt = (windowId + 1) * windowSeconds * 1000;
  try {
    const count = await cacheIncrWindow(`rl:${bucket}:${windowId}`, windowSeconds + 1);
    return {
      allowed: count <= limit,
      limit,
      remaining: Math.max(0, limit - count),
      resetAt,
    };
  } catch {
    // Fail open: a cache outage must not take the badge API down.
    return { allowed: true, limit, remaining: limit, resetAt };
  }
}

export function clientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first.slice(0, 64);
  }
  const real = request.headers.get("x-real-ip")?.trim();
  if (real) return real.slice(0, 64);
  return "anonymous";
}

export function apiRateLimit(): number {
  const parsed = Number(process.env.BADGE_RATE_LIMIT ?? "");
  if (Number.isFinite(parsed) && parsed > 0) return Math.floor(parsed);
  return 180;
}
