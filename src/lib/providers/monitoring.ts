/**
 * Monitoring providers: website uptime, API latency, HTTP status, SSL expiry and DNS.
 * Targets can be hostnames or full URLs. Every target passes SSRF validation,
 * redirects are never followed, and probes are cached briefly.
 */
import { lookup } from "node:dns/promises";
import { connect } from "node:tls";
import { cachedFetch } from "@/lib/server/cache";
import { SsrfError, USER_AGENT, assertPublicUrl } from "@/lib/server/guard";
import type { MetricMeta, MetricResult, Provider, ProviderMeta } from "./types";
import { ProviderError, ProviderParamError } from "./types";
import { formatDuration } from "./http";

const TARGET_PARAM = {
  name: "target",
  description: "Hostname or full URL. URL-encode paths, e.g. example.com%2Fhealth.",
  example: "example.com",
  required: true,
};

const META: ProviderMeta = {
  id: "uptime",
  name: "Website Monitor",
  category: "monitoring",
  description: "Live checks for uptime, latency, HTTP status, SSL certificate expiry and DNS.",
  docsUrl: "/docs#monitoring",
  metrics: [
    {
      id: "uptime",
      name: "Uptime",
      description: "Responds when the target returns any HTTP status.",
      params: [TARGET_PARAM],
      defaultLabel: "uptime",
      icon: "activity",
      cacheSeconds: 60,
      example: ["example.com"],
      exampleValue: "up",
    },
    {
      id: "latency",
      name: "Latency",
      description: "Time to first response byte, measured server-side.",
      params: [TARGET_PARAM],
      defaultLabel: "latency",
      icon: "gauge",
      cacheSeconds: 60,
      example: ["example.com"],
      exampleValue: "142ms",
    },
    {
      id: "status",
      name: "HTTP status",
      description: "HTTP response status code.",
      params: [TARGET_PARAM],
      defaultLabel: "status",
      icon: "signal",
      cacheSeconds: 60,
      example: ["example.com"],
      exampleValue: "200",
    },
    {
      id: "ssl",
      name: "SSL expiry",
      description: "Days until the TLS certificate expires.",
      params: [TARGET_PARAM],
      defaultLabel: "ssl",
      icon: "lock",
      cacheSeconds: 21600,
      example: ["example.com"],
      exampleValue: "64 days",
    },
    {
      id: "dns",
      name: "DNS",
      description: "Checks that the hostname resolves to an IPv4 address.",
      params: [TARGET_PARAM],
      defaultLabel: "dns",
      icon: "globe",
      cacheSeconds: 300,
      example: ["example.com"],
      exampleValue: "resolved",
    },
  ],
};

function findMetric(id: string): MetricMeta | null {
  return META.metrics.find((metric) => metric.id === id) ?? null;
}

function toParamError(error: unknown): never {
  if (error instanceof SsrfError) throw new ProviderParamError(error.message);
  throw error;
}

export interface ProbeResult {
  ok: boolean;
  status: number;
  elapsedMs: number;
}

/** Validate a target and probe it (cached 60s). Redirects are not followed. */
export async function probeTarget(target: string): Promise<{ url: URL; probe: ProbeResult }> {
  let url: URL;
  try {
    url = await assertPublicUrl(target);
  } catch (error) {
    toParamError(error);
  }

  const probe = await cachedFetch<ProbeResult>(`probe:${url.toString()}`, 60, 180, async () => {
    const started = Date.now();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6000);
    try {
      const response = await fetch(url.toString(), {
        method: "GET",
        redirect: "manual",
        cache: "no-store",
        headers: {
          "User-Agent": USER_AGENT,
          Accept: "*/*",
          "Cache-Control": "no-cache",
        },
        signal: controller.signal,
      });
      try {
        await response.body?.cancel();
      } catch {
        // ignore
      }
      return { ok: true, status: response.status, elapsedMs: Date.now() - started };
    } catch {
      return { ok: false, status: 0, elapsedMs: Date.now() - started };
    } finally {
      clearTimeout(timer);
    }
  });

  return { url, probe };
}

