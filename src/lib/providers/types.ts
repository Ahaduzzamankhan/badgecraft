/** Provider architecture: one interface, any data source. */
import type { BadgeConfig } from "@/lib/badge/types";

export type ProviderCategory =
  | "development"
  | "packages"
  | "ci"
  | "monitoring"
  | "community"
  | "custom";

export const PROVIDER_CATEGORIES: Array<{ id: ProviderCategory; name: string; description: string }> = [
  { id: "development", name: "Development Platforms", description: "Source hosting and repository metrics." },
  { id: "packages", name: "Package Managers", description: "Versions and downloads from package registries." },
  { id: "ci", name: "CI and Quality", description: "Build, workflow and code quality signals." },
  { id: "monitoring", name: "Monitoring and Infrastructure", description: "Uptime, latency, status, TLS and DNS checks." },
  { id: "community", name: "Community and Social", description: "Audience and member counts." },
  { id: "custom", name: "Custom Integrations", description: "Any JSON endpoint, counters and status badges." },
];

export interface ParamMeta {
  name: string;
  description: string;
  example: string;
  required?: boolean;
}

export interface MetricMeta {
  id: string;
  name: string;
  description: string;
  /** Ordered path parameters, e.g. owner, repo. */
  params: ParamMeta[];
  defaultLabel: string;
  icon: string;
  /** Cache lifetime for upstream data, in seconds. */
  cacheSeconds: number;
  /** Example path segments for this metric (used in docs, explore and editor). */
  example: string[];
  /** Suggested color for status-style metrics. */
  exampleValue?: string;
}

export interface ProviderMeta {
  id: string;
  name: string;
  category: ProviderCategory;
  description: string;
  docsUrl: string;
  /** Environment variables required for higher limits or access. */
  authEnv?: string[];
  /** True when the provider cannot work without credentials. */
  requiresAuth?: boolean;
  metrics: MetricMeta[];
}

export interface ProviderContext {
  /** Request-scoped cache-busting token (unused by default). */
  signal?: AbortSignal;
}

export interface MetricResult {
  label: string;
  value: string;
  /** Suggested value color; query overrides still win. */
  color?: string;
  /** Suggested icon id; query overrides still win. */
  icon?: string;
  /** Seconds the rendered badge may be cached at the edge. */
  cacheSeconds: number;
}

export interface Provider {
  meta: ProviderMeta;
  /** Metric used when the URL has no explicit metric segment (e.g. /badge/json.svg). */
  defaultMetric?: string;
  metric(metricId: string): MetricMeta | null;
  fetch(metricId: string, params: Record<string, string>): Promise<MetricResult>;
}

/** Suggested badge style overrides used when a provider result has no color. */
export type StyleOverrides = Omit<BadgeConfig, "label" | "value">;

export class ProviderError extends Error {
  constructor(
    message: string,
    public readonly status: number = 502,
  ) {
    super(message);
    this.name = "ProviderError";
  }
}

/** Validation error for missing or malformed provider parameters. */
export class ProviderParamError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ProviderParamError";
  }
}

/** Read a required parameter, with a clear error message when missing. */
export function requireParam(params: Record<string, string>, name: string): string {
  const value = params[name];
  if (!value) throw new ProviderParamError(`Missing parameter: ${name}`);
  return value;
}
