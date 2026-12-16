/** Package registry providers: PyPI, crates.io, NuGet, RubyGems, Packagist, Hex.pm, Docker Hub, Maven Central. */
import type { MetricMeta, MetricResult, Provider, ProviderMeta } from "./types";
import { ProviderError, ProviderParamError } from "./types";
import { asNumber, asRecord, asString, fetchJson, formatCount } from "./http";

function findMetric(meta: ProviderMeta, id: string): MetricMeta | null {
  return meta.metrics.find((metric) => metric.id === id) ?? null;
}

function firstMatch(re: RegExp, value: string, message: string): string {
  const trimmed = value.trim();
  if (!trimmed || !re.test(trimmed)) throw new ProviderParamError(message);
  return trimmed;
}

// ---------------------------------------------------------------------------
// PyPI
// ---------------------------------------------------------------------------

const pypiMeta: ProviderMeta = {
  id: "pypi",
  name: "PyPI",
  category: "packages",
  description: "Python package versions and recent downloads.",
  docsUrl: "https://docs.pypi.org/api/",
  metrics: [
    {
      id: "version",
      name: "Version",
      description: "Latest version on PyPI.",
      params: [{ name: "package", description: "PyPI project name.", example: "requests", required: true }],
      defaultLabel: "pypi",
      icon: "pypi",
      cacheSeconds: 900,
      example: ["requests"],
    },
    {
      id: "downloads",
      name: "Downloads",
      description: "Downloads in the last 30 days (source: pypistats.org).",
      params: [{ name: "package", description: "PyPI project name.", example: "requests", required: true }],
      defaultLabel: "downloads/month",
      icon: "download",
      cacheSeconds: 3600,
      example: ["requests"],
    },
  ],
};

function normalizePyPI(name: string): string {
  return name.toLowerCase().replace(/[-_.]+/g, "-");
}

export const pypiProvider: Provider = {
  meta: pypiMeta,
  metric: (id) => findMetric(pypiMeta, id),
  async fetch(metricId, params): Promise<MetricResult> {
    if (!findMetric(pypiMeta, metricId)) throw new ProviderParamError(`Unknown PyPI metric: ${metricId}`);
    const pkg = firstMatch(/^[A-Za-z0-9._-]{1,100}$/, params.package ?? "", "invalid PyPI package name");
    if (metricId === "version") {
      const data = await fetchJson<unknown>(`https://pypi.org/pypi/${encodeURIComponent(pkg)}/json`, {
        ttlSeconds: 900,
      });
      const version = asString(asRecord(asRecord(data)?.info)?.version);
      if (!version) throw new ProviderError("invalid upstream response", 502);
      return { label: "pypi", value: version, icon: "pypi", cacheSeconds: 900 };
    }
    const normalized = normalizePyPI(pkg);
    const data = await fetchJson<unknown>(
      `https://pypistats.org/api/packages/${encodeURIComponent(normalized)}/recent`,
      { ttlSeconds: 3600 },
    );
    const downloads = asNumber(asRecord(asRecord(data)?.data)?.last_month);
    if (downloads === null) throw new ProviderError("invalid upstream response", 502);
    return { label: "downloads/month", value: formatCount(downloads), icon: "download", cacheSeconds: 3600 };
  },
};

// ---------------------------------------------------------------------------
// crates.io
// ---------------------------------------------------------------------------

const cratesMeta: ProviderMeta = {
  id: "crates",
  name: "crates.io",
  category: "packages",
  description: "Rust crate versions and all-time downloads.",
  docsUrl: "https://crates.io/data-access",
  metrics: [
    {
      id: "version",
      name: "Version",
      description: "Highest published version.",
      params: [{ name: "crate", description: "Crate name.", example: "serde", required: true }],
      defaultLabel: "crates.io",
      icon: "rust",
      cacheSeconds: 1800,
      example: ["serde"],
    },
    {
      id: "downloads",
      name: "Downloads",
      description: "All-time downloads.",
      params: [{ name: "crate", description: "Crate name.", example: "serde", required: true }],
      defaultLabel: "downloads",
      icon: "download",
      cacheSeconds: 3600,
      example: ["serde"],
    },
  ],
};

