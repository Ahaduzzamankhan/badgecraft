import Link from "next/link";
import type { Metadata } from "next";
import {
  Activity,
  ArrowRight,
  ArrowUpRight,
  Braces,
  Check,
  Gauge,
  Layers,
  Lock,
  MousePointerClick,
  PackageOpen,
  Palette,
  Rows3,
  ShieldCheck,
  Sparkles,
  Terminal,
} from "lucide-react";
import { BadgeInline } from "@/components/badge-inline";
import { CopyButton } from "@/components/copy-button";
import { buttonVariants } from "@/components/ui/button";
import { THEME_LIST } from "@/lib/badge/themes";
import { listIcons } from "@/lib/badge/icons";
import type { BadgeConfig } from "@/lib/badge/types";
import { buildBadgeRowUrl, markdownSnippet, type BadgeRowItemInput } from "@/lib/client/badge-url";
import { listProviderMeta, totalMetricCount } from "@/lib/providers/registry";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Badgecraft — Premium dynamic SVG badges",
  description:
    "Build compact, polished SVG badges with live data from GitHub, npm, registries, monitors and any JSON endpoint. Eight badges in one README can cost one request, not eight.",
};

const HERO_ROW_ITEMS: BadgeRowItemInput[] = [
  { label: "downloads", value: "1,284", icon: "download" },
  { provider: "github", metric: "stars", params: { owner: "vercel", repo: "next.js" } },
  { label: "build", value: "passing", icon: "workflow", valueColor: "#149B6B" },
  { provider: "npm", metric: "version", params: { package: "react" } },
  { provider: "pypi", metric: "version", params: { package: "requests" } },
  { provider: "docker", metric: "pulls", params: { repository: "library/nginx" } },
  { provider: "crates", metric: "version", params: { crate: "serde" } },
  { label: "uptime", value: "up", icon: "activity" },
];

const OLD_WAY_SNIPPET = [
  "![downloads](https://your-app.vercel.app/api/v1/badge/custom.svg?label=downloads&value=1,284&icon=download)",
  "![stars](https://your-app.vercel.app/api/v1/badge/github/stars/vercel/next.js.svg)",
  "![build](https://your-app.vercel.app/api/v1/badge/custom.svg?label=build&value=passing&icon=workflow)",
  "![npm](https://your-app.vercel.app/api/v1/badge/npm/version/react.svg)",
  "![pypi](https://your-app.vercel.app/api/v1/badge/pypi/version/requests.svg)",
  "![docker](https://your-app.vercel.app/api/v1/badge/docker/pulls/library/nginx.svg)",
  "![crates](https://your-app.vercel.app/api/v1/badge/crates/version/serde.svg)",
  "![uptime](https://your-app.vercel.app/api/v1/badge/custom.svg?label=uptime&value=up&icon=activity)",
].join("\n");

