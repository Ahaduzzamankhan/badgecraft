import Link from "next/link";
import type { Metadata } from "next";
import { ArrowRight, ExternalLink, Rows3 } from "lucide-react";
import { BadgeInline } from "@/components/badge-inline";
import { CopyButton } from "@/components/copy-button";
import { buttonVariants } from "@/components/ui/button";
import type { BadgeConfig } from "@/lib/badge/types";
import { brandHex } from "@/lib/badge/icons";
import { TECH_CATEGORIES, TECH_TEMPLATES, contrastText } from "@/lib/tech-catalog";
import { buildBadgeRowUrl, buildProviderBadgeUrl, markdownSnippet } from "@/lib/client/badge-url";
import { getProvider } from "@/lib/providers/registry";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Explore badges",
  description: "Discover ready-made badges: live provider examples, technology templates and custom data sources.",
};

interface LiveExample {
  provider: string;
  metric: string;
  params: Record<string, string>;
  label: string;
}

const LIVE_EXAMPLES: LiveExample[] = [
  { provider: "github", metric: "stars", params: { owner: "vercel", repo: "next.js" }, label: "GitHub stars" },
  { provider: "github", metric: "version", params: { owner: "vercel", repo: "next.js" }, label: "GitHub release" },
  { provider: "npm", metric: "version", params: { package: "react" }, label: "npm version" },
  { provider: "npm", metric: "downloads", params: { package: "react" }, label: "npm downloads" },
  { provider: "crates", metric: "version", params: { crate: "serde" }, label: "crates.io version" },
  { provider: "pypi", metric: "version", params: { package: "requests" }, label: "PyPI version" },
  { provider: "docker", metric: "pulls", params: { repository: "library/nginx" }, label: "Docker Hub pulls" },
  { provider: "uptime", metric: "latency", params: { target: "example.com" }, label: "Website latency" },
];

function templateConfig(name: string, icon: string, color: string | null | undefined, label = "made with"): BadgeConfig {
  const valueColor = color ?? brandHex(icon) ?? "#2563EB";
  return {
    label,
    value: name,
    icon,
    valueColor,
    valueTextColor: contrastText(valueColor),
    iconColor: "#D7DEE8",
    theme: "premium-dark",
  };
}

