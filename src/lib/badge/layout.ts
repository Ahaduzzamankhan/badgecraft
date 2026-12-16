/**
 * Dynamic badge layout. All widths derive from measured text, icon size,
 * padding and gap. No width is hardcoded.
 */
import type { BadgeStyle } from "./types";
import { measureText } from "./typography";
import { hasIcon } from "./icons";
import { round2 } from "./sanitizer";

export interface IconPlacement {
  x: number;
  y: number;
  size: number;
}

export interface SectionLayout {
  x: number;
  width: number;
  text: string;
  textX: number;
  textY: number;
  textAnchor: "start" | "middle";
  icon: IconPlacement | null;
}

export interface BadgeLayout {
  width: number;
  height: number;
  radius: number;
  /** Vertical text center; renderer pairs it with dominant-baseline="central". */
  baselineY: number;
  label: SectionLayout | null;
  value: SectionLayout | null;
  labelWidth: number;
  valueWidth: number;
}

export interface LayoutInput {
  /** Final label text (already sanitized and uppercased when needed). */
  label: string;
  /** Final value text. */
  value: string;
  style: BadgeStyle;
}

function measure(section: "label" | "value", text: string, style: BadgeStyle): number {
  const isLabel = section === "label";
  return measureText(text, {
    font: isLabel ? style.labelFont : style.valueFont,
    fontSize: isLabel ? style.labelFontSize : style.valueFontSize,
    fontWeight: isLabel ? style.labelWeight : style.valueWeight,
    letterSpacing: isLabel ? style.labelLetterSpacing : style.valueLetterSpacing,
  });
}

export function computeLayout(input: LayoutInput): BadgeLayout {
  const { style } = input;
  const height = style.height;
  const radius = Math.min(style.borderRadius, height / 2);
  const pad = style.padding;
  const gap = style.gap;
  const centerY = height / 2;

  const iconId = style.icon && hasIcon(style.icon) ? style.icon : null;
  const iconSize = iconId ? Math.min(style.iconSize, height - 4) : 0;
  const iconY = round2((height - iconSize) / 2);

  const hasLabel = input.label.length > 0;
  const hasValue = input.value.length > 0;
  const labelTextW = hasLabel ? measure("label", input.label, style) : 0;
  const valueTextW = hasValue ? measure("value", input.value, style) : 0;

  const iconLeft = iconId !== null && style.iconPosition === "left";
  const iconRight = iconId !== null && style.iconPosition === "right";

  const iconInLabelLeft = iconLeft && hasLabel;
  const iconInLabelRight = iconRight && hasLabel && !hasValue;
  const iconInValueLeft = iconLeft && !hasLabel && hasValue;
  const iconInValueRight = iconRight && hasValue;

  let labelWidth = 0;
  if (hasLabel) {
    const leading = iconInLabelLeft ? iconSize + gap : 0;
    const trailing = iconInLabelRight ? iconSize + gap : 0;
    labelWidth = Math.ceil(pad + leading + labelTextW + trailing + pad);
  }

  let valueWidth = 0;
  if (hasValue) {
    const inner = valueTextW + (iconInValueLeft ? iconSize + gap : 0) + (iconInValueRight ? iconSize + gap : 0);
    valueWidth = Math.max(style.minValueWidth, Math.ceil(pad + inner + pad));
  }

  const width = labelWidth + valueWidth;
  if (width <= 0) {
    return {
      width: 0,
      height,
      radius,
      baselineY: centerY,
      label: null,
      value: null,
      labelWidth: 0,
      valueWidth: 0,
    };
  }

  let label: SectionLayout | null = null;
  if (hasLabel) {
    let labelIcon: IconPlacement | null = null;
    let textX: number;
    if (iconInLabelLeft) {
      labelIcon = { x: pad, y: iconY, size: iconSize };
      textX = pad + iconSize + gap;
    } else if (iconInLabelRight) {
      labelIcon = { x: labelWidth - pad - iconSize, y: iconY, size: iconSize };
      textX = pad;
    } else {
      textX = pad;
    }
    label = {
      x: 0,
      width: labelWidth,
      text: input.label,
      textX: round2(textX),
      textY: centerY,
      textAnchor: "start",
      icon: labelIcon,
    };
  }

  let value: SectionLayout | null = null;
  if (hasValue) {
    let valueIcon: IconPlacement | null = null;
    let textX: number;
    if (!hasLabel) {
      // Value fills the whole badge; center text between the icon and the edge.
      const leftBound = iconInValueLeft ? pad + iconSize + gap : pad;
      const rightBound = iconInValueRight ? width - pad - iconSize - gap : width - pad;
      textX = (leftBound + rightBound) / 2;
      if (iconInValueLeft) valueIcon = { x: pad, y: iconY, size: iconSize };
      if (iconInValueRight) valueIcon = { x: width - pad - iconSize, y: iconY, size: iconSize };
    } else if (iconInValueRight) {
      valueIcon = { x: width - pad - iconSize, y: iconY, size: iconSize };
      textX = (labelWidth + pad + (width - pad - iconSize - gap)) / 2;
    } else {
      textX = labelWidth + valueWidth / 2;
    }
    value = {
      x: labelWidth,
      width: valueWidth,
      text: input.value,
      textX: round2(textX),
      textY: centerY,
      textAnchor: "middle",
      icon: valueIcon,
    };
  }

  return {
    width,
    height,
    radius: round2(radius),
    baselineY: centerY,
    label,
    value,
    labelWidth,
    valueWidth,
  };
}