async function resolveHostForTls(target: string): Promise<{ host: string; address: string }> {
  let url: URL;
  try {
    url = await assertPublicUrl(target);
  } catch (error) {
    toParamError(error);
  }
  const host = url.hostname.replace(/^\[|\]$/g, "");
  try {
    const addresses = await lookup(host, { all: true, verbatim: true });
    const first = addresses[0];
    if (!first) throw new Error("no address");
    return { host, address: first.address };
  } catch {
    throw new ProviderError("host not found", 404);
  }
}

async function certificateDays(host: string, address: string): Promise<number> {
  const validTo = await new Promise<string>((resolve, reject) => {
    const socket = connect({ host: address, port: 443, servername: host, timeout: 6000 }, () => {
      try {
        const cert = socket.getPeerCertificate();
        socket.end();
        if (!cert || !cert.valid_to) reject(new Error("no certificate"));
        else resolve(cert.valid_to);
      } catch (error) {
        reject(error);
      }
    });
    socket.on("timeout", () => {
      socket.destroy();
      reject(new Error("timeout"));
    });
    socket.on("error", (error) => reject(error));
  });
  const expiresAt = Date.parse(validTo);
  if (!Number.isFinite(expiresAt)) throw new Error("invalid certificate date");
  return Math.floor((expiresAt - Date.now()) / 86_400_000);
}

export const uptimeProvider: Provider = {
  meta: META,
  defaultMetric: "uptime",
  metric: findMetric,
  async fetch(metricId, params): Promise<MetricResult> {
    const metric = findMetric(metricId);
    if (!metric) throw new ProviderParamError(`Unknown monitoring metric: ${metricId}`);
    const target = (params.target ?? "").trim();
    if (!target) throw new ProviderParamError("target is required");

    if (metricId === "ssl") {
      const { host, address } = await resolveHostForTls(target);
      let days: number;
      try {
        days = await cachedFetch<number>(`ssl:${host}`, 21600, 3600, () => certificateDays(host, address));
      } catch {
        throw new ProviderError("tls handshake failed", 502);
      }
      const value = days < 0 ? "expired" : days === 1 ? "1 day" : `${days} days`;
      const color = days > 30 ? "#149B6B" : days > 7 ? "#D97706" : "#DC2626";
      return { label: "ssl", value, color, icon: "lock", cacheSeconds: 21600 };
    }

    if (metricId === "dns") {
      let url: URL;
      try {
        url = await assertPublicUrl(target);
      } catch (error) {
        toParamError(error);
      }
      const host = url.hostname.replace(/^\[|\]$/g, "");
      const resolved = await cachedFetch<{ addresses: string[] }>(`dns:${host}`, 300, 1800, async () => {
        try {
          const addresses = await lookup(host, { all: true, verbatim: true });
          return { addresses: addresses.map((entry) => entry.address) };
        } catch {
          return { addresses: [] };
        }
      });
      const ok = resolved.addresses.length > 0;
      return {
        label: "dns",
        value: ok ? "resolved" : "missing",
        color: ok ? "#149B6B" : "#DC2626",
        icon: "globe",
        cacheSeconds: 300,
      };
    }

    const { probe } = await probeTarget(target);

    if (metricId === "uptime") {
      return probe.ok && probe.status > 0
        ? { label: "uptime", value: "up", color: "#149B6B", icon: "activity", cacheSeconds: 60 }
        : { label: "uptime", value: "down", color: "#DC2626", icon: "activity", cacheSeconds: 60 };
    }

    if (metricId === "latency") {
      if (!probe.ok) {
        return { label: "latency", value: "timeout", color: "#DC2626", icon: "gauge", cacheSeconds: 60 };
      }
      const color = probe.elapsedMs < 300 ? "#149B6B" : probe.elapsedMs < 1000 ? "#D97706" : "#DC2626";
      return { label: "latency", value: formatDuration(probe.elapsedMs), color, icon: "gauge", cacheSeconds: 60 };
    }

    // HTTP status
    if (!probe.ok) {
      return { label: "status", value: "unreachable", color: "#DC2626", icon: "signal", cacheSeconds: 60 };
    }
    const color = probe.status < 400 ? "#149B6B" : probe.status < 500 ? "#D97706" : "#DC2626";
    return { label: "status", value: String(probe.status), color, icon: "signal", cacheSeconds: 60 };
  },
};

export const monitoringProviders: Provider[] = [uptimeProvider];
