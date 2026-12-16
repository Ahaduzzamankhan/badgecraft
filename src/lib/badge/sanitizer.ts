/**
 * Input validation and SVG safety helpers.
 * The renderer never embeds user-provided markup; it only embeds sanitized
 * text and colors. These helpers are the single gate for that.
 */

const HEX_COLOR = /^#(?:[0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;

/** Control characters, bidirectional overrides and invalid XML code points. */
const UNSAFE_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u202A-\u202E\u2066-\u2069\uFFFE\uFFFF]/g;
const LONE_SURROGATE = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g;

export const MAX_LABEL_LENGTH = 48;
export const MAX_VALUE_LENGTH = 80;

export function isHexColor(value: unknown): value is string {
  return typeof value === "string" && HEX_COLOR.test(value.trim());
}

/** Lowercase and expand #rgb / #rgba into #rrggbb / #rrggbbaa. */
export function normalizeHex(value: string): string {
  const hex = value.trim().toLowerCase();
  if (!HEX_COLOR.test(hex)) throw new Error("Invalid hex color");
  const body = hex.slice(1);
  if (body.length === 3 || body.length === 4) {
    return `#${body
      .split("")
      .map((c) => c + c)
      .join("")}`;
  }
  return `#${body}`;
}

/** Return a normalized hex color, or the fallback when input is missing/invalid. */
export function parseColor(value: unknown, fallback: string): string {
  if (isHexColor(value)) return normalizeHex(value);
  return fallback;
}

/** Return null when input is not a valid hex color. */
export function optionalColor(value: unknown): string | null {
  return isHexColor(value) ? normalizeHex(value) : null;
}

/** Clamp a numeric input. Non-finite values return the fallback. */
export function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  const n = typeof value === "number" ? value : typeof value === "string" && value.trim() !== "" ? Number(value) : NaN;
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

export function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

/** Format a number for SVG attributes without trailing zeros. */
export function svgNumber(value: number): string {
  const rounded = round2(value);
  return Object.is(rounded, -0) ? "0" : String(rounded);
}

/**
 * Escape text for use in XML text nodes and double-quoted attributes.
 * Single quotes stay intact so font stacks remain readable.
 */
export function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** Remove unsafe and invisible characters, collapse whitespace and limit length. */
export function sanitizeText(value: unknown, maxLength: number = MAX_VALUE_LENGTH): string {
  if (value === null || value === undefined) return "";
  const raw = typeof value === "string" ? value : String(value);
  const cleaned = raw
    .replace(LONE_SURROGATE, "")
    .replace(UNSAFE_CHARS, "")
    .replace(/\s+/g, " ")
    .trim();
  const chars = Array.from(cleaned);
  if (chars.length <= maxLength) return cleaned;
  return chars.slice(0, maxLength).join("").trim();
}

/** Normalize an identifier (icon names, slugs) to a safe lowercase token. */
export function sanitizeToken(value: unknown, maxLength: number = 40): string {
  if (typeof value !== "string") return "";
  return value
    .toLowerCase()
    .replace(/[^a-z0-9._/@-]/g, "")
    .slice(0, maxLength);
}

const FORBIDDEN_SVG_PATTERNS: RegExp[] = [
  /<script/i,
  /<foreignObject/i,
  /<iframe/i,
  /<embed/i,
  /<object/i,
  /<!ENTITY/i,
  // Event handler attributes always carry a quoted value. Matching the quote
  // avoids false positives on escaped text such as &quot; onload=&quot;...
  /\son[a-z]+\s*=\s*["']/i,
  /javascript:/i,
  /data:text\/html/i,
  /xlink:href\s*=\s*["']\s*(?!#)/i,
  /href\s*=\s*["']\s*(?!#)/i,
  /<\?xml-stylesheet/i,
];

/**
 * Static safety check used by tests and the API layer.
 * Generated badges must never contain script, event handlers or external refs.
 */
export function isSafeSvg(svg: string): boolean {
  if (typeof svg !== "string" || !svg.trimStart().startsWith("<svg")) return false;
  return !FORBIDDEN_SVG_PATTERNS.some((pattern) => pattern.test(svg));
}

export function assertSafeSvg(svg: string): void {
  if (!isSafeSvg(svg)) throw new Error("Unsafe SVG output rejected");
}
