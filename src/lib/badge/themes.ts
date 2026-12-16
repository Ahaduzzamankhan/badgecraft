/** Built-in badge themes. Premium Dark is the default and matches the reference design. */
import type { BadgeConfig, BadgeStyle, ThemeName } from "./types";
import { BASE_METRICS } from "./typography";

export interface ThemeDefinition {
  id: ThemeName;
  name: string;
  description: string;
  style: BadgeStyle;
  /** Sample used for galleries and the editor default. */
  sample: { label: string; value: string; icon: string };
}

function baseStyle(overrides: Partial<BadgeStyle>): BadgeStyle {
  return {
    labelColor: "#151922",
    valueColor: "#149B6B",
    labelTextColor: "#A7B0BE",
    valueTextColor: "#FFFFFF",
    gradient: null,
    borderColor: "#FFFFFF",
    borderOpacity: 0.14,
    borderRadius: 6,
    height: BASE_METRICS.height,
    labelFont: "inter",
    valueFont: "space-mono",
    labelFontSize: BASE_METRICS.labelFontSize,
    valueFontSize: BASE_METRICS.valueFontSize,
    labelWeight: BASE_METRICS.labelWeight,
    valueWeight: BASE_METRICS.valueWeight,
    labelLetterSpacing: BASE_METRICS.labelLetterSpacing,
    valueLetterSpacing: BASE_METRICS.valueLetterSpacing,
    uppercase: true,
    icon: null,
    iconPosition: "left",
    iconSize: BASE_METRICS.iconSize,
    iconColor: "#D7DEE8",
    sheen: 1,
    padding: BASE_METRICS.padding,
    gap: BASE_METRICS.gap,
    minValueWidth: BASE_METRICS.minValueWidth,
    animation: "none",
    animationSpeed: 1.8,
    ...overrides,
  };
}

const THEME_MAP: Record<ThemeName, ThemeDefinition> = {
  "premium-dark": {
    id: "premium-dark",
    name: "Premium Dark",
    description: "Deep slate label, emerald value, soft sheen and a hairline border.",
    style: baseStyle({}),
    sample: { label: "downloads", value: "361", icon: "download" },
  },
  minimal: {
    id: "minimal",
    name: "Minimal",
    description: "Quiet light label on black. Low contrast, low noise.",
    style: baseStyle({
      labelColor: "#F4F4F5",
      valueColor: "#18181B",
      labelTextColor: "#52525B",
      valueTextColor: "#FFFFFF",
      borderColor: "#000000",
      borderOpacity: 0.12,
      sheen: 0.35,
      iconColor: "#52525B",
    }),
    sample: { label: "coverage", value: "98.4%", icon: "shield-check" },
  },
  flat: {
    id: "flat",
    name: "Flat",
    description: "Solid colors, no sheen, no border. Classic README look.",
    style: baseStyle({
      labelColor: "#555555",
      valueColor: "#007EC6",
      labelTextColor: "#FFFFFF",
      valueTextColor: "#FFFFFF",
      borderColor: "#000000",
      borderOpacity: 0,
      borderRadius: 4,
      sheen: 0,
      iconColor: "#FFFFFF",
      labelLetterSpacing: 0.9,
    }),
    sample: { label: "build", value: "passing", icon: "check" },
  },
  glass: {
    id: "glass",
    name: "Glass",
    description: "Cool translucent label with an icy blue to indigo value.",
    style: baseStyle({
      labelColor: "#0F172A",
      valueColor: "#0EA5E9",
      labelTextColor: "#CBD5E1",
      valueTextColor: "#FFFFFF",
      gradient: { from: "#0EA5E9", to: "#6366F1", angle: 0, target: "value" },
      borderColor: "#FFFFFF",
      borderOpacity: 0.28,
      borderRadius: 8,
      sheen: 0.85,
      iconColor: "#E2E8F0",
    }),
    sample: { label: "latency", value: "42ms", icon: "gauge" },
  },
  gradient: {
    id: "gradient",
    name: "Gradient",
    description: "Violet to pink value gradient on graphite.",
    style: baseStyle({
      labelColor: "#111827",
      valueColor: "#7C3AED",
      labelTextColor: "#CBD5E1",
      valueTextColor: "#FFFFFF",
      gradient: { from: "#8B5CF6", to: "#EC4899", angle: 0, target: "value" },
      borderColor: "#FFFFFF",
      borderOpacity: 0.16,
      sheen: 0.8,
      iconColor: "#F5E9FF",
    }),
    sample: { label: "stars", value: "12.8k", icon: "star" },
  },
  classic: {
    id: "classic",
    name: "Classic",
    description: "The familiar grey and blue with rounded corners.",
    style: baseStyle({
      labelColor: "#555555",
      valueColor: "#007EC6",
      labelTextColor: "#FFFFFF",
      valueTextColor: "#FFFFFF",
      borderColor: "#000000",
      borderOpacity: 0,
      borderRadius: 3,
      sheen: 0,
      iconColor: "#FFFFFF",
      labelLetterSpacing: 0.6,
    }),
    sample: { label: "version", value: "v2.4.0", icon: "tag" },
  },
};

export const THEMES: Record<ThemeName, ThemeDefinition> = THEME_MAP;

export const THEME_LIST: ThemeDefinition[] = [
  THEME_MAP["premium-dark"],
  THEME_MAP.minimal,
  THEME_MAP.flat,
  THEME_MAP.glass,
  THEME_MAP.gradient,
  THEME_MAP.classic,
];

export const DEFAULT_THEME: ThemeName = "premium-dark";

export function isThemeName(value: unknown): value is ThemeName {
  return typeof value === "string" && value in THEME_MAP;
}

export function getTheme(theme?: ThemeName | null): ThemeDefinition {
  return theme && isThemeName(theme) ? THEME_MAP[theme] : THEME_MAP[DEFAULT_THEME];
}

/**
 * Convert a theme into explicit BadgeConfig fields.
 * The editor uses this when the user picks a theme so later changes are predictable.
 */
export function themeStyleConfig(theme: ThemeName): Partial<BadgeConfig> {
  const s = getTheme(theme).style;
  return {
    labelColor: s.labelColor,
    valueColor: s.valueColor,
    labelTextColor: s.labelTextColor,
    valueTextColor: s.valueTextColor,
    gradientFrom: s.gradient?.from ?? "",
    gradientTo: s.gradient?.to ?? "",
    gradientAngle: s.gradient?.angle ?? 0,
    gradientTarget: s.gradient?.target ?? "value",
    borderColor: s.borderColor,
    borderOpacity: s.borderOpacity,
    borderRadius: s.borderRadius,
    labelFont: s.labelFont,
    valueFont: s.valueFont,
    labelWeight: s.labelWeight,
    valueWeight: s.valueWeight,
    labelLetterSpacing: s.labelLetterSpacing,
    valueLetterSpacing: s.valueLetterSpacing,
    uppercase: s.uppercase,
    iconColor: s.iconColor,
    sheen: s.sheen,
    labelFontSize: s.labelFontSize,
    valueFontSize: s.valueFontSize,
    iconSize: s.iconSize,
    padding: s.padding,
    gap: s.gap,
    height: s.height,
  };
}
