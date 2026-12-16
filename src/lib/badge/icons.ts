/**
 * Built-in inline SVG icon library.
 * Stroke icons come from Lucide, brand glyphs from Simple Icons.
 * Only icons in this library can be rendered, so user input can never inject SVG.
 */
import { BRAND_HEX, BRAND_ICONS, STROKE_ICONS } from "./icon-data";
import { escapeXml, sanitizeToken } from "./sanitizer";

export type IconKind = "stroke" | "fill";

export interface IconDefinition {
  id: string;
  kind: IconKind;
  body: string;
  /** Brand color when known (hex). */
  hex: string | null;
}

/** Short names used in configs and URLs. */
const ALIASES: Record<string, string> = {
  downloads: "download",
  stars: "star",
  release: "tag",
  releases: "tag",
  version: "tag",
  workflow: "workflow",
  actions: "workflow",
  time: "clock",
  latency: "gauge",
  uptime: "activity",
  speed: "gauge",
  status: "circle-dot",
  ssl: "lock",
  dns: "globe",
  http: "globe",
  web: "globe",
  check: "check",
  passed: "circle-check",
  failed: "circle-x",
  error: "triangle-alert",
  alert: "triangle-alert",
  warn: "triangle-alert",
  package: "package",
  docker: "docker",
  license: "scale",
  security: "shield-check",
};

const STROKE_NAMES = new Set(Object.keys(STROKE_ICONS));
const BRAND_NAMES = new Set(Object.keys(BRAND_ICONS));

/** Resolve an icon id (or alias) to a library id, or null. */
export function resolveIconId(id: unknown): string | null {
  if (typeof id !== "string") return null;
  const token = sanitizeToken(id, 32);
  if (!token) return null;
  const aliased = ALIASES[token] ?? token;
  if (STROKE_NAMES.has(aliased) || BRAND_NAMES.has(aliased)) return aliased;
  return null;
}

export function hasIcon(id: unknown): boolean {
  return resolveIconId(id) !== null;
}

export function getIcon(id: unknown): IconDefinition | null {
  const resolved = resolveIconId(id);
  if (!resolved) return null;
  if (STROKE_NAMES.has(resolved)) {
    return { id: resolved, kind: "stroke", body: STROKE_ICONS[resolved] ?? "", hex: null };
  }
  if (BRAND_NAMES.has(resolved)) {
    return {
      id: resolved,
      kind: "fill",
      body: BRAND_ICONS[resolved] ?? "",
      hex: BRAND_HEX[resolved] ?? null,
    };
  }
  return null;
}

export interface IconRenderOptions {
  x: number;
  y: number;
  size: number;
  color: string;
  className?: string;
}

/** Effective stroke width in px for stroke icons, matching the reference look. */
const STROKE_WIDTH_PX = 1.7;

/** Render an icon inside a 24x24 coordinate space scaled to `size`. */
export function renderIcon(id: unknown, options: IconRenderOptions): string {
  const icon = getIcon(id);
  if (!icon) return "";
  const { x, y, size, color, className } = options;
  const scale = size / 24;
  const roundedScale = Math.round(scale * 10000) / 10000;
  const innerClass = className ? ` class="${className}"` : "";
  const transform = `translate(${Math.round(x * 100) / 100} ${Math.round(y * 100) / 100}) scale(${roundedScale})`;

  if (icon.kind === "fill") {
    return `<g transform="${transform}" fill="${escapeXml(color)}"><g${innerClass}>${icon.body}</g></g>`;
  }

  const strokeWidth = Math.round((STROKE_WIDTH_PX / scale) * 1000) / 1000;
  return (
    `<g transform="${transform}" fill="none" stroke="${escapeXml(color)}" stroke-width="${strokeWidth}" stroke-linecap="round" stroke-linejoin="round">` +
    `<g${innerClass}>${icon.body}</g></g>`
  );
}

export interface IconListEntry {
  id: string;
  kind: IconKind;
  hex: string | null;
}

/** All library icons, stroke icons first, then brand glyphs. */
export function listIcons(): IconListEntry[] {
  const entries: IconListEntry[] = [];
  for (const id of [...STROKE_NAMES].sort()) entries.push({ id, kind: "stroke", hex: null });
  for (const id of [...BRAND_NAMES].sort()) entries.push({ id, kind: "fill", hex: BRAND_HEX[id] ?? null });
  return entries;
}

/** Brand icon ids, useful for the technology catalog and icon picker. */
export function listBrandIcons(): IconListEntry[] {
  return [...BRAND_NAMES].sort().map((id) => ({ id, kind: "fill", hex: BRAND_HEX[id] ?? null }));
}

export function brandHex(id: string): string | null {
  const resolved = resolveIconId(id);
  return resolved ? BRAND_HEX[resolved] ?? null : null;
}
