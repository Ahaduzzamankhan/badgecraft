/**
 * Git forges beyond GitHub: GitLab, Codeberg and self-hosted Gitea.
 * Bitbucket, SourceHut and similar hosts have no reliable public metric API,
 * so they are not listed as live providers.
 */
import type { MetricMeta, MetricResult, Provider, ProviderMeta } from "./types";
import { ProviderError, ProviderParamError } from "./types";
import { asNumber, asRecord, asString, envValue, fetchGuardedJson, fetchJson, formatCount } from "./http";

function findMetric(meta: ProviderMeta, id: string): MetricMeta | null {
  return meta.metrics.find((metric) => metric.id === id) ?? null;
}

const OWNER_RE = /^[A-Za-z0-9_.-]{1,80}$/;
const REPO_RE = /^[A-Za-z0-9_.-]{1,100}$/;
const HOST_RE = /^[a-z0-9](?:[a-z0-9.-]{0,251}[a-z0-9])?\.[a-z]{2,}$/i;

// ---------------------------------------------------------------------------
// GitLab (gitlab.com)
// ---------------------------------------------------------------------------

const gitlabMeta: ProviderMeta = {
  id: "gitlab",
  name: "GitLab",
  category: "development",
  description: "GitLab.com stars and latest release.",
  docsUrl: "https://docs.gitlab.com/ee/api/rest/",
  authEnv: ["GITLAB_TOKEN"],
  metrics: [
    {
      id: "stars",
      name: "Stars",
      description: "Project star count.",
      params: [{ name: "project", description: "Full project path, e.g. group/project.", example: "gitlab-org/gitlab-runner", required: true }],
      defaultLabel: "stars",
      icon: "star",
      cacheSeconds: 1800,
      example: ["gitlab-org/gitlab-runner"],
    },
    {
      id: "version",
      name: "Release",
      description: "Latest release tag (falls back to latest tag).",
      params: [{ name: "project", description: "Full project path, e.g. group/project.", example: "gitlab-org/gitlab-runner", required: true }],
      defaultLabel: "release",
      icon: "tag",
      cacheSeconds: 1800,
      example: ["gitlab-org/gitlab-runner"],
    },
  ],
};

function gitlabProject(params: Record<string, string>): string {
  const project = (params.project ?? "").trim().replace(/^\/+|\/+$/g, "");
  const parts = project.split("/");
  if (
    parts.length < 1 ||
    parts.length > 5 ||
    parts.some((part) => !OWNER_RE.test(part) || part === "." || part === "..")
  ) {
    throw new ProviderParamError("invalid GitLab project path");
  }
  return parts.join("/");
}

export const gitlabProvider: Provider = {
  meta: gitlabMeta,
  metric: (id) => findMetric(gitlabMeta, id),
  async fetch(metricId, params): Promise<MetricResult> {
    if (!findMetric(gitlabMeta, metricId)) throw new ProviderParamError(`Unknown GitLab metric: ${metricId}`);
    const project = gitlabProject(params);
    const id = encodeURIComponent(project);
    const headers: Record<string, string> = {};
    const token = envValue("GITLAB_TOKEN");
    if (token) headers["PRIVATE-TOKEN"] = token;

    if (metricId === "stars") {
      const data = await fetchJson<unknown>(`https://gitlab.com/api/v4/projects/${id}`, {
        ttlSeconds: 1800,
        headers,
      });
      const stars = asNumber(asRecord(data)?.star_count);
      if (stars === null) throw new ProviderError("invalid upstream response", 502);
      return { label: "stars", value: formatCount(stars), icon: "star", cacheSeconds: 1800 };
    }

    try {
      const releases = await fetchJson<unknown>(
        `https://gitlab.com/api/v4/projects/${id}/releases?per_page=1`,
        { ttlSeconds: 1800, headers },
      );
      const first = Array.isArray(releases) ? asRecord(releases[0]) : null;
      const tag = asString(first?.tag_name);
      if (tag) return { label: "release", value: tag, icon: "tag", cacheSeconds: 1800 };
    } catch (error) {
      if (!(error instanceof ProviderError) || error.status !== 404) throw error;
    }
    const tags = await fetchJson<unknown>(`https://gitlab.com/api/v4/projects/${id}/repository/tags?per_page=1`, {
      ttlSeconds: 1800,
      headers,
    });
    const firstTag = Array.isArray(tags) ? asRecord(tags[0]) : null;
    return { label: "release", value: asString(firstTag?.name) ?? "none", icon: "tag", cacheSeconds: 1800 };
  },
};

// ---------------------------------------------------------------------------
// Gitea-compatible forge (Codeberg, self-hosted Gitea)
// ---------------------------------------------------------------------------

