import Link from "next/link";
import type { Metadata } from "next";
import { ArrowRight, ExternalLink, KeyRound } from "lucide-react";
import { CopyButton } from "@/components/copy-button";
import { buttonVariants } from "@/components/ui/button";
import { buildProviderBadgeUrl } from "@/lib/client/badge-url";
import { listProviderMeta, totalMetricCount } from "@/lib/providers/registry";
import { PROVIDER_CATEGORIES, type MetricMeta } from "@/lib/providers/types";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Providers",
  description: "Every data provider, metric, parameter and example endpoint.",
};

export const dynamic = "force-dynamic";

function exampleParams(providerId: string, metric: MetricMeta): Record<string, string> {
  const params: Record<string, string> = {};
  metric.params.forEach((param, index) => {
    if (param.required) params[param.name] = metric.example[index] ?? param.example ?? "";
  });
  if (providerId === "json") {
    params.url = "https://api.example.com/stats.json";
    params.pointer = "/data/stars";
  }
  if (providerId === "status") params.status = "operational";
  if (providerId === "counter") params.id = "page-views";
  return params;
}

export default function ProvidersPage() {
  const providers = listProviderMeta();
  const metrics = totalMetricCount();

  return (
    <div className="shell py-10 sm:py-14">
      <header className="max-w-2xl">
        <p className="eyebrow">Data sources</p>
        <h1 className="mt-3 text-balance text-[clamp(1.9rem,5vw,2.75rem)] font-semibold leading-tight tracking-tight">Providers</h1>
        <p className="mt-3 leading-relaxed text-muted-foreground">
          {providers.length} providers and {metrics} metrics, each with its own validation, caching and
          error handling. Tokens are optional and always server-side.
        </p>
      </header>

      <nav className="mt-6 flex flex-wrap gap-2" aria-label="Provider categories">
        {PROVIDER_CATEGORIES.map((category) => (
          <a
            key={category.id}
            href={`#${category.id}`}
            className="rounded-full border border-border bg-card/50 px-3 py-1 text-xs text-muted-foreground transition-colors hover:text-foreground"
          >
            {category.name}
          </a>
        ))}
      </nav>

      <div className="mt-10 space-y-14">
        {PROVIDER_CATEGORIES.map((category) => {
          const list = providers.filter((provider) => provider.category === category.id);
          if (list.length === 0) return null;
          return (
            <section key={category.id} id={category.id} className="scroll-mt-24">
              <h2 className="text-xl font-semibold tracking-tight">{category.name}</h2>
              <p className="mt-1 text-sm text-muted-foreground">{category.description}</p>
              <div className="mt-5 space-y-4">
                {list.map((provider) => (
                  <div key={provider.id} className="rounded-xl border border-border bg-card/50 p-5">
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                      <div>
                        <h3 className="text-base font-semibold">
                          {provider.name} <span className="ml-1 font-mono text-xs font-normal text-muted-foreground">{provider.id}</span>
                        </h3>
                        <p className="mt-1 max-w-2xl text-sm text-muted-foreground">{provider.description}</p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        {provider.authEnv?.length ? (
                          <span
                            className={cn(
                              "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px]",
                              provider.requiresAuth
                                ? "border-[#D97706]/40 bg-[#D97706]/10 text-[#FBBF24]"
                                : "border-border bg-background/60 text-muted-foreground",
                            )}
                            title={provider.requiresAuth ? "Credentials are required" : "Token raises limits or unlocks private data"}
                          >
                            <KeyRound className="h-3 w-3" /> {provider.authEnv.join(", ")}
                            {provider.requiresAuth ? " (required)" : " (optional)"}
                          </span>
                        ) : null}
                        {provider.docsUrl.startsWith("/") ? (
                          <Link href={provider.docsUrl} className="text-xs text-primary hover:underline">
                            Docs
                          </Link>
                        ) : (
                          <a
                            href={provider.docsUrl}
                            target="_blank"
                            rel="noreferrer noopener"
                            className="inline-flex items-center gap-1 text-xs text-primary hover:underline"
                          >
                            Upstream API <ExternalLink className="h-3 w-3" />
                          </a>
                        )}
                      </div>
                    </div>

                    <div className="mt-4 divide-y divide-border rounded-lg border border-border bg-background/40">
                      {provider.metrics.map((metric) => {
                        const params = exampleParams(provider.id, metric);
                        const { path } = buildProviderBadgeUrl("", {
                          provider: provider.id,
                          metric: metric.id,
                          params,
                          metricMeta: metric,
                        });
                        const editorQuery = new URLSearchParams({ provider: provider.id, metric: metric.id });
                        for (const param of metric.params) editorQuery.set(param.name, params[param.name] ?? param.example ?? "");
                        return (
                          <div key={metric.id} className="p-4">
                            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                              <div>
                                <div className="text-sm font-medium">
                                  {metric.name} <span className="font-mono text-xs font-normal text-muted-foreground">/{metric.id}</span>
                                </div>
                                <p className="text-xs text-muted-foreground">{metric.description}</p>
                              </div>
                              <div className="flex shrink-0 items-center gap-2">
                                <span className="rounded-full border border-border px-2 py-0.5 font-mono text-[10px] text-muted-foreground">
                                  cache {metric.cacheSeconds}s
                                </span>
                                <Link
                                  href={`/editor?${editorQuery.toString()}`}
                                  className={cn(buttonVariants({ variant: "outline", size: "sm" }), "h-7 px-2.5 text-[11px]")}
                                >
                                  Try <ArrowRight className="h-3 w-3" />
                                </Link>
                              </div>
                            </div>

                            <div className="mt-3 flex items-center gap-2 rounded-md border border-border bg-background/70 px-3 py-2">
                              <code className="min-w-0 flex-1 break-all font-mono text-[11px] text-muted-foreground">
                                <span className="text-primary">GET</span> {path}
                              </code>
                              <CopyButton text={path} label="Copy URL" iconOnly variant="ghost" />
                            </div>

                            {metric.params.length > 0 ? (
                              <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
                                {metric.params.map((param) => (
                                  <span key={param.name}>
                                    <span className="font-mono text-foreground">{param.name}</span>
                                    {param.required ? "*" : ""}: {param.description}
                                  </span>
                                ))}
                              </div>
                            ) : null}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          );
        })}
      </div>

      <section className="mt-14 rounded-xl border border-border bg-card/50 p-5">
        <h2 className="text-base font-semibold">Technology badges</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Languages, frameworks, hosting platforms and CI tools without a reliable public metric API are
          offered as static brand templates through the custom badge renderer.
        </p>
        <Link href="/explore" className={cn(buttonVariants({ variant: "outline", size: "sm" }), "mt-4")}>
          Browse templates <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </section>
    </div>
  );
}
