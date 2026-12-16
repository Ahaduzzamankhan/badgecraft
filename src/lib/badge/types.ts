/** Shared badge configuration types. Safe to import from client and server. */

export type BadgeAnimation =
  | "none"
  | "pulse"
  | "shine"
  | "count"
  | "gradient"
  | "loading"
  | "icon";

export type IconPosition = "left" | "right";

export type FontKey = "inter" | "segoe" | "system" | "space-mono" | "mono" | "serif";

export type ThemeName = "premium-dark" | "minimal" | "flat" | "glass" | "gradient" | "classic";

export type GradientTarget = "value" | "label" | "both";

export interface BadgeGradient {
  from: string;
  to: string;
  angle?: number;
  target?: GradientTarget;
}

/**
 * User-facing badge configuration. Every field except label/value is optional;
 * missing fields fall back to the selected theme (Premium Dark by default).
 */
export interface BadgeConfig {
  label: string;
  value: string;
  theme?: ThemeName;

  labelColor?: string;
  valueColor?: string;
  labelTextColor?: string;
  valueTextColor?: string;

  /** Use an empty string for either stop to disable the theme gradient. */
  gradientFrom?: string;
  gradientTo?: string;
  gradientAngle?: number;
  gradientTarget?: GradientTarget;

  borderColor?: string;
  borderOpacity?: number;
  borderRadius?: number;
  height?: number;

  labelFont?: FontKey;
  valueFont?: FontKey;
  labelFontSize?: number;
  valueFontSize?: number;
  labelWeight?: number;
  valueWeight?: number;
  labelLetterSpacing?: number;
  valueLetterSpacing?: number;
  uppercase?: boolean;

  /** Icon id from the built-in icon library. null hides the icon. */
  icon?: string | null;
  iconPosition?: IconPosition;
  iconSize?: number;
  iconColor?: string;

  /** Sheen intensity multiplier. 1 = reference sheen, 0 = off. */
  sheen?: number;
  /** Horizontal padding inside each section, in px. */
  padding?: number;
  /** Space between an icon and its text, in px. */
  gap?: number;

  animation?: BadgeAnimation;
  animationSpeed?: number;
}

export interface ResolvedGradient {
  from: string;
  to: string;
  angle: number;
  target: GradientTarget;
}

/** Fully resolved visual style (all required, validated and clamped). */
export interface BadgeStyle {
  labelColor: string;
  valueColor: string;
  labelTextColor: string;
  valueTextColor: string;
  gradient: ResolvedGradient | null;
  borderColor: string;
  borderOpacity: number;
  borderRadius: number;
  height: number;
  labelFont: FontKey;
  valueFont: FontKey;
  labelFontSize: number;
  valueFontSize: number;
  labelWeight: number;
  valueWeight: number;
  labelLetterSpacing: number;
  valueLetterSpacing: number;
  uppercase: boolean;
  icon: string | null;
  iconPosition: IconPosition;
  iconSize: number;
  iconColor: string;
  sheen: number;
  padding: number;
  gap: number;
  minValueWidth: number;
  animation: BadgeAnimation;
  animationSpeed: number;
}

export interface ResolvedBadgeConfig extends BadgeStyle {
  label: string;
  value: string;
  theme: ThemeName;
}

export const BADGE_ANIMATIONS: BadgeAnimation[] = [
  "none",
  "pulse",
  "shine",
  "count",
  "gradient",
  "loading",
  "icon",
];

export const ICON_POSITIONS: IconPosition[] = ["left", "right"];

export const FONT_KEYS: FontKey[] = ["inter", "segoe", "system", "space-mono", "mono", "serif"];

export const GRADIENT_TARGETS: GradientTarget[] = ["value", "label", "both"];