const FEATURES = [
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
    icon: Gauge,
    title: "One cache entry per row",
    body: "A badge row has a single ETag and a single CDN cache entry with the freshest item's TTL. Static rows stay cached at the edge for a week.",
  },
  {
    icon: ShieldCheck,
    title: "Secure by default",
    body: "All text is escaped, icons come from a fixed library, custom URLs pass SSRF checks, and API tokens never appear in SVGs or responses.",
  },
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
  const icons = listIcons().length;
  const categories = [...new Set(providers.map((provider) => provider.category))];

  const heroRow = buildBadgeRowUrl("", HERO_ROW_ITEMS, { gap: 8, rowGap: 6, cols: 4 });
  const oldWayCount = OLD_WAY_SNIPPET.split("\n").length;
  const newWaySnippet = markdownSnippet("Badges", `https://your-app.vercel.app${heroRow.path}`);

  return (
    <div>
      {/* ------------------------------------------------------------- Hero */}
      <section className="relative overflow-hidden border-b border-white/[.08]">
        <div
          className="absolute inset-0 bg-grid [mask-image:radial-gradient(ellipse_65%_55%_at_50%_0%,black_25%,transparent_100%)]"
          aria-hidden="true"
        />
        <div className="hero-glow absolute inset-x-0 top-0 h-[560px]" aria-hidden="true" />
        <div className="shell relative pb-16 pt-14 sm:pb-24 sm:pt-24">
          <div className="mx-auto max-w-3xl text-center">
            <div className="mx-auto mb-6 inline-flex max-w-full items-center gap-2 rounded-full border border-white/10 bg-white/[.03] px-3 py-1.5 text-[11px] text-white/60 backdrop-blur sm:text-xs">
              <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400" />
              <span className="truncate">
                New: badge rows · {providers.length} providers · {metrics} metrics
              </span>
            </div>
            <h1 className="text-balance text-[clamp(2.5rem,7.5vw,4.9rem)] font-semibold leading-[1.02] tracking-[-0.045em]">
              <span className="text-gradient">Badges that look</span>
              <br />
              <span className="text-gradient-brand">engineered.</span>
            </h1>
            <p className="mx-auto mt-6 max-w-xl text-balance text-base leading-relaxed text-white/55 sm:text-lg">
              Compact SVG badges for repos, packages, APIs and websites — live data, real design controls,
              and eight badges in one request instead of eight.
            </p>
            <div className="mt-9 flex flex-col items-stretch justify-center gap-3 min-[420px]:flex-row min-[420px]:flex-wrap min-[420px]:items-center">
              <Link
                href="/editor"
                className={cn(buttonVariants({ size: "lg" }), "h-11 rounded-lg px-5 text-[13px] font-medium")}
              >
                Open editor <ArrowRight className="h-3.5 w-3.5" />
              </Link>
              <Link
                href="/editor?mode=row"
                className={cn(
                  buttonVariants({ variant: "outline", size: "lg" }),
                  "h-11 rounded-lg border-emerald-400/30 bg-emerald-400/[.06] px-5 text-[13px] text-emerald-200 hover:bg-emerald-400/[.12]",
                )}
              >
                <Rows3 className="h-4 w-4" /> Build a badge row
              </Link>
              <Link
                href="/docs"
                className={cn(
                  buttonVariants({ variant: "ghost", size: "lg" }),
                  "h-11 rounded-lg px-5 text-[13px] text-white/65 hover:bg-white/[.06] hover:text-white",
                )}
              >
                API documentation
              </Link>
            </div>
            <div className="mt-7 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-xs text-white/40">
              {["Zero JavaScript in badges", "ETag + CDN cached", "SSRF-protected", "No account needed"].map(
                (item) => (
                  <span key={item} className="inline-flex items-center gap-1.5">
                    <Check className="h-3 w-3 text-emerald-400" /> {item}
                  </span>
                ),
              )}
            </div>
          </div>

          {/* Hero panel: eight live badges, one request */}
          <div className="relative mx-auto mt-14 max-w-5xl sm:mt-16">
            <div
              className="absolute -inset-x-6 -top-8 bottom-0 bg-gradient-to-b from-emerald-400/[.08] to-transparent blur-2xl sm:-inset-x-10"
              aria-hidden="true"
            />
            <div className="glow-emerald relative overflow-hidden rounded-2xl border border-white/10 bg-[#080808]/90 backdrop-blur">
              <div className="flex items-center gap-2 border-b border-white/[.07] px-4 py-3">
                <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-white/15" />
                <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-white/15" />
                <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-white/15" />
                <span className="min-w-0 truncate font-mono text-[11px] text-white/35">
                  GET /api/v1/badge-row.svg — 8 badges
                </span>
                <span className="ml-auto shrink-0 rounded-full border border-emerald-400/30 bg-emerald-400/10 px-2 py-0.5 font-mono text-[10px] font-semibold text-emerald-300">
                  1 REQUEST
                </span>
              </div>
              <div className="flex flex-col items-center gap-5 p-5 sm:p-8">
                {/* This is a single <img>: one HTTP request renders all eight badges. */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={heroRow.path}
                  alt="Eight live Badgecraft badges rendered by a single badge-row request"
                  className="h-auto w-auto max-w-full"
                  loading="eager"
                />
                <p className="max-w-xl text-center text-xs leading-relaxed text-white/40">
                  Every badge above — custom, GitHub, npm, PyPI, Docker Hub and crates.io — is one SVG from
                  one URL. GitHub&apos;s image proxy fetches it once and caches it once.
                </p>
              </div>
              <div className="border-t border-white/[.07] bg-black/40 px-4 py-3 sm:px-5">
                <div className="flex items-start justify-between gap-3">
                  <code className="min-w-0 break-all font-mono text-[11px] leading-relaxed text-white/45">
                    {newWaySnippet}
                  </code>
                  <CopyButton text={newWaySnippet} label="Copy Markdown" iconOnly variant="ghost" className="shrink-0" />
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ------------------------------------------------------- Providers */}
      <section aria-label="Supported providers" className="border-b border-white/[.08] py-6">
        <div className="overflow-hidden [mask-image:linear-gradient(to_right,transparent,black_12%,black_88%,transparent)]">
          <div className="animate-marquee flex w-max items-center gap-10 px-5">
            {[...providers, ...providers].map((provider, index) => (
              <span
                key={`${provider.id}-${index}`}
                aria-hidden={index >= providers.length}
                className="shrink-0 whitespace-nowrap text-sm font-medium tracking-tight text-white/35 transition-colors hover:text-white/70"
              >
                {provider.name}
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* ------------------------------------------------------------ Stats */}
      <section className="border-b border-white/[.08]">
        <div className="shell">
          <div className="grid grid-cols-2 gap-px overflow-hidden bg-white/[.07] lg:grid-cols-4">
            {(
              [
                [String(providers.length), "data providers"],
                [String(metrics), "live metrics"],
                [`${icons}+`, "inline icons"],
                ["1", "request per badge row"],
              ] as Array<[string, string]>
            ).map(([value, label]) => (
              <div key={label} className="bg-[#050505] px-5 py-7 sm:px-6 sm:py-8">
                <div className={cn("text-2xl font-semibold tracking-tight sm:text-3xl", label.startsWith("1 request") && "text-emerald-300")}>
                  {value}
                </div>
                <div className="mt-1.5 text-[13px] text-white/45">{label}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* --------------------------------------------- 8 badges, 1 request */}
      <section className="shell section-pad">
        <div className="max-w-2xl">
          <p className="eyebrow">
            <Rows3 className="h-3.5 w-3.5" /> Badge rows
          </p>
          <h2 className="mt-3 text-balance text-3xl font-semibold tracking-tight sm:text-4xl">
            <span className="text-gradient">8 badges. </span>
            <span className="text-gradient-brand">1 request.</span>
          </h2>
          <p className="mt-4 leading-relaxed text-white/55">
            Every <code className="font-mono text-[13px] text-white/80">![]()</code> in a README is a separate
            image request — to GitHub&apos;s proxy and to your badge origin. A badge row renders the same
            badges into a single SVG, so the whole strip is fetched, cached and revalidated exactly once.
          </p>
        </div>

        <div className="mt-10 grid items-stretch gap-4 lg:grid-cols-[1fr_auto_1fr] lg:gap-3">
          {/* Old way */}
          <div className="panel min-w-0 overflow-hidden">
            <div className="flex items-center justify-between gap-3 border-b border-white/[.07] px-4 py-3">
              <span className="text-[13px] font-medium text-white/70">The usual way</span>
              <span className="rounded-full border border-red-400/30 bg-red-400/10 px-2 py-0.5 font-mono text-[10px] font-semibold text-red-300">
                {oldWayCount} REQUESTS
              </span>
            </div>
            <pre className="code-scroll max-h-52 bg-black/50 p-4 font-mono text-[11px] leading-relaxed text-white/45">
              {OLD_WAY_SNIPPET.split("\n").slice(0, 3).join("\n")}
              {"\n…"}
            </pre>
            <div className="flex items-center justify-between gap-3 px-4 py-3 text-xs text-white/40">
              <span>8 images · 8 cache entries · 8 chances to be slow</span>
              <CopyButton text={OLD_WAY_SNIPPET} label="Copy old way" size="sm" variant="ghost" />
            </div>
          </div>

          <div className="flex items-center justify-center" aria-hidden="true">
            <span className="flex h-10 w-10 rotate-90 items-center justify-center rounded-full border border-emerald-400/30 bg-emerald-400/10 text-emerald-300 lg:rotate-0">
              <ArrowRight className="h-4 w-4" />
            </span>
          </div>

          {/* Row way */}
          <div className="panel min-w-0 overflow-hidden border-emerald-400/20">
            <div className="flex items-center justify-between gap-3 border-b border-white/[.07] px-4 py-3">
              <span className="text-[13px] font-medium text-white/85">With a badge row</span>
              <span className="rounded-full border border-emerald-400/30 bg-emerald-400/10 px-2 py-0.5 font-mono text-[10px] font-semibold text-emerald-300">
                1 REQUEST
              </span>
            </div>
            <pre className="code-scroll max-h-52 whitespace-pre-wrap break-all bg-black/50 p-4 font-mono text-[11px] leading-relaxed text-emerald-100/70">
              {newWaySnippet}
            </pre>
            <div className="flex items-center justify-between gap-3 px-4 py-3 text-xs text-white/40">
              <span>1 image · 1 cache entry · 1 ETag</span>
              <CopyButton text={newWaySnippet} label="Copy row Markdown" size="sm" variant="outline" />
            </div>
          </div>
        </div>

        <div className="mt-6 flex flex-wrap items-center gap-2 text-xs text-white/45">
          {[
            "Mix custom, provider and saved badges",
            "Wrap to 2–4 per row on phones",
            "TTL = freshest item in the row",
            "One item fails? Only its slot shows an error",
          ].map((item) => (
            <span key={item} className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[.02] px-2.5 py-1.5">
              <Check className="h-3 w-3 text-emerald-400" /> {item}
            </span>
          ))}
          <Link
            href="/editor?mode=row"
            className={cn(buttonVariants({ size: "sm" }), "ml-auto h-9 rounded-lg px-4 text-[13px] font-medium")}
          >
            <Rows3 className="h-3.5 w-3.5" /> Build yours
          </Link>
        </div>
      </section>

      {/* ---------------------------------------------------------- Features */}
      <section className="border-y border-white/[.08] bg-[#030303]">
        <div className="shell section-pad">
          <div className="max-w-2xl">
            <p className="eyebrow">Built for READMEs</p>
            <h2 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">
              <span className="text-gradient">Everything a badge should be.</span>
            </h2>
            <p className="mt-4 text-white/55">
              A focused rendering engine, a real provider system and an API that is safe to embed on any page.
            </p>
          </div>

          <div className="mt-10 grid gap-px overflow-hidden rounded-2xl border border-white/10 bg-white/[.08] sm:grid-cols-2 lg:grid-cols-3">
            {/* Wide feature: compact by design */}
            <div className="group bg-[#050505] p-6 transition-colors hover:bg-[#0a0d0c] sm:col-span-2">
              <div className="mb-4 flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 bg-white/[.03] text-white/80">
                <Palette className="h-4 w-4" />
              </div>
              <h3 className="text-[15px] font-medium tracking-tight">Compact by design</h3>
              <p className="mt-2 max-w-md text-[13px] leading-relaxed text-white/50">
                28px tall by default, 6px radius, dark label, colored value, soft sheen and a hairline
                border. Widths come from measured text, never fixed numbers.
              </p>
              <div className="mt-5 flex flex-wrap gap-2.5">
                {(
                  [
                    { label: "downloads", value: "1,284", icon: "download" },
                    { label: "build", value: "passing", icon: "workflow", valueColor: "#149B6B" },
                    { label: "latency", value: "142ms", icon: "gauge", valueColor: "#0EA5E9" },
                  ] as BadgeConfig[]
                ).map((badge) => (
                  <BadgeInline key={`${badge.label}-${badge.value}`} config={badge} />
                ))}
              </div>
            </div>

            {FEATURES.map((feature) => (
              <div key={feature.title} className="group bg-[#050505] p-6 transition-colors hover:bg-[#0a0d0c]">
                <div className="mb-4 flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 bg-white/[.03] text-white/80">
                  <feature.icon className="h-4 w-4" />
                </div>
                <h3 className="text-[15px] font-medium tracking-tight">{feature.title}</h3>
                <p className="mt-2 text-[13px] leading-relaxed text-white/50">{feature.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ------------------------------------------------------- How it works */}
      <section className="shell section-pad">
        <div className="max-w-2xl">
          <p className="eyebrow">How it works</p>
          <h2 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">
            <span className="text-gradient">From idea to README in three steps.</span>
          </h2>
        </div>
        <div className="mt-10 grid gap-4 md:grid-cols-3">
          {[
            {
              icon: MousePointerClick,
              step: "01",
              title: "Design or connect",
              body: "Style a custom badge by hand, or pick live data from GitHub, npm, a monitor — even any JSON endpoint. Switch to Badge row to combine them.",
            },
            {
              icon: PackageOpen,
              step: "02",
              title: "Copy one URL",
              body: "The editor builds the exact production URL for a single badge or a whole row. Copy Markdown, HTML or the bare URL.",
            },
            {
              icon: Terminal,
              step: "03",
              title: "Embed anywhere",
              body: "Paste it into a README, docs page or app. The CDN caches it, conditional requests keep it fresh, and it works down to the smallest phone screen.",
            },
          ].map((item) => (
            <div key={item.step} className="panel relative min-w-0 p-6">
              <span className="pointer-events-none absolute right-5 top-4 font-mono text-xs text-white/20">
                {item.step}
              </span>
              <div className="mb-4 flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 bg-white/[.03] text-emerald-300">
                <item.icon className="h-4 w-4" />
              </div>
              <h3 className="text-[15px] font-medium tracking-tight">{item.title}</h3>
              <p className="mt-2 text-[13px] leading-relaxed text-white/50">{item.body}</p>
            </div>
          ))}
        </div>
      </section>

      {/* ------------------------------------------------------------ Themes */}
      <section className="border-y border-white/[.08] bg-[#030303]">
        <div className="shell section-pad">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
            <div className="max-w-2xl">
              <p className="eyebrow">Themes</p>
              <h2 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">
                <span className="text-gradient">Six built-in themes.</span>
              </h2>
              <p className="mt-4 text-white/55">
                Premium Dark is the default. Every theme is a set of plain style values you can override in
                the editor or with query parameters — including per badge inside a row.
              </p>
            </div>
            <Link
              href="/editor"
              className={cn(
                buttonVariants({ variant: "outline", size: "sm" }),
                "h-9 w-fit shrink-0 border-white/15 bg-white/[.03] px-4 text-[13px] hover:bg-white/[.08]",
              )}
            >
              Customize a theme <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <div className="mt-10 grid gap-px overflow-hidden rounded-2xl border border-white/10 bg-white/[.08] sm:grid-cols-2 lg:grid-cols-3">
            {THEME_LIST.map((theme) => (
              <div key={theme.id} className="flex flex-col gap-5 bg-[#050505] p-6 transition-colors hover:bg-[#0a0d0c]">
                <div className="flex min-h-[48px] items-center overflow-x-auto scrollbar-thin">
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
                  <div className="flex flex-wrap items-center gap-2 text-[15px] font-medium tracking-tight">
                    {theme.name}
                    {theme.id === "premium-dark" ? (
                      <span className="rounded-full border border-white/15 bg-white/[.06] px-1.5 py-0.5 text-[10px] font-medium text-white/60">
                        Default
                      </span>
                    ) : null}
                    <code className="font-mono text-[11px] font-normal text-white/30">theme={theme.id}</code>
                  </div>
                  <p className="mt-1.5 text-[13px] leading-relaxed text-white/45">{theme.description}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ---------------------------------------------------------- Providers */}
      <section className="shell section-pad">
        <div className="max-w-2xl">
          <p className="eyebrow">Providers</p>
          <h2 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">
            <span className="text-gradient">GitHub is one source among many.</span>
          </h2>
          <p className="mt-4 text-white/55">
            Registry data, repository stats, uptime probes, community counts and custom integrations all
            resolve to the same compact SVG — and all of them can share one badge-row request.
          </p>
        </div>
        <div className="mt-10 grid gap-px overflow-hidden rounded-2xl border border-white/10 bg-white/[.08] sm:grid-cols-2 lg:grid-cols-3">
          {categories.map((category) => {
            const list = providers.filter((provider) => provider.category === category);
            return (
              <div key={category} className="bg-[#050505] p-5">
                <div className="flex items-center justify-between gap-3">
                  <div className="text-[13px] font-medium text-white/85">
                    {CATEGORY_LABELS[category] ?? category}
                  </div>
                  <span className="font-mono text-[11px] text-white/30">{String(list.length).padStart(2, "0")}</span>
                </div>
                <p className="mt-2 text-xs leading-relaxed text-white/40">
                  {list.map((provider) => provider.name).join(" · ")}
                </p>
              </div>
            );
          })}
        </div>
        <div className="mt-6">
          <Link
            href="/providers"
            className={cn(buttonVariants({ variant: "outline", size: "sm" }), "h-9 border-white/15 bg-white/[.03] px-4 text-[13px] hover:bg-white/[.08]")}
          >
            <Layers className="h-3.5 w-3.5" /> Browse every provider
          </Link>
        </div>
      </section>

      {/* ------------------------------------------------------------- Caching */}
      <section className="border-y border-white/[.08] bg-[#030303]">
        <div className="shell section-pad">
          <div className="grid items-center gap-10 lg:grid-cols-2">
            <div>
              <p className="eyebrow">Caching, taken seriously</p>
              <h2 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">
                <span className="text-gradient">Fewer requests at every layer.</span>
              </h2>
              <p className="mt-4 leading-relaxed text-white/55">
                A row is one cache entry at your CDN, one object at GitHub&apos;s image proxy and one image
                for the visitor. Single badges get the same treatment: long shared-cache lifetimes,
                stale-while-revalidate and strong ETags mean the origin rarely hears about a popular README.
              </p>
              <ul className="mt-6 space-y-2.5 text-sm text-white/60">
                {[
                  "Static badges and rows: cached at the edge for 7 days",
                  "Provider rows: fresh for the shortest item TTL, then stale-while-revalidate",
                  "If-None-Match revalidation returns a bodiless 304",
                  "Upstream provider responses are cached separately per endpoint",
                ].map((item) => (
                  <li key={item} className="flex items-start gap-2.5">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="min-w-0 overflow-hidden rounded-2xl border border-white/10 bg-black">
              <div className="flex items-center justify-between border-b border-white/[.07] px-4 py-2.5">
                <span className="font-mono text-[11px] text-white/35">Response headers</span>
                <span className="font-mono text-[10px] text-emerald-300">200 OK</span>
              </div>
              <pre className="code-scroll p-4 font-mono text-[11.5px] leading-6 text-white/55">
                {`Content-Type: image/svg+xml; charset=utf-8
ETag: "u8Kq2xR7mP0s/badge-row"
Cache-Control: public, max-age=1800,
  s-maxage=1800, stale-while-revalidate=7200,
  stale-if-error=86400
Cross-Origin-Resource-Policy: cross-origin

# Same README, old way:
#   8 requests · 8 cache entries · 8 ETags
# Badge-row way:
#   1 request · 1 cache entry · 1 ETag`}
              </pre>
            </div>
          </div>
        </div>
      </section>

      {/* ---------------------------------------------------------------- CTA */}
      <section className="shell pt-16 sm:pt-24">
        <div className="relative overflow-hidden rounded-3xl border border-white/10 bg-[#050505] p-7 sm:p-12">
          <div className="hero-glow absolute inset-0 opacity-80" aria-hidden="true" />
          <div className="absolute inset-0 bg-grid-sm opacity-60" aria-hidden="true" />
          <div className="relative flex flex-col items-start justify-between gap-8 lg:flex-row lg:items-center">
            <div className="min-w-0">
              <h2 className="text-balance text-3xl font-semibold tracking-tight sm:text-4xl">
                <span className="text-gradient">Make your first badge row</span>{" "}
                <span className="text-gradient-brand">in under a minute.</span>
              </h2>
              <p className="mt-3 max-w-xl text-sm leading-relaxed text-white/50">
                Pick a provider or design from scratch, add as many badges as you like, copy one Markdown
                line, paste it into your README — then watch it load exactly once.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link href="/editor?mode=row" className={cn(buttonVariants({ size: "lg" }), "h-11 rounded-lg px-5 text-[13px] font-medium")}>
                <Rows3 className="h-4 w-4" /> Start with a row
              </Link>
              <Link
                href="/docs#badge-rows"
                className={cn(
                  buttonVariants({ variant: "outline", size: "lg" }),
                  "h-11 rounded-lg border-white/15 bg-white/[.03] px-5 text-[13px] hover:bg-white/[.08]",
                )}
              >
                <Lock className="h-4 w-4" /> Read the row docs
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
