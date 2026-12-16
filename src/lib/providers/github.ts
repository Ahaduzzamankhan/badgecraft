/** GitHub provider: stars, downloads, release version and workflow status. */
import type { MetricMeta, MetricResult, Provider, ProviderMeta } from "./types";
import { ProviderError, ProviderParamError } from "./types";
import { asNumber, asRecord, asString, envValue, fetchJson, formatCount } from "./http";

const API = "https://api.github.com";
const OWNER_RE = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/;
const REPO_RE = /^[A-Za-z0-9._-]{1,100}$/;
const WORKFLOW_RE = /^[A-Za-z0-9._/-]{1,120}$/;

const OWNER_PARAM = { name: "owner", description: "Repository owner or organization.", example: "vercel", required: true };
const REPO_PARAM = { name: "repo", description: "Repository name.", example: "next.js", required: true };

const META: ProviderMeta = {
  id: "github",
  name: "GitHub",
  category: "development",
  description: "Stars, release downloads, latest release and Actions workflow status.",
  docsUrl: "https://docs.github.com/en/rest",
  authEnv: ["GITHUB_TOKEN"],
  metrics: [
    {
      id: "stars",
      name: "Stars",
      description: "Repository star count.",
      params: [OWNER_PARAM, REPO_PARAM],
      defaultLabel: "stars",
      icon: "star",
      cacheSeconds: 1800,
      example: ["vercel", "next.js"],
    },
    {
      id: "downloads",
      name: "Downloads",
      description: "Total downloads across all release assets.",
      params: [OWNER_PARAM, REPO_PARAM],
      defaultLabel: "downloads",
      icon: "download",
      cacheSeconds: 3600,
      example: ["cli", "cli"],
    },
    {
      id: "version",
      name: "Release",
      description: "Tag of the latest release (falls back to the latest tag).",
      params: [OWNER_PARAM, REPO_PARAM],
      defaultLabel: "release",
      icon: "tag",
      cacheSeconds: 1800,
      example: ["vercel", "next.js"],
    },
    {
      id: "workflow",
      name: "Workflow status",
      description: "Latest run conclusion for a GitHub Actions workflow.",
      params: [
        OWNER_PARAM,
        REPO_PARAM,
        { name: "workflow", description: "Workflow file name or id. Defaults to ci.yml.", example: "ci.yml" },
      ],
      defaultLabel: "build",
      icon: "workflow",
      cacheSeconds: 120,
      example: ["vercel", "next.js", "ci.yml"],
      exampleValue: "passing",
    },
  ],
};

function findMetric(id: string): MetricMeta | null {
  return META.metrics.find((metric) => metric.id === id) ?? null;
}

function headers(): Record<string, string> {
  const result: Record<string, string> = {
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
  };
  // Token stays server-side; it is never placed in results or cache keys.
  const token = envValue("GITHUB_TOKEN");
  if (token) result.Authorization = `Bearer ${token}`;
  return result;
}

function repoParams(params: Record<string, string>): { owner: string; repo: string } {
  const owner = params.owner ?? "";
  const repo = params.repo ?? "";
  if (!owner || !repo) throw new ProviderParamError("owner and repo are required");
  if (!OWNER_RE.test(owner)) throw new ProviderParamError("invalid GitHub owner");
  if (!REPO_RE.test(repo) || repo === "." || repo === "..") {
    throw new ProviderParamError("invalid GitHub repository");
  }
  return { owner, repo };
}

async function fetchJsonWithFallback<T>(url: string, ttl: number): Promise<T> {
  return fetchJson<T>(url, { ttlSeconds: ttl, headers: headers() });
}

export const githubProvider: Provider = {
  meta: META,
  metric: findMetric,
  async fetch(metricId, params): Promise<MetricResult> {
    const metric = findMetric(metricId);
    if (!metric) throw new ProviderParamError(`Unknown GitHub metric: ${metricId}`);
    const { owner, repo } = repoParams(params);
    const slug = `${owner}/${repo}`;

    switch (metricId) {
      case "stars": {
        const data = await fetchJsonWithFallback<unknown>(`${API}/repos/${slug}`, 1800);
        const record = asRecord(data);
        const stars = asNumber(record?.stargazers_count);
        if (stars === null) throw new ProviderError("invalid upstream response", 502);
        return { label: "stars", value: formatCount(stars), icon: "star", cacheSeconds: 1800 };
      }

      case "downloads": {
        const data = await fetchJsonWithFallback<unknown>(
          `${API}/repos/${slug}/releases?per_page=100`,
          3600,
        );
        if (!Array.isArray(data)) throw new ProviderError("invalid upstream response", 502);
        let total = 0;
        for (const release of data) {
          const record = asRecord(release);
          const assets = record?.assets;
          if (!Array.isArray(assets)) continue;
          for (const asset of assets) {
            const count = asNumber(asRecord(asset)?.download_count);
            if (count !== null) total += count;
          }
        }
        return { label: "downloads", value: formatCount(total), icon: "download", cacheSeconds: 3600 };
      }

      case "version": {
        try {
          const release = await fetchJsonWithFallback<unknown>(`${API}/repos/${slug}/releases/latest`, 1800);
          const tag = asString(asRecord(release)?.tag_name);
          if (tag) return { label: "release", value: tag, icon: "tag", cacheSeconds: 1800 };
        } catch (error) {
          if (!(error instanceof ProviderError) || error.status !== 404) throw error;
        }
        const tags = await fetchJsonWithFallback<unknown>(`${API}/repos/${slug}/tags?per_page=1`, 1800);
        const first = Array.isArray(tags) ? asRecord(tags[0]) : null;
        const tag = asString(first?.name);
        return { label: "release", value: tag ?? "none", icon: "tag", cacheSeconds: 1800 };
      }

      case "workflow": {
        const workflow = params.workflow?.trim() || "ci.yml";
        if (!WORKFLOW_RE.test(workflow) || workflow.includes("..")) {
          throw new ProviderParamError("invalid workflow name");
        }
        const data = await fetchJsonWithFallback<unknown>(
          `${API}/repos/${slug}/actions/workflows/${encodeURIComponent(workflow)}/runs?per_page=1`,
          120,
        );
        const runs = asRecord(data)?.workflow_runs;
        const run = Array.isArray(runs) ? asRecord(runs[0]) : null;
        if (!run) {
          return { label: "build", value: "no runs", color: "#6B7280", icon: "workflow", cacheSeconds: 120 };
        }
        const status = asString(run.status) ?? "";
        const conclusion = asString(run.conclusion) ?? "";
        if (status !== "completed") {
          const value = status === "in_progress" ? "running" : "queued";
          return { label: "build", value, color: "#D97706", icon: "workflow", cacheSeconds: 120 };
        }
        switch (conclusion) {
          case "success":
            return { label: "build", value: "passing", color: "#149B6B", icon: "workflow", cacheSeconds: 120 };
          case "failure":
          case "timed_out":
          case "startup_failure":
            return { label: "build", value: "failing", color: "#DC2626", icon: "workflow", cacheSeconds: 120 };
          case "cancelled":
            return { label: "build", value: "cancelled", color: "#6B7280", icon: "workflow", cacheSeconds: 120 };
          case "skipped":
          case "neutral":
            return { label: "build", value: conclusion, color: "#6B7280", icon: "workflow", cacheSeconds: 120 };
          default:
            return { label: "build", value: "unknown", color: "#6B7280", icon: "workflow", cacheSeconds: 120 };
        }
      }

      default:
        throw new ProviderParamError(`Unknown GitHub metric: ${metricId}`);
    }
  },
};
