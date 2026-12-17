/**
 * Main SVG rendering engine. Pure TypeScript, independent of React and Node.
 * Produces compact, valid, sanitized SVG with deterministic element IDs.
 */
import type {
  BadgeAnimation,
  BadgeConfig,
  FontKey,
  GradientTarget,
  ResolvedBadgeConfig,
  ThemeName,
} from "./types";
import { BADGE_ANIMATIONS, FONT_KEYS, GRADIENT_TARGETS } from "./types";
import {
  MAX_LABEL_LENGTH,
  MAX_VALUE_LENGTH,
  clampNumber,
  escapeXml,
  optionalColor,
  parseColor,
  round2,
  sanitizeText,
  svgNumber,
} from "./sanitizer";
import { BASE_METRICS, fontStack } from "./typography";
import { DEFAULT_THEME, getTheme, isThemeName } from "./themes";
import { computeLayout, type SectionLayout } from "./layout";
import { renderIcon, resolveIconId } from "./icons";
import { linearGradientDef, sheenGradientDef } from "./gradients";
import { borderLayer, clipPathDef, sheenLayer } from "./effects";
import { DEFAULT_ANIMATION_SPEED, buildAnimation } from "./animations";

// ---------------------------------------------------------------------------
// Config resolution
// ---------------------------------------------------------------------------

function resolveFont(value: unknown, fallback: FontKey): FontKey {
  return typeof value === "string" && (FONT_KEYS as readonly string[]).includes(value)
    ? (value as FontKey)
    : fallback;
}

function resolveAnimation(value: unknown): BadgeAnimation {
  return typeof value === "string" && (BADGE_ANIMATIONS as readonly string[]).includes(value)
    ? (value as BadgeAnimation)
    : "none";
}

function resolveTarget(value: unknown, fallback: GradientTarget): GradientTarget {
  return typeof value === "string" && (GRADIENT_TARGETS as readonly string[]).includes(value)
    ? (value as GradientTarget)
    : fallback;
}

/**
 * Apply theme defaults, validate every field and clamp numeric ranges.
 * This is the only place user config turns into render inputs.
 */
