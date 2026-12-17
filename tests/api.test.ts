import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { handleApiRequest } from "@/lib/server/router";
import { resetMemoryCache } from "@/lib/server/cache";
import { resetMemoryStore } from "@/lib/server/saved-badges";

const BASE = "http://localhost:3000";
const TOKEN = "test-workspace-token-1234567890abcdef";
const OTHER_TOKEN = "other-workspace-token-0987654321fedcba";

const ENV_KEYS = [
  "UPSTASH_REDIS_REST_URL",
  "UPSTASH_REDIS_REST_TOKEN",
  "DATABASE_URL",
  "GITHUB_TOKEN",
  "GITLAB_TOKEN",
  "YOUTUBE_API_KEY",
  "TWITCH_CLIENT_ID",
  "TWITCH_CLIENT_SECRET",
  "TELEGRAM_BOT_TOKEN",
  "BADGE_ALLOWED_HOSTS",
];

function get(path: string, headers: Record<string, string> = {}): Request {
  return new Request(`${BASE}${path}`, { headers });
}

function send(path: string, method: string, body: unknown, headers: Record<string, string> = {}): Request {
  return new Request(`${BASE}${path}`, {
    method,
    headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify(body),
  });
}

function mockFetch(handler: (url: string) => Response | Promise<Response>) {
  const fn = vi.fn(async (input: RequestInfo | URL) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    return handler(url);
  });
  vi.stubGlobal("fetch", fn);
  return fn;
}

async function svgBody(response: Response): Promise<string> {
  expect(response.headers.get("content-type")).toContain("image/svg+xml");
  const text = await response.text();
  expect(text.startsWith("<svg")).toBe(true);
  return text;
}

beforeEach(() => {
  for (const key of ENV_KEYS) delete process.env[key];
  process.env.BADGE_RATE_LIMIT = "100000";
  resetMemoryCache();
  resetMemoryStore();
});

afterEach(() => {
  vi.unstubAllGlobals();
  for (const key of ENV_KEYS) delete process.env[key];
  process.env.BADGE_RATE_LIMIT = "100000";
});

describe("custom badge endpoint", () => {
  it("returns SVG with correct headers, ETag and long-lived cache", async () => {
    const response = await handleApiRequest(get("/api/v1/badge/custom.svg?label=docs&value=passing&icon=book-open&theme=glass"));
    expect(response.status).toBe(200);
    const svg = await svgBody(response);
    expect(svg).toContain(">DOCS</text>");
    expect(svg).toContain(">passing</text>");
    expect(response.headers.get("cache-control")).toContain("s-maxage=604800");
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
    expect(response.headers.get("content-security-policy")).toContain("default-src 'none'");
    expect(response.headers.get("cross-origin-resource-policy")).toBe("cross-origin");
    const etag = response.headers.get("etag");
    expect(etag).toMatch(/^"[A-Za-z0-9_-]+"$/);

    // Conditional request returns 304 with no body
    const second = await handleApiRequest(get("/api/v1/badge/custom.svg?label=docs&value=passing&icon=book-open&theme=glass", { "If-None-Match": etag as string }));
    expect(second.status).toBe(304);
    expect(await second.text()).toBe("");
    expect(second.headers.get("etag")).toBe(etag);
  });

  it("uses the exact same renderer as the editor and keeps URLs short", async () => {
    const response = await handleApiRequest(
      get("/api/v1/badge/custom.svg?theme=glass&label=downloads&value=60&icon=circle-check&animation=shine"),
    );
    expect(response.status).toBe(200);
    const svg = await svgBody(response);
    expect(svg).toContain(">DOWNLOADS</text>");
    expect(svg).toContain(">60</text>");
    expect(svg).toContain("<animateTransform");
    expect(svg).toContain('fill="url(#vg-');
    expect(svg).not.toContain("<script");
  });

  it("rejects invalid parameters with a 400 error badge", async () => {
    const cases = [
      "/api/v1/badge/custom.svg?label=x&value=y&height=999",
      "/api/v1/badge/custom.svg?label=x&value=y&borderColor=red",
      "/api/v1/badge/custom.svg?label=x&value=y&icon=does-not-exist",
      "/api/v1/badge/custom.svg?label=x&value=y&theme=neon",
      "/api/v1/badge/custom.svg?label=x&value=y&animationSpeed=100",
    ];
    for (const path of cases) {
      const response = await handleApiRequest(get(path));
      expect(response.status).toBe(400);
      const svg = await svgBody(response);
      expect(svg).toContain(">INVALID</text>");
      expect(response.headers.get("cache-control")).toBe("no-store");
    }
  });

  it("rejects unsupported methods", async () => {
    const response = await handleApiRequest(new Request(`${BASE}/api/v1/badge/custom.svg`, { method: "POST" }));
    expect(response.status).toBe(405);
  });

  it("returns 404 for unknown routes and providers", async () => {
    expect((await handleApiRequest(get("/api/v1/nope"))).status).toBe(404);
    const unknownProvider = await handleApiRequest(get("/api/v1/badge/unknown/stars.svg"));
    expect(unknownProvider.status).toBe(404);
    const unknownMetric = await handleApiRequest(get("/api/v1/badge/github/nope/vercel/next.js.svg"));
    expect(unknownMetric.status).toBe(404);
  });
});

