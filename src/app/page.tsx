import Link from "next/link";
import type { Metadata } from "next";
import {
  Activity,
  ArrowRight,
  ArrowUpRight,
  Braces,
  Check,
  Code2,
  Gauge,
  Layers,
  Lock,
  Palette,
  ShieldCheck,
  Sparkles,
  Terminal,
  Zap,
} from "lucide-react";
import { BadgeInline } from "@/components/badge-inline";
import { buttonVariants } from "@/components/ui/button";
import { THEME_LIST } from "@/lib/badge/themes";
import type { BadgeConfig } from "@/lib/badge/types";
import { listProviderMeta, totalMetricCount } from "@/lib/providers/registry";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Badgecraft — Premium dynamic SVG badges",
  description:
    "Build compact, polished SVG badges with live data from GitHub, npm, registries, monitors and any JSON endpoint.",
};

const HERO_BADGES: BadgeConfig[] = [
  { label: "downloads", value: "1,284", icon: "download" },
  { label: "build", value: "passing", icon: "workflow", valueColor: "#149B6B" },
  { label: "npm", value: "19.1.0", icon: "npm" },
  { label: "uptime", value: "up", icon: "activity" },
  { label: "latency", value: "142ms", icon: "gauge", valueColor: "#0EA5E9" },
  { label: "release", value: "v2.4.0", icon: "tag", valueColor: "#6366F1" },
];

const FEATURES = [
  {
    icon: Palette,
    title: "Compact by design",
    body: "28px tall by default, 6px radius, dark label, colored value, soft sheen and a hairline border. Widths come from measured text, never fixed numbers.",
  },
  {
    icon: Activity,
    title: "Live data providers",
    body: "GitHub, npm, PyPI, crates.io, Docker Hub, GitLab, Codeberg, monitors, social counts and more. Each provider validates data and caches independently.",
  },
  {
    icon: Braces,
    title: "Any JSON endpoint",
    body: "Point the API at a public JSON URL with a JSON pointer. Counters, status indicators and website probes are built in too.",
  },
  {
    icon: Sparkles,
    title: "Motion without JavaScript",
    body: "Pulse, shine, gradient transitions, value reveals and icon motion use CSS and SMIL only. A static SVG is always present as the fallback.",
  },
  {
    icon: Zap,
    title: "Edge-ready delivery",
    body: "ETags, conditional requests, stale-while-revalidate and CDN cache headers on every badge. Rendering is pure TypeScript with no runtime dependencies.",
  },
  {
    icon: ShieldCheck,
    title: "Secure by default",
    body: "All text is escaped, icons come from a fixed library, custom URLs pass SSRF checks, and API tokens never appear in SVGs or responses.",
  },
];

const ANIMATIONS: Array<{ label: string; value: string; icon: string; animation: BadgeConfig["animation"] }> = [
  { label: "Shine", value: "sweep", icon: "sparkles", animation: "shine" },
  { label: "Pulse", value: "live", icon: "activity", animation: "pulse" },
  { label: "Gradient", value: "animated", icon: "palette", animation: "gradient" },
  { label: "Value reveal", value: "361", icon: "download", animation: "count" },
  { label: "Loading", value: "syncing", icon: "refresh-cw", animation: "loading" },
  { label: "Icon motion", value: "ping", icon: "circle-dot", animation: "icon" },
];

const CATEGORY_LABELS: Record<string, string> = {
  development: "Development platforms",
  packages: "Package managers",
  ci: "CI and quality",
  monitoring: "Monitoring",
  infrastructure: "Infrastructure",
  community: "Community and social",
  custom: "Custom integrations",
};