export function resolveConfig(input: BadgeConfig): ResolvedBadgeConfig {
  const themeName: ThemeName = isThemeName(input.theme) ? input.theme : DEFAULT_THEME;
  const theme = getTheme(themeName);
  const base = theme.style;

  const height = round2(clampNumber(input.height, 16, 56, base.height));
  const scale = height / BASE_METRICS.height;

  // Colors
  const labelColor = parseColor(input.labelColor, base.labelColor);
  const valueColor = parseColor(input.valueColor, base.valueColor);
  const labelTextColor = parseColor(input.labelTextColor, base.labelTextColor);
  const valueTextColor = parseColor(input.valueTextColor, base.valueTextColor);
  const borderColor = parseColor(input.borderColor, base.borderColor);
  const iconColor = parseColor(input.iconColor, base.iconColor);

  // Gradient: presence of gradientFrom/gradientTo overrides the theme gradient.
  // An empty or invalid stop disables the gradient.
  let gradient = base.gradient;
  if (input.gradientFrom !== undefined || input.gradientTo !== undefined) {
    const from = optionalColor(input.gradientFrom);
    const to = optionalColor(input.gradientTo);
    gradient =
      from && to
        ? {
            from,
            to,
            angle: clampNumber(input.gradientAngle, 0, 360, gradient?.angle ?? 0),
            target: resolveTarget(input.gradientTarget, gradient?.target ?? "value"),
          }
        : null;
  } else if (gradient && (input.gradientAngle !== undefined || input.gradientTarget !== undefined)) {
    gradient = {
      ...gradient,
      angle: clampNumber(input.gradientAngle, 0, 360, gradient.angle),
      target: resolveTarget(input.gradientTarget, gradient.target),
    };
  }

  // Text
  const uppercase = input.uppercase === undefined ? base.uppercase : Boolean(input.uppercase);
  let label = sanitizeText(input.label, MAX_LABEL_LENGTH);
  let value = sanitizeText(input.value, MAX_VALUE_LENGTH);
  if (uppercase) label = label.toUpperCase();
  if (!label && !value) value = "badge";

  // Icon
  const requestedIcon = input.icon === undefined ? base.icon : input.icon;
  const icon = requestedIcon === null ? null : resolveIconId(requestedIcon);
  const iconSize = round2(
    clampNumber(input.iconSize, 8, Math.max(8, height - 4), Math.round(base.iconSize * scale)),
  );

  // Animation
  const animation = resolveAnimation(input.animation);
  const animationSpeed = round2(
    clampNumber(
      input.animationSpeed,
      0.3,
      30,
      animation === "none" ? 1 : DEFAULT_ANIMATION_SPEED[animation],
    ),
  );

  const labelFontSize = round2(
    clampNumber(input.labelFontSize, 6, 24, round2(base.labelFontSize * scale)),
  );
  const valueFontSize = round2(
    clampNumber(input.valueFontSize, 6, 24, round2(base.valueFontSize * scale)),
  );
  const borderRadius = Math.min(
    clampNumber(input.borderRadius, 0, 24, base.borderRadius),
    height / 2,
  );

  return {
    label,
    value,
    theme: themeName,

    labelColor,
    valueColor,
    labelTextColor,
    valueTextColor,
    gradient,
    borderColor,
    borderOpacity: round2(clampNumber(input.borderOpacity, 0, 1, base.borderOpacity)),
    borderRadius: round2(borderRadius),
    height,

    labelFont: resolveFont(input.labelFont, base.labelFont),
    valueFont: resolveFont(input.valueFont, base.valueFont),
    labelFontSize,
    valueFontSize,
    labelWeight: Math.round(clampNumber(input.labelWeight, 100, 900, base.labelWeight)),
    valueWeight: Math.round(clampNumber(input.valueWeight, 100, 900, base.valueWeight)),
    labelLetterSpacing: round2(
      clampNumber(input.labelLetterSpacing, 0, 4, round2(base.labelLetterSpacing * scale)),
    ),
    valueLetterSpacing: round2(
      clampNumber(input.valueLetterSpacing, 0, 4, round2(base.valueLetterSpacing * scale)),
    ),
    uppercase,

    icon,
    iconPosition: input.iconPosition === "right" ? "right" : base.iconPosition,
    iconSize,
    iconColor,

    sheen: round2(clampNumber(input.sheen, 0, 2, base.sheen)),
    padding: round2(clampNumber(input.padding, 2, 20, Math.round(base.padding * scale))),
    gap: round2(clampNumber(input.gap, 0, 12, Math.round(base.gap * scale))),
    minValueWidth: Math.round(base.minValueWidth * scale),

    animation,
    animationSpeed,
  };
}

// ---------------------------------------------------------------------------
// Deterministic IDs
// ---------------------------------------------------------------------------

/** FNV-1a 32-bit hash as base36. Stable across runtimes and sessions. */
export function hashString(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(36);
}

/** Deterministic badge id derived from every render-affecting field. */
export function badgeId(resolved: ResolvedBadgeConfig): string {
  const key = JSON.stringify([
    resolved.label,
    resolved.value,
    resolved.theme,
    resolved.labelColor,
    resolved.valueColor,
    resolved.labelTextColor,
    resolved.valueTextColor,
    resolved.gradient,
    resolved.borderColor,
    resolved.borderOpacity,
    resolved.borderRadius,
    resolved.height,
    resolved.labelFont,
    resolved.valueFont,
    resolved.labelFontSize,
    resolved.valueFontSize,
    resolved.labelWeight,
    resolved.valueWeight,
    resolved.labelLetterSpacing,
    resolved.valueLetterSpacing,
    resolved.uppercase,
    resolved.icon,
    resolved.iconPosition,
    resolved.iconSize,
    resolved.iconColor,
    resolved.sheen,
    resolved.padding,
    resolved.gap,
    resolved.minValueWidth,
    resolved.animation,
    resolved.animationSpeed,
  ]);
  return `b${hashString(key)}`;
}

