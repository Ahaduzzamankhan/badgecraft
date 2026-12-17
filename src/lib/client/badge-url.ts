/** Badge URL and snippet builders. Pure functions, safe on client and server. */
import type { BadgeConfig } from "@/lib/badge/types";
import { themeStyleConfig } from "@/lib/badge/themes";
import type { MetricMeta } from "@/lib/providers/types";

const QUERY_ORDER: Array<keyof BadgeConfig> = [
  "theme",
  "label",
  "value",
  "labelColor",
  "valueColor",
  "labelTextColor",
  "valueTextColor",
  "gradientFrom",
  "gradientTo",
  "gradientAngle",
  "gradientTarget",
  "borderColor",
  "borderOpacity",
  "borderRadius",
  "height",
  "labelFont",
  "valueFont",
  "labelFontSize",
  "valueFontSize",
  "labelWeight",
  "valueWeight",
  "labelLetterSpacing",
  "valueLetterSpacing",
  "uppercase",
  "icon",
  "iconPosition",
  "iconSize",
  "iconColor",
  "sheen",
  "padding",
  "gap",
  "animation",
  "animationSpeed",
];

/** Defaults used when neither the config nor the theme defines a key. */
const FALLBACK_DEFAULTS: Record<string, string | number | boolean> = {
  theme: "premium-dark",
  iconPosition: "left",
  animation: "none",
};

export interface QueryOptions {
  /** Include label and value (design badges) or skip them (provider style). */
  includeText?: boolean;
}

function valuesEqual(a: unknown, b: unknown): boolean {
  if (a === undefined || a === null || b === undefined || b === null) return false;
  if (typeof a === "number" && typeof b === "number") return Math.abs(a - b) < 0.001;
  return String(a) === String(b);
}

/**
 * Serialize a BadgeConfig into API query parameters.
 * Values that already match the selected theme are omitted, so URLs stay short:
 * ?theme=glass&label=downloads&value=60&icon=circle-check&animation=shine
 */
export function configToQuery(config: BadgeConfig, options: QueryOptions = {}): URLSearchParams {
  const includeText = options.includeText ?? true;
  const theme = config.theme ?? "premium-dark";
  const defaults = themeStyleConfig(theme) as Record<string, unknown>;
  const params = new URLSearchParams();

  for (const key of QUERY_ORDER) {
    if (!includeText && (key === "label" || key === "value")) continue;
    const value = config[key];
    if (value === undefined) continue;
    if (value === null) {
      // icon: null means "no icon"; the API token for that is "none".
      if (key === "icon") params.set("icon", "none");
      continue;
    }
    if (key === "animationSpeed" && (config.animation ?? "none") === "none") continue;

    const themeDefault = defaults[key] ?? FALLBACK_DEFAULTS[key];
    if (valuesEqual(value, themeDefault)) continue;

    if (typeof value === "string") {
      // Empty gradient stops are meaningful (they disable a theme gradient).
      if (value === "" && key !== "gradientFrom" && key !== "gradientTo") continue;
      params.set(key, value);
    } else if (typeof value === "boolean") {
      params.set(key, value ? "true" : "false");
    } else if (typeof value === "number" && Number.isFinite(value)) {
      params.set(key, String(Math.round(value * 100) / 100));
    }
  }
  return params;
}

export function buildCustomBadgeUrl(base: string, config: BadgeConfig): { path: string; url: string } {
  const query = configToQuery(config).toString();
  const path = `/api/v1/badge/custom.svg${query ? `?${query}` : ""}`;
  return { path, url: `${base}${path}` };
}

export interface ProviderUrlInput {
  provider: string;
  metric: string;
  params: Record<string, string>;
  /** Style overrides (label is used as an optional label override). */
  style?: BadgeConfig;
  metricMeta?: MetricMeta;
}

/**
 * Build a provider badge URL.
 * Path-style URLs are used when every metric parameter is present
 * (e.g. /badge/github/stars/vercel/next.js.svg); otherwise query parameters
 * are used (e.g. /badge/json/json.svg?url=...).
 */
export function buildProviderBadgeUrl(base: string, input: ProviderUrlInput): { path: string; url: string } {
  const paramNames = input.metricMeta?.params.map((param) => param.name) ?? Object.keys(input.params);
  const values = paramNames.map((name) => (input.params[name] ?? "").trim());
  // Path style needs metric metadata. Query-only providers (json, status, counter)
  // and callers without metadata use query parameters.
  const pathStyle = Boolean(input.metricMeta) && paramNames.length > 0 && values.every((value) => value.length > 0);

  const query = new URLSearchParams();
  let path = `/api/v1/badge/${encodeURIComponent(input.provider)}/${encodeURIComponent(input.metric)}`;

  if (pathStyle) {
    for (const value of values) path += `/${encodeURIComponent(value)}`;
    // Any extra params (not part of the metric path) still go to the query.
    for (const [key, value] of Object.entries(input.params)) {
      if (!paramNames.includes(key) && value) query.set(key, value);
    }
  } else {
    for (const [key, value] of Object.entries(input.params)) {
      if (value !== undefined && value !== "") query.set(key, value);
    }
  }
  path += ".svg";

  if (input.style) {
    const styleParams = configToQuery(input.style, { includeText: false });
    for (const [key, value] of styleParams.entries()) query.set(key, value);
    const label = input.style.label?.trim();
    if (label) query.set("label", label);
  }

  const qs = query.toString();
  if (qs) path += `?${qs}`;
  return { path, url: `${base}${path}` };
}