export default function HomePage() {
  const providers = listProviderMeta();
  const metrics = totalMetricCount();
  const categories = [...new Set(providers.map((provider) => provider.category))];

  return (
    <div>
      {/* Hero */}
      <section className="relative overflow-hidden border-b border-white/[.08]">
        <div
          className="absolute inset-0 bg-grid [mask-image:radial-gradient(ellipse_60%_55%_at_50%_0%,black_25%,transparent_100%)]"
          aria-hidden="true"
        />
        <div className="hero-glow absolute inset-x-0 top-0 h-[560px]" aria-hidden="true" />
        <div className="relative mx-auto max-w-6xl px-4 pb-20 pt-20 sm:px-6 sm:pb-28 sm:pt-28">
          <div className="mx-auto max-w-3xl text-center">
            <div className="mx-auto mb-7 inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[.03] px-3 py-1 text-xs text-white/55 backdrop-blur">
              <span className="h-1.5 w-1.5 rounded-full bg-[#34D399]" />
              Badge API v1 · {providers.length} providers · {metrics} metrics
            </div>
            <h1 className="text-balance text-5xl font-semibold leading-[1.02] tracking-[-0.045em] sm:text-7xl">
              <span className="text-gradient">Badges that look</span>
              <br />
              <span className="text-gradient">engineered.</span>
            </h1>
            <p className="mx-auto mt-6 max-w-xl text-balance text-base leading-relaxed text-white/55 sm:text-lg">
              Compact SVG badges for repos, packages, APIs and websites. Live data, real design
              controls and one URL shape, rendered at the edge and embedded anywhere Markdown works.
            </p>
            <div className="mt-9 flex flex-wrap items-center justify-center gap-3">
              <Link
                href="/editor"
                className={cn(buttonVariants({ size: "lg" }), "h-10 rounded-lg px-5 text-[13px] font-medium")}
              >
                Open editor <ArrowRight className="h-3.5 w-3.5" />
              </Link>
              <Link
                href="/docs"
                className={cn(
                  buttonVariants({ variant: "outline", size: "lg" }),
                  "h-10 rounded-lg border-white/15 bg-white/[.03] px-5 text-[13px] hover:bg-white/[.08]",
                )}
              >
                API documentation
              </Link>
            </div>
          </div>

          {/* Hero panel */}
          <div className="relative mx-auto mt-16 max-w-5xl">
            <div className="absolute -inset-x-10 -top-8 bottom-0 bg-gradient-to-b from-white/[.07] to-transparent blur-2xl" aria-hidden="true" />
            <div className="relative overflow-hidden rounded-2xl border border-white/10 bg-[#080808]/90 shadow-[0_50px_140px_-50px_rgba(0,0,0,.95)] backdrop-blur">
              <div className="flex items-center gap-2 border-b border-white/[.07] px-4 py-3">
                <span className="h-2.5 w-2.5 rounded-full bg-white/15" />
                <span className="h-2.5 w-2.5 rounded-full bg-white/15" />
                <span className="h-2.5 w-2.5 rounded-full bg-white/15" />
                <span className="ml-2 truncate font-mono text-[11px] text-white/35">
                  GET /api/v1/badge/custom.svg?theme=glass&amp;label=downloads&amp;value=361&amp;icon=download
                </span>
              </div>
              <div className="grid md:grid-cols-[1.15fr_1fr]">
                <div className="flex min-h-[176px] flex-wrap items-center justify-center gap-2.5 border-b border-white/[.07] p-6 md:border-b-0 md:border-r">
                  {HERO_BADGES.map((badge) => (
                    <BadgeInline key={`${badge.label}-${badge.value}`} config={badge} />
                  ))}
                </div>
                <pre className="overflow-x-auto bg-black/40 p-5 font-mono text-[11.5px] leading-6 text-white/50">
                  <code>
                    <span className="text-white/30"># Markdown</span>
                    {"\n"}
                    <span className="text-white/80">![downloads]</span>
                    <span className="text-[#7DD3FC]">
                      (https://your-app.vercel.app/api/v1/badge/
                    </span>
                    {"\n"}
                    <span className="text-[#7DD3FC]">github/stars/vercel/next.js.svg)</span>
                    {"\n\n"}
                    <span className="text-white/30"># HTML</span>
                    {"\n"}
                    <span className="text-white/80">&lt;img</span> <span className="text-[#C4B5FD]">src</span>=
                    <span className="text-[#86EFAC]">
                      &quot;https://your-app.vercel.app/api/v1/badge/
                    </span>
                    {"\n"}
                    <span className="text-[#86EFAC]">npm/version/react.svg?theme=glass&quot;</span>
                    {"\n"}
                    <span className="text-[#C4B5FD]">alt</span>=<span className="text-[#86EFAC]">&quot;npm&quot;</span>{" "}
                    <span className="text-white/80">/&gt;</span>
                  </code>
                </pre>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Stats */}
      <section className="border-b border-white/[.08]">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="grid grid-cols-2 gap-px overflow-hidden bg-white/[.07] sm:grid-cols-4">
            {[
              [String(providers.length), "data providers"],
              [String(metrics), "live metrics"],
              ["130+", "inline icons"],
              ["0 KB", "JavaScript in badges"],
            ].map(([value, label]) => (
              <div key={label} className="bg-black px-5 py-8 sm:px-6">
                <div className="text-2xl font-semibold tracking-tight sm:text-3xl">{value}</div>
                <div className="mt-1.5 text-[13px] text-white/45">{label}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Features */}
      <section className="mx-auto max-w-6xl px-4 py-20 sm:px-6 sm:py-28">
        <div className="max-w-2xl">
          <p className="text-sm font-medium text-white/50">Built for READMEs</p>
          <h2 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">
            <span className="text-gradient">Everything a badge should be.</span>
          </h2>
          <p className="mt-4 text-white/55">
            A focused rendering engine, a real provider system and an API that is safe to embed on any page.
          </p>
        </div>
        <div className="mt-10 grid gap-px overflow-hidden rounded-xl border border-white/10 bg-white/[.08] sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((feature) => (
            <div key={feature.title} className="group bg-[#050505] p-6 transition-colors hover:bg-[#0b0b0b]">
              <div className="mb-4 flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 bg-white/[.03] text-white/80">
                <feature.icon className="h-4 w-4" />
              </div>
              <h3 className="text-[15px] font-medium tracking-tight">{feature.title}</h3>
              <p className="mt-2 text-[13px] leading-relaxed text-white/50">{feature.body}</p>
            </div>
          ))}
        </div>
      </section>

      {/* URL to badge */}
      <section className="border-y border-white/[.08] bg-[#030303]">
        <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6 sm:py-28">
          <div className="grid gap-10 lg:grid-cols-[1fr_1.05fr] lg:items-center">
            <div>
              <p className="text-sm font-medium text-white/50">One URL shape</p>
              <h2 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">
                <span className="text-gradient">From request to badge.</span>
              </h2>
              <p className="mt-4 max-w-lg text-white/55">
                Provider modules implement one interface: metadata, supported metrics, validation, caching
                and error handling. Adding a provider never touches the renderer.
              </p>
              <div className="mt-7 flex flex-wrap gap-2">
                <Link
                  href="/providers"
                  className={cn(buttonVariants({ variant: "outline", size: "sm" }), "border-white/15 bg-white/[.03] text-[13px] hover:bg-white/[.08]")}
                >
                  <Layers className="h-3.5 w-3.5" /> Browse providers
                </Link>
                <Link href="/explore" className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "text-[13px] text-white/70 hover:bg-white/[.06] hover:text-white")}>
                  Explore badges <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
              <div className="mt-8 flex flex-wrap gap-2 text-xs text-white/45">
                {["Strict TypeScript", "Zod validation", "ETag and 304", "Rate limiting", "SSRF guard"].map((item) => (
                  <span key={item} className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[.02] px-2.5 py-1">
                    <Check className="h-3 w-3 text-[#34D399]" /> {item}
                  </span>
                ))}
              </div>
            </div>

            <div className="overflow-hidden rounded-xl border border-white/10 bg-black">
              <div className="flex items-center justify-between border-b border-white/[.07] px-4 py-2.5">
                <span className="font-mono text-[11px] text-white/35">Request</span>
                <span className="font-mono text-[10px] text-white/25">api/v1</span>
              </div>
              <div className="space-y-2.5 border-b border-white/[.07] p-4">
                {([
                  ["github/stars/vercel/next.js.svg", "star"],
                  ["npm/downloads/react.svg", "download"],
                  ["pypi/version/requests.svg", "pypi"],
                  ["docker/pulls/library/nginx.svg", "docker"],
                  ["uptime/latency/example.com.svg", "gauge"],
                  ["json/json.svg?url=...&pointer=/count", "code"],
                ] as Array<[string, string]>).map(([line, icon]) => (
                  <div key={line} className="flex items-center gap-3 rounded-lg border border-white/[.07] bg-white/[.02] px-3 py-2">
                    <span className="font-mono text-[10px] font-semibold text-[#34D399]">GET</span>
                    <code className="min-w-0 flex-1 truncate font-mono text-[11px] text-white/55">{line}</code>
                    <span className="hidden shrink-0 sm:block">
                      <BadgeInline config={{ label: "", value: icon === "star" ? "stars" : icon === "download" ? "downloads" : icon, icon, height: 24, iconSize: 12, valueFontSize: 10.5 }} />
                    </span>
                  </div>
                ))}
              </div>
              <div className="flex items-center justify-between gap-3 px-4 py-3.5">
                <div className="flex flex-wrap items-center gap-2">
                  {categories.slice(0, 4).map((category) => (
                    <span key={category} className="rounded-md border border-white/[.08] px-2 py-0.5 text-[11px] text-white/40">
                      {CATEGORY_LABELS[category] ?? category}
                    </span>
                  ))}
                </div>
                <span className="font-mono text-[11px] text-white/30">+{Math.max(0, categories.length - 4)} more</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Themes */}
      <section className="mx-auto max-w-6xl px-4 py-20 sm:px-6 sm:py-28">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <div className="max-w-2xl">
            <p className="text-sm font-medium text-white/50">Themes</p>
            <h2 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">
              <span className="text-gradient">Six built-in themes.</span>
            </h2>
            <p className="mt-4 text-white/55">
              Premium Dark is the default. Every theme is a set of plain style values you can override in the
              editor or with query parameters.
            </p>
          </div>
          <Link
            href="/editor"
            className={cn(buttonVariants({ variant: "outline", size: "sm" }), "w-fit border-white/15 bg-white/[.03] text-[13px] hover:bg-white/[.08]")}
          >
            Customize a theme <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
        </div>
        <div className="mt-10 grid gap-px overflow-hidden rounded-xl border border-white/10 bg-white/[.08] sm:grid-cols-2 lg:grid-cols-3">
          {THEME_LIST.map((theme) => (
            <div key={theme.id} className="flex flex-col gap-5 bg-[#050505] p-6 transition-colors hover:bg-[#0b0b0b]">
              <div className="flex min-h-[48px] items-center">
                <BadgeInline
                  config={{
                    theme: theme.id,
                    label: theme.sample.label,
                    value: theme.sample.value,
                    icon: theme.sample.icon,
                  }}
                />
              </div>
              <div>
                <div className="flex items-center gap-2 text-[15px] font-medium tracking-tight">
                  {theme.name}
                  {theme.id === "premium-dark" ? (
                    <span className="rounded-full border border-white/15 bg-white/[.06] px-1.5 py-0.5 text-[10px] font-medium text-white/60">
                      Default
                    </span>
                  ) : null}
                </div>
                <p className="mt-1.5 text-[13px] leading-relaxed text-white/45">{theme.description}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Animations */}
      <section className="border-y border-white/[.08] bg-[#030303]">
        <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6 sm:py-28">
          <div className="max-w-2xl">
            <p className="text-sm font-medium text-white/50">Motion</p>
            <h2 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">
              <span className="text-gradient">Subtle motion, zero scripts.</span>
            </h2>
            <p className="mt-4 text-white/55">
              Animations are opt-in per badge. They use inline CSS or SMIL and always fall back to a clean
              static badge. No JavaScript runs inside the SVG.
            </p>
          </div>
          <div className="mt-10 grid gap-px overflow-hidden rounded-xl border border-white/10 bg-white/[.08] sm:grid-cols-2 lg:grid-cols-3">
            {ANIMATIONS.map((item) => (
              <div key={item.animation} className="flex items-center justify-between gap-4 bg-[#050505] p-5">
                <div>
                  <div className="text-sm font-medium tracking-tight">{item.label}</div>
                  <div className="mt-1 font-mono text-[11px] text-white/35">animation={item.animation}</div>
                </div>
                <BadgeInline
                  config={{
                    label: "badge",
                    value: item.value,
                    icon: item.icon,
                    animation: item.animation,
                  }}
                />
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Providers */}
      <section className="mx-auto max-w-6xl px-4 py-20 sm:px-6 sm:py-28">
        <div className="max-w-2xl">
          <p className="text-sm font-medium text-white/50">Providers</p>
          <h2 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">
            <span className="text-gradient">GitHub is one source among many.</span>
          </h2>
          <p className="mt-4 text-white/55">
            Registry data, repository stats, uptime probes, community counts and custom integrations all
            resolve to the same compact SVG.
          </p>
        </div>
        <div className="mt-10 grid gap-px overflow-hidden rounded-xl border border-white/10 bg-white/[.08] sm:grid-cols-2 lg:grid-cols-3">
          {categories.map((category) => {
            const list = providers.filter((provider) => provider.category === category);
            return (
              <div key={category} className="bg-[#050505] p-5">
                <div className="flex items-center justify-between">
                  <div className="text-[13px] font-medium text-white/85">{CATEGORY_LABELS[category] ?? category}</div>
                  <span className="font-mono text-[11px] text-white/30">{String(list.length).padStart(2, "0")}</span>
                </div>
                <p className="mt-2 text-xs leading-relaxed text-white/40">
                  {list.map((provider) => provider.name).join(" · ")}
                </p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Developer experience */}
      <section className="mx-auto max-w-6xl px-4 pb-4 sm:px-6">
        <div className="grid gap-px overflow-hidden rounded-xl border border-white/10 bg-white/[.08] lg:grid-cols-3">
          {[
            {
              icon: Terminal,
              title: "Compact URLs",
              body: "Theme defaults are omitted, so a badge link stays short.",
              code: "GET /api/v1/badge/custom.svg\n  ?theme=glass&label=downloads\n  &value=60&icon=circle-check",
            },
            {
              icon: Gauge,
              title: "Conditional requests",
              body: "Every badge carries an ETag and cache headers.",
              code: 'ETag: "Q3JhZnRlZEJhZGdl"\nIf-None-Match -> 304 Not Modified\nCache-Control: s-maxage=1800',
            },
            {
              icon: Lock,
              title: "Safe custom integrations",
              body: "User URLs pass SSRF checks on every redirect hop.",
              code: "GET /api/v1/badge/json.svg\n  ?url=https://api.example.com/stats\n  &pointer=/stars&label=stars",
            },
          ].map((item) => (
            <div key={item.title} className="bg-[#050505] p-5">
              <div className="flex items-center gap-2 text-sm font-medium">
                <item.icon className="h-4 w-4 text-white/60" /> {item.title}
              </div>
              <p className="mt-1.5 text-xs text-white/40">{item.body}</p>
              <pre className="mt-4 overflow-x-auto rounded-lg border border-white/[.07] bg-black p-3 font-mono text-[11px] leading-relaxed text-white/45">
                {item.code}
              </pre>
            </div>
          ))}
        </div>
      </section>

      {/* CTA */}
      <section className="mx-auto max-w-6xl px-4 pt-14 sm:px-6">
        <div className="relative overflow-hidden rounded-2xl border border-white/10 bg-[#050505] p-8 sm:p-14">
          <div className="hero-glow absolute inset-0 opacity-80" aria-hidden="true" />
          <div className="absolute inset-0 bg-grid-sm opacity-60" aria-hidden="true" />
          <div className="relative flex flex-col items-start justify-between gap-7 sm:flex-row sm:items-center">
            <div>
              <h2 className="text-3xl font-semibold tracking-tight sm:text-4xl">
                <span className="text-gradient">Make your first badge in under a minute.</span>
              </h2>
              <p className="mt-3 max-w-xl text-sm text-white/50">
                Pick a provider or design from scratch, copy the Markdown, paste it into your README.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link href="/editor" className={cn(buttonVariants({ size: "lg" }), "h-10 rounded-lg px-5 text-[13px] font-medium")}>
                <Code2 className="h-4 w-4" /> Start in the editor
              </Link>
              <Link
                href="/docs"
                className={cn(buttonVariants({ variant: "outline", size: "lg" }), "h-10 rounded-lg border-white/15 bg-white/[.03] px-5 text-[13px] hover:bg-white/[.08]")}
              >
                Read the docs
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
