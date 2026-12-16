/**
 * Zod validation for badge configuration coming from query strings or JSON.
 * One schema serves both: query strings arrive as strings, JSON bodies as
 * typed values. The preprocessors accept both forms.
 */
import * as zodModule from "zod";
import type { z as ZodNS } from "zod";
import { BADGE_ANIMATIONS, FONT_KEYS, GRADIENT_TARGETS, ICON_POSITIONS } from "@/lib/badge/types";
import type { BadgeConfig } from "@/lib/badge/types";
import { THEME_LIST } from "@/lib/badge/themes";
import { hasIcon } from "@/lib/badge/icons";

/**
 * Resolve the Zod namespace across ESM/CJS interop layers (Next, Vite, Vitest, Bun).
 * Some bundlers expose the CJS build under `default` only.
 */
const z: typeof ZodNS =
  (zodModule as unknown as { z?: typeof ZodNS }).z ??
  (zodModule as unknown as { default?: { z?: typeof ZodNS } }).default?.z ??
  (zodModule as unknown as typeof ZodNS);

const ZodErrorCtor: new (...args: never[]) => ZodNS.ZodError =
  ((zodModule as unknown as { ZodError?: new (...args: never[]) => ZodNS.ZodError }).ZodError ??
    (zodModule as unknown as { default?: { ZodError?: new (...args: never[]) => ZodNS.ZodError } }).default?.ZodError ??
    (z as unknown as { ZodError: new (...args: never[]) => ZodNS.ZodError }).ZodError) as new (...args: never[]) => ZodNS.ZodError;

/** Safe instanceof check that works with every interop form. */
export function isZodError(error: unknown): error is ZodNS.ZodError {
  if (error instanceof ZodErrorCtor) return true;
  return Boolean(
    error &&
      typeof error === "object" &&
      "issues" in error &&
      Array.isArray((error as { issues?: unknown }).issues) &&
      (error as { name?: unknown }).name === "ZodError",
  );
}

const hexColor = z
  .string()
  .regex(/^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/, "must be a hex color like #149B6B");

const optionalHex = z.union([z.literal(""), hexColor]);

const queryNumber = (min: number, max: number) =>
  z.preprocess(
    (value) => {
      if (value === "" || value === null || value === undefined) return undefined;
      if (typeof value === "number") return value;
      if (typeof value === "string") {
        const n = Number(value);
        return Number.isFinite(n) ? n : value;
      }
      return value;
    },
    z.number({ invalid_type_error: "must be a number" }).finite().min(min).max(max).optional(),
  );

const queryBool = z.preprocess(
  (value) => {
    if (value === "" || value === null || value === undefined) return undefined;
    if (typeof value === "boolean") return value;
    if (value === "true" || value === "1" || value === "yes") return true;
    if (value === "false" || value === "0" || value === "no") return false;
    return value;
  },
  z.boolean({ invalid_type_error: "must be true or false" }).optional(),
);

const themeValues = THEME_LIST.map((theme) => theme.id) as [string, ...string[]];

const iconField = z
  .string()
  .max(40)
  .refine((value) => value === "" || value === "none" || hasIcon(value), "unknown icon id");

export const badgeQuerySchema = z.object({
  label: z.string().max(200).optional(),
  value: z.string().max(300).optional(),
  theme: z.enum(themeValues).optional(),

  labelColor: hexColor.optional(),
  valueColor: hexColor.optional(),
  labelTextColor: hexColor.optional(),
  valueTextColor: hexColor.optional(),

  gradientFrom: optionalHex.optional(),
  gradientTo: optionalHex.optional(),
  gradientAngle: queryNumber(0, 360),
  gradientTarget: z.enum(GRADIENT_TARGETS as [string, ...string[]]).optional(),

  borderColor: hexColor.optional(),
  borderOpacity: queryNumber(0, 1),
  borderRadius: queryNumber(0, 24),
  height: queryNumber(16, 56),

  labelFont: z.enum(FONT_KEYS as [string, ...string[]]).optional(),
  valueFont: z.enum(FONT_KEYS as [string, ...string[]]).optional(),
  labelFontSize: queryNumber(6, 24),
  valueFontSize: queryNumber(6, 24),
  labelWeight: queryNumber(100, 900),
  valueWeight: queryNumber(100, 900),
  labelLetterSpacing: queryNumber(0, 4),
  valueLetterSpacing: queryNumber(0, 4),
  uppercase: queryBool,

  icon: iconField.optional(),
  iconPosition: z.enum(ICON_POSITIONS as [string, ...string[]]).optional(),
  iconSize: queryNumber(8, 52),
  iconColor: hexColor.optional(),

  sheen: queryNumber(0, 2),
  padding: queryNumber(2, 20),
  gap: queryNumber(0, 12),

  animation: z.enum(BADGE_ANIMATIONS as [string, ...string[]]).optional(),
  animationSpeed: queryNumber(0.3, 30),
});

