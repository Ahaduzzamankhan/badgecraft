# Badgecraft

Premium dynamic SVG badges for repositories, packages, APIs, websites and any JSON endpoint.
Built with Next.js (App Router), TypeScript (strict), React, Tailwind CSS, shadcn/ui-style
components, Zod and Vercel Functions.

Badgecraft is not tied to one forge. GitHub, npm and PyPI are single providers in a universal
provider system. The visual default follows the compact reference badge: 28px tall, 6px radius,
dark label, colored value, soft sheen, thin translucent border, inline stroke icon, uppercase
Inter label and centered Space Mono value.

## Highlights

- **Rendering engine** (`src/lib/badge/`): pure TypeScript, independent of React and Node.
  - `renderer.ts` main SVG generation and deterministic IDs
  - `layout.ts` dynamic widths from measured text, icon and padding
  - `typography.ts` font stacks and advance-width text measurement
  - `icons.ts` 129 inline icons (68 Lucide stroke icons + 61 Simple Icons brand glyphs)
  - `gradients.ts`, `effects.ts` gradients, sheen, border, clip
  - `animations.ts` CSS/SMIL animations with static fallback, no embedded JavaScript
  - `themes.ts` Premium Dark (default), Minimal, Flat, Glass, Gradient, Classic
  - `sanitizer.ts` escaping, hex validation, clamping, safe-SVG checks
- **Editor** (`/editor`): instant live preview using the production renderer for design badges and
  the production API for live provider badges. Copy SVG, Markdown, HTML or URL, download SVG, reset,
  save to the dashboard. Compact URLs omit theme defaults.
- **Providers**: GitHub, npm, PyPI, crates.io, NuGet, RubyGems, Packagist, Hex.pm, Docker Hub,
  Maven Central, GitLab, Codeberg, Gitea (self-hosted), website uptime, latency, HTTP status, SSL
  expiry, DNS, Discord, Reddit, YouTube, Twitch, Telegram, Mastodon, custom JSON, status and counters.
- **API**: one catch-all Vercel Function at `/api/v1/[...path]` with ETags, conditional requests,
  cache headers, rate limiting, SSRF protection and SVG error badges on every badge route.
- **Saved live badges**: database-backed (Neon when `DATABASE_URL` is set), public live URLs,
  webhook-triggered cache invalidation, Server-Sent Events to the editor, usage summary.
- **Website**: landing, editor, explore, providers, docs, dashboard, settings.

## Quick start

```bash
bun install
bun run dev        # http://localhost:3000
bun run typecheck  # strict TypeScript
bun run test       # Vitest: engine unit tests + API integration tests
bun run build      # production build (Vercel compatible)
```

If the icon library needs regeneration (dev only):

```bash
bun run generate:icons   # writes src/lib/badge/icon-data.ts from lucide-static + simple-icons
```

## Example badges

```
GET /api/v1/badge/custom.svg?label=downloads&value=361&icon=download
GET /api/v1/badge/custom.svg?theme=glass&label=downloads&value=60&icon=circle-check&animation=shine
GET /api/v1/badge/github/stars/vercel/next.js.svg
GET /api/v1/badge/github/downloads/cli/cli.svg
GET /api/v1/badge/github/version/vercel/next.js.svg
GET /api/v1/badge/github/workflow/vercel/next.js/ci.yml.svg
GET /api/v1/badge/npm/version/react.svg
GET /api/v1/badge/npm/downloads/%40types%2Fnode.svg
GET /api/v1/badge/uptime/example.com.svg
GET /api/v1/badge/uptime/latency/example.com.svg
GET /api/v1/badge/uptime/ssl/example.com.svg
GET /api/v1/badge/json.svg?url=https%3A%2F%2Fapi.example.com%2Fstats.json&pointer=/stars&label=stars
GET /api/v1/badge/status.svg?status=operational
GET /api/v1/badge/counter.svg?id=page-views&delta=1
GET /api/v1/badge/live/<saved-id>.svg
```

Universal provider form: `GET /api/v1/badge/:provider/:metric.svg` with path parameters in order
or query parameters with the same names. Full reference is on `/docs`.