export const cratesProvider: Provider = {
  meta: cratesMeta,
  metric: (id) => findMetric(cratesMeta, id),
  async fetch(metricId, params): Promise<MetricResult> {
    if (!findMetric(cratesMeta, metricId)) throw new ProviderParamError(`Unknown crates.io metric: ${metricId}`);
    const name = firstMatch(/^[A-Za-z0-9_-]{1,64}$/, params.crate ?? "", "invalid crate name");
    const data = await fetchJson<unknown>(`https://crates.io/api/v1/crates/${encodeURIComponent(name)}`, {
      ttlSeconds: metricId === "downloads" ? 3600 : 1800,
    });
    const crate = asRecord(asRecord(data)?.crate);
    if (metricId === "version") {
      const version = asString(crate?.max_version);
      if (!version) throw new ProviderError("invalid upstream response", 502);
      return { label: "crates.io", value: version, icon: "rust", cacheSeconds: 1800 };
    }
    const downloads = asNumber(crate?.downloads);
    if (downloads === null) throw new ProviderError("invalid upstream response", 502);
    return { label: "downloads", value: formatCount(downloads), icon: "download", cacheSeconds: 3600 };
  },
};

// ---------------------------------------------------------------------------
// NuGet
// ---------------------------------------------------------------------------

const nugetMeta: ProviderMeta = {
  id: "nuget",
  name: "NuGet",
  category: "packages",
  description: "Latest version of a NuGet package.",
  docsUrl: "https://learn.microsoft.com/nuget/api/overview",
  metrics: [
    {
      id: "version",
      name: "Version",
      description: "Latest listed package version.",
      params: [{ name: "package", description: "NuGet package id.", example: "Newtonsoft.Json", required: true }],
      defaultLabel: "nuget",
      icon: "nuget",
      cacheSeconds: 1800,
      example: ["Newtonsoft.Json"],
    },
  ],
};

export const nugetProvider: Provider = {
  meta: nugetMeta,
  metric: (id) => findMetric(nugetMeta, id),
  async fetch(metricId, params): Promise<MetricResult> {
    if (!findMetric(nugetMeta, metricId)) throw new ProviderParamError(`Unknown NuGet metric: ${metricId}`);
    const pkg = firstMatch(/^[A-Za-z0-9._-]{1,100}$/, params.package ?? "", "invalid NuGet package id");
    const data = await fetchJson<unknown>(
      `https://api.nuget.org/v3-flatcontainer/${encodeURIComponent(pkg.toLowerCase())}/index.json`,
      { ttlSeconds: 1800 },
    );
    const versions = asRecord(data)?.versions;
    const latest = Array.isArray(versions) ? versions[versions.length - 1] : undefined;
    if (typeof latest !== "string") throw new ProviderError("invalid upstream response", 502);
    return { label: "nuget", value: latest, icon: "nuget", cacheSeconds: 1800 };
  },
};

// ---------------------------------------------------------------------------
// RubyGems
// ---------------------------------------------------------------------------

const rubygemsMeta: ProviderMeta = {
  id: "rubygems",
  name: "RubyGems",
  category: "packages",
  description: "Ruby gem versions and downloads.",
  docsUrl: "https://guides.rubygems.org/rubygems-org-api/",
  metrics: [
    {
      id: "version",
      name: "Version",
      description: "Latest gem version.",
      params: [{ name: "gem", description: "Gem name.", example: "rails", required: true }],
      defaultLabel: "gem",
      icon: "rubygems",
      cacheSeconds: 1800,
      example: ["rails"],
    },
    {
      id: "downloads",
      name: "Downloads",
      description: "All-time gem downloads.",
      params: [{ name: "gem", description: "Gem name.", example: "rails", required: true }],
      defaultLabel: "downloads",
      icon: "download",
      cacheSeconds: 3600,
      example: ["rails"],
    },
  ],
};

export const rubygemsProvider: Provider = {
  meta: rubygemsMeta,
  metric: (id) => findMetric(rubygemsMeta, id),
  async fetch(metricId, params): Promise<MetricResult> {
    if (!findMetric(rubygemsMeta, metricId)) throw new ProviderParamError(`Unknown RubyGems metric: ${metricId}`);
    const gem = firstMatch(/^[A-Za-z0-9._-]{1,100}$/, params.gem ?? "", "invalid gem name");
    const data = await fetchJson<unknown>(`https://rubygems.org/api/v1/gems/${encodeURIComponent(gem)}.json`, {
      ttlSeconds: metricId === "downloads" ? 3600 : 1800,
    });
    const record = asRecord(data);
    if (metricId === "version") {
      const version = asString(record?.version);
      if (!version) throw new ProviderError("invalid upstream response", 502);
      return { label: "gem", value: version, icon: "rubygems", cacheSeconds: 1800 };
    }
    const downloads = asNumber(record?.downloads);
    if (downloads === null) throw new ProviderError("invalid upstream response", 502);
    return { label: "downloads", value: formatCount(downloads), icon: "download", cacheSeconds: 3600 };
  },
};

// ---------------------------------------------------------------------------
// Packagist
// ---------------------------------------------------------------------------