// ---------------------------------------------------------------------------
// Rendering
// ---------------------------------------------------------------------------

function labelTextElement(resolved: ResolvedBadgeConfig, section: SectionLayout): string {
  const spacing =
    resolved.labelLetterSpacing > 0
      ? ` letter-spacing="${svgNumber(resolved.labelLetterSpacing)}"`
      : "";
  return (
    `<text x="${svgNumber(section.textX)}" y="${svgNumber(section.textY)}" dominant-baseline="central" ` +
    `font-family="${escapeXml(fontStack(resolved.labelFont))}" font-size="${svgNumber(resolved.labelFontSize)}" ` +
    `font-weight="${resolved.labelWeight}"${spacing} fill="${resolved.labelTextColor}">${escapeXml(section.text)}</text>`
  );
}

function valueTextElement(
  resolved: ResolvedBadgeConfig,
  section: SectionLayout,
  className: string,
): string {
  const spacing =
    resolved.valueLetterSpacing > 0
      ? ` letter-spacing="${svgNumber(resolved.valueLetterSpacing)}"`
      : "";
  const text =
    `<text x="${svgNumber(section.textX)}" y="${svgNumber(section.textY)}" dominant-baseline="central" text-anchor="middle" ` +
    `font-family="${escapeXml(fontStack(resolved.valueFont))}" font-size="${svgNumber(resolved.valueFontSize)}" ` +
    `font-weight="${resolved.valueWeight}"${spacing} fill="${resolved.valueTextColor}">${escapeXml(section.text)}</text>`;
  return className ? `<g class="${className}">${text}</g>` : text;
}

export interface RenderOptions {
  /**
   * Extra suffix mixed into every generated element id. Badge rows render
   * several badges into one document, so each part needs unique ids even
   * when two badges have identical configs.
   */
  idSalt?: string | number;
}