export default function ExplorePage() {
  const examplesRow = buildBadgeRowUrl(
    "",
    LIVE_EXAMPLES.map((example) => ({
      provider: example.provider,
      metric: example.metric,
      params: example.params,
    })),
    { gap: 8, rowGap: 6, cols: 4 },
  );
  const examplesRowMarkdown = markdownSnippet(
    "Live badges",
    `https://your-app.vercel.app${examplesRow.path}`,
  );

  return (
    <div className="shell py-10 sm:py-14">
      <header className="max-w-2xl">
        <p className="eyebrow">Gallery</p>
        <h1 className="mt-3 text-balance text-[clamp(1.9rem,5vw,2.75rem)] font-semibold leading-tight tracking-tight">
          Explore badges
        </h1>
        <p className="mt-3 leading-relaxed text-muted-foreground">
          Live examples from real providers, ready-to-use technology templates and custom data badges.
          Every badge is rendered by the production engine.
        </p>
      </header>

      {/* All live examples below, as one badge-row request */}
      <section className="panel mt-10 overflow-hidden" aria-label="All live examples as one badge row">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[.07] px-4 py-3 sm:px-5">
          <div className="flex min-w-0 items-center gap-2.5">
            <Rows3 className="h-4 w-4 shrink-0 text-emerald-300" />
            <div className="min-w-0">
              <h2 className="truncate text-sm font-medium">All {LIVE_EXAMPLES.length} live examples, one request</h2>
              <p className="truncate text-xs text-white/40">GET /api/v1/badge-row.svg</p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <span className="rounded-full border border-emerald-400/30 bg-emerald-400/10 px-2 py-0.5 font-mono text-[10px] font-semibold text-emerald-300">
              1 REQUEST
            </span>
            <CopyButton text={examplesRowMarkdown} label="Copy Markdown" size="sm" variant="outline" />
          </div>
        </div>
        <div className="flex justify-center overflow-x-auto bg-dots p-5 scrollbar-thin sm:p-6">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={examplesRow.path} alt="All live provider badges rendered as a single badge row" className="h-auto w-auto max-w-full" loading="lazy" />
        </div>
      </section>

      {/* Live examples */}
      <section className="mt-12">
        <div className="flex items-end justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold tracking-tight">Live provider badges</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              These images load directly from the badge API with real upstream data and caching.
            </p>
          </div>
          <Link href="/providers" className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "shrink-0")}>
            All providers <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
        <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {LIVE_EXAMPLES.map((example) => {
            const provider = getProvider(example.provider);
            const metric = provider?.metric(example.metric);
            if (!provider || !metric) return null;
            const { path } = buildProviderBadgeUrl("", {
              provider: example.provider,
              metric: example.metric,
              params: example.params,
              metricMeta: metric,
            });
            const editorQuery = new URLSearchParams({ provider: example.provider, metric: example.metric, ...example.params });
            return (
              <div key={path} className="group flex flex-col justify-between gap-4 rounded-xl border border-border bg-card/50 p-4">
                <div className="flex min-h-[44px] items-center">
                  {/* Real badge request against the production API */}
                  <img src={path} alt={`${example.label} badge`} height={28} loading="lazy" className="h-7 w-auto max-w-full" />
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs text-muted-foreground">{example.label}</span>
                  <Link
                    href={`/editor?${editorQuery.toString()}`}
                    className="inline-flex items-center gap-1 text-xs text-primary hover:underline"
                  >
                    Customize <ExternalLink className="h-3 w-3" />
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Custom data sources */}
      <section className="mt-12">
        <h2 className="text-lg font-semibold tracking-tight">Custom data sources</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          No provider needed: probe a site, render a status, keep a counter or read any JSON value.
        </p>
        <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              title: "Website uptime",
              config: { label: "uptime", value: "up", icon: "activity", iconColor: "#86EFAC" } as BadgeConfig,
              href: "/editor?provider=uptime&metric=uptime&target=example.com",
            },
            {
              title: "API latency",
              config: { label: "latency", value: "142ms", icon: "gauge", valueColor: "#0EA5E9" } as BadgeConfig,
              href: "/editor?provider=uptime&metric=latency&target=example.com",
            },
            {
              title: "Status indicator",
              config: { label: "status", value: "operational", icon: "circle-dot", valueColor: "#149B6B" } as BadgeConfig,
              href: "/editor?provider=status&metric=status&status=operational",
            },
            {
              title: "Counter",
              config: { label: "page views", value: "12,408", icon: "chart-column", valueColor: "#6366F1", theme: "gradient" } as BadgeConfig,
              href: "/editor?provider=counter&metric=counter&id=page-views",
            },
            {
              title: "Custom JSON",
              config: { label: "stars", value: "12.8k", icon: "code", theme: "glass" } as BadgeConfig,
              href: "/editor?provider=json&metric=json&url=https%3A%2F%2Fapi.example.com%2Fstats.json&pointer=%2Fstars",
            },
            {
              title: "SSL expiry",
              config: { label: "ssl", value: "64 days", icon: "lock", valueColor: "#149B6B" } as BadgeConfig,
              href: "/editor?provider=uptime&metric=ssl&target=example.com",
            },
            {
              title: "DNS check",
              config: { label: "dns", value: "resolved", icon: "globe", valueColor: "#149B6B" } as BadgeConfig,
              href: "/editor?provider=uptime&metric=dns&target=example.com",
            },
            {
              title: "HTTP status",
              config: { label: "status", value: "200", icon: "signal", valueColor: "#149B6B" } as BadgeConfig,
              href: "/editor?provider=uptime&metric=status&target=example.com",
            },
          ].map((item) => (
            <div key={item.title} className="flex flex-col justify-between gap-4 rounded-xl border border-border bg-card/50 p-4">
              <BadgeInline config={item.config} />
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs text-muted-foreground">{item.title}</span>
                <Link href={item.href} className="inline-flex items-center gap-1 text-xs text-primary hover:underline">
                  Open <ExternalLink className="h-3 w-3" />
                </Link>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Technology templates */}
      {TECH_CATEGORIES.map((category) => {
        const templates = TECH_TEMPLATES.filter((template) => template.category === category.id);
        return (
          <section key={category.id} className="mt-12">
            <h2 className="text-lg font-semibold tracking-tight">{category.name}</h2>
            <p className="mt-1 text-sm text-muted-foreground">{category.description}</p>
            <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {templates.map((template) => {
                const config = templateConfig(template.name, template.icon, template.color, template.label);
                const query = new URLSearchParams({
                  label: config.label ?? "made with",
                  value: config.value,
                  icon: template.icon,
                  valueColor: String(config.valueColor),
                  valueTextColor: String(config.valueTextColor),
                });
                return (
                  <div key={template.name} className="flex flex-col gap-4 rounded-xl border border-border bg-card/50 p-4">
                    <BadgeInline config={config} />
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[11px] text-muted-foreground">{String(config.valueColor)}</span>
                      <Link href={`/editor?${query.toString()}`} className="inline-flex items-center gap-1 text-xs text-primary hover:underline">
                        Customize <ExternalLink className="h-3 w-3" />
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
}