function packagistParams(params: Record<string, string>): { vendor: string; pkg: string; slug: string } {
  const vendor = (params.vendor ?? "").trim().toLowerCase();
  const pkg = (params.package ?? "").trim().toLowerCase();
  if (!vendor || !pkg) throw new ProviderParamError("vendor and package are required");
  const re = /^[a-z0-9](?:[a-z0-9_.-]{0,58}[a-z0-9])?$/;
  if (!re.test(vendor) || !re.test(pkg)) throw new ProviderParamError("invalid Packagist package name");
  return { vendor, pkg, slug: `${vendor}/${pkg}` };
}

const packagistMeta: ProviderMeta = {
  id: "packagist",
  name: "Packagist",
  category: "packages",
  description: "PHP package versions and downloads.",
  docsUrl: "https://packagist.org/apidoc",
  metrics: [
    {
      id: "version",
      name: "Version",
      description: "Latest stable version.",
      params: [
        { name: "vendor", description: "Vendor name.", example: "laravel", required: true },
        { name: "package", description: "Package name.", example: "framework", required: true },
      ],
      defaultLabel: "packagist",
      icon: "packagist",
      cacheSeconds: 1800,
      example: ["laravel", "framework"],
    },
    {
      id: "downloads",
      name: "Downloads",
      description: "All-time downloads.",
      params: [
        { name: "vendor", description: "Vendor name.", example: "laravel", required: true },
        { name: "package", description: "Package name.", example: "framework", required: true },
      ],
      defaultLabel: "downloads",
      icon: "download",
      cacheSeconds: 3600,
      example: ["laravel", "framework"],
    },
  ],
};

export const packagistProvider: Provider = {
  meta: packagistMeta,
  metric: (id) => findMetric(packagistMeta, id),
  async fetch(metricId, params): Promise<MetricResult> {
    if (!findMetric(packagistMeta, metricId)) throw new ProviderParamError(`Unknown Packagist metric: ${metricId}`);
    const { slug } = packagistParams(params);
    if (metricId === "version") {
      const data = await fetchJson<unknown>(`https://repo.packagist.org/p2/${slug}.json`, { ttlSeconds: 1800 });
      const versions = asRecord(asRecord(data)?.packages)?.[slug];
      const latest = Array.isArray(versions) ? asRecord(versions[0]) : null;
      const version = asString(latest?.version);
      if (!version) throw new ProviderError("invalid upstream response", 502);
      return { label: "packagist", value: version, icon: "packagist", cacheSeconds: 1800 };
    }
    const data = await fetchJson<unknown>(`https://packagist.org/packages/${slug}.json`, { ttlSeconds: 3600 });
    const downloads = asNumber(asRecord(asRecord(asRecord(data)?.package)?.downloads)?.total);
    if (downloads === null) throw new ProviderError("invalid upstream response", 502);
    return { label: "downloads", value: formatCount(downloads), icon: "download", cacheSeconds: 3600 };
  },
};

// ---------------------------------------------------------------------------
// Hex.pm
// ---------------------------------------------------------------------------

const hexMeta: ProviderMeta = {
  id: "hex",
  name: "Hex.pm",
  category: "packages",
  description: "Elixir and Erlang package versions and downloads.",
  docsUrl: "https://hex.pm/docs/api",
  metrics: [
    {
      id: "version",
      name: "Version",
      description: "Latest stable version.",
      params: [{ name: "package", description: "Hex package name.", example: "phoenix", required: true }],
      defaultLabel: "hex.pm",
      icon: "package",
      cacheSeconds: 1800,
      example: ["phoenix"],
    },
    {
      id: "downloads",
      name: "Downloads",
      description: "All-time downloads.",
      params: [{ name: "package", description: "Hex package name.", example: "phoenix", required: true }],
      defaultLabel: "downloads",
      icon: "download",
      cacheSeconds: 3600,
      example: ["phoenix"],
    },
  ],
};

export const hexProvider: Provider = {
  meta: hexMeta,
  metric: (id) => findMetric(hexMeta, id),
  async fetch(metricId, params): Promise<MetricResult> {
    if (!findMetric(hexMeta, metricId)) throw new ProviderParamError(`Unknown Hex.pm metric: ${metricId}`);
    const pkg = firstMatch(/^[a-z0-9_]{1,64}$/, (params.package ?? "").toLowerCase(), "invalid Hex package name");
    const data = await fetchJson<unknown>(`https://hex.pm/api/packages/${encodeURIComponent(pkg)}`, {
      ttlSeconds: metricId === "downloads" ? 3600 : 1800,
    });
    const record = asRecord(data);
    if (metricId === "version") {
      const version = asString(record?.latest_stable_version) ?? asString(record?.latest_version);
      if (!version) throw new ProviderError("invalid upstream response", 502);
      return { label: "hex.pm", value: version, icon: "package", cacheSeconds: 1800 };
    }
    const downloadsField = record?.downloads;
    const downloads =
      asNumber(downloadsField) ??
      asNumber(asRecord(downloadsField)?.all) ??
      asNumber(asRecord(downloadsField)?.total);
    if (downloads === null) throw new ProviderError("downloads unavailable", 502);
    return { label: "downloads", value: formatCount(downloads), icon: "download", cacheSeconds: 3600 };
  },
};