/** One badge inside a badge row. Exactly one shape should be used per item. */
export interface BadgeRowItemInput {
  /** Custom (design) badge text. */
  label?: string;
  value?: string;
  icon?: string | null;
  /** Provider badge: provider + metric + named params (e.g. owner/repo). */
  provider?: string;
  metric?: string;
  params?: Record<string, string>;
  /** Saved live badge id (rendered from its stored definition). */
  liveId?: string;
  /** Per-item style overrides (colors, icon, theme, ...). */
  valueColor?: string;
  labelColor?: string;
  style?: BadgeConfig;
}

export interface BadgeRowUrlOptions {
  /** Shared style defaults for every item (theme, height, colors, ...). */
  style?: Partial<BadgeConfig>;
  /** Horizontal space between badges in px (0 = single row packing ignores it). */
  gap?: number;
  /** Vertical space between wrapped rows in px. */
  rowGap?: number;
  /** Badges per visual row. Omit/0 for one single row. */
  cols?: number;
}

/**
 * Build a badge-row URL: many badges, one request.
 *
 * Items are encoded with indexed parameters so every field stays
 * unambiguous (`0.label`, `0.value`, `2.provider`, `2.owner`, ...).
 * The server renders all items into a single SVG cached as one CDN entry,
 * so embedding the row in a README replaces N image requests with 1.
 */
export function buildBadgeRowUrl(
  base: string,
  items: BadgeRowItemInput[],
  options: BadgeRowUrlOptions = {},
): { path: string; url: string } {
  const query = new URLSearchParams();

  if (options.style) {
    const shared = configToQuery(options.style as BadgeConfig, { includeText: false });
    for (const [key, value] of shared.entries()) query.set(key, value);
  }
  if (options.gap !== undefined && Number.isFinite(options.gap)) query.set("badgeGap", String(options.gap));
  if (options.rowGap !== undefined && Number.isFinite(options.rowGap)) query.set("rowGap", String(options.rowGap));
  if (options.cols !== undefined && options.cols > 0) query.set("cols", String(Math.floor(options.cols)));

  items.forEach((item, index) => {
    const prefix = `${index}.`;
    if (item.liveId) {
      query.set(`${prefix}live`, item.liveId);
    } else if (item.provider) {
      query.set(`${prefix}provider`, item.provider);
      if (item.metric) query.set(`${prefix}metric`, item.metric);
      for (const [key, value] of Object.entries(item.params ?? {})) {
        if (value !== undefined && value !== "") query.set(`${prefix}${key}`, value);
      }
      if (item.label) query.set(`${prefix}label`, item.label);
    } else {
      if (item.label !== undefined) query.set(`${prefix}label`, item.label);
      if (item.value !== undefined) query.set(`${prefix}value`, item.value);
      if (item.icon !== undefined) query.set(`${prefix}icon`, item.icon ?? "none");
    }
    if (item.labelColor) query.set(`${prefix}labelColor`, item.labelColor);
    if (item.valueColor) query.set(`${prefix}valueColor`, item.valueColor);
    if (item.style) {
      const own = configToQuery(item.style, { includeText: false });
      for (const [key, value] of own.entries()) query.set(`${prefix}${key}`, value);
      if (!(item.provider || item.liveId) && item.style.label !== undefined && !query.has(`${prefix}label`)) {
        query.set(`${prefix}label`, item.style.label);
      }
      if (!(item.provider || item.liveId) && item.style.value !== undefined && !query.has(`${prefix}value`)) {
        query.set(`${prefix}value`, item.style.value);
      }
    }
  });

  const qs = query.toString();
  const path = `/api/v1/badge-row.svg${qs ? `?${qs}` : ""}`;
  return { path, url: `${base}${path}` };
}

export function badgeAltText(label: string, value: string, fallback = "badge"): string {
  const cleanLabel = label.trim();
  const cleanValue = value.trim();
  if (cleanLabel && cleanValue) return `${cleanLabel}: ${cleanValue}`;
  return cleanLabel || cleanValue || fallback;
}

export function markdownSnippet(alt: string, url: string): string {
  const safeAlt = alt.replace(/[\\[\]]/g, "\\$&");
  return `![${safeAlt}](${url})`;
}

export function htmlEscape(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function htmlSnippet(alt: string, url: string): string {
  return `<img src="${htmlEscape(url)}" alt="${htmlEscape(alt)}" height="28" />`;
}

export function slugify(value: string): string {
  const slug = value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
  return slug || "badge";
}
