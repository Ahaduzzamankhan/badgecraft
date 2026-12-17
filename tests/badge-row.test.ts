import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderBadge } from "@/lib/badge/renderer";
import { MAX_BADGES_PER_ROW, measureBadge, renderBadgeRow } from "@/lib/badge/row";
import { buildBadgeRowUrl } from "@/lib/client/badge-url";
import { handleApiRequest } from "@/lib/server/router";
import { resetMemoryCache } from "@/lib/server/cache";
import { resetMemoryStore } from "@/lib/server/saved-badges";

const BASE = "http://localhost:3000";
const TOKEN = "row-test-workspace-token-1234567890abcd";

function get(path: string, headers: Record<string, string> = {}): Request {
  return new Request(`${BASE}${path}`, { headers });
}

function mockFetch(handler: (url: string) => Response | Promise<Response>) {
  const fn = vi.fn(async (input: RequestInfo | URL) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    return handler(url);
  });
  vi.stubGlobal("fetch", fn);
  return fn;
}

beforeEach(() => {
  process.env.BADGE_RATE_LIMIT = "100000";
  delete process.env.GITHUB_TOKEN;
  resetMemoryCache();
  resetMemoryStore();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("renderBadgeRow", () => {
  it("renders many badges in exactly one SVG document", () => {
    const svg = renderBadgeRow([
      { label: "downloads", value: "361", icon: "download" },
      { label: "build", value: "passing", icon: "workflow" },
      { label: "npm", value: "19.1.0", icon: "npm" },
    ]);
    expect(svg.match(/<svg\b/g)).toHaveLength(1);
    expect(svg).toContain(">DOWNLOADS</text>");
    expect(svg).toContain(">361</text>");
    expect(svg).toContain(">BUILD</text>");
    expect(svg).toContain(">passing</text>");
    expect(svg).toContain(">NPM</text>");
    expect(svg).not.toContain("<script");
  });

  it("sizes the canvas from measured badges plus gaps", () => {
    const a = measureBadge({ label: "one", value: "1" });
    const b = measureBadge({ label: "two", value: "22" });
    const svg = renderBadgeRow(
      [
        { label: "one", value: "1" },
        { label: "two", value: "22" },
      ],
      { gap: 10 },
    );
    expect(svg).toContain(`width="${a.width + b.width + 10}"`);
    expect(svg).toContain(`height="${a.height}"`);
  });

  it("keeps element ids unique when badges are identical", () => {
    const config = { label: "same", value: "same", icon: "star", theme: "glass" as const, animation: "shine" as const };
    const svg = renderBadgeRow([config, config]);
    const clipIds = [...svg.matchAll(/id="(clip-[^"]+)"/g)].map((m) => m[1]);
    expect(clipIds).toHaveLength(2);
    expect(new Set(clipIds).size).toBe(2);
  });

  it("wraps into multiple visual rows with cols", () => {
    const svg = renderBadgeRow(
      [
        { label: "a", value: "1" },
        { label: "b", value: "2" },
        { label: "c", value: "3" },
        { label: "d", value: "4" },
      ],
      { cols: 2, rowGap: 4 },
    );
    // Two rows of 28px badges + one 4px row gap.
    expect(svg).toContain(`height="60"`);
    expect(svg).toContain(">D</text>");
  });

  it("rejects empty and oversized rows", () => {
    expect(() => renderBadgeRow([])).toThrow();
    expect(() =>
      renderBadgeRow(Array.from({ length: MAX_BADGES_PER_ROW + 1 }, (_, i) => ({ label: `b${i}`, value: "1" }))),
    ).toThrow();
  });

  it("single-badge rendering is unchanged", () => {
    const svg = renderBadge({ label: "downloads", value: "361", icon: "download" });
    expect(svg.match(/<svg\b/g)).toHaveLength(1);
    expect(svg).toContain(">DOWNLOADS</text>");
  });
});

describe("badge-row endpoint", () => {
  it("renders indexed custom badges as one response with one cache entry", async () => {
    const response = await handleApiRequest(
      get(
        "/api/v1/badge-row.svg?0.label=downloads&0.value=361&0.icon=download&1.label=build&1.value=passing&1.icon=workflow",
      ),
    );
    expect(response.status).toBe(200);
    const svg = await response.text();
    expect(svg.match(/<svg\b/g)).toHaveLength(1);
    expect(svg).toContain(">DOWNLOADS</text>");
    expect(svg).toContain(">passing</text>");
    // Static row: long shared cache, exactly like a static custom badge.
    expect(response.headers.get("cache-control")).toContain("s-maxage=604800");
    expect(response.headers.get("etag")).toBeTruthy();

    const etag = response.headers.get("etag") as string;
    const again = await handleApiRequest(
      get("/api/v1/badge-row.svg?0.label=downloads&0.value=361&0.icon=download&1.label=build&1.value=passing&1.icon=workflow", {
        "If-None-Match": etag,
      }),
    );
    expect(again.status).toBe(304);
  });

  it("supports the item= shorthand and the /badge/row.svg alias", async () => {
    const shorthand = await handleApiRequest(get("/api/v1/badge-row.svg?item=downloads|361|download&item=build|passing"));
    expect(shorthand.status).toBe(200);
    const svg = await shorthand.text();
    expect(svg).toContain(">DOWNLOADS</text>");
    expect(svg).toContain(">BUILD</text>");

    const alias = await handleApiRequest(get("/api/v1/badge/row.svg?item=up|99|activity"));
    expect(alias.status).toBe(200);
    expect(await alias.text()).toContain(">99</text>");
  });

  it("applies global style defaults and per-item overrides", async () => {
    const response = await handleApiRequest(
      get("/api/v1/badge-row.svg?theme=flat&0.label=first&0.value=1&1.label=second&1.value=2&1.labelColor=%23111111"),
    );
    expect(response.status).toBe(200);
    const svg = await response.text();
    expect(svg).toContain(">FIRST</text>");
    expect(svg).toContain(">SECOND</text>");
  });

  it("mixes provider badges into the same single request", async () => {
    const fetchMock = mockFetch((url) => {
      if (url === "https://api.github.com/repos/vercel/next.js") {
        return new Response(JSON.stringify({ stargazers_count: 12840 }), { status: 200 });
      }
      if (url === "https://registry.npmjs.org/react/latest") {
        return new Response(JSON.stringify({ version: "19.1.0" }), { status: 200 });
      }
      return new Response(null, { status: 404 });
    });

    const response = await handleApiRequest(
      get(
        "/api/v1/badge-row.svg?0.provider=github&0.metric=stars&0.owner=vercel&0.repo=next.js&1.provider=npm&1.metric=version&1.package=react&2.label=docs&2.value=passing",
      ),
    );
    expect(response.status).toBe(200);
    const svg = await response.text();
    expect(svg.match(/<svg\b/g)).toHaveLength(1);
    expect(svg).toContain(">STARS</text>");
    expect(svg).toContain(">12.8k</text>");
    expect(svg).toContain(">19.1.0</text>");
    expect(svg).toContain(">DOCS</text>");
    // One origin invocation resolved both providers (each upstream cached).
    expect(fetchMock.mock.calls.length).toBeGreaterThanOrEqual(2);
    // GitHub stars TTL is 1800s, so the shared row entry uses the minimum.
    expect(response.headers.get("cache-control")).toContain("s-maxage=");
    expect(response.headers.get("cache-control")).not.toContain("no-store");
  });

  it("degrades a failing provider slot instead of failing the whole row", async () => {
    mockFetch((url) => {
      if (url.includes("api.github.com")) return new Response(null, { status: 500 });
      return new Response(null, { status: 404 });
    });
    const response = await handleApiRequest(
      get("/api/v1/badge-row.svg?0.label=docs&0.value=passing&1.provider=github&1.metric=stars&1.owner=ghost&1.repo=broken"),
    );
    expect(response.status).toBe(200);
    const svg = await response.text();
    expect(svg).toContain(">passing</text>");
    expect(svg).toContain(">ERROR</text>");
  });

  it("includes saved live badges by id", async () => {
    const created = await handleApiRequest(
      new Request(`${BASE}/api/v1/badges`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Workspace-Token": TOKEN },
        body: JSON.stringify({ name: "Live one", definition: { config: { label: "live", value: "42", icon: "star" } } }),
      }),
    );
    expect(created.status).toBe(201);
    const { badge } = (await created.json()) as { badge: { id: string } };

    const response = await handleApiRequest(
      get(`/api/v1/badge-row.svg?0.live=${badge.id}&1.label=static&1.value=ok`),
    );
    expect(response.status).toBe(200);
    const svg = await response.text();
    expect(svg).toContain(">LIVE</text>");
    expect(svg).toContain(">42</text>");
    expect(svg).toContain(">STATIC</text>");
  });

  it("rejects rows with no badges, too many badges and unknown providers", async () => {
    const empty = await handleApiRequest(get("/api/v1/badge-row.svg"));
    expect(empty.status).toBe(400);

    const many = new URLSearchParams();
    for (let i = 0; i < MAX_BADGES_PER_ROW + 1; i++) {
      many.set(`${i}.label`, `b${i}`);
      many.set(`${i}.value`, "1");
    }
    const tooMany = await handleApiRequest(get(`/api/v1/badge-row.svg?${many.toString()}`));
    expect(tooMany.status).toBe(400);

    const unknown = await handleApiRequest(get("/api/v1/badge-row.svg?0.provider=nope&0.metric=x"));
    expect(unknown.status).toBe(400);
    expect(await unknown.text()).toContain(">INVALID</text>");
  });

  it("round-trips URLs built by buildBadgeRowUrl", async () => {
    mockFetch((url) => {
      if (url.includes("react")) {
        return new Response(JSON.stringify({ downloads: 1284000 }), { status: 200 });
      }
      return new Response(null, { status: 404 });
    });
    const { path } = buildBadgeRowUrl(
      "",
      [
        { label: "downloads", value: "361", icon: "download" },
        { provider: "npm", metric: "downloads", params: { package: "react" }, label: "npm downloads" },
      ],
      { gap: 8, cols: 2 },
    );
    const response = await handleApiRequest(get(path));
    expect(response.status).toBe(200);
    const svg = await response.text();
    expect(svg).toContain(">361</text>");
    expect(svg).toContain(">1.28m</text>");
  });
});