describe("rate limiting", () => {
  it("returns 429 with Retry-After when the limit is exceeded", async () => {
    process.env.BADGE_RATE_LIMIT = "2";
    const first = await handleApiRequest(get("/api/v1/badge/custom.svg?label=a&value=1"));
    const second = await handleApiRequest(get("/api/v1/badge/custom.svg?label=a&value=2"));
    const third = await handleApiRequest(get("/api/v1/badge/custom.svg?label=a&value=3"));
    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
    expect(third.status).toBe(429);
    expect(Number(third.headers.get("retry-after"))).toBeGreaterThan(0);
    expect(await svgBody(third)).toContain("RATE LIMIT");
  });
});

describe("GitHub provider", () => {
  it("renders stars, caches upstream responses and sets provider cache headers", async () => {
    const fetchMock = mockFetch((url) => {
      if (url === "https://api.github.com/repos/vercel/next.js") {
        return new Response(JSON.stringify({ stargazers_count: 12840 }), { status: 200 });
      }
      return new Response(null, { status: 404 });
    });

    const response = await handleApiRequest(get("/api/v1/badge/github/stars/vercel/next.js.svg"));
    expect(response.status).toBe(200);
    const svg = await svgBody(response);
    expect(svg).toContain(">STARS</text>");
    expect(svg).toContain(">12.8k</text>");
    expect(response.headers.get("cache-control")).toContain("s-maxage=1800");
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // Second request is served from cache: no extra upstream request.
    const again = await handleApiRequest(get("/api/v1/badge/github/stars/vercel/next.js.svg?theme=minimal"));
    expect(again.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(await svgBody(again)).toContain('fill="#F4F4F5"');
  });

  it("supports query-style parameters", async () => {
    mockFetch(() => new Response(JSON.stringify({ stargazers_count: 7 }), { status: 200 }));
    const response = await handleApiRequest(get("/api/v1/badge/github/stars.svg?owner=acme&repo=tool&label=custom"));
    expect(response.status).toBe(200);
    const svg = await svgBody(response);
    expect(svg).toContain(">CUSTOM</text>");
    expect(svg).toContain(">7</text>");
  });

  it("sums release asset downloads", async () => {
    mockFetch(() =>
      new Response(
        JSON.stringify([
          { assets: [{ download_count: 100 }, { download_count: 20 }] },
          { assets: [{ download_count: 5 }] },
        ]),
        { status: 200 },
      ),
    );
    const response = await handleApiRequest(get("/api/v1/badge/github/downloads/cli/cli.svg"));
    expect(response.status).toBe(200);
    expect(await svgBody(response)).toContain(">125</text>");
  });

  it("falls back to tags when there is no release", async () => {
    mockFetch((url) => {
      if (url.endsWith("/releases/latest")) return new Response(null, { status: 404 });
      if (url.endsWith("/tags?per_page=1")) return new Response(JSON.stringify([{ name: "v1.2.3" }]), { status: 200 });
      return new Response(null, { status: 404 });
    });
    const response = await handleApiRequest(get("/api/v1/badge/github/version/vercel/next.js.svg"));
    expect(response.status).toBe(200);
    expect(await svgBody(response)).toContain(">v1.2.3</text>");
  });

  it("maps workflow conclusions to colors", async () => {
    mockFetch(() => new Response(JSON.stringify({ workflow_runs: [{ status: "completed", conclusion: "success" }] }), { status: 200 }));
    const response = await handleApiRequest(get("/api/v1/badge/github/workflow/vercel/next.js/ci.yml.svg"));
    expect(response.status).toBe(200);
    const svg = await svgBody(response);
    expect(svg).toContain(">passing</text>");
    expect(svg).toContain('fill="#149b6b"');
  });

  it("returns 404 and 502 error badges for upstream failures", async () => {
    mockFetch(() => new Response(null, { status: 404 }));
    const notFound = await handleApiRequest(get("/api/v1/badge/github/stars/ghost/missing.svg"));
    expect(notFound.status).toBe(404);
    expect(await svgBody(notFound)).toContain("not found");

    resetMemoryCache();
    mockFetch(() => new Response(null, { status: 500 }));
    const failed = await handleApiRequest(get("/api/v1/badge/github/stars/ghost/broken.svg"));
    expect(failed.status).toBe(502);
    expect(await svgBody(failed)).toContain("upstream error");
  });

  it("never exposes GITHUB_TOKEN in the badge or response headers", async () => {
    process.env.GITHUB_TOKEN = "ghp_super_secret_token_value";
    let seenAuth = "";
    mockFetch((url) => {
      seenAuth = url;
      return new Response(JSON.stringify({ stargazers_count: 1 }), { status: 200 });
    });
    const response = await handleApiRequest(get("/api/v1/badge/github/stars/acme/secret.svg"));
    const svg = await svgBody(response);
    expect(seenAuth).toBe("https://api.github.com/repos/acme/secret");
    expect(svg).not.toContain("ghp_super_secret_token_value");
    for (const value of response.headers.values()) {
      expect(value).not.toContain("ghp_super_secret_token_value");
    }
  });
});

describe("npm provider", () => {
  it("supports scoped packages and caches by package", async () => {
    const fetchMock = mockFetch((url) => {
      if (url === "https://registry.npmjs.org/@types/node/latest") {
        return new Response(JSON.stringify({ version: "22.10.2" }), { status: 200 });
      }
      return new Response(null, { status: 404 });
    });
    const response = await handleApiRequest(get("/api/v1/badge/npm/version/%40types%2Fnode.svg"));
    expect(response.status).toBe(200);
    const svg = await svgBody(response);
    expect(svg).toContain(">22.10.2</text>");
    expect(svg).toContain(">NPM</text>");
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // Unencoded slash form for scoped names also works.
    const second = await handleApiRequest(get("/api/v1/badge/npm/version/@types/node.svg"));
    expect(second.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("rejects invalid package names before any upstream request", async () => {
    const fetchMock = mockFetch(() => new Response("{}", { status: 200 }));
    const response = await handleApiRequest(get("/api/v1/badge/npm/version/..%2F..%2Fetc.svg"));
    expect(response.status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("renders monthly downloads", async () => {
    mockFetch(() => new Response(JSON.stringify({ downloads: 1284000 }), { status: 200 }));
    const response = await handleApiRequest(get("/api/v1/badge/npm/downloads/react.svg"));
    expect(response.status).toBe(200);
    const svg = await svgBody(response);
    expect(svg).toContain(">1.28m</text>");
    expect(svg).toContain(">DOWNLOADS</text>");
  });
});

describe("custom JSON provider and SSRF protection", () => {
  it("blocks private, loopback, metadata and non-http URLs", async () => {
    const fetchMock = mockFetch(() => new Response("{}", { status: 200 }));
    const targets = [
      "http://127.0.0.1/secret",
      "http://localhost:3000/api",
      "http://169.254.169.254/latest/meta-data",
      "http://10.0.0.1/",
      "http://192.168.1.1/",
      "http://[::1]/",
      "file:///etc/passwd",
      "ftp://example.com/file",
      "http://user:pass@example.com/",
      "http://example.com:22/",
    ];
    for (const target of targets) {
      const response = await handleApiRequest(get(`/api/v1/badge/json.svg?url=${encodeURIComponent(target)}`));
      expect(response.status).toBe(400);
      expect(await svgBody(response)).toContain(">INVALID</text>");
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("renders a JSON value with pointer, format and caching", async () => {
    process.env.BADGE_ALLOWED_HOSTS = "api.test";
    const fetchMock = mockFetch(() =>
      new Response(JSON.stringify({ data: { stars: 1234 } }), { status: 200, headers: { "content-type": "application/json" } }),
    );
    const path = "/api/v1/badge/json.svg?url=https%3A%2F%2Fapi.test%2Fstats.json&pointer=%2Fdata%2Fstars&label=stars&format=compact&ttl=120";
    const response = await handleApiRequest(get(path));
    expect(response.status).toBe(200);
    const svg = await svgBody(response);
    expect(svg).toContain(">STARS</text>");
    expect(svg).toContain(">1.23k</text>");
    expect(response.headers.get("cache-control")).toContain("s-maxage=120");
    expect(fetchMock).toHaveBeenCalledTimes(1);

    const again = await handleApiRequest(get(path));
    expect(again.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("returns an error badge when the value is missing", async () => {
    process.env.BADGE_ALLOWED_HOSTS = "api.test";
    mockFetch(() => new Response(JSON.stringify({ data: {} }), { status: 200 }));
    const response = await handleApiRequest(
      get("/api/v1/badge/json.svg?url=https%3A%2F%2Fapi.test%2Fstats.json&pointer=%2Fdata%2Fmissing"),
    );
    expect(response.status).toBe(404);
    expect(await svgBody(response)).toContain("value not found");
  });
});

describe("status, counter and monitoring endpoints", () => {
  it("renders status indicators with semantic colors", async () => {
    const response = await handleApiRequest(get("/api/v1/badge/status.svg?status=degraded"));
    expect(response.status).toBe(200);
    const svg = await svgBody(response);
    expect(svg).toContain(">degraded</text>");
    expect(svg).toContain('fill="#d97706"');

    const custom = await handleApiRequest(get("/api/v1/badge/status.svg?label=api&status=operational"));
    const customSvg = await svgBody(custom);
    expect(customSvg).toContain(">API</text>");
    expect(customSvg).toContain('fill="#149b6b"');
  });

  it("supports persistent counters via GET and POST", async () => {
    const create = await handleApiRequest(send("/api/v1/badge/counter", "POST", { id: "views", delta: 5 }));
    expect(create.status).toBe(200);
    expect(await create.json()).toMatchObject({ id: "views", value: 5 });

    const second = await handleApiRequest(send("/api/v1/badge/counter", "POST", { id: "views", delta: 2 }));
    expect(await second.json()).toMatchObject({ value: 7 });

    const increment = await handleApiRequest(get("/api/v1/badge/counter.svg?id=views&delta=3"));
    expect(increment.status).toBe(200);
    expect(await svgBody(increment)).toContain(">10</text>");

    const set = await handleApiRequest(get("/api/v1/badge/counter.svg?id=views&value=0"));
    expect(await svgBody(set)).toContain(">0</text>");

    const read = await handleApiRequest(get("/api/v1/badge/counter.svg?id=views"));
    expect(await svgBody(read)).toContain(">0</text>");
  });

  it("rejects invalid counter updates", async () => {
    const bad = await handleApiRequest(send("/api/v1/badge/counter", "POST", { id: "views", delta: 0 }));
    expect(bad.status).toBe(400);
    const both = await handleApiRequest(send("/api/v1/badge/counter", "POST", { id: "views", delta: 1, value: 2 }));
    expect(both.status).toBe(400);
    const badId = await handleApiRequest(get("/api/v1/badge/counter.svg?id=bad%20id"));
    expect(badId.status).toBe(400);
  });

  it("blocks SSRF targets on monitoring endpoints", async () => {
    const loopback = await handleApiRequest(get("/api/v1/badge/uptime/127.0.0.1.svg"));
    expect(loopback.status).toBe(400);
    const ssl = await handleApiRequest(get("/api/v1/badge/ssl/localhost.svg"));
    expect(ssl.status).toBe(400);
    const metadata = await handleApiRequest(get("/api/v1/badge/uptime/latency.svg?target=169.254.169.254"));
    expect(metadata.status).toBe(400);
  });

  it("probes a website and renders uptime and latency", async () => {
    process.env.BADGE_ALLOWED_HOSTS = "site.test";
    const fetchMock = mockFetch(() => new Response("ok", { status: 200 }));
    const uptime = await handleApiRequest(get("/api/v1/badge/uptime/site.test.svg"));
    expect(uptime.status).toBe(200);
    expect(await svgBody(uptime)).toContain(">up</text>");

    const latency = await handleApiRequest(get("/api/v1/badge/uptime/latency/site.test.svg"));
    expect(latency.status).toBe(200);
    expect(await svgBody(latency)).toMatch(/>\d+ms<\/text>/);
    expect(fetchMock).toHaveBeenCalled();
  });
});

describe("saved live badges", () => {
  async function createBadge(definition: unknown, extra: Record<string, unknown> = {}) {
    const response = await handleApiRequest(
      send("/api/v1/badges", "POST", { name: "Test badge", definition, ...extra }, { "X-Workspace-Token": TOKEN }),
    );
    expect(response.status).toBe(201);
    const data = (await response.json()) as { badge: { id: string; webhookToken: string; name: string; refreshSeconds: number } };
    return data.badge;
  }

  it("creates, renders, refreshes and deletes a custom live badge", async () => {
    const badge = await createBadge({ config: { label: "hello", value: "world", icon: "star" } });
    expect(badge.id).toMatch(/^[A-Za-z0-9_-]{6,24}$/);
    expect(badge.webhookToken.length).toBeGreaterThan(20);

    const live = await handleApiRequest(get(`/api/v1/badge/live/${badge.id}.svg`));
    expect(live.status).toBe(200);
    const svg = await svgBody(live);
    expect(svg).toContain(">HELLO</text>");
    expect(svg).toContain(">world</text>");
    expect(live.headers.get("cache-control")).toContain("s-maxage=300");

    // Unauthorized refresh is rejected
    const denied = await handleApiRequest(new Request(`${BASE}/api/v1/badge/live/${badge.id}/refresh`, { method: "POST" }));
    expect(denied.status).toBe(403);

    // Webhook token refresh works
    const refreshed = await handleApiRequest(
      new Request(`${BASE}/api/v1/badge/live/${badge.id}/refresh`, { method: "POST", headers: { "X-Webhook-Token": badge.webhookToken } }),
    );
    expect(refreshed.status).toBe(200);
    expect(await refreshed.json()).toMatchObject({ ok: true, id: badge.id });

    // Update with the workspace token
    const updated = await handleApiRequest(
      send(`/api/v1/badges/${badge.id}`, "PATCH", { refreshSeconds: 60, name: "Renamed" }, { "X-Workspace-Token": TOKEN }),
    );
    expect(updated.status).toBe(200);
    expect(await updated.json()).toMatchObject({ badge: { name: "Renamed", refreshSeconds: 60 } });

    const liveAgain = await handleApiRequest(get(`/api/v1/badge/live/${badge.id}.svg`));
    expect(liveAgain.status).toBe(200);
    expect(liveAgain.headers.get("cache-control")).toContain("s-maxage=60");

    // Another workspace cannot see or delete it
    const otherList = await handleApiRequest(get("/api/v1/badges", { "X-Workspace-Token": OTHER_TOKEN }));
    expect(otherList.status).toBe(200);
    expect(((await otherList.json()) as { badges: unknown[] }).badges).toHaveLength(0);
    const otherDelete = await handleApiRequest(
      new Request(`${BASE}/api/v1/badges/${badge.id}`, { method: "DELETE", headers: { "X-Workspace-Token": OTHER_TOKEN } }),
    );
    expect(otherDelete.status).toBe(404);

    const ownList = await handleApiRequest(get("/api/v1/badges", { "X-Workspace-Token": TOKEN }));
    expect(((await ownList.json()) as { badges: unknown[] }).badges).toHaveLength(1);

    const removed = await handleApiRequest(
      new Request(`${BASE}/api/v1/badges/${badge.id}`, { method: "DELETE", headers: { "X-Workspace-Token": TOKEN } }),
    );
    expect(removed.status).toBe(200);

    const gone = await handleApiRequest(get(`/api/v1/badge/live/${badge.id}.svg`));
    expect(gone.status).toBe(404);
  });

  it("renders a live badge backed by a provider and caches the rendered SVG", async () => {
    process.env.GITHUB_TOKEN = "token-should-not-leak";
    const fetchMock = mockFetch(() => new Response(JSON.stringify({ stargazers_count: 361 }), { status: 200 }));
    const badge = await createBadge({
      config: { theme: "glass", label: "custom label" },
      source: { provider: "github", metric: "stars", params: { owner: "acme", repo: "tool" } },
    });
    const live = await handleApiRequest(get(`/api/v1/badge/live/${badge.id}.svg`));
    expect(live.status).toBe(200);
    const svg = await svgBody(live);
    expect(svg).toContain(">CUSTOM LABEL</text>");
    expect(svg).toContain(">361</text>");
    expect(svg).not.toContain("token-should-not-leak");

    // Second request hits the rendered-badge cache, not the provider.
    const again = await handleApiRequest(get(`/api/v1/badge/live/${badge.id}.svg`));
    expect(again.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // A webhook refresh clears the rendered cache; the provider data is still cached.
    await handleApiRequest(
      new Request(`${BASE}/api/v1/badge/live/${badge.id}/refresh`, { method: "POST", headers: { "X-Webhook-Token": badge.webhookToken } }),
    );
    await handleApiRequest(get(`/api/v1/badge/live/${badge.id}.svg`));
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("requires a workspace token for management endpoints", async () => {
    expect((await handleApiRequest(get("/api/v1/badges"))).status).toBe(401);
    expect((await handleApiRequest(send("/api/v1/badges", "POST", { definition: { config: {} } }))).status).toBe(401);
    expect((await handleApiRequest(get("/api/v1/usage"))).status).toBe(401);
    const shortToken = await handleApiRequest(get("/api/v1/badges", { "X-Workspace-Token": "short" }));
    expect(shortToken.status).toBe(401);
  });

  it("rejects invalid definitions", async () => {
    const badProvider = await handleApiRequest(
      send("/api/v1/badges", "POST", { definition: { config: {}, source: { provider: "nope", metric: "x", params: {} } } }, { "X-Workspace-Token": TOKEN }),
    );
    expect(badProvider.status).toBe(400);
    const badRefresh = await handleApiRequest(
      send("/api/v1/badges", "POST", { refreshSeconds: 5, definition: { config: { label: "a", value: "b" } } }, { "X-Workspace-Token": TOKEN }),
    );
    expect(badRefresh.status).toBe(400);
    const badColor = await handleApiRequest(
      send("/api/v1/badges", "POST", { definition: { config: { label: "a", valueColor: "red" } } }, { "X-Workspace-Token": TOKEN }),
    );
    expect(badColor.status).toBe(400);
  });

  it("streams SSE updates to the owner only and records usage", async () => {
    const badge = await createBadge({ config: { label: "stream", value: "1" } });

    const denied = await handleApiRequest(get(`/api/v1/badge/live/${badge.id}/events`));
    expect(denied.status).toBe(403);

    const stream = await handleApiRequest(get(`/api/v1/badge/live/${badge.id}/events`, { "X-Workspace-Token": TOKEN }));
    expect(stream.status).toBe(200);
    expect(stream.headers.get("content-type")).toContain("text/event-stream");
    const reader = stream.body?.getReader();
    expect(reader).toBeDefined();
    const first = await reader!.read();
    const text = new TextDecoder().decode(first.value);
    expect(text).toContain("event: ready");
    expect(text).toContain(badge.id);
    await reader!.cancel();

    // Trigger an update event after refreshing the badge cache.
    await handleApiRequest(
      new Request(`${BASE}/api/v1/badge/live/${badge.id}/refresh`, { method: "POST", headers: { "X-Workspace-Token": TOKEN } }),
    );

    const usage = await handleApiRequest(get("/api/v1/usage", { "X-Workspace-Token": TOKEN }));
    expect(usage.status).toBe(200);
    const data = (await usage.json()) as { usage: { total: number; days: unknown[]; endpoints: Array<{ endpoint: string; count: number }> } };
    expect(data.usage.total).toBeGreaterThanOrEqual(1);
    expect(data.usage.days).toHaveLength(7);
    expect(data.usage.endpoints.some((entry) => entry.endpoint === "badges/create")).toBe(true);
  });
});

describe("metadata endpoints", () => {
  it("lists providers and metrics", async () => {
    const response = await handleApiRequest(get("/api/v1/providers"));
    expect(response.status).toBe(200);
    const data = (await response.json()) as { providers: Array<{ id: string; metrics: unknown[] }>; metrics: number };
    const ids = data.providers.map((provider) => provider.id);
    expect(ids).toEqual(
      expect.arrayContaining(["github", "npm", "pypi", "crates", "nuget", "rubygems", "packagist", "hex", "docker", "maven", "gitlab", "codeberg", "gitea", "uptime", "json", "status", "counter", "discord", "reddit"]),
    );
    expect(data.metrics).toBeGreaterThanOrEqual(30);
    expect(response.headers.get("cache-control")).toContain("s-maxage=3600");
  });
});
