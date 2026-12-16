/** npm provider: latest version and last-month downloads. */
import type { MetricMeta, MetricResult, Provider, ProviderMeta } from "./types";
import { ProviderError, ProviderParamError } from "./types";
import { asNumber, asRecord, asString, fetchJson, formatCount } from "./http";

/** npm package name (optionally scoped). Matches the registry naming rules. */
const PACKAGE_RE = /^(?:@[a-z0-9-~][a-z0-9-._~]*\/)?[a-z0-9-~][a-z0-9-._~]*$/;

const META: ProviderMeta = {
  id: "npm",
  name: "npm",
  category: "packages",
  description: "Package versions and download counts from the npm registry.",
  docsUrl: "https://github.com/npm/registry/blob/main/docs/REGISTRY-API.md",
  metrics: [
    {
      id: "version",
      name: "Version",
      description: "Latest published version.",
      params: [{ name: "package", description: "npm package name, scoped names included.", example: "react", required: true }],
      defaultLabel: "npm",
      icon: "npm",
      cacheSeconds: 600,
      example: ["react"],
    },
    {
      id: "downloads",
      name: "Downloads",
      description: "Downloads in the last month.",
      params: [{ name: "package", description: "npm package name, scoped names included.", example: "@types/node", required: true }],
      defaultLabel: "downloads",
      icon: "download",
      cacheSeconds: 1800,
      example: ["react"],
    },
  ],
};

function findMetric(id: string): MetricMeta | null {
  return META.metrics.find((metric) => metric.id === id) ?? null;
}

function packageParam(params: Record<string, string>): string {
  const pkg = (params.package ?? "").trim();
  if (!pkg) throw new ProviderParamError("package is required");
  if (pkg.length > 214) throw new ProviderParamError("package name is too long");
  if (!PACKAGE_RE.test(pkg)) throw new ProviderParamError("invalid npm package name");
  return pkg;
}

export const npmProvider: Provider = {
  meta: META,
  metric: findMetric,
  async fetch(metricId, params): Promise<MetricResult> {
    if (!findMetric(metricId)) throw new ProviderParamError(`Unknown npm metric: ${metricId}`);
    const pkg = packageParam(params);

    if (metricId === "version") {
      const data = await fetchJson<unknown>(`https://registry.npmjs.org/${pkg}/latest`, {
        ttlSeconds: 600,
      });
      const version = asString(asRecord(data)?.version);
      if (!version) throw new ProviderError("invalid upstream response", 502);
      return { label: "npm", value: version, icon: "npm", cacheSeconds: 600 };
    }

    if (metricId === "downloads") {
      const data = await fetchJson<unknown>(
        `https://api.npmjs.org/downloads/point/last-month/${pkg}`,
        { ttlSeconds: 1800 },
      );
      const downloads = asNumber(asRecord(data)?.downloads);
      if (downloads === null) throw new ProviderError("invalid upstream response", 502);
      return { label: "downloads", value: formatCount(downloads), icon: "download", cacheSeconds: 1800 };
    }

    throw new ProviderParamError(`Unknown npm metric: ${metricId}`);
  },
};
