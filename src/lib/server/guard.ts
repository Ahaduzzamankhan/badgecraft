/**
 * SSRF protection for user-supplied URLs (custom JSON APIs, website monitors).
 * - Only http/https, standard ports, no credentials.
 * - Hostnames must resolve exclusively to public IP addresses.
 * - Redirects are followed manually (max 3) and re-validated at each hop.
 * - BADGE_ALLOWED_HOSTS can exempt specific hosts (useful for local testing).
 */
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

export class SsrfError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SsrfError";
  }
}

const BLOCKED_HOSTNAMES = new Set([
  "localhost",
  "localhost.localdomain",
  "metadata.google.internal",
  "metadata",
  "instance-data",
  "169.254.169.254",
]);

const ALLOWED_PORTS = new Set([80, 443, 8080, 8443]);

function isPrivateIPv4(address: string): boolean {
  const parts = address.split(".").map(Number);
  if (parts.length !== 4 || parts.some((p) => !Number.isInteger(p) || p < 0 || p > 255)) return true;
  const a = parts[0] ?? 0;
  const b = parts[1] ?? 0;
  const c = parts[2] ?? 0;
  if (a === 10 || a === 127 || a === 0) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true; // carrier-grade NAT
  if (a === 198 && (b === 18 || b === 19)) return true; // benchmarking
  if (a >= 224) return true; // multicast and reserved
  if (a === 192 && b === 0 && (c === 0 || c === 2)) return true;
  if (a === 198 && b === 51 && c === 100) return true;
  if (a === 203 && b === 0 && c === 113) return true;
  return false;
}

function isPrivateIPv6(address: string): boolean {
  const addr = (address.toLowerCase().split("%")[0] ?? address.toLowerCase()).trim();
  if (addr === "::" || addr === "::1") return true;
  const mappedDotted = addr.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  if (mappedDotted?.[1]) return isPrivateIPv4(mappedDotted[1]);
  const mappedHex = addr.match(/^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/);
  if (mappedHex?.[1] && mappedHex[2]) {
    const hi = parseInt(mappedHex[1], 16);
    const lo = parseInt(mappedHex[2], 16);
    return isPrivateIPv4(`${hi >> 8}.${hi & 255}.${lo >> 8}.${lo & 255}`);
  }
  if (addr.startsWith("fc") || addr.startsWith("fd")) return true; // unique local fc00::/7
  if (/^fe[89ab]/.test(addr)) return true; // link-local fe80::/10
  if (addr.startsWith("ff")) return true; // multicast
  if (addr.startsWith("64:ff9b:")) return true; // NAT64
  if (addr.startsWith("2001:db8:")) return true; // documentation
  if (addr.startsWith("100::")) return true; // discard
  return false;
}

export function isPrivateAddress(address: string): boolean {
  const version = isIP(address);
  if (version === 4) return isPrivateIPv4(address);
  if (version === 6) return isPrivateIPv6(address);
  return true;
}

function allowedHosts(): Set<string> {
  return new Set(
    (process.env.BADGE_ALLOWED_HOSTS ?? "")
      .split(",")
      .map((h) => h.trim().toLowerCase())
      .filter(Boolean),
  );
}

/** Validate a user-supplied URL and resolve its host to public addresses only. */
export async function assertPublicUrl(input: string): Promise<URL> {
  if (typeof input !== "string") throw new SsrfError("URL is required");
  let raw = input.trim();
  if (!raw) throw new SsrfError("URL is required");
  if (raw.length > 2048) throw new SsrfError("URL is too long");
  if (!/^[a-z][a-z0-9+.-]*:/i.test(raw)) raw = `https://${raw}`;

  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new SsrfError("Invalid URL");
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new SsrfError("Only http and https URLs are allowed");
  }
  if (url.username || url.password) throw new SsrfError("URLs with credentials are not allowed");

  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (!host) throw new SsrfError("Invalid host");

  if (allowedHosts().has(host)) return url;

  const port = url.port ? Number(url.port) : url.protocol === "https:" ? 443 : 80;
  if (!ALLOWED_PORTS.has(port)) throw new SsrfError("URL port is not allowed");

  if (
    BLOCKED_HOSTNAMES.has(host) ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    host.endsWith(".home.arpa")
  ) {
    throw new SsrfError("Private hostnames are not allowed");
  }

  if (isIP(host)) {
    if (isPrivateAddress(host)) throw new SsrfError("Private addresses are not allowed");
    return url;
  }

  let addresses: Array<{ address: string }>;
  try {
    addresses = await lookup(host, { all: true, verbatim: true });
  } catch {
    throw new SsrfError("Host could not be resolved");
  }
  if (addresses.length === 0) throw new SsrfError("Host could not be resolved");
  for (const entry of addresses) {
    if (isPrivateAddress(entry.address)) throw new SsrfError("Private addresses are not allowed");
  }
  return url;
}

export interface SafeFetchOptions {
  method?: string;
  headers?: Record<string, string>;
  timeoutMs?: number;
  maxBytes?: number;
  maxRedirects?: number;
}

export interface SafeFetchResult {
  status: number;
  text: string;
  contentType: string;
  finalUrl: string;
  elapsedMs: number;
}

export const USER_AGENT = "Badgecraft/1.0 (+https://github.com/badgecraft/badgecraft)";

/** Fetch a user-supplied URL with SSRF checks on every hop and a size limit. */
export async function safeFetchText(input: string, options: SafeFetchOptions = {}): Promise<SafeFetchResult> {
  const timeoutMs = Math.min(Math.max(options.timeoutMs ?? 6000, 500), 10000);
  const maxBytes = Math.min(options.maxBytes ?? 512 * 1024, 2 * 1024 * 1024);
  const maxRedirects = Math.min(options.maxRedirects ?? 3, 5);
  const started = Date.now();

  let current = await assertPublicUrl(input);

  for (let hop = 0; hop <= maxRedirects; hop++) {
    let response: Response;
    try {
      response = await fetch(current.toString(), {
        method: options.method ?? "GET",
        headers: {
          "User-Agent": USER_AGENT,
          Accept: "application/json, text/plain, */*",
          ...options.headers,
        },
        redirect: "manual",
        cache: "no-store",
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (error) {
      if (error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError")) {
        throw new SsrfError("Request timed out");
      }
      throw new SsrfError("Request failed");
    }

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      if (!location) {
        return {
          status: response.status,
          text: "",
          contentType: response.headers.get("content-type") ?? "",
          finalUrl: current.toString(),
          elapsedMs: Date.now() - started,
        };
      }
      if (hop === maxRedirects) throw new SsrfError("Too many redirects");
      let nextUrl: string;
      try {
        nextUrl = new URL(location, current).toString();
      } catch {
        throw new SsrfError("Invalid redirect");
      }
      current = await assertPublicUrl(nextUrl);
      continue;
    }

    const declared = Number(response.headers.get("content-length") ?? "");
    if (Number.isFinite(declared) && declared > maxBytes) throw new SsrfError("Response is too large");

    const buffer = await response.arrayBuffer();
    if (buffer.byteLength > maxBytes) throw new SsrfError("Response is too large");

    return {
      status: response.status,
      text: new TextDecoder("utf-8").decode(buffer),
      contentType: response.headers.get("content-type") ?? "",
      finalUrl: current.toString(),
      elapsedMs: Date.now() - started,
    };
  }

  throw new SsrfError("Too many redirects");
}
