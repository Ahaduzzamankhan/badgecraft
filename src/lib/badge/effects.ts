/** SVG effect layers: rounded clip, sheen overlay and inset border. */
import { svgNumber } from "./sanitizer";

/** Rounded clip path. Returns "" when no clipping is needed (radius 0). */
export function clipPathDef(id: string, width: number, height: number, radius: number): string {
  if (radius <= 0) return "";
  return `<clipPath id="${id}"><rect width="${svgNumber(width)}" height="${svgNumber(height)}" rx="${svgNumber(radius)}"/></clipPath>`;
}

/** Sheen overlay rect that references a gradient. Empty when intensity is 0. */
export function sheenLayer(gradientId: string | null, width: number, height: number): string {
  if (!gradientId) return "";
  return `<rect width="${svgNumber(width)}" height="${svgNumber(height)}" fill="url(#${gradientId})"/>`;
}

export interface BorderOptions {
  width: number;
  height: number;
  radius: number;
  color: string;
  opacity: number;
}

/**
 * Hairline inset border drawn outside the clip group, like the reference:
 * half-pixel inset keeps the 1px stroke crisp on every edge.
 */
export function borderLayer(options: BorderOptions): string {
  const { width, height, radius, color, opacity } = options;
  if (opacity <= 0) return "";
  const rx = radius > 0 ? Math.max(0, radius - 0.5) : 0;
  const rxAttr = rx > 0 ? ` rx="${svgNumber(rx)}"` : "";
  return (
    `<rect x="0.5" y="0.5" width="${svgNumber(width - 1)}" height="${svgNumber(height - 1)}"${rxAttr} ` +
    `fill="none" stroke="${color}" stroke-opacity="${svgNumber(opacity)}"/>`
  );
}

/** Soft divider between the label and value sections (unused by default). */
export function dividerLayer(x: number, height: number, opacity: number): string {
  if (opacity <= 0) return "";
  return `<rect x="${svgNumber(x - 0.5)}" y="0" width="1" height="${svgNumber(height)}" fill="#000000" fill-opacity="${svgNumber(opacity)}"/>`;
}

/** CSS drop-shadow filter for badges rendered standalone on light pages. */
export function shadowFilterDef(id: string, opacity: number, blur: number): string {
  if (opacity <= 0) return "";
  return (
    `<filter id="${id}" x="-10%" y="-20%" width="120%" height="150%">` +
    `<feDropShadow dx="0" dy="1" stdDeviation="${svgNumber(blur)}" flood-color="#000000" flood-opacity="${svgNumber(opacity)}"/>` +
    `</filter>`
  );
}