/** Render a fully resolved config to an SVG string. */
export function renderResolvedBadge(
  resolved: ResolvedBadgeConfig,
  options: RenderOptions = {},
): string {
  const layout = computeLayout({ label: resolved.label, value: resolved.value, style: resolved });
  const { width: W, height: H, radius } = layout;
  const salt =
    options.idSalt === undefined || options.idSalt === ""
      ? ""
      : `-${String(options.idSalt).replace(/[^A-Za-z0-9_-]/g, "")}`;
  const id = `${badgeId(resolved)}${salt}`;

  const clipId = `clip-${id}`;
  const sheenId = `sh-${id}`;
  const valueGradId = `vg-${id}`;
  const labelGradId = `lg-${id}`;

  const gradient = resolved.gradient;
  const valueUsesGradient = !!gradient && (gradient.target === "value" || gradient.target === "both");
  const labelUsesGradient = !!gradient && (gradient.target === "label" || gradient.target === "both");

  const animateGradient = resolved.animation === "gradient" && !!gradient;
  const valueGradientAnim = animateGradient && valueUsesGradient ? { speed: resolved.animationSpeed } : null;
  const labelGradientAnim = animateGradient && labelUsesGradient ? { speed: resolved.animationSpeed } : null;
  const gradientAnimated =
    (valueGradientAnim !== null && layout.value !== null) ||
    (labelGradientAnim !== null && layout.label !== null);

  const plan = buildAnimation({
    animation: resolved.animation,
    speed: resolved.animationSpeed,
    id,
    width: W,
    height: H,
    valueX: layout.value?.x ?? 0,
    valueWidth: layout.value?.width ?? 0,
    hasLabel: layout.label !== null,
    hasValue: layout.value !== null,
    gradientAnimated,
    sheen: resolved.sheen,
  });

  // Defs
  const defs: string[] = [];
  if (radius > 0) defs.push(clipPathDef(clipId, W, H, radius));
  if (valueUsesGradient && gradient) {
    defs.push(linearGradientDef(valueGradId, gradient.from, gradient.to, gradient.angle, valueGradientAnim));
  }
  if (labelUsesGradient && gradient) {
    defs.push(linearGradientDef(labelGradId, gradient.from, gradient.to, gradient.angle, labelGradientAnim));
  }
  const useSheen = resolved.sheen > 0.005;
  if (useSheen) defs.push(sheenGradientDef(sheenId, resolved.sheen));
  if (plan.defs) defs.push(plan.defs);

  // Background layers
  const valueFill = valueUsesGradient ? `url(#${valueGradId})` : resolved.valueColor;
  const labelFill = labelUsesGradient ? `url(#${labelGradId})` : resolved.labelColor;
  const backgroundIsValue = layout.value !== null;
  const backgroundFill = backgroundIsValue ? valueFill : labelFill;

  const layers: string[] = [`<rect width="${svgNumber(W)}" height="${svgNumber(H)}" fill="${backgroundFill}"/>`];
  if (backgroundIsValue && layout.label) {
    layers.push(`<rect width="${svgNumber(layout.labelWidth)}" height="${svgNumber(H)}" fill="${labelFill}"/>`);
  }
  if (useSheen) layers.push(sheenLayer(sheenId, W, H));
  if (plan.overlays) layers.push(plan.overlays);

  const backgroundGroup =
    radius > 0
      ? `<g clip-path="url(#${clipId})">${layers.join("")}</g>`
      : `<g>${layers.join("")}</g>`;

  // Border
  const border = borderLayer({
    width: W,
    height: H,
    radius,
    color: resolved.borderColor,
    opacity: resolved.borderOpacity,
  });

  // Icon
  const iconPlacement = layout.label?.icon ?? layout.value?.icon ?? null;
  const icon =
    iconPlacement && resolved.icon
      ? renderIcon(resolved.icon, {
          x: iconPlacement.x,
          y: iconPlacement.y,
          size: iconPlacement.size,
          color: resolved.iconColor,
          className: plan.iconClass || undefined,
        })
      : "";

  // Text
  const labelText = layout.label ? labelTextElement(resolved, layout.label) : "";
  const valueText = layout.value ? valueTextElement(resolved, layout.value, plan.valueClass) : "";

  // Accessibility
  const aria =
    layout.label && layout.value
      ? `${layout.label.text}: ${layout.value.text}`
      : layout.value?.text ?? layout.label?.text ?? "";

  const styleTag = plan.css ? plan.css : "";
  const defsTag = defs.length > 0 ? `<defs>${defs.join("")}</defs>` : "";

  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${svgNumber(W)}" height="${svgNumber(H)}" viewBox="0 0 ${svgNumber(W)} ${svgNumber(H)}" role="img" aria-label="${escapeXml(aria)}">` +
    `<title>${escapeXml(aria)}</title>` +
    defsTag +
    styleTag +
    backgroundGroup +
    border +
    icon +
    labelText +
    valueText +
    `</svg>`
  );
}

/** Resolve a user config and render it. The main public entry point. */
export function renderBadge(config: BadgeConfig, options: RenderOptions = {}): string {
  return renderResolvedBadge(resolveConfig(config), options);
}

/** Render a red error badge used for API error responses. */
export function renderErrorBadge(label: string, message: string): string {
  return renderBadge({
    label: sanitizeText(label, 24) || "badge",
    value: sanitizeText(message, 48) || "error",
    valueColor: "#B91C1C",
    borderColor: "#FFFFFF",
    icon: "triangle-alert",
    iconColor: "#FEE2E2",
    animation: "none",
  });
}
