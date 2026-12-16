import type { Metadata } from "next";
import Link from "next/link";
import { BadgeInline } from "@/components/badge-inline";
import { CopyButton } from "@/components/copy-button";
import { THEME_LIST } from "@/lib/badge/themes";
import { listProviderMeta, totalMetricCount } from "@/lib/providers/registry";

export const metadata: Metadata = {
  title: "Documentation",
  description: "Badgecraft API reference: custom badges, providers, live badges, caching, security and deployment.",
};

export const dynamic = "force-dynamic";

function Code({ code }: { code: string }) {
  return (
    <div className="relative">
      <pre className="overflow-x-auto rounded-lg border border-white/[.08] bg-black p-4 pr-12 font-mono text-[11.5px] leading-relaxed text-white/60 scrollbar-thin">
        {code}
      </pre>
      <div className="absolute right-2 top-2">
        <CopyButton text={code} label="Copy code" iconOnly variant="ghost" />
      </div>
    </div>
  );
}

function DocSection({
  id,
  kicker,
  title,
  children,
}: {
  id: string;
  kicker: string;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section id={id} className="scroll-mt-24 space-y-5">
      <div>
        <p className="text-xs font-medium text-white/40">{kicker}</p>
        <h2 className="mt-2 text-2xl font-semibold tracking-tight">{title}</h2>
      </div>
      {children}
    </section>
  );
}

