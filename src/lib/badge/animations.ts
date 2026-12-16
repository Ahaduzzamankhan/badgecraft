/**
 * Lightweight, optional SVG animations.
 * - CSS keyframes for pulse, value transitions and icon motion.
 * - SMIL for sweeps and gradient transitions.
 * The base SVG is always complete and static, so every animation degrades to a
 * clean static badge when animations are not supported. No JavaScript is embedded.
 */
import type { BadgeAnimation } from "./types";
import { round2, svgNumber } from "./sanitizer";

export const DEFAULT_ANIMATION_SPEED: Record<BadgeAnimation, number> = {
  none: 0,
  pulse: 1.8,
  shine: 2.8,
  count: 0.9,
  gradient: 4,
  loading: 1.4,
  icon: 1.6,
};

export interface AnimationInput {
  animation: BadgeAnimation;
  speed: number;
  /** Deterministic badge id; all class/keyframe names derive from it. */
  id: string;
  width: number;
  height: number;
  valueX: number;
  valueWidth: number;
  hasLabel: boolean;
  hasValue: boolean;
  /** True when the value (or both sections) already uses an animated gradient. */
  gradientAnimated: boolean;
  sheen: number;
}

export interface AnimationPlan {
  /** CSS for a <style> element (already wrapped in CDATA-safe style tags). */
  css: string;
  /** Extra gradient defs. */
  defs: string;
  /** Overlay markup placed inside the clipped background group. */
  overlays: string;
  /** Class for the value text wrapper group (value-change transition). */
  valueClass: string;
  /** Class for the icon inner group. */
  iconClass: string;
}

const EMPTY_PLAN: AnimationPlan = { css: "", defs: "", overlays: "", valueClass: "", iconClass: "" };

function sweepOverlay(
  id: string,
  defId: string,
  width: number,
  height: number,
  speed: number,
  startOpacity: number,
  stripWidth: number,
): string {
  const xFrom = round2(-stripWidth);
  const xTo = round2(width + 1);
  return (
    `<g opacity="0">` +
    `<rect width="${svgNumber(stripWidth)}" height="${svgNumber(height)}" fill="url(#${defId})"/>` +
    `<animateTransform attributeName="transform" type="translate" from="${svgNumber(xFrom)} 0" to="${svgNumber(xTo)} 0" dur="${svgNumber(speed)}s" repeatCount="indefinite"/>` +
    `<animate attributeName="opacity" values="0;${svgNumber(startOpacity)};${svgNumber(startOpacity)};0" keyTimes="0;0.12;0.72;1" dur="${svgNumber(speed)}s" repeatCount="indefinite"/>` +
    `</g>`
  );
}

export function buildAnimation(input: AnimationInput): AnimationPlan {
  const { animation, speed, id, width, height, valueX, valueWidth, hasValue } = input;
  if (animation === "none") return EMPTY_PLAN;

  const prefix = `b${id}`;
  const dur = svgNumber(speed);

  switch (animation) {
    case "pulse": {
      if (!hasValue || valueWidth <= 0) return EMPTY_PLAN;
      const cls = `${prefix}-p`;
      const css =
        `@keyframes ${prefix}p{0%,100%{opacity:0}50%{opacity:.16}}` +
        `.${cls}{animation:${prefix}p ${dur}s ease-in-out infinite}` +
        `@media (prefers-reduced-motion:reduce){.${cls}{animation:none}}`;
      const overlays = `<rect class="${cls}" x="${svgNumber(valueX)}" width="${svgNumber(valueWidth)}" height="${svgNumber(height)}" fill="#FFFFFF" opacity="0"/>`;
      return { ...EMPTY_PLAN, css: `<style>${css}</style>`, overlays };
    }

    case "count": {
      if (!hasValue) return EMPTY_PLAN;
      const cls = `${prefix}-v`;
      const css =
        `@keyframes ${prefix}c{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:translateY(0)}}` +
        `.${cls}{animation:${prefix}c ${dur}s cubic-bezier(.22,1,.36,1) both}` +
        `@media (prefers-reduced-motion:reduce){.${cls}{animation:none}}`;
      return { ...EMPTY_PLAN, css: `<style>${css}</style>`, valueClass: cls };
    }

    case "icon": {
      const cls = `${prefix}-i`;
      const css =
        `@keyframes ${prefix}i{0%,100%{transform:scale(1)}50%{transform:scale(1.14)}}` +
        `.${cls}{transform-box:fill-box;transform-origin:center;animation:${prefix}i ${dur}s ease-in-out infinite}` +
        `@media (prefers-reduced-motion:reduce){.${cls}{animation:none}}`;
      return { ...EMPTY_PLAN, css: `<style>${css}</style>`, iconClass: cls };
    }

    case "shine": {
      const defId = `${prefix}-sh`;
      const strip = round2(Math.max(24, width * 0.3));
      const defs = `<linearGradient id="${defId}" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#FFFFFF" stop-opacity="0"/><stop offset="0.5" stop-color="#FFFFFF" stop-opacity="0.24"/><stop offset="1" stop-color="#FFFFFF" stop-opacity="0"/></linearGradient>`;
      const overlays = sweepOverlay(id, defId, width, height, speed, 1, strip);
      return { ...EMPTY_PLAN, defs, overlays };
    }

    case "loading": {
      const defId = `${prefix}-ld`;
      const strip = round2(Math.max(18, width * 0.34));
      const defs = `<linearGradient id="${defId}" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#FFFFFF" stop-opacity="0"/><stop offset="0.5" stop-color="#FFFFFF" stop-opacity="0.3"/><stop offset="1" stop-color="#FFFFFF" stop-opacity="0"/></linearGradient>`;
      const overlays = sweepOverlay(id, defId, width, height, speed, 1, strip);
      return { ...EMPTY_PLAN, defs, overlays };
    }

    case "gradient": {
      if (input.gradientAnimated) return EMPTY_PLAN;
      // No custom gradient: animate a soft light sweep instead.
      const defId = `${prefix}-ga`;
      const strip = round2(Math.max(28, width * 0.36));
      const defs = `<linearGradient id="${defId}" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#FFFFFF" stop-opacity="0"/><stop offset="0.5" stop-color="#FFFFFF" stop-opacity="0.18"/><stop offset="1" stop-color="#FFFFFF" stop-opacity="0"/></linearGradient>`;
      const overlays = sweepOverlay(id, defId, width, height, round2(speed * 1.4), 1, strip);
      return { ...EMPTY_PLAN, defs, overlays };
    }

    default:
      return EMPTY_PLAN;
  }
}
