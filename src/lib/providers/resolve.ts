/**
 * Shared provider-to-badge resolution used by the API and by live saved badges.
 * Keeps path parsing, parameter mapping and style merging in one place.
 */
import type { BadgeConfig } from "@/lib/badge/types";
import { ProviderError, type MetricMeta, type MetricResult } from "./types";
import { getProvider } from "./registry";

export interface ResolvedProviderBadge {
  config: BadgeConfig;
  providerId: string;
  metricId: string;
  params: Record<string, string>;
  cacheSeconds: number;
  result: MetricResult;
}

type QuerySource = URLSearchParams | Record<string, string | undefined>;

function readQuery(query: QuerySource, name: string): string | undefined {
  if (query instanceof URLSearchParams) {
    const value = query.get(name);
    return value === null ? undefined : value;
  }
  const value = query[name];
  return value === undefined ? undefined : value;
}

/**
 * Map path segments and query values to named metric parameters.
 * - Single-parameter metrics join all segments (supports scoped npm names,
 *   nested GitLab groups and paths).
 * - Multi-parameter metrics map positionally; extra segments join the last param.
 * - Missing values fall back to query parameters of the same name.
 */
export function mapPathParams(metric: MetricMeta, segments: string[], query: QuerySource): Record<string, string> {
  const params: Record<string, string> = {};
  const names = metric.params.map((param) => param.name);
  const cleanSegments = segments.filter((segment) => segment.length > 0);

  if (names.length > 0 && cleanSegments.length > 0) {
    if (names.length === 1) {
      params[names[0] as string] = cleanSegments.join("/");
    } else if (cleanSegments.length <= names.length) {
      cleanSegments.forEach((segment, index) => {
        params[names[index] as string] = segment;
      });
    } else {
      names.forEach((name, index) => {
        params[name] =
          index === names.length - 1 ? cleanSegments.slice(index).join("/") : (cleanSegments[index] as string);
      });
    }
  }

  for (const name of names) {
    if (params[name] === undefined || params[name] === "") {
      const fromQuery = readQuery(query, name);
      if (fromQuery !== undefined && fromQuery !== "") params[name] = fromQuery;
    }
  }
  return params;
}

export interface ResolveProviderInput {
  providerId: string;
  metricId: string;
  /** Path segments after the metric, in order. */
  segments?: string[];
  /** Query parameters used for named params and live sources. */
  query?: QuerySource;
  /** Validated style overrides (may include label, value, icon overrides). */
  style?: Partial<BadgeConfig>;
}

export async function resolveProviderBadge(input: ResolveProviderInput): Promise<ResolvedProviderBadge> {
  const provider = getProvider(input.providerId);
  if (!provider) throw new ProviderError(`Unknown provider: ${input.providerId}`, 404);

  let segments = [...(input.segments ?? [])];
  let metric = provider.metric(input.metricId);
  if (!metric && provider.defaultMetric) {
    // e.g. /badge/uptime/example.com.svg -> metric "uptime", target "example.com"
    const fallback = provider.metric(provider.defaultMetric);
    if (fallback) {
      metric = fallback;
      segments = [input.metricId, ...segments];
    }
  }
  if (!metric) throw new ProviderError(`Unknown metric: ${provider.meta.id}/${input.metricId}`, 404);

  const query = input.query ?? {};
  const params = mapPathParams(metric, segments, query);
  const result = await provider.fetch(metric.id, params);

  const style = input.style ?? {};
  const label = style.label && style.label.length > 0 ? style.label : result.label;
  const value = style.value && style.value.length > 0 ? style.value : result.value;
  const config: BadgeConfig = {
    theme: "premium-dark",
    ...style,
    label,
    value,
    icon: style.icon === undefined ? result.icon ?? metric.icon : style.icon,
    valueColor: style.valueColor ?? result.color,
  };
  const cacheSeconds = Math.max(15, Math.round(result.cacheSeconds || metric.cacheSeconds || 300));

  return {
    config,
    providerId: provider.meta.id,
    metricId: metric.id,
    params,
    cacheSeconds,
    result,
  };
}
