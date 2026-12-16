/** Gradient generation for value/label fills and the sheen overlay. */
import { svgNumber, round2 } from "./sanitizer";

export interface GradientVector {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

/**
 * Convert an angle in degrees into gradient coordinates.
 * 0deg = left to right, 90deg = top to bottom.
 */
export function gradientVector(angle: number): GradientVector {
  const rad = ((Number.isFinite(angle) ? angle : 0) * Math.PI) / 180;
  const dx = Math.cos(rad);
  const dy = Math.sin(rad);
  return {
    x1: round2(0.5 - dx / 2),
    y1: round2(0.5 - dy / 2),
    x2: round2(0.5 + dx / 2),
    y2: round2(0.5 + dy / 2),
  };
}

export interface GradientAnimation {
  speed: number;
}

/**
 * Linear gradient definition with optional SMIL stop-color animation.
 * Without SMIL support the first stop-color pair stays as the static fallback.
 */
export function linearGradientDef(
  id: string,
  from: string,
  to: string,
  angle: number,
  animation?: GradientAnimation | null,
): string {
  const v = gradientVector(angle);
  const anim = animation
    ? `dur="${svgNumber(animation.speed)}s" repeatCount="indefinite"`
    : "";
  const stops = animation
    ? `<stop offset="0" stop-color="${from}"><animate attributeName="stop-color" values="${from};${to};${from}" ${anim}/></stop>` +
      `<stop offset="1" stop-color="${to}"><animate attributeName="stop-color" values="${to};${from};${to}" ${anim}/></stop>`
    : `<stop offset="0" stop-color="${from}"/><stop offset="1" stop-color="${to}"/>`;
  return (
    `<linearGradient id="${id}" x1="${v.x1}" y1="${v.y1}" x2="${v.x2}" y2="${v.y2}">${stops}</linearGradient>`
  );
}

/**
 * Sheen overlay gradient from the reference design:
 * white highlight at the top, clear middle, soft dark shade at the bottom.
 * `intensity` scales the opacities (1 = 0.07 white / 0.10 black).
 */
export function sheenGradientDef(id: string, intensity: number): string {
  const top = round2(0.07 * intensity);
  const bottom = round2(0.1 * intensity);
  return (
    `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1">` +
    `<stop offset="0" stop-color="#FFFFFF" stop-opacity="${svgNumber(top)}"/>` +
    `<stop offset="0.5" stop-color="#FFFFFF" stop-opacity="0"/>` +
    `<stop offset="1" stop-color="#000000" stop-opacity="${svgNumber(bottom)}"/>` +
    `</linearGradient>`
  );
}

/** Horizontal highlight gradient used by shine and loading animations. */
export function sweepGradientDef(id: string, opacity: number): string {
  return (
    `<linearGradient id="${id}" x1="0" y1="0" x2="1" y2="0">` +
    `<stop offset="0" stop-color="#FFFFFF" stop-opacity="0"/>` +
    `<stop offset="0.5" stop-color="#FFFFFF" stop-opacity="${svgNumber(opacity)}"/>` +
    `<stop offset="1" stop-color="#FFFFFF" stop-opacity="0"/>` +
    `</linearGradient>`
  );
}

/** Vertical animated gradient used when "gradient" animation runs without a custom gradient. */
export function animatedOverlayGradientDef(id: string, speed: number): string {
  return (
    `<linearGradient id="${id}" x1="0" y1="0" x2="1" y2="0">` +
    `<animateTransform attributeName="gradientTransform" type="translate" values="-1 0;1 0" dur="${svgNumber(speed)}s" repeatCount="indefinite"/>` +
    `<stop offset="0" stop-color="#FFFFFF" stop-opacity="0"/>` +
    `<stop offset="0.25" stop-color="#FFFFFF" stop-opacity="0.16"/>` +
    `<stop offset="0.5" stop-color="#FFFFFF" stop-opacity="0"/>` +
    `<stop offset="0.75" stop-color="#000000" stop-opacity="0.10"/>` +
    `<stop offset="1" stop-color="#000000" stop-opacity="0"/>` +
    `</linearGradient>`
  );
}