## API overview

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/api/v1/badge/custom.svg` | Design badge from query parameters |
| GET | `/api/v1/badge/:provider/:metric.svg` | Universal provider badge |
| GET | `/api/v1/badge/live/:id.svg` | Saved badge, cached for `refreshSeconds` |
| POST | `/api/v1/badge/live/:id/refresh` | Invalidate cache (workspace or `X-Webhook-Token`) |
| GET | `/api/v1/badge/live/:id/events` | SSE stream to the owner |
| GET | `/api/v1/badge/json.svg` | Custom JSON API |
| GET | `/api/v1/badge/status.svg` | Status indicator |
| GET/POST | `/api/v1/badge/counter.svg`, `/api/v1/badge/counter` | Counter read / increment / set |
| GET | `/api/v1/badge/uptime.svg` (+ `/:service.svg`) | Website checks |
| POST/GET | `/api/v1/badges`, `/api/v1/badges/:id` | Saved badge management (`X-Workspace-Token`) |
| GET | `/api/v1/usage` | Workspace usage summary |
| GET | `/api/v1/providers` | Provider metadata as JSON |

All badge responses are `image/svg+xml; charset=utf-8` with an `ETag`, `Cache-Control`,
`X-Content-Type-Options: nosniff`, a restrictive `Content-Security-Policy` and
`Cross-Origin-Resource-Policy: cross-origin`. `If-None-Match` returns `304`. Validation and
upstream errors return SVG error badges with the matching HTTP status.

## Deployment on Vercel

Deploy the repository directly. No VPS, Redis server or separate backend is needed.

- Pages use the App Router. The whole API is a single Node.js Vercel Function
  (`src/app/api/v1/[...path]/route.ts`).
- Everything works without external services: caching falls back to a bounded in-process memory
  store and saved badges fall back to a per-instance memory store.
- Optional services are serverless and HTTP-based:
  - `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`: shared cache + rate limits (Upstash REST, no server to run).
  - `DATABASE_URL`: Neon Postgres for saved badges and usage (tables are created on first use).

| Variable | Purpose |
| --- | --- |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | Shared serverless cache and rate limiting |
| `DATABASE_URL` | Neon Postgres for saved badges and usage |
| `GITHUB_TOKEN` | Higher GitHub API limits |
| `GITLAB_TOKEN` | GitLab token for private/limited projects |
| `YOUTUBE_API_KEY` | Enables YouTube subscribers |
| `TWITCH_CLIENT_ID`, `TWITCH_CLIENT_SECRET` | Enables Twitch followers |
| `TELEGRAM_BOT_TOKEN` | Enables Telegram member counts |
| `BADGE_WEBHOOK_SECRET` | Reserved for deployment-specific webhook signing |
| `BADGE_RATE_LIMIT` | Requests per minute per IP (default 180) |
| `BADGE_ALLOWED_HOSTS` | Comma-separated hosts exempt from private-address checks (local testing only) |
| `NEXT_PUBLIC_SITE_URL` | Public origin mentioned in docs/snippets |

Tokens are read from server env only and never appear in SVGs, JSON responses, cache keys or headers.

## Security

- All user text is stripped of control/bidi characters, length-limited and XML-escaped. Icons come
  from a fixed library; user markup is never embedded.
- Colors must be hex. Numbers are validated by Zod and clamped again in the renderer.
- Custom URLs (JSON, monitors, self-hosted Gitea/Mastodon) allow only http/https on ports
  80/443/8080/8443, reject credentials, and must resolve only to public IP addresses. Redirects are
  re-validated on each hop (max 3). Probes never follow redirects.
- Workspace tokens are anonymous browser secrets; only their SHA-256 hash is stored on the server.
- API rate limits: 180/min per IP; 30/min for counter mutations. Request bodies are capped at 100 KB.

## Project structure

```
src/
  app/
    page.tsx                 landing
    editor/page.tsx          interactive editor
    explore/page.tsx         badge gallery and templates
    providers/page.tsx       provider directory
    docs/page.tsx            API reference
    dashboard/page.tsx       saved badges and usage
    settings/page.tsx        workspace settings
    api/v1/[...path]/route.ts  the single API Vercel Function
  components/                UI primitives (shadcn/ui style), editor, dashboard, settings
  lib/
    badge/                   rendering engine (framework independent)
    providers/               provider architecture and integrations
    server/                  cache, database, validation, rate limits, SSRF guard, router
    client/                  workspace token, settings, URL and snippet builders
tests/                       Vitest unit and API integration tests
scripts/generate-icons.ts    icon library generator
```

## Use in your README

Live instance: `https://badgecraft-chi.vercel.app`. Copy an image URL and wrap it in Markdown.

```md
<!-- Static custom badge -->
![downloads](https://badgecraft-chi.vercel.app/api/v1/badge/custom.svg?label=downloads&value=361&icon=download)

<!-- Theme + animation -->
![downloads](https://badgecraft-chi.vercel.app/api/v1/badge/custom.svg?theme=glass&label=downloads&value=60&icon=circle-check&animation=shine)

<!-- GitHub: stars, latest release, workflow build status -->
![stars](https://badgecraft-chi.vercel.app/api/v1/badge/github/stars/vercel/next.js.svg)
![release](https://badgecraft-chi.vercel.app/api/v1/badge/github/version/vercel/next.js.svg)
![build](https://badgecraft-chi.vercel.app/api/v1/badge/github/workflow/OWNER/REPO/ci.yml.svg)

<!-- npm: version and downloads (scope packages as %40scope%2Fname) -->
![npm](https://badgecraft-chi.vercel.app/api/v1/badge/npm/version/react.svg)
![npm downloads](https://badgecraft-chi.vercel.app/api/v1/badge/npm/downloads/react.svg)

<!-- Any JSON API: pointer is a JSON pointer to the value -->
![stars](https://badgecraft-chi.vercel.app/api/v1/badge/json.svg?url=https%3A%2F%2Fapi.github.com%2Frepos%2Fvercel%2Fnext.js&pointer=/stargazers_count&label=stars)

<!-- Website checks -->
![uptime](https://badgecraft-chi.vercel.app/api/v1/badge/uptime/example.com.svg)
![latency](https://badgecraft-chi.vercel.app/api/v1/badge/uptime/latency/example.com.svg)

<!-- Status and counter -->
![api](https://badgecraft-chi.vercel.app/api/v1/badge/status.svg?status=operational&label=api)
![views](https://badgecraft-chi.vercel.app/api/v1/badge/counter.svg?id=my-readme&label=views)
```

Add `&theme=glass`, `&label=...`, `&labelColor=%23...&valueColor=%23...`, `&icon=...` or
`&animation=shine|pulse|count|gradient|icon|loading` to any badge URL. Use the
[editor](https://badgecraft-chi.vercel.app/editor) to build a badge and copy its Markdown or URL.

## Attributes

Icon glyphs come from Lucide (ISC license) and Simple Icons (CC0). Brand names and logos belong to
their respective owners. Fonts referenced by badges (Inter, Space Mono) are not embedded in the SVG;
each badge uses a safe fallback stack.
