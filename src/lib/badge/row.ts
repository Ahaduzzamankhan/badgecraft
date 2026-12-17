/**
 * Badge rows: render up to 20 badges into ONE SVG document.
 *
 * A README with eight `![](badge.svg)` images costs eight image requests
 * (and eight CDN cache entries on the badge origin and on GitHub's image
 * proxy). A badge row is a single SVG whose parts are the exact same
 * production badge markup translated into place, so the whole strip is
 * fetched, cached and revalidated as exactly one request. The upstream
 * data providers behave exactly as they do for single badges; only the
 * delivery changes.
 */
import type { BadgeConfig } from "./types";
import { escapeXml, svgNumber } from "./sanitizer";
import { computeLayout } from "./layout";
import { renderBadge, resolveConfig } from "./renderer";

export const MAX_BADGES_PER_ROW = 20;

export interface BadgeRowOptions {
  /** Horizontal space between neighbouring badges, in px. Default 6. */
  gap?: number;
  /** Vertical space between wrapped rows, in px. Default 6. */
  rowGap?: number;
  /**
   * Badges per visual row. 0/undefined = one single row. Use with wrapped
   * layouts so a strip stays readable on narrow screens.
   */
  cols?: number;
}

export interface BadgePart {
  config: BadgeConfig;
  width: number;
  height: number;
  /** Inner SVG markup (without the outer <svg> element or its <title>). */
  inner: string;
  aria: string;
}

/** Intrinsic size of a badge without rendering it. */
export function measureBadge(config: BadgeConfig): { width: number; height: number } {
  const resolved = resolveConfig(config);
  const layout = computeLayout({ label: resolved.label, value: resolved.value, style: resolved });
  return { width: layout.width, height: layout.height };
}

function ariaFor(config: BadgeConfig): string {
  const label = config.label?.trim() ?? "";
  const value = config.value?.trim() ?? "";
  if (label && value) return `${label}: ${value}`;
  return label || value || "badge";
}

/** Extract the inner markup of a standalone badge SVG for embedding in a row. */
export function badgeInnerMarkup(svg: string): string {
  return svg
    .replace(/^<svg\b[^>]*>/, "")
    .replace(/<\/svg>\s*$/, "")
    .replace(/<title>.*?<\/title>/, "");
}

/** Render one badge as a row part with uniquely-salted element ids. */
export function renderBadgePart(config: BadgeConfig, index: number): BadgePart {
  const { width, height } = measureBadge(config);
  const inner = badgeInnerMarkup(renderBadge(config, { idSalt: index }));
  return { config, width, height, inner, aria: ariaFor(resolveConfig(config)) };
}

function clampGap(value: number | undefined, fallback: number): number {
  if (value === undefined || !Number.isFinite(value)) return fallback;
  return Math.min(32, Math.max(0, Math.round(value * 100) / 100));
}

/**
 * Render a row (optionally wrapped into several visual rows) as one SVG.
 * Throws when the list is empty or exceeds MAX_BADGES_PER_ROW.
 */
export function renderBadgeRow(configs: BadgeConfig[], options: BadgeRowOptions = {}): string {
  if (!Array.isArray(configs) || configs.length === 0) {
    throw new Error("A badge row needs at least one badge");
  }
  if (configs.length > MAX_BADGES_PER_ROW) {
    throw new Error(`A badge row supports at most ${MAX_BADGES_PER_ROW} badges`);
  }

  const gap = clampGap(options.gap, 6);
  const rowGap = clampGap(options.rowGap, gap);
  const cols =
    options.cols !== undefined && Number.isFinite(options.cols) && options.cols > 0
      ? Math.min(configs.length, Math.max(1, Math.floor(options.cols)))
      : configs.length;

  const parts = configs.map((config, index) => renderBadgePart(config, index));

  const rows: BadgePart[][] = [];
  for (let start = 0; start < parts.length; start += cols) {
    rows.push(parts.slice(start, start + cols));
  }

  let totalWidth = 0;
  let totalHeight = 0;
  const placed: Array<{ part: BadgePart; x: number; y: number }> = [];
  rows.forEach((row, rowIndex) => {
    const rowHeight = Math.max(...row.map((part) => part.height));
    const rowWidth = row.reduce((sum, part) => sum + part.width, 0) + gap * (row.length - 1);
    totalWidth = Math.max(totalWidth, rowWidth);
    let x = 0;
    for (const part of row) {
      placed.push({ part, x, y: totalHeight + (rowHeight - part.height) / 2 });
      x += part.width + gap;
    }
    totalHeight += rowHeight;
    if (rowIndex < rows.length - 1) totalHeight += rowGap;
  });

  const aria = parts.map((part) => part.aria).join(", ").slice(0, 300);
  const groups = placed
    .map(
      ({ part, x, y }) =>
        `<g transform="translate(${svgNumber(x)} ${svgNumber(y)})">${part.inner}</g>`,
    )
    .join("");

  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${svgNumber(totalWidth)}" height="${svgNumber(totalHeight)}" ` +
    `viewBox="0 0 ${svgNumber(totalWidth)} ${svgNumber(totalHeight)}" role="img" aria-label="${escapeXml(aria)}">` +
    `<title>${escapeXml(aria)}</title>${groups}</svg>`
  );
}
