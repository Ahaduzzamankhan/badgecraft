/**
 * Font configuration and deterministic text measurement.
 * The engine cannot use a canvas or the DOM on the server, so widths come from
 * advance-width tables. This keeps layout identical on server, browser and CDN.
 */
import type { FontKey } from "./types";

export const FONT_STACKS: Record<FontKey, string> = {
  inter:
    "Inter, 'Segoe UI', system-ui, -apple-system, BlinkMacSystemFont, Roboto, Helvetica, Arial, sans-serif",
  segoe:
    "'Segoe UI', Inter, system-ui, -apple-system, BlinkMacSystemFont, Roboto, Helvetica, Arial, sans-serif",
  system: "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
  "space-mono":
    "'Space Mono', ui-monospace, 'SF Mono', SFMono-Regular, Menlo, Consolas, 'Liberation Mono', monospace",
  mono: "ui-monospace, 'SF Mono', SFMono-Regular, Menlo, Consolas, 'Liberation Mono', monospace",
  serif: "Georgia, 'Times New Roman', serif",
};

export const FONT_LABELS: Record<FontKey, string> = {
  inter: "Inter / Segoe UI",
  segoe: "Segoe UI",
  system: "System UI",
  "space-mono": "Space Mono",
  mono: "System Mono",
  serif: "Serif",
};

/** Advance widths in em for Inter-style proportional faces (weight 600). */
const PROPORTIONAL_ADVANCE: Record<string, number> = {
  " ": 0.26,
  "!": 0.28,
  '"': 0.42,
  "#": 0.64,
  $: 0.6,
  "%": 0.88,
  "&": 0.72,
  "'": 0.24,
  "(": 0.34,
  ")": 0.34,
  "*": 0.48,
  "+": 0.62,
  ",": 0.26,
  "-": 0.38,
  ".": 0.26,
  "/": 0.46,
  "0": 0.61,
  "1": 0.61,
  "2": 0.61,
  "3": 0.61,
  "4": 0.61,
  "5": 0.61,
  "6": 0.61,
  "7": 0.61,
  "8": 0.61,
  "9": 0.61,
  ":": 0.26,
  ";": 0.26,
  "<": 0.62,
  "=": 0.62,
  ">": 0.62,
  "?": 0.5,
  "@": 0.92,
  A: 0.68,
  B: 0.64,
  C: 0.7,
  D: 0.73,
  E: 0.6,
  F: 0.58,
  G: 0.74,
  H: 0.75,
  I: 0.3,
  J: 0.5,
  K: 0.67,
  L: 0.54,
  M: 0.91,
  N: 0.76,
  O: 0.78,
  P: 0.62,
  Q: 0.78,
  R: 0.67,
  S: 0.63,
  T: 0.61,
  U: 0.73,
  V: 0.66,
  W: 0.94,
  X: 0.66,
  Y: 0.65,
  Z: 0.62,
  "[": 0.34,
  "\\": 0.46,
  "]": 0.34,
  "^": 0.62,
  _: 0.5,
  "`": 0.36,
  a: 0.56,
  b: 0.6,
  c: 0.53,
  d: 0.6,
  e: 0.57,
  f: 0.36,
  g: 0.6,
  h: 0.59,
  i: 0.26,
  j: 0.26,
  k: 0.55,
  l: 0.26,
  m: 0.88,
  n: 0.59,
  o: 0.59,
  p: 0.6,
  q: 0.6,
  r: 0.39,
  s: 0.5,
  t: 0.38,
  u: 0.59,
  v: 0.53,
  w: 0.78,
  x: 0.53,
  y: 0.53,
  z: 0.5,
  "{": 0.38,
  "|": 0.28,
  "}": 0.38,
  "~": 0.62,
};

/** Monospace advance width in em (Space Mono is 0.6em). */
const MONO_ADVANCE = 0.6;

export function isMonospaceFont(font: FontKey): boolean {
  return font === "space-mono" || font === "mono";
}

export function weightFactor(weight: number, mono: boolean): number {
  if (mono) return 1;
  if (weight >= 800) return 1.055;
  if (weight >= 700) return 1.03;
  if (weight >= 600) return 1;
  if (weight >= 500) return 0.985;
  return 0.97;
}

export interface MeasureOptions {
  font: FontKey;
  fontSize: number;
  fontWeight?: number;
  letterSpacing?: number;
}

/** Deterministic advance width of a single code point, in em. */
export function charAdvance(char: string, font: FontKey): number {
  const code = char.codePointAt(0) ?? 0;
  if (code >= 0x2e80) return 1; // CJK, emoji and other wide glyphs
  if (isMonospaceFont(font)) return MONO_ADVANCE;
  const known = PROPORTIONAL_ADVANCE[char];
  if (known !== undefined) return known;
  if (code > 0x7e) return 0.62; // accented Latin and similar
  return 0.6;
}

/** Measure text width in px. Letter spacing applies after every character. */
export function measureText(text: string, options: MeasureOptions): number {
  if (!text) return 0;
  const chars = Array.from(text);
  const mono = isMonospaceFont(options.font);
  const weight = options.fontWeight ?? 600;
  let em = 0;
  for (const char of chars) em += charAdvance(char, options.font);
  const base = em * options.fontSize * weightFactor(weight, mono);
  const spacing = (options.letterSpacing ?? 0) * chars.length;
  return Math.round((base + spacing) * 100) / 100;
}

export function fontStack(font: FontKey): string {
  return FONT_STACKS[font] ?? FONT_STACKS.inter;
}

/** Base sizes for a 28px high badge. */
export const BASE_METRICS = {
  height: 28,
  labelFontSize: 10.5,
  valueFontSize: 11.5,
  labelWeight: 600,
  valueWeight: 700,
  labelLetterSpacing: 1.1,
  valueLetterSpacing: 0,
  iconSize: 14,
  padding: 10,
  gap: 6,
  minValueWidth: 48,
} as const;
