/** Provider registry. Adding a provider only requires adding it to ALL below. */
import type { Provider, ProviderMeta } from "./types";
import { githubProvider } from "./github";
import { npmProvider } from "./npm";
import { registryProviders } from "./registries";
import { forgeProviders } from "./forges";
import { monitoringProviders } from "./monitoring";
import { communityProviders } from "./community";
import { customProviders } from "./custom";

export const ALL_PROVIDERS: Provider[] = [
  githubProvider,
  npmProvider,
  ...registryProviders,
  ...forgeProviders,
  ...monitoringProviders,
  ...communityProviders,
  ...customProviders,
];

export const providers: Record<string, Provider> = {};
for (const provider of ALL_PROVIDERS) providers[provider.meta.id] = provider;

/**
 * Convenience aliases: /badge/ssl/example.com.svg -> uptime provider, ssl metric.
 * The alias target metric is fixed; path segments become parameters.
 */
export const PROVIDER_ALIASES: Record<string, { provider: string; metric: string }> = {
  latency: { provider: "uptime", metric: "latency" },
  response: { provider: "uptime", metric: "latency" },
  "response-time": { provider: "uptime", metric: "latency" },
  availability: { provider: "uptime", metric: "uptime" },
  ssl: { provider: "uptime", metric: "ssl" },
  cert: { provider: "uptime", metric: "ssl" },
  dns: { provider: "uptime", metric: "dns" },
  http: { provider: "uptime", metric: "status" },
};

export function getProvider(id: string): Provider | null {
  return Object.prototype.hasOwnProperty.call(providers, id) ? providers[id] ?? null : null;
}

export function listProviderMeta(): ProviderMeta[] {
  return ALL_PROVIDERS.map((provider) => provider.meta);
}

export function totalMetricCount(): number {
  return ALL_PROVIDERS.reduce((sum, provider) => sum + provider.meta.metrics.length, 0);
}