// ---------------------------------------------------------------------------
// Docker Hub
// ---------------------------------------------------------------------------

const dockerMeta: ProviderMeta = {
  id: "docker",
  name: "Docker Hub",
  category: "packages",
  description: "Image pull counts from Docker Hub.",
  docsUrl: "https://docs.docker.com/docker-hub/api/latest/",
  metrics: [
    {
      id: "pulls",
      name: "Pulls",
      description: "Total image pulls.",
      params: [
        {
          name: "repository",
          description: "Image name as namespace/repository, or just repository for official images.",
          example: "library/nginx",
          required: true,
        },
      ],
      defaultLabel: "docker pulls",
      icon: "docker",
      cacheSeconds: 1800,
      example: ["library/nginx"],
    },
  ],
};

export const dockerProvider: Provider = {
  meta: dockerMeta,
  metric: (id) => findMetric(dockerMeta, id),
  async fetch(metricId, params): Promise<MetricResult> {
    if (!findMetric(dockerMeta, metricId)) throw new ProviderParamError(`Unknown Docker Hub metric: ${metricId}`);
    const raw = (params.repository ?? "").trim().toLowerCase();
    const parts = raw.split("/");
    const namespace = parts.length === 1 ? "library" : parts[0] ?? "";
    const repo = parts.length === 1 ? parts[0] ?? "" : parts.slice(1).join("/");
    const partRe = /^[a-z0-9][a-z0-9._-]{0,80}$/;
    if (parts.length > 2 || !partRe.test(namespace) || !partRe.test(repo)) {
      throw new ProviderParamError("invalid Docker image name");
    }
    const data = await fetchJson<unknown>(
      `https://hub.docker.com/v2/repositories/${encodeURIComponent(namespace)}/${encodeURIComponent(repo)}/`,
      { ttlSeconds: 1800 },
    );
    const pulls = asNumber(asRecord(data)?.pull_count);
    if (pulls === null) throw new ProviderError("invalid upstream response", 502);
    return { label: "docker pulls", value: formatCount(pulls), icon: "docker", cacheSeconds: 1800 };
  },
};

// ---------------------------------------------------------------------------
// Maven Central
// ---------------------------------------------------------------------------

const mavenMeta: ProviderMeta = {
  id: "maven",
  name: "Maven Central",
  category: "packages",
  description: "Latest version of a Maven Central artifact.",
  docsUrl: "https://search.maven.org/classic/#api",
  metrics: [
    {
      id: "version",
      name: "Version",
      description: "Latest published version.",
      params: [
        { name: "group", description: "Group id, e.g. org.springframework.", example: "com.google.guava", required: true },
        { name: "artifact", description: "Artifact id.", example: "guava", required: true },
      ],
      defaultLabel: "maven",
      icon: "maven",
      cacheSeconds: 3600,
      example: ["com.google.guava", "guava"],
    },
  ],
};

export const mavenProvider: Provider = {
  meta: mavenMeta,
  metric: (id) => findMetric(mavenMeta, id),
  async fetch(metricId, params): Promise<MetricResult> {
    if (!findMetric(mavenMeta, metricId)) throw new ProviderParamError(`Unknown Maven metric: ${metricId}`);
    const group = firstMatch(/^[A-Za-z0-9_.-]{1,120}$/, params.group ?? "", "invalid Maven group id");
    const artifact = firstMatch(/^[A-Za-z0-9_.-]{1,100}$/, params.artifact ?? "", "invalid Maven artifact id");
    const query = encodeURIComponent(`g:${group} AND a:${artifact}`);
    const data = await fetchJson<unknown>(
      `https://search.maven.org/solrsearch/select?q=${query}&rows=1&wt=json`,
      { ttlSeconds: 3600 },
    );
    const docs = asRecord(asRecord(data)?.response)?.docs;
    const first = Array.isArray(docs) ? asRecord(docs[0]) : null;
    const version = asString(first?.latestVersion) ?? asString(first?.v);
    if (!version) throw new ProviderError("not found", 404);
    return { label: "maven", value: version, icon: "maven", cacheSeconds: 3600 };
  },
};

export const registryProviders: Provider[] = [
  pypiProvider,
  cratesProvider,
  nugetProvider,
  rubygemsProvider,
  packagistProvider,
  hexProvider,
  dockerProvider,
  mavenProvider,
];