function giteaMetrics(ownerExample: string, repoExample: string): MetricMeta[] {
  return [
    {
      id: "stars",
      name: "Stars",
      description: "Repository star count.",
      params: [],
      defaultLabel: "stars",
      icon: "star",
      cacheSeconds: 1800,
      example: [ownerExample, repoExample],
    },
    {
      id: "version",
      name: "Release",
      description: "Latest release tag (falls back to latest tag).",
      params: [],
      defaultLabel: "release",
      icon: "tag",
      cacheSeconds: 1800,
      example: [ownerExample, repoExample],
    },
  ];
}

interface GiteaOptions {
  id: string;
  name: string;
  description: string;
  docsUrl: string;
  fixedHost?: string;
  exampleOwner: string;
  exampleRepo: string;
}

function createGiteaProvider(options: GiteaOptions): Provider {
  const hostParam = {
    name: "host",
    description: "Gitea hostname, e.g. gitea.example.com.",
    example: "gitea.example.com",
    required: true,
  };
  const ownerParam = { name: "owner", description: "Repository owner.", example: options.exampleOwner, required: true };
  const repoParam = { name: "repo", description: "Repository name.", example: options.exampleRepo, required: true };

  const metrics = giteaMetrics(options.exampleOwner, options.exampleRepo).map((metric) =>
    options.fixedHost
      ? metric
      : { ...metric, example: [hostParam.example, ...metric.example], params: [hostParam, ownerParam, repoParam] },
  );

  const meta: ProviderMeta = {
    id: options.id,
    name: options.name,
    category: "development",
    description: options.description,
    docsUrl: options.docsUrl,
    metrics: options.fixedHost
      ? metrics.map((metric) => ({ ...metric, params: [ownerParam, repoParam] }))
      : metrics,
  };

  return {
    meta,
    metric: (id) => findMetric(meta, id),
    async fetch(metricId, params): Promise<MetricResult> {
      if (!findMetric(meta, metricId)) throw new ProviderParamError(`Unknown ${options.name} metric: ${metricId}`);

      let host = options.fixedHost;
      if (!host) {
        const requested = (params.host ?? "").trim().toLowerCase();
        if (!requested) throw new ProviderParamError("host is required");
        if (!HOST_RE.test(requested)) throw new ProviderParamError("invalid host");
        host = requested;
      }
      const owner = (params.owner ?? "").trim();
      const repo = (params.repo ?? "").trim();
      if (!owner || !repo) throw new ProviderParamError("owner and repo are required");
      if (!OWNER_RE.test(owner) || !REPO_RE.test(repo) || owner === "." || owner === ".." || repo === "." || repo === "..") {
        throw new ProviderParamError("invalid repository path");
      }

      const base = `https://${host}/api/v1/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`;
      // fetchGuardedJson validates the host and each redirect hop for self-hosted Gitea.
      const guarded = !options.fixedHost;
      const getJson = (url: string, ttl: number) =>
        guarded ? fetchGuardedJson<unknown>(url, { ttlSeconds: ttl }) : fetchJson<unknown>(url, { ttlSeconds: ttl });

      if (metricId === "stars") {
        const data = await getJson(base, 1800);
        const stars = asNumber(asRecord(data)?.stars_count);
        if (stars === null) throw new ProviderError("invalid upstream response", 502);
        return { label: "stars", value: formatCount(stars), icon: "star", cacheSeconds: 1800 };
      }

      try {
        const releases = await getJson(`${base}/releases?limit=1`, 1800);
        const first = Array.isArray(releases) ? asRecord(releases[0]) : null;
        const tag = asString(first?.tag_name);
        if (tag) return { label: "release", value: tag, icon: "tag", cacheSeconds: 1800 };
      } catch (error) {
        if (!(error instanceof ProviderError) || error.status !== 404) throw error;
      }
      const tags = await getJson(`${base}/tags?limit=1`, 1800);
      const firstTag = Array.isArray(tags) ? asRecord(tags[0]) : null;
      return { label: "release", value: asString(firstTag?.name) ?? "none", icon: "tag", cacheSeconds: 1800 };
    },
  };
}

export const codebergProvider = createGiteaProvider({
  id: "codeberg",
  name: "Codeberg",
  description: "Codeberg stars and latest release (Gitea-compatible API).",
  docsUrl: "https://codeberg.org/api/swagger",
  fixedHost: "codeberg.org",
  exampleOwner: "forgejo",
  exampleRepo: "forgejo",
});

export const giteaProvider = createGiteaProvider({
  id: "gitea",
  name: "Gitea",
  description: "Stars and latest release from any public Gitea instance.",
  docsUrl: "https://docs.gitea.com/development/api-usage",
  exampleOwner: "gitea",
  exampleRepo: "gitea",
});

export const forgeProviders: Provider[] = [gitlabProvider, codebergProvider, giteaProvider];