export type ParsedBadgeQuery = ZodNS.infer<typeof badgeQuerySchema>;

const QUERY_ALIASES: Record<string, string> = {
  color: "valueColor",
  labelBackground: "labelColor",
  valueBackground: "valueColor",
  labelText: "labelTextColor",
  valueText: "valueTextColor",
  radius: "borderRadius",
  fontFamily: "labelFont",
  font: "labelFont",
};

/** Convert a schema result into a BadgeConfig object. */
export function toBadgeConfig(parsed: ParsedBadgeQuery): BadgeConfig {
  return {
    ...parsed,
    label: parsed.label ?? "",
    value: parsed.value ?? "",
  } as BadgeConfig;
}

/** Parse a URLSearchParams-like record into validated badge config fields. */
export function parseBadgeQuery(params: URLSearchParams | Record<string, string | undefined>): BadgeConfig {
  const record: Record<string, unknown> = {};
  const entries = params instanceof URLSearchParams ? [...params.entries()] : Object.entries(params);
  for (const [rawKey, rawValue] of entries) {
    if (rawValue === undefined) continue;
    const key = QUERY_ALIASES[rawKey] ?? rawKey;
    // Ignore empty values, except gradient stops where "" disables a theme gradient.
    if (rawValue === "" && key !== "gradientFrom" && key !== "gradientTo") continue;
    if (key in badgeQuerySchema.shape && !(key in record)) record[key] = rawValue;
  }
  const parsed = badgeQuerySchema.parse(record);
  return toBadgeConfig(parsed);
}

/** First human-readable issue from a Zod error. */
export function formatZodError(error: ZodNS.ZodError): string {
  const issue = error.issues[0];
  if (!issue) return "Invalid request";
  const path = issue.path.join(".");
  const message = issue.message === "Required" ? "is required" : issue.message;
  return path ? `${path} ${message}` : `${message}`;
}

// ---------------------------------------------------------------------------
// JSON payload schemas (saved badges, counters)
// ---------------------------------------------------------------------------

/** BadgeConfig inside a JSON body: same rules as query params, icon may be null. */
export const badgeConfigJsonSchema = badgeQuerySchema.extend({
  icon: iconField.nullable().optional(),
});

export const liveSourceSchema = z.object({
  provider: z.string().regex(/^[a-z0-9-]{1,32}$/, "invalid provider id"),
  metric: z.string().regex(/^[a-z0-9-]{1,32}$/, "invalid metric id"),
  params: z.record(z.string().max(2048)).default({}),
});

export const savedDefinitionSchema = z.object({
  config: badgeConfigJsonSchema.default({}),
  source: liveSourceSchema.nullable().optional(),
});

export const createSavedBadgeSchema = z.object({
  name: z.string().max(60).optional(),
  refreshSeconds: z.number().int().min(15).max(86400).optional(),
  definition: savedDefinitionSchema,
});

export const updateSavedBadgeSchema = z.object({
  name: z.string().max(60).optional(),
  refreshSeconds: z.number().int().min(15).max(86400).optional(),
  definition: savedDefinitionSchema.optional(),
});

export const counterPostSchema = z.object({
  id: z.string().regex(/^[A-Za-z0-9_-]{1,48}$/, "invalid counter id"),
  value: z.number().int().min(0).max(1e12).optional(),
  delta: z.number().int().min(-1e6).max(1e6).refine((v) => v !== 0, "must not be zero").optional(),
}).refine((data) => !(data.value !== undefined && data.delta !== undefined), {
  message: "use either value or delta, not both",
});