function Table({ head, rows }: { head: string[]; rows: string[][] }) {
  return (
    <div className="overflow-x-auto rounded-lg border border-white/[.08]">
      <table className="w-full min-w-[640px] text-left text-[12.5px]">
        <thead className="bg-white/[.03] text-[11px] font-medium text-white/40">
          <tr>
            {head.map((cell) => (
              <th key={cell} className="px-3 py-2.5 font-medium">
                {cell}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-white/[.06]">
          {rows.map((row, index) => (
            <tr key={index} className="text-white/55">
              {row.map((cell, cellIndex) => (
                <td key={cellIndex} className={cellIndex === 0 ? "px-3 py-2.5 font-mono text-[11.5px] text-white/85" : "px-3 py-2.5"}>
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const CONFIG_PARAMS: string[][] = [
  ["label / value", "string", "Text of each section. Label is uppercase by default. Max 48 / 80 characters."],
  ["theme", "enum", "premium-dark (default), minimal, flat, glass, gradient, classic."],
  ["labelColor, valueColor", "hex", "Section backgrounds. Defaults come from the theme (#151922 / #149B6B)."],
  ["labelTextColor, valueTextColor", "hex", "Text colors. Defaults #A7B0BE / #FFFFFF."],
  ["gradientFrom, gradientTo", "hex", "Gradient stops. Empty stops disable a theme gradient."],
  ["gradientAngle", "0–360", "0 = left to right, 90 = top to bottom. Default 0."],
  ["gradientTarget", "enum", "value (default), label, both."],
  ["borderColor, borderOpacity", "hex, 0–1", "Inset hairline border. Default #FFFFFF at 0.14."],
  ["borderRadius", "0–24", "Corner radius in px. Default 6."],
  ["height", "16–56", "Badge height in px. Default 28. Typography, icon and padding scale with it."],
  ["labelFont, valueFont", "enum", "inter, segoe, system, space-mono, mono, serif. Defaults inter / space-mono."],
  ["labelFontSize, valueFontSize", "6–24", "Font sizes in px. Defaults 10.5 / 11.5."],
  ["labelWeight, valueWeight", "100–900", "Font weights. Defaults 600 / 700."],
  ["labelLetterSpacing, valueLetterSpacing", "0–4", "Letter spacing in px. Defaults 1.1 / 0."],
  ["uppercase", "boolean", "Uppercase label. Default true."],
  ["icon", "icon id", "Built-in icon id, or none. Aliases like star, download, tag are accepted."],
  ["iconPosition", "left | right", "Left sits in the label (or value if no label). Default left."],
  ["iconSize, iconColor", "8–52, hex", "Icon size in px (default 14) and stroke/fill color (#D7DEE8)."],
  ["sheen", "0–2", "Sheen intensity multiplier. 1 = reference sheen, 0 = off."],
  ["padding, gap", "2–20, 0–12", "Section padding (10) and icon-to-text gap (6), in px."],
  ["animation", "enum", "none (default), pulse, shine, count, gradient, loading, icon."],
  ["animationSpeed", "0.3–30", "Cycle duration in seconds. Defaults depend on the animation."],
];

const ENDPOINTS: string[][] = [
  ["GET /api/v1/badge/custom.svg", "Custom badge from query parameters."],
  ["GET /api/v1/badge/:provider/:metric.svg", "Universal provider form. Parameters may be path segments or query values."],
  ["GET /api/v1/badge/github/stars/:owner/:repo.svg", "GitHub stars. Also /downloads/, /version/, /workflow/."],
  ["GET /api/v1/badge/npm/version/:package.svg", "npm latest version. Also /downloads/."],
  ["GET /api/v1/badge/uptime/:service.svg", "Website uptime check for a hostname or URL."],
  ["GET /api/v1/badge/live/:id.svg", "Rendered saved badge, cached for its refresh interval."],
  ["GET /api/v1/badge/json.svg", "Value from any public JSON endpoint (SSRF-protected)."],
  ["GET /api/v1/badge/status.svg", "Status indicator from status=... or a probed url=...."],
  ["GET /api/v1/badge/counter.svg", "Persistent counter. Add delta=1 to increment or value=N to set."],
];

export default function DocsPage() {
  const providerCount = listProviderMeta().length;
  const metricCount = totalMetricCount();

  return (
    <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
      <header className="max-w-2xl border-b border-white/[.08] pb-10">
        <p className="text-sm font-medium text-white/45">Documentation</p>
        <h1 className="mt-3 text-4xl font-semibold tracking-[-0.03em]">
          <span className="text-gradient">Badgecraft API reference</span>
        </h1>
        <p className="mt-4 text-white/55">
          {providerCount} providers, {metricCount} live metrics and one rendering engine. Every badge endpoint
          returns <code className="font-mono text-[12px] text-white/80">image/svg+xml</code>, an ETag and cache headers.
        </p>
      </header>

      <div className="mt-12 space-y-16">
        <DocSection id="quickstart" kicker="01" title="Quick start">
          <p className="max-w-2xl text-sm leading-relaxed text-white/55">
            Use the deployed origin in place of <code className="font-mono text-[12px] text-white/80">https://your-app.vercel.app</code>.
            Badges work in Markdown, HTML and anywhere an image URL is accepted.
          </p>
          <Code
            code={`![stars](https://your-app.vercel.app/api/v1/badge/github/stars/vercel/next.js.svg)

<img src="https://your-app.vercel.app/api/v1/badge/custom.svg?theme=glass&label=downloads&value=60&icon=circle-check&animation=shine" alt="downloads" height="28" />`}
          />
          <div className="flex flex-wrap items-center gap-2.5 rounded-lg border border-white/[.08] bg-white/[.02] p-4">
            <span className="mr-1 text-xs text-white/40">Result:</span>
            <BadgeInline config={{ label: "downloads", value: "361", icon: "download" }} />
            <BadgeInline config={{ theme: "glass", label: "downloads", value: "60", icon: "circle-check", animation: "shine" }} />
          </div>
        </DocSection>

        <DocSection id="custom" kicker="02" title="Custom badge endpoint">
          <Table head={["Endpoint", "Purpose"]} rows={ENDPOINTS} />
          <h3 className="pt-2 text-base font-medium">GET /api/v1/badge/custom.svg</h3>
          <p className="max-w-2xl text-sm leading-relaxed text-white/55">
            All parameters are optional except that a badge always shows something: when both label and value
            are empty the value becomes <code className="font-mono text-[12px] text-white/80">badge</code>.
            Unknown parameters are ignored; invalid values return a 400 error badge. Aliases:{" "}
            <code className="font-mono text-[12px] text-white/80">color</code> → valueColor,{" "}
            <code className="font-mono text-[12px] text-white/80">radius</code> → borderRadius,{" "}
            <code className="font-mono text-[12px] text-white/80">fontFamily</code> or{" "}
            <code className="font-mono text-[12px] text-white/80">font</code> → labelFont.
          </p>
          <Table head={["Parameter", "Type / range", "Notes"]} rows={CONFIG_PARAMS} />
        </DocSection>

        <DocSection id="providers" kicker="03" title="Provider badges">
          <p className="max-w-2xl text-sm leading-relaxed text-white/55">
            Provider badges use the endpoint <code className="font-mono text-[12px] text-white/80">/api/v1/badge/&lt;provider&gt;/&lt;metric&gt;.svg</code>.
            Path segments fill the metric parameters in order. Query parameters with the same names also work.
            All custom style parameters (theme, colors, icon, animation, label override) apply.
          </p>
          <Code
            code={`# GitHub
GET /api/v1/badge/github/stars/vercel/next.js.svg
GET /api/v1/badge/github/downloads/cli/cli.svg
GET /api/v1/badge/github/version/vercel/next.js.svg
GET /api/v1/badge/github/workflow/vercel/next.js/ci.yml.svg   (or ?workflow=ci.yml)

# npm (scoped packages: /@scope/name.svg or /@scope%2Fname.svg)
GET /api/v1/badge/npm/version/react.svg
GET /api/v1/badge/npm/downloads/%40types%2Fnode.svg

# Registries
GET /api/v1/badge/pypi/version/requests.svg
GET /api/v1/badge/pypi/downloads/requests.svg
GET /api/v1/badge/crates/version/serde.svg
GET /api/v1/badge/nuget/version/Newtonsoft.Json.svg
GET /api/v1/badge/rubygems/downloads/rails.svg
GET /api/v1/badge/packagist/version/laravel/framework.svg
GET /api/v1/badge/hex/version/phoenix.svg
GET /api/v1/badge/docker/pulls/library/nginx.svg
GET /api/v1/badge/maven/version/com.google.guava/guava.svg

# Forges and community
GET /api/v1/badge/gitlab/stars/gitlab-org/gitlab-runner.svg
GET /api/v1/badge/codeberg/version/forgejo/forgejo.svg
GET /api/v1/badge/gitea/stars/gitea.example.com/owner/repo.svg
GET /api/v1/badge/discord/members/discord.svg
GET /api/v1/badge/reddit/members/programming.svg
GET /api/v1/badge/youtube/subscribers/UC_x5XG1OV2P6uZZ5FSM9Ttw.svg
GET /api/v1/badge/twitch/followers/twitch.svg
GET /api/v1/badge/telegram/members/telegram.svg
GET /api/v1/badge/mastodon/followers/mastodon.social/Gargron.svg`}
          />
          <p className="max-w-2xl text-sm leading-relaxed text-white/55">
            YouTube, Twitch and Telegram need server credentials and return a clear error badge when they are
            not configured. See the <Link href="/providers" className="text-white underline underline-offset-4">providers page</Link>{" "}
            for every metric, parameter and example URL.
          </p>
        </DocSection>

        <DocSection id="monitoring" kicker="04" title="Monitoring, JSON, status and counters">
          <Code
            code={`# Website checks (any hostname or URL; URL-encode paths)
GET /api/v1/badge/uptime/example.com.svg
GET /api/v1/badge/uptime/latency/example.com.svg
GET /api/v1/badge/uptime/status/example.com.svg
GET /api/v1/badge/uptime/ssl/example.com.svg
GET /api/v1/badge/uptime/dns/example.com.svg
GET /api/v1/badge/ssl/example.com.svg        (alias)
GET /api/v1/badge/latency/example.com.svg    (alias)

# Custom JSON: any public JSON document, JSON pointer or dot path
GET /api/v1/badge/json.svg?url=https%3A%2F%2Fapi.example.com%2Fstats.json&pointer=/stars&label=stars&format=compact
    params: url, pointer, prefix, suffix, format=auto|compact|integer|raw, color, ttl=30..86400

# Status indicator: fixed value or probed URL
GET /api/v1/badge/status.svg?status=operational
GET /api/v1/badge/status.svg?url=https%3A%2F%2Fexample.com%2Fhealth&label=api

# Counter: read, increment or set
GET /api/v1/badge/counter.svg?id=page-views
GET /api/v1/badge/counter.svg?id=page-views&delta=1
GET /api/v1/badge/counter.svg?id=page-views&value=0
POST /api/v1/badge/counter   {"id":"page-views","delta":1}`}
          />
          <p className="max-w-2xl text-sm leading-relaxed text-white/55">
            Monitors never follow redirects. They return HTTP status codes as data (a 301 counts as up).
            Latency is measured server-side and cached for 60 seconds. SSL checks read the certificate
            expiry over TLS and cache for 6 hours.
          </p>
        </DocSection>

        <DocSection id="live" kicker="05" title="Saved live badges, webhooks and SSE">
          <p className="max-w-2xl text-sm leading-relaxed text-white/55">
            Saved badges live on the server and render from their stored configuration. Manage them with the{" "}
            <code className="font-mono text-[12px] text-white/80">X-Workspace-Token</code> header. The dashboard
            and editor create this anonymous token in your browser; the server stores only its SHA-256 hash.
          </p>
          <Table
            head={["Endpoint", "Purpose"]}
            rows={[
              ["POST /api/v1/badges", "Create a saved badge. Body: { name, refreshSeconds, definition: { config, source? } }."],
              ["GET /api/v1/badges", "List saved badges for the workspace."],
              ["GET /api/v1/badges/:id", "Read one saved badge."],
              ["PATCH / PUT /api/v1/badges/:id", "Update name, refresh interval or definition. Cache is invalidated."],
              ["DELETE /api/v1/badges/:id", "Delete a saved badge."],
              ["GET /api/v1/badge/live/:id.svg", "Public SVG. Cached at the edge for refreshSeconds."],
              ["POST /api/v1/badge/live/:id/refresh", "Invalidate the cached SVG. Auth: workspace header or X-Webhook-Token."],
              ["GET /api/v1/badge/live/:id/events", "Server-Sent Events stream (owner only): ready, update, ping, deleted."],
              ["GET /api/v1/usage", "Usage summary for the workspace: totals, last 7 days, top endpoints."],
              ["GET /api/v1/providers", "Provider and metric metadata as JSON."],
            ]}
          />
          <p className="max-w-2xl text-sm leading-relaxed text-white/55">
            A live badge can be purely custom or pull from a provider on every refresh. For provider badges,{" "}
            <code className="font-mono text-[12px] text-white/80">definition.source</code> is{" "}
            <code className="font-mono text-[12px] text-white/80">{"{ provider, metric, params }"}</code> and the config acts as
            style plus optional label override. Trigger a refresh from any system:
          </p>
          <Code
            code={`curl -X POST https://your-app.vercel.app/api/v1/badge/live/<id>/refresh \\
  -H "X-Webhook-Token: <badge webhook token>"`}
          />
        </DocSection>

        <DocSection id="themes" kicker="06" title="Themes and animations">
          <div className="grid gap-px overflow-hidden rounded-xl border border-white/10 bg-white/[.08] sm:grid-cols-2 lg:grid-cols-3">
            {THEME_LIST.map((theme) => (
              <div key={theme.id} className="space-y-3 bg-[#050505] p-5">
                <BadgeInline config={{ theme: theme.id, label: theme.sample.label, value: theme.sample.value, icon: theme.sample.icon }} />
                <div>
                  <div className="text-sm font-medium">
                    {theme.name} <code className="ml-1 font-mono text-[11px] font-normal text-white/40">{theme.id}</code>
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-white/45">{theme.description}</p>
                </div>
              </div>
            ))}
          </div>
          <p className="max-w-2xl text-sm leading-relaxed text-white/55">
            Animations are optional and use CSS keyframes or SMIL. A static badge is always present in the same
            document. CSS animations stop under <code className="font-mono text-[12px] text-white/80">prefers-reduced-motion</code>.
            Sweep and gradient effects start hidden, so they never leave a stray overlay when SMIL is unsupported.
          </p>
        </DocSection>

        <DocSection id="caching" kicker="07" title="Caching, ETags and errors">
          <Table
            head={["Header or status", "Behaviour"]}
            rows={[
              ["ETag", "Strong ETag derived from the exact SVG body. Send If-None-Match to get 304 Not Modified."],
              ["Custom badges", "public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800."],
              ["Provider badges", "public, max-age=0, s-maxage=<provider ttl>, stale-while-revalidate=<4x ttl>."],
              ["Live badges", "public, max-age=0, s-maxage=<refreshSeconds>, stale-while-revalidate=<2x>."],
              ["Upstream cache", "Provider responses are cached separately with fresh and stale windows; stale data is served when an upstream fails."],
              ["Error responses", "Cache-Control: no-store. /api/v1/badge/* errors are valid SVG error badges."],
            ]}
          />
          <Table
            head={["Status", "Meaning"]}
            rows={[
              ["200", "Valid SVG badge."],
              ["304", "Not modified (If-None-Match matched)."],
              ["400", "Invalid parameter. Badge shows label 'invalid' and the reason."],
              ["401 / 403", "Missing workspace token, or not allowed to refresh a badge."],
              ["404", "Unknown provider or metric, unknown route, or upstream reports not found."],
              ["429", "Rate limit exceeded. Retry-After header is set."],
              ["502 / 503 / 504", "Upstream error, provider not configured or rate limited, or upstream timeout."],
            ]}
          />
        </DocSection>

        <DocSection id="security" kicker="08" title="Security and limits">
          <ul className="max-w-2xl list-disc space-y-2 pl-5 text-sm leading-relaxed text-white/55 marker:text-white/25">
            <li>All user text is stripped of control and bidi characters, length-limited and XML-escaped. Icons are selected from a fixed library; no user markup is ever embedded.</li>
            <li>Colors must be hex values. Numbers are validated and clamped by Zod and again by the resolver.</li>
            <li>Custom URLs (JSON, monitors, self-hosted Gitea, Mastodon) allow only http/https on ports 80, 443, 8080 or 8443, reject credentials, and must resolve only to public IP addresses. Redirects are re-validated on each hop, up to 3 hops.</li>
            <li>SVG responses carry a restrictive Content-Security-Policy, X-Content-Type-Options: nosniff and Cross-Origin-Resource-Policy: cross-origin.</li>
            <li>API tokens (GitHub, GitLab, Twitch, YouTube, Telegram) are read from server env only. They never appear in SVG output, results, logs or cache keys.</li>
            <li>Rate limit: 180 requests per minute per IP for the API; 30 per minute for counter mutations.</li>
            <li>Request bodies are limited to 100 KB; saved badges are limited to 100 per workspace and a maximum refresh interval of 24 hours.</li>
          </ul>
        </DocSection>

        <DocSection id="deploy" kicker="09" title="Deployment and environment">
          <p className="max-w-2xl text-sm leading-relaxed text-white/55">
            The app deploys directly to Vercel: pages are static or server-rendered and the whole API is one
            Vercel Function at <code className="font-mono text-[12px] text-white/80">/api/v1/[...path]</code>. No VPS,
            Redis server or separate backend is needed. Every environment variable is optional:
          </p>
          <Table
            head={["Variable", "Purpose"]}
            rows={[
              ["UPSTASH_REDIS_REST_URL, UPSTASH_REDIS_REST_TOKEN", "Optional serverless Redis over HTTPS for shared caching and rate limits. Without them, an in-process memory cache is used."],
              ["DATABASE_URL", "Optional Neon Postgres for saved badges and usage. Without it, saved badges use per-instance memory."],
              ["GITHUB_TOKEN / GITLAB_TOKEN", "Raise API limits and read private repositories you can access."],
              ["TWITCH_CLIENT_ID, TWITCH_CLIENT_SECRET", "Enable the Twitch followers provider."],
              ["YOUTUBE_API_KEY", "Enable the YouTube subscribers provider."],
              ["TELEGRAM_BOT_TOKEN", "Enable the Telegram members provider."],
              ["BADGE_WEBHOOK_SECRET", "Reserved for deployment-specific webhook signing."],
              ["BADGE_RATE_LIMIT", "Override the per-minute request limit."],
              ["BADGE_ALLOWED_HOSTS", "Comma-separated hosts exempt from private-address checks (local testing only)."],
              ["NEXT_PUBLIC_SITE_URL", "Optional public origin used in docs and snippets."],
            ]}
          />
          <Code
            code={`bun install
bun run dev          # http://localhost:3000
bun run test         # Vitest unit and API tests
bun run typecheck    # strict TypeScript
bun run build        # production build for Vercel`}
          />
        </DocSection>
      </div>
    </div>
  );
}
