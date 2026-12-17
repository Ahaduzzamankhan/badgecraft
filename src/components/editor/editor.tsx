"use client";

import * as React from "react";
import { useSearchParams } from "next/navigation";
import { ChevronDown, ChevronUp, Download, Loader2, Plus, RefreshCw, RotateCcw, Save, Sparkles, Trash2 } from "lucide-react";
import type { BadgeAnimation, BadgeConfig, FontKey, GradientTarget, ThemeName } from "@/lib/badge/types";
import { FONT_KEYS } from "@/lib/badge/types";
import { FONT_LABELS } from "@/lib/badge/typography";
import { renderBadge } from "@/lib/badge/renderer";
import { themeStyleConfig, type ThemeDefinition } from "@/lib/badge/themes";
import { resolveIconId, type IconListEntry } from "@/lib/badge/icons";
import type { MetricMeta, ProviderMeta } from "@/lib/providers/types";
import {
  badgeAltText,
  buildBadgeRowUrl,
  buildCustomBadgeUrl,
  buildProviderBadgeUrl,
  htmlSnippet,
  markdownSnippet,
  slugify,
  type BadgeRowItemInput,
} from "@/lib/client/badge-url";
import { getBaseUrl, getSettings, getWorkspaceToken, workspaceHeaders } from "@/lib/client/workspace";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { CopyButton } from "@/components/copy-button";
import { ColorField, Field, NumberField, Row, SectionTitle } from "@/components/editor/fields";
import { IconPicker } from "@/components/editor/icon-picker";
import { cn } from "@/lib/utils";

interface EditorProps {
  providers: ProviderMeta[];
  icons: IconListEntry[];
  themes: ThemeDefinition[];
}

interface SourceState {
  provider: string;
  metric: string;
  params: Record<string, string>;
}

type Mode = "design" | "live" | "row";
type SnippetTab = "markdown" | "html" | "url" | "svg";

type RowKind = "custom" | "provider" | "live";

interface RowItemState {
  uid: number;
  kind: RowKind;
  label: string;
  value: string;
  icon: string;
  provider: string;
  metric: string;
  params: Record<string, string>;
  liveId: string;
}

const MAX_ROW_ITEMS = 20;

const WEIGHTS = [400, 500, 600, 700, 800];

const FONT_OPTIONS = FONT_KEYS.map((key) => ({ value: key, label: FONT_LABELS[key] }));

const ANIMATION_OPTIONS: Array<{ id: BadgeAnimation; name: string; description: string }> = [
  { id: "none", name: "None", description: "Static SVG only. Maximum compatibility." },
  { id: "pulse", name: "Pulse", description: "Soft status pulse over the value section." },
  { id: "count", name: "Value reveal", description: "The value slides in on load or refresh." },
  { id: "shine", name: "Shine", description: "A light sweep crosses the badge." },
  { id: "gradient", name: "Gradient", description: "Animated gradient stops, or a soft light sweep." },
  { id: "loading", name: "Loading", description: "Continuous shimmer sweep." },
  { id: "icon", name: "Icon", description: "The icon gently pulses in scale." },
];

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function initialConfig(theme: ThemeName, animation: BadgeAnimation, sample?: ThemeDefinition["sample"]): BadgeConfig {
  const definition = themesFallback(theme);
  const chosen = sample ?? definition.sample;
  return {
    ...themeStyleConfig(theme),
    theme,
    label: chosen.label,
    value: chosen.value,
    icon: chosen.icon,
    animation,
  };
}

/** Local copy of theme samples so the component does not import the full theme map. */
function themesFallback(theme: ThemeName): { sample: ThemeDefinition["sample"] } {
  switch (theme) {
    case "minimal":
      return { sample: { label: "coverage", value: "98.4%", icon: "shield-check" } };
    case "flat":
      return { sample: { label: "build", value: "passing", icon: "check" } };
    case "glass":
      return { sample: { label: "latency", value: "42ms", icon: "gauge" } };
    case "gradient":
      return { sample: { label: "stars", value: "12.8k", icon: "star" } };
    case "classic":
      return { sample: { label: "version", value: "v2.4.0", icon: "tag" } };
    default:
      return { sample: { label: "downloads", value: "361", icon: "download" } };
  }
}

function stripUndefined<T extends object>(input: T): Partial<T> {
  const out: Partial<T> = {};
  for (const [key, value] of Object.entries(input)) {
    if (value !== undefined) (out as Record<string, unknown>)[key] = value;
  }
  return out;
}

/** Fill in theme defaults so every control shows the real value. */
function normalizeConfig(input: BadgeConfig): BadgeConfig {
  const theme = input.theme ?? "premium-dark";
  return {
    ...themeStyleConfig(theme),
    ...stripUndefined(input),
    theme,
    label: input.label ?? "",
    value: input.value ?? "",
  } as BadgeConfig;
}

function defaultSource(providers: ProviderMeta[], providerId?: string, metricId?: string): SourceState {
  const provider =
    providers.find((item) => item.id === providerId) ??
    providers.find((item) => item.id === "github") ??
    providers[0];
  if (!provider) return { provider: "github", metric: "stars", params: {} };
  const metric = provider.metrics.find((item) => item.id === metricId) ?? provider.metrics[0];
  const params: Record<string, string> = {};
  if (metric) {
    for (const param of metric.params) params[param.name] = param.example ?? "";
  }
  return { provider: provider.id, metric: metric?.id ?? "", params };
}

function providerRowItem(providers: ProviderMeta[], providerId: string, metricId?: string): SourceState {
  return defaultSource(providers, providerId, metricId);
}

function makeRowItem(uid: number, kind: RowKind, providers: ProviderMeta[]): RowItemState {
  const base: RowItemState = {
    uid,
    kind,
    label: "",
    value: "",
    icon: "star",
    provider: "github",
    metric: "stars",
    params: {},
    liveId: "",
  };
  if (kind === "custom") return { ...base, label: "downloads", value: "361", icon: "download" };
  if (kind === "provider") {
    const source = providerRowItem(providers, "github");
    return { ...base, provider: source.provider, metric: source.metric, params: source.params };
  }
  return base;
}

function defaultRowItems(providers: ProviderMeta[]): RowItemState[] {
  const npm = providerRowItem(providers, "npm", "version");
  return [
    { ...makeRowItem(1, "custom", providers), label: "downloads", value: "361", icon: "download" },
    { ...makeRowItem(2, "custom", providers), label: "build", value: "passing", icon: "workflow" },
    { ...makeRowItem(3, "provider", providers) },
    {
      ...makeRowItem(4, "provider", providers),
      provider: npm.provider,
      metric: npm.metric,
      params: npm.params,
    },
    { ...makeRowItem(5, "custom", providers), label: "uptime", value: "up", icon: "activity" },
  ];
}

function toRowInput(item: RowItemState): BadgeRowItemInput {
  if (item.kind === "live") return { liveId: item.liveId.trim() };
  if (item.kind === "provider") {
    return {
      provider: item.provider,
      metric: item.metric,
      params: item.params,
      label: item.label.trim() || undefined,
    };
  }
  return { label: item.label, value: item.value, icon: item.icon.trim() || undefined };
}

export function Editor({ providers, icons, themes }: EditorProps) {
  const searchParams = useSearchParams();

  const [mounted, setMounted] = React.useState(false);
  const [mode, setMode] = React.useState<Mode>("design");
  const [tab, setTab] = React.useState("design");
  const [config, setConfig] = React.useState<BadgeConfig>(() => initialConfig("premium-dark", "none"));
  const [liveLabel, setLiveLabel] = React.useState("");
  const [source, setSource] = React.useState<SourceState>(() => defaultSource(providers));
  const [liveSvg, setLiveSvg] = React.useState("");
  const [liveError, setLiveError] = React.useState<string | null>(null);
  const [liveStatus, setLiveStatus] = React.useState<number | null>(null);
  const [liveLoading, setLiveLoading] = React.useState(false);
  const [tick, setTick] = React.useState(0);
  const [autoRefresh, setAutoRefresh] = React.useState(false);
  const [refreshSeconds, setRefreshSeconds] = React.useState(300);
  const [savedId, setSavedId] = React.useState<string | null>(null);
  const [badgeName, setBadgeName] = React.useState("");
  const [saveState, setSaveState] = React.useState<"idle" | "saving" | "saved" | "error">("idle");
  const [saveMessage, setSaveMessage] = React.useState("");
  const [snippetTab, setSnippetTab] = React.useState<SnippetTab>("markdown");
  const [baseUrl, setBaseUrl] = React.useState("");
  const rowUidRef = React.useRef(100);
  const [rowItems, setRowItems] = React.useState<RowItemState[]>(() => defaultRowItems(providers));
  const [rowSvg, setRowSvg] = React.useState("");
  const [rowLoading, setRowLoading] = React.useState(false);
  const [rowError, setRowError] = React.useState<string | null>(null);
  const [badgeGap, setBadgeGap] = React.useState(8);
  const [rowGapValue, setRowGapValue] = React.useState(6);
  const [rowCols, setRowCols] = React.useState(0);

  const provider = providers.find((item) => item.id === source.provider) ?? providers[0];
  const metric: MetricMeta | undefined = provider
    ? provider.metrics.find((item) => item.id === source.metric) ?? provider.metrics[0]
    : undefined;

  const update = React.useCallback((patch: Partial<BadgeConfig>) => {
    setConfig((current) => ({ ...current, ...patch }));
  }, []);

  // -------------------------------------------------------------------------
  // Mount: settings, query prefill, saved badge loading
  // -------------------------------------------------------------------------
  React.useEffect(() => {
    const settings = getSettings();
    setRefreshSeconds(settings.refreshSeconds);
    setBaseUrl(getBaseUrl());
    const hasPrefill = Boolean(searchParams.get("badge") || searchParams.get("provider"));
    if (!hasPrefill) {
      const customKeys = ["label", "value", "icon", "theme", "valueColor", "labelColor", "labelTextColor", "valueTextColor", "animation", "gradientFrom", "gradientTo"];
      const hasCustom = customKeys.some((key) => searchParams.get(key) !== null);
      if (!hasCustom) {
        setConfig(initialConfig(settings.defaultTheme, settings.defaultAnimation));
      } else {
        const themeParam = searchParams.get("theme");
        const theme: ThemeName = themes.some((item) => item.id === themeParam)
          ? (themeParam as ThemeName)
          : settings.defaultTheme;
        const base = initialConfig(theme, settings.defaultAnimation);
        const hex = (key: string) => {
          const raw = searchParams.get(key);
          return raw && /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(raw) ? raw.toUpperCase() : undefined;
        };
        const animationParam = searchParams.get("animation");
        setConfig({
          ...base,
          label: searchParams.get("label") ?? base.label,
          value: searchParams.get("value") ?? base.value,
          icon: searchParams.has("icon") ? resolveIconId(searchParams.get("icon")) : base.icon,
          valueColor: hex("valueColor") ?? base.valueColor,
          labelColor: hex("labelColor") ?? base.labelColor,
          labelTextColor: hex("labelTextColor") ?? base.labelTextColor,
          valueTextColor: hex("valueTextColor") ?? base.valueTextColor,
          animation:
            animationParam && ["none", "pulse", "shine", "count", "gradient", "loading", "icon"].includes(animationParam)
              ? (animationParam as BadgeAnimation)
              : base.animation,
          gradientFrom: hex("gradientFrom") ?? base.gradientFrom,
          gradientTo: hex("gradientTo") ?? base.gradientTo,
        });
      }
    }
    if (searchParams.get("tab")) setTab(searchParams.get("tab") as string);
    if (searchParams.get("mode") === "row" || searchParams.get("tab") === "row") setMode("row");
    setMounted(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  React.useEffect(() => {
    const providerId = searchParams.get("provider");
    if (!providerId) return;
    const found = providers.find((item) => item.id === providerId);
    if (!found) return;
    const metricId = searchParams.get("metric") ?? undefined;
    const next = defaultSource(providers, found.id, metricId);
    const selected = found.metrics.find((item) => item.id === next.metric);
    if (selected) {
      for (const param of selected.params) {
        const fromQuery = searchParams.get(param.name);
        if (fromQuery !== null) next.params[param.name] = fromQuery;
      }
    }
    setSource(next);
    setMode("live");
    setTab("live");
  }, [searchParams, providers]);

  React.useEffect(() => {
    const badgeId = searchParams.get("badge");
    if (!badgeId) return;
    let cancelled = false;
    fetch(`/api/v1/badges/${encodeURIComponent(badgeId)}`, {
      headers: { "X-Workspace-Token": getWorkspaceToken() },
    })
      .then(async (response) => {
        const data = (await response.json().catch(() => ({}))) as { badge?: { id: string; name: string; refreshSeconds: number; definition: { config: BadgeConfig; source?: SourceState | null } }; error?: string };
        if (!response.ok || !data.badge) throw new Error(data.error ?? "Badge not found");
        if (cancelled) return;
        const badge = data.badge;
        const normalized = normalizeConfig(badge.definition.config ?? { label: "", value: "" });
        setSavedId(badge.id);
        setBadgeName(badge.name ?? "");
        setRefreshSeconds(badge.refreshSeconds ?? 300);
        setConfig(normalized);
        if (badge.definition.source) {
          setMode("live");
          setTab("live");
          setSource({
            provider: badge.definition.source.provider,
            metric: badge.definition.source.metric,
            params: { ...badge.definition.source.params },
          });
          setLiveLabel(normalized.label ?? "");
        }
        setSaveState("idle");
        setSaveMessage("");
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setSaveState("error");
        setSaveMessage(error instanceof Error ? error.message : "Saved badge could not be loaded.");
      });
    return () => {
      cancelled = true;
    };
  }, [searchParams]);

  // -------------------------------------------------------------------------
  // Derived URLs, preview and snippets
  // -------------------------------------------------------------------------
  const designUrl = React.useMemo(() => buildCustomBadgeUrl(baseUrl, config), [baseUrl, config]);

  const liveUrlData = React.useMemo(() => {
    if (!provider || !metric) return null;
    const style: BadgeConfig = { ...config, label: liveLabel, value: "" };
    return buildProviderBadgeUrl(baseUrl, {
      provider: provider.id,
      metric: metric.id,
      params: source.params,
      style,
      metricMeta: metric,
    });
  }, [baseUrl, provider, metric, source.params, config, liveLabel]);

  const rowUrlData = React.useMemo(
    () =>
      buildBadgeRowUrl(baseUrl, rowItems.map(toRowInput), {
        style: { theme: config.theme ?? "premium-dark", height: config.height },
        gap: badgeGap,
        rowGap: rowGapValue,
        cols: rowCols,
      }),
    [baseUrl, rowItems, config.theme, config.height, badgeGap, rowGapValue, rowCols],
  );

  const livePath = liveUrlData?.path ?? "";
  const rowPath = rowUrlData.path;
  const absoluteUrl =
    mode === "design" ? designUrl.url : mode === "row" ? rowUrlData.url : liveUrlData?.url ?? "";
  const requestPath = mode === "design" ? designUrl.path : mode === "row" ? rowPath : livePath;

  const designSvg = React.useMemo(() => {
    if (mode !== "design") return "";
    try {
      return renderBadge(config);
    } catch {
      return "";
    }
  }, [mode, config]);

  const previewSvg = mode === "design" ? designSvg : mode === "row" ? rowSvg : liveSvg;

  // Row preview comes from the production row endpoint: one SVG, one request.
  React.useEffect(() => {
    if (mode !== "row" || !rowPath) return;
    const controller = new AbortController();
    setRowLoading(true);
    const timer = setTimeout(async () => {
      try {
        const separator = rowPath.includes("?") ? "&" : "?";
        const response = await fetch(`${rowPath}${separator}_=${tick}`, {
          signal: controller.signal,
          cache: "no-store",
        });
        setRowSvg(await response.text());
        setRowError(response.ok ? null : `API returned ${response.status}`);
      } catch (error) {
        if ((error as Error).name !== "AbortError") setRowError("Could not reach the badge API.");
      } finally {
        setRowLoading(false);
      }
    }, 220);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [mode, rowPath, tick]);

  // Live preview always comes from the production API endpoint.
  React.useEffect(() => {
    if (mode !== "live" || !livePath) return;
    const controller = new AbortController();
    setLiveLoading(true);
    const timer = setTimeout(async () => {
      try {
        const separator = livePath.includes("?") ? "&" : "?";
        const response = await fetch(`${livePath}${separator}_=${tick}`, {
          signal: controller.signal,
          cache: "no-store",
        });
        const text = await response.text();
        setLiveSvg(text);
        setLiveStatus(response.status);
        setLiveError(
          response.ok
            ? null
            : `API returned ${response.status}${response.status === 429 ? " (rate limited)" : ""}`,
        );
      } catch (error) {
        if ((error as Error).name !== "AbortError") {
          setLiveError("Could not reach the badge API.");
        }
      } finally {
        setLiveLoading(false);
      }
    }, 220);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [mode, livePath, tick]);

  React.useEffect(() => {
    if (mode !== "live" || !autoRefresh) return;
    const interval = setInterval(() => setTick((value) => value + 1), Math.max(15, refreshSeconds) * 1000);
    return () => clearInterval(interval);
  }, [mode, autoRefresh, refreshSeconds]);

  // Live updates: subscribe to saved badge change events (SSE) while editing a saved live badge.
  React.useEffect(() => {
    if (!savedId || mode !== "live") return;
    const controller = new AbortController();
    let active = true;
    (async () => {
      try {
        const response = await fetch(`/api/v1/badge/live/${savedId}/events`, {
          headers: { "X-Workspace-Token": getWorkspaceToken() },
          signal: controller.signal,
          cache: "no-store",
        });
        if (!response.ok || !response.body) return;
        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";
        while (active) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          let index = buffer.indexOf("\n\n");
          while (index !== -1) {
            const chunk = buffer.slice(0, index);
            buffer = buffer.slice(index + 2);
            if (chunk.includes("event: update")) {
              setTick((value) => value + 1);
            } else if (chunk.includes("event: deleted")) {
              setSavedId(null);
              setSaveMessage("This saved badge was deleted.");
            }
            index = buffer.indexOf("\n\n");
          }
        }
      } catch {
        // Stream closed or not authorized. Manual refresh still works.
      }
    })();
    return () => {
      active = false;
      controller.abort();
    };
  }, [savedId, mode]);

  const alt =
    mode === "row"
      ? `Badges: ${rowItems
          .map((item) =>
            item.kind === "custom"
              ? `${item.label} ${item.value}`.trim()
              : item.kind === "provider"
                ? item.label.trim() || `${item.provider} ${item.metric}`
                : "live badge",
          )
          .filter(Boolean)
          .join(", ")
          .slice(0, 120)}`
      : mode === "live"
        ? liveLabel.trim() || `${provider?.name ?? "Live"} ${metric?.name ?? ""}`.trim() || "badge"
        : badgeAltText(config.label, config.value);

  const snippets: Record<SnippetTab, string> = {
    markdown: markdownSnippet(alt, absoluteUrl),
    html: htmlSnippet(alt, absoluteUrl),
    url: absoluteUrl,
    svg: previewSvg,
  };

  const themePreviews = React.useMemo(() => {
    const map: Record<string, string> = {};
    for (const theme of themes) {
      map[theme.id] = renderBadge({
        theme: theme.id,
        label: theme.sample.label,
        value: theme.sample.value,
        icon: theme.sample.icon,
      });
    }
    return map;
  }, [themes]);

  // -------------------------------------------------------------------------
  // Actions
  // -------------------------------------------------------------------------
  const applyTheme = (theme: ThemeName) => {
    const base = initialConfig(theme, config.animation ?? "none");
    setConfig((current) => ({
      ...base,
      label: current.label ?? base.label,
      value: current.value ?? base.value,
      icon: current.icon,
      iconPosition: current.iconPosition ?? base.iconPosition,
      height: current.height ?? base.height,
      padding: current.padding,
      gap: current.gap,
      iconSize: current.iconSize,
      labelFontSize: current.labelFontSize,
      valueFontSize: current.valueFontSize,
      animation: current.animation,
      animationSpeed: current.animationSpeed,
    }));
  };

  const setHeight = (next: number) => {
    const previous = config.height ?? 28;
    if (next === previous || previous <= 0) {
      update({ height: next });
      return;
    }
    const ratio = next / previous;
    const scale = (value: number | undefined, fallback: number, min: number, max: number) =>
      Math.min(max, Math.max(min, round2((value ?? fallback) * ratio)));
    update({
      height: next,
      labelFontSize: scale(config.labelFontSize, 10.5, 6, 24),
      valueFontSize: scale(config.valueFontSize, 11.5, 6, 24),
      iconSize: scale(config.iconSize, 14, 8, 52),
      padding: scale(config.padding, 10, 2, 20),
      gap: scale(config.gap, 6, 0, 12),
    });
  };

  const resetConfiguration = () => {
    const settings = getSettings();
    setConfig(initialConfig(settings.defaultTheme, settings.defaultAnimation));
    setLiveLabel("");
    setSavedId(null);
    setBadgeName("");
    setSaveState("idle");
    setSaveMessage("Configuration reset to defaults.");
  };

  const updateRowItem = React.useCallback((uid: number, patch: Partial<RowItemState>) => {
    setRowItems((list) => list.map((item) => (item.uid === uid ? { ...item, ...patch } : item)));
  }, []);

  const moveRowItem = (index: number, direction: -1 | 1) => {
    setRowItems((list) => {
      const nextIndex = index + direction;
      if (nextIndex < 0 || nextIndex >= list.length) return list;
      const next = [...list];
      const [moved] = next.splice(index, 1);
      next.splice(nextIndex, 0, moved as RowItemState);
      return next;
    });
  };

  const setRowProvider = (item: RowItemState, providerId: string) => {
    const source = providerRowItem(providers, providerId);
    updateRowItem(item.uid, { provider: source.provider, metric: source.metric, params: source.params });
  };

  const addRowItem = (kind: RowKind) => {
    if (rowItems.length >= MAX_ROW_ITEMS) return;
    rowUidRef.current += 1;
    setRowItems((list) => [...list, makeRowItem(rowUidRef.current, kind, providers)]);
  };

  const downloadSvg = () => {
    if (!previewSvg) return;
    const blob = new Blob([previewSvg], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `${slugify(badgeName || config.label || "badge")}.svg`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const saveBadge = async () => {
    if (!mounted) return;
    setSaveState("saving");
    setSaveMessage("");
    const isLive = mode === "live" && provider && metric;
    const cleanParams: Record<string, string> = {};
    if (isLive) {
      for (const [key, value] of Object.entries(source.params)) {
        if (value !== "") cleanParams[key] = value;
      }
    }
    const definition = isLive
      ? {
          config: { ...config, label: liveLabel, value: "" },
          source: { provider: provider.id, metric: metric.id, params: cleanParams },
        }
      : { config, source: null };
    const name =
      badgeName.trim() ||
      (isLive ? `${provider.name} ${metric.name}`.trim() : config.label || config.value || "Badge");
    try {
      const endpoint = savedId ? `/api/v1/badges/${encodeURIComponent(savedId)}` : "/api/v1/badges";
      const response = await fetch(endpoint, {
        method: savedId ? "PATCH" : "POST",
        headers: workspaceHeaders(),
        body: JSON.stringify({ name, definition, refreshSeconds }),
      });
      const data = (await response.json().catch(() => ({}))) as { badge?: { id: string }; error?: string };
      if (!response.ok || !data.badge) throw new Error(data.error ?? `Request failed (${response.status})`);
      setSavedId(data.badge.id);
      setBadgeName(name);
      setSaveState("saved");
      setSaveMessage(savedId ? "Saved badge updated." : "Badge saved. Find it on your dashboard.");
    } catch (error) {
      setSaveState("error");
      setSaveMessage(error instanceof Error ? error.message : "Could not save the badge.");
    }
  };

  const gradientEnabled = Boolean(config.gradientFrom && config.gradientTo);

  // The combined library can contain the same id in both icon sets (e.g.
  // "github"); the datalist only needs each id once.
  const rowIconOptions = icons.filter(
    (icon, index, arr) => arr.findIndex((other) => other.id === icon.id) === index,
  );

  const rowPanel = (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <SectionTitle description="Every badge below is rendered into ONE SVG by the row endpoint: one URL, one CDN cache entry, one request — instead of one image per badge.">
          Badges in this row
        </SectionTitle>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-primary/40 bg-primary/10 px-2.5 py-1 text-[11px] font-medium text-foreground">
          {rowItems.length} badges · 1 request
        </span>
      </div>

      <datalist id="row-icon-options">
        {rowIconOptions.map((icon) => (
          <option key={icon.id} value={icon.id} />
        ))}
      </datalist>

      <div className="space-y-3">
        {rowItems.map((item, index) => {
          const itemProvider = providers.find((entry) => entry.id === item.provider) ?? providers[0];
          const itemMetric =
            itemProvider?.metrics.find((entry) => entry.id === item.metric) ?? itemProvider?.metrics[0];
          return (
            <div key={item.uid} className="space-y-3 rounded-lg border border-border bg-background/40 p-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-[11px] text-muted-foreground">#{index + 1}</span>
                <Select
                  value={item.kind}
                  onChange={(event) => {
                    const kind = event.target.value as RowKind;
                    const fresh = makeRowItem(rowUidRef.current + 1, kind, providers);
                    updateRowItem(item.uid, {
                      kind,
                      label: kind === "custom" ? item.label || fresh.label : item.label,
                      icon: kind === "custom" ? item.icon || fresh.icon : item.icon,
                      provider: fresh.provider,
                      metric: fresh.metric,
                      params: fresh.params,
                    });
                  }}
                  aria-label={`Badge ${index + 1} type`}
                  className="w-[160px] flex-1 sm:flex-none"
                >
                  <option value="custom">Custom badge</option>
                  <option value="provider">Live provider</option>
                  <option value="live">Saved badge</option>
                </Select>
                <div className="ml-auto flex items-center gap-1">
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8"
                    disabled={index === 0}
                    onClick={() => moveRowItem(index, -1)}
                    aria-label={`Move badge ${index + 1} earlier`}
                  >
                    <ChevronUp className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8"
                    disabled={index === rowItems.length - 1}
                    onClick={() => moveRowItem(index, 1)}
                    aria-label={`Move badge ${index + 1} later`}
                  >
                    <ChevronDown className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 text-destructive hover:bg-destructive/10 hover:text-destructive"
                    disabled={rowItems.length <= 1}
                    onClick={() => setRowItems((list) => list.filter((entry) => entry.uid !== item.uid))}
                    aria-label={`Remove badge ${index + 1}`}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>

              {item.kind === "custom" ? (
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="Label">
                    <Input value={item.label} maxLength={48} onChange={(e) => updateRowItem(item.uid, { label: e.target.value })} placeholder="downloads" />
                  </Field>
                  <Field label="Value">
                    <Input value={item.value} maxLength={80} onChange={(e) => updateRowItem(item.uid, { value: e.target.value })} placeholder="361" />
                  </Field>
                  <Field label="Icon id" hint="Leave empty for no icon. Type to search 130+ icons.">
                    <Input
                      value={item.icon}
                      list="row-icon-options"
                      spellCheck={false}
                      onChange={(e) => updateRowItem(item.uid, { icon: e.target.value })}
                      placeholder="download"
                      className="font-mono text-xs"
                    />
                  </Field>
                </div>
              ) : null}

              {item.kind === "provider" ? (
                <div className="space-y-3">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label="Provider">
                      <Select value={item.provider} onChange={(e) => setRowProvider(item, e.target.value)}>
                        {providers.map((entry) => (
                          <option key={entry.id} value={entry.id}>
                            {entry.name}
                          </option>
                        ))}
                      </Select>
                    </Field>
                    <Field label="Metric">
                      <Select
                        value={item.metric}
                        onChange={(e) => {
                          const source = providerRowItem(providers, item.provider, e.target.value);
                          updateRowItem(item.uid, { metric: source.metric, params: source.params });
                        }}
                      >
                        {(itemProvider?.metrics ?? []).map((entry) => (
                          <option key={entry.id} value={entry.id}>
                            {entry.name}
                          </option>
                        ))}
                      </Select>
                    </Field>
                  </div>
                  {itemMetric && itemMetric.params.length > 0 ? (
                    <div className="grid gap-3 sm:grid-cols-2">
                      {itemMetric.params.map((param) => (
                        <Field key={param.name} label={param.name} hint={param.description}>
                          <Input
                            value={item.params[param.name] ?? ""}
                            placeholder={param.example}
                            spellCheck={false}
                            onChange={(e) =>
                              updateRowItem(item.uid, {
                                params: { ...item.params, [param.name]: e.target.value },
                              })
                            }
                          />
                        </Field>
                      ))}
                    </div>
                  ) : null}
                  <Field label="Label override" hint="Optional. Empty uses the provider's label.">
                    <Input value={item.label} maxLength={48} onChange={(e) => updateRowItem(item.uid, { label: e.target.value })} placeholder={itemMetric?.defaultLabel ?? "automatic"} />
                  </Field>
                </div>
              ) : null}

              {item.kind === "live" ? (
                <Field label="Saved badge id" hint="Create one in Design/Live mode, then paste its id from the dashboard.">
                  <Input
                    value={item.liveId}
                    spellCheck={false}
                    onChange={(e) => updateRowItem(item.uid, { liveId: e.target.value })}
                    placeholder="saved badge id"
                    className="font-mono text-xs"
                  />
                </Field>
              ) : null}
            </div>
          );
        })}
      </div>

      <div className="flex flex-wrap gap-2">
        <Button variant="outline" size="sm" onClick={() => addRowItem("custom")} disabled={rowItems.length >= MAX_ROW_ITEMS}>
          <Plus className="h-3.5 w-3.5" /> Custom badge
        </Button>
        <Button variant="outline" size="sm" onClick={() => addRowItem("provider")} disabled={rowItems.length >= MAX_ROW_ITEMS}>
          <Plus className="h-3.5 w-3.5" /> Provider badge
        </Button>
        <Button variant="outline" size="sm" onClick={() => addRowItem("live")} disabled={rowItems.length >= MAX_ROW_ITEMS}>
          <Plus className="h-3.5 w-3.5" /> Saved badge
        </Button>
        <span className="self-center text-[11px] text-muted-foreground">
          {rowItems.length}/{MAX_ROW_ITEMS}
        </span>
      </div>

      <div className="space-y-3 border-t border-border pt-5">
        <SectionTitle description="Shared by every badge in the row. Per-badge colors and icons stay on each item.">
          Row layout and style
        </SectionTitle>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Shared theme">
            <Select
              value={config.theme ?? "premium-dark"}
              onChange={(e) => applyTheme(e.target.value as ThemeName)}
            >
              {themes.map((theme) => (
                <option key={theme.id} value={theme.id}>
                  {theme.name}
                </option>
              ))}
            </Select>
          </Field>
          <NumberField label="Badge height" value={config.height ?? 28} min={16} max={56} unit="px" onChange={setHeight} />
          <NumberField label="Gap between badges" value={badgeGap} min={0} max={32} unit="px" onChange={setBadgeGap} />
          <NumberField label="Gap between rows" value={rowGapValue} min={0} max={32} unit="px" onChange={setRowGapValue} />
          <NumberField
            label="Badges per row"
            value={rowCols}
            min={0}
            max={MAX_ROW_ITEMS}
            hint="0 = one single row. Use a smaller number so the strip wraps neatly on phones."
            onChange={setRowCols}
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setMode("row");
              setTick((value) => value + 1);
            }}
          >
            <RefreshCw className="h-3.5 w-3.5" /> Refresh preview
          </Button>
        </div>
        <p className="rounded-lg border border-border bg-background/40 p-3 text-xs leading-relaxed text-muted-foreground">
          One Markdown line replaces one image tag per badge. The row has a single ETag and is cached as a
          single CDN entry (freshest item wins), so GitHub&apos;s image proxy and your visitors each fetch it
          once — your badge origin is not involved at all on cache hits.
        </p>
      </div>
    </div>
  );

  // -------------------------------------------------------------------------
  // Render
  // -------------------------------------------------------------------------
  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 sm:py-10 lg:px-8">
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-[clamp(1.6rem,4vw,2.25rem)] font-semibold leading-tight tracking-tight">Badge editor</h1>
          <p className="mt-1 max-w-xl text-sm text-muted-foreground">
            Design a badge by hand, connect live data, or combine up to 20 badges into one row URL —
            one request instead of one per badge.
          </p>
        </div>
        <div className="inline-flex w-full shrink-0 rounded-lg border border-border bg-secondary/50 p-1 sm:w-auto" role="group" aria-label="Editor mode">
          {(["design", "live", "row"] as const).map((option) => (
            <button
              key={option}
              type="button"
              aria-pressed={mode === option}
              onClick={() => {
                setMode(option);
                if (option === "live" && !metric) setSource(defaultSource(providers));
              }}
              className={cn(
                "min-h-9 flex-1 rounded-md px-3 py-1.5 text-xs font-medium transition-colors sm:flex-none",
                mode === option ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {option === "design" ? "Design" : option === "live" ? "Live data" : "Badge row"}
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)]">
        {/* Left column: preview, actions, snippets */}
        <div className="space-y-4 lg:sticky lg:top-20 lg:self-start">
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center justify-between gap-2 pb-3">
                <span className="text-xs font-medium text-muted-foreground">
                  {mode === "design" ? "Live preview" : mode === "row" ? "Badge row preview" : "Live data preview"}
                </span>
                <span className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                  {mode === "row" ? (
                    rowLoading ? (
                      <>
                        <Loader2 className="h-3 w-3 animate-spin" /> Fetching row
                      </>
                    ) : rowError ? (
                      <span className="text-destructive">{rowError}</span>
                    ) : (
                      <>
                        <span className="h-1.5 w-1.5 rounded-full bg-primary" />
                        1 request · HTTP 200
                      </>
                    )
                  ) : mode === "live" ? (
                    liveLoading ? (
                      <>
                        <Loader2 className="h-3 w-3 animate-spin" /> Fetching
                      </>
                    ) : liveError ? (
                      <span className="text-destructive">{liveError}</span>
                    ) : (
                      <>
                        <span className="h-1.5 w-1.5 rounded-full bg-primary" />
                        HTTP {liveStatus ?? 200}
                      </>
                    )
                  ) : (
                    <>
                      <span className="h-1.5 w-1.5 rounded-full bg-primary" />
                      Production SVG renderer
                    </>
                  )}
                </span>
              </div>
              <div className="flex min-h-[168px] items-center justify-center overflow-x-auto rounded-lg border border-border bg-dots p-4 scrollbar-thin sm:p-6">
                {previewSvg ? (
                  <div
                    className={cn(
                      "[&>svg]:block [&>svg]:h-auto",
                      mode === "row" ? "mx-auto [&>svg]:max-w-none" : "max-w-full [&>svg]:max-w-full",
                    )}
                    dangerouslySetInnerHTML={{ __html: previewSvg }}
                  />
                ) : (
                  <span className="text-sm text-muted-foreground">
                    {mode === "live" || mode === "row" ? "Waiting for live data..." : "Preview unavailable"}
                  </span>
                )}
              </div>
              <p className="mt-3 break-all font-mono text-[11px] leading-relaxed text-muted-foreground">
                {requestPath}
              </p>
            </CardContent>
          </Card>

          <div className="flex flex-wrap gap-2">
            <CopyButton text={previewSvg} label="Copy SVG" variant="secondary" disabled={!previewSvg} />
            <CopyButton text={snippets.markdown} label="Copy Markdown" variant="outline" disabled={!absoluteUrl} />
            <CopyButton text={snippets.html} label="Copy HTML" variant="outline" disabled={!absoluteUrl} />
            <Button variant="outline" size="sm" onClick={downloadSvg} disabled={!previewSvg}>
              <Download className="h-3.5 w-3.5" /> Download SVG
            </Button>
            <Button variant="ghost" size="sm" onClick={resetConfiguration}>
              <RotateCcw className="h-3.5 w-3.5" /> Reset
            </Button>
          </div>

          {mode === "row" ? (
            <div className="rounded-xl border border-primary/30 bg-primary/5 p-4 text-xs leading-relaxed text-muted-foreground">
              <span className="font-medium text-foreground">Rows are just URLs — nothing to save.</span> Copy the
              Markdown below and paste it into your README. To include a live badge, save it first (Design or
              Live data mode), then add it here by its saved id.
            </div>
          ) : (
          <div className="space-y-2 rounded-xl border border-border bg-card/60 p-4">
            <div className="flex flex-col gap-2 sm:flex-row">
              <Input
                value={badgeName}
                onChange={(event) => setBadgeName(event.target.value)}
                placeholder="Badge name"
                aria-label="Badge name"
                maxLength={60}
                className="h-9"
              />
              <Button onClick={saveBadge} disabled={saveState === "saving"} className="shrink-0">
                {saveState === "saving" ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Save className="h-4 w-4" />
                )}
                {savedId ? "Update saved badge" : "Save badge"}
              </Button>
            </div>
            {saveMessage ? (
              <p className={cn("text-xs", saveState === "error" ? "text-destructive" : "text-muted-foreground")}>
                {saveMessage}
              </p>
            ) : (
              <p className="text-xs text-muted-foreground">
                Saved badges are stored under your private workspace token in this browser.
              </p>
            )}
            {savedId ? (
              <p className="break-all text-[11px] text-muted-foreground">
                Live URL:{" "}
                <code className="font-mono text-foreground">
                  {baseUrl}/api/v1/badge/live/{savedId}.svg
                </code>
              </p>
            ) : null}
          </div>
          )}

          <Card>
            <CardContent className="space-y-2 p-4">
              <div className="flex items-center justify-between gap-2">
                <div className="inline-flex rounded-md border border-border bg-secondary/50 p-0.5" role="tablist" aria-label="Embed format">
                  {(["markdown", "html", "url", "svg"] as const).map((option) => (
                    <button
                      key={option}
                      type="button"
                      role="tab"
                      aria-selected={snippetTab === option}
                      onClick={() => setSnippetTab(option)}
                      className={cn(
                        "rounded px-2.5 py-1 text-[11px] font-medium transition-colors",
                        snippetTab === option
                          ? "bg-background text-foreground"
                          : "text-muted-foreground hover:text-foreground",
                      )}
                    >
                      {option === "svg" ? "SVG" : option}
                    </button>
                  ))}
                </div>
                <CopyButton text={snippets[snippetTab]} label="Copy" size="sm" variant="outline" />
              </div>
              <pre className="max-h-36 overflow-auto whitespace-pre-wrap break-all rounded-md border border-border bg-background/60 p-3 font-mono text-[11px] leading-relaxed text-muted-foreground scrollbar-thin">
                {snippets[snippetTab] || "No output yet."}
              </pre>
            </CardContent>
          </Card>
        </div>

        {/* Right column: controls */}
        <div className="rounded-xl border border-border bg-card/60 p-4 sm:p-5">
          {mode === "row" ? (
            rowPanel
          ) : (
          <Tabs value={tab} onValueChange={setTab}>
            <TabsList className="w-full justify-start">
              <TabsTrigger value="design">Design</TabsTrigger>
              <TabsTrigger value="content">Content and icon</TabsTrigger>
              <TabsTrigger value="type">Typography</TabsTrigger>
              <TabsTrigger value="motion">Motion</TabsTrigger>
              <TabsTrigger value="live">Live data</TabsTrigger>
            </TabsList>

            <div className="space-y-6 pt-5">
              {/* Design */}
              <TabsContent value="design" className="space-y-6">
                <div className="space-y-3">
                  <SectionTitle description="Themes set colors, border, sheen and base typography.">Theme</SectionTitle>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                    {themes.map((theme) => (
                      <button
                        key={theme.id}
                        type="button"
                        title={theme.description}
                        aria-pressed={(config.theme ?? "premium-dark") === theme.id}
                        onClick={() => applyTheme(theme.id)}
                        className={cn(
                          "flex flex-col items-start gap-2 rounded-lg border border-border bg-background/40 p-2.5 text-left transition-colors hover:border-primary/50",
                          (config.theme ?? "premium-dark") === theme.id && "border-primary/70 bg-primary/10",
                        )}
                      >
                        <span
                          className="pointer-events-none block origin-left scale-[0.78] [&>svg]:block"
                          dangerouslySetInnerHTML={{ __html: themePreviews[theme.id] ?? "" }}
                        />
                        <span className="text-[11px] font-medium text-muted-foreground">{theme.name}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-3">
                  <SectionTitle description="Label and value backgrounds, plus text colors.">Colors</SectionTitle>
                  <Row>
                    <ColorField label="Label background" value={config.labelColor ?? "#151922"} onChange={(value) => update({ labelColor: value })} />
                    <ColorField label="Value background" value={config.valueColor ?? "#149B6B"} onChange={(value) => update({ valueColor: value })} />
                  </Row>
                  <Row>
                    <ColorField label="Label text" value={config.labelTextColor ?? "#A7B0BE"} onChange={(value) => update({ labelTextColor: value })} />
                    <ColorField label="Value text" value={config.valueTextColor ?? "#FFFFFF"} onChange={(value) => update({ valueTextColor: value })} />
                  </Row>
                </div>

                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-3 rounded-lg border border-border bg-background/40 p-3">
                    <div>
                      <div className="text-sm font-medium">Gradient fill</div>
                      <div className="text-xs text-muted-foreground">Apply a gradient to the value, label or both sections.</div>
                    </div>
                    <Switch
                      checked={gradientEnabled}
                      onCheckedChange={(enabled) =>
                        update(
                          enabled
                            ? {
                                gradientFrom: config.gradientFrom || "#8B5CF6",
                                gradientTo: config.gradientTo || "#EC4899",
                                gradientAngle: config.gradientAngle ?? 0,
                                gradientTarget: config.gradientTarget ?? "value",
                              }
                            : { gradientFrom: "", gradientTo: "" },
                        )
                      }
                      aria-label="Enable gradient"
                    />
                  </div>
                  {gradientEnabled ? (
                    <div className="space-y-3 rounded-lg border border-border bg-background/30 p-3">
                      <Row>
                        <ColorField label="Gradient from" value={config.gradientFrom ?? ""} onChange={(value) => update({ gradientFrom: value })} />
                        <ColorField label="Gradient to" value={config.gradientTo ?? ""} onChange={(value) => update({ gradientTo: value })} />
                      </Row>
                      <Row>
                        <NumberField label="Angle" value={config.gradientAngle ?? 0} min={0} max={360} step={5} unit="deg" onChange={(value) => update({ gradientAngle: value })} />
                        <Field label="Apply to">
                          <Select
                            value={config.gradientTarget ?? "value"}
                            onChange={(event) => update({ gradientTarget: event.target.value as GradientTarget })}
                          >
                            <option value="value">Value section</option>
                            <option value="label">Label section</option>
                            <option value="both">Both sections</option>
                          </Select>
                        </Field>
                      </Row>
                    </div>
                  ) : null}
                </div>

                <div className="space-y-3">
                  <SectionTitle description="Hairline border and the soft sheen overlay.">Border and finish</SectionTitle>
                  <Row>
                    <ColorField label="Border color" value={config.borderColor ?? "#FFFFFF"} onChange={(value) => update({ borderColor: value })} />
                    <NumberField label="Border opacity" value={config.borderOpacity ?? 0.14} min={0} max={1} step={0.01} onChange={(value) => update({ borderOpacity: value })} />
                  </Row>
                  <Row>
                    <NumberField label="Border radius" value={config.borderRadius ?? 6} min={0} max={24} step={0.5} unit="px" onChange={(value) => update({ borderRadius: value })} />
                    <NumberField label="Sheen intensity" value={config.sheen ?? 1} min={0} max={2} step={0.05} onChange={(value) => update({ sheen: value })} />
                  </Row>
                </div>
              </TabsContent>

              {/* Content and icon */}
              <TabsContent value="content" className="space-y-6">
                {mode === "design" ? (
                  <div className="space-y-3">
                    <Field label="Label" hint="Rendered uppercase by default. Up to 48 characters.">
                      <Input value={config.label} maxLength={48} onChange={(event) => update({ label: event.target.value })} placeholder="downloads" />
                    </Field>
                    <Field label="Value" hint="Shown in Space Mono. Up to 80 characters.">
                      <Input value={config.value} maxLength={80} onChange={(event) => update({ value: event.target.value })} placeholder="361" />
                    </Field>
                  </div>
                ) : (
                  <Field label="Label override" hint="Leave empty to use the provider's default label. The value comes from live data.">
                    <Input value={liveLabel} maxLength={48} onChange={(event) => setLiveLabel(event.target.value)} placeholder={metric?.defaultLabel ?? "automatic"} />
                  </Field>
                )}

                <div className="space-y-3">
                  <SectionTitle description="Inline SVG icons. Stroke icons match the default badge style.">Icon</SectionTitle>
                  <IconPicker icons={icons} value={config.icon} onChange={(id) => update({ icon: id })} />
                  <Row>
                    <Field label="Icon position" hint="Left icons sit in the label, or at the start of the value when there is no label.">
                      <Select value={config.iconPosition ?? "left"} onChange={(event) => update({ iconPosition: event.target.value as "left" | "right" })}>
                        <option value="left">Left</option>
                        <option value="right">Right</option>
                      </Select>
                    </Field>
                    <NumberField label="Icon size" value={config.iconSize ?? 14} min={8} max={32} unit="px" onChange={(value) => update({ iconSize: value })} />
                  </Row>
                  <ColorField label="Icon color" value={config.iconColor ?? "#D7DEE8"} onChange={(value) => update({ iconColor: value })} />
                </div>
              </TabsContent>

              {/* Typography */}
              <TabsContent value="type" className="space-y-6">
                <div className="space-y-3">
                  <SectionTitle description="Labels use Inter or Segoe UI. Values use Space Mono.">Fonts and weights</SectionTitle>
                  <Row>
                    <Field label="Label font">
                      <Select value={config.labelFont ?? "inter"} onChange={(event) => update({ labelFont: event.target.value as FontKey })}>
                        {FONT_OPTIONS.map((option) => (
                          <option key={option.value} value={option.value}>{option.label}</option>
                        ))}
                      </Select>
                    </Field>
                    <Field label="Value font">
                      <Select value={config.valueFont ?? "space-mono"} onChange={(event) => update({ valueFont: event.target.value as FontKey })}>
                        {FONT_OPTIONS.map((option) => (
                          <option key={option.value} value={option.value}>{option.label}</option>
                        ))}
                      </Select>
                    </Field>
                  </Row>
                  <Row>
                    <Field label="Label weight">
                      <Select value={String(config.labelWeight ?? 600)} onChange={(event) => update({ labelWeight: Number(event.target.value) })}>
                        {WEIGHTS.map((weight) => (
                          <option key={weight} value={weight}>{weight}</option>
                        ))}
                      </Select>
                    </Field>
                    <Field label="Value weight">
                      <Select value={String(config.valueWeight ?? 700)} onChange={(event) => update({ valueWeight: Number(event.target.value) })}>
                        {WEIGHTS.map((weight) => (
                          <option key={weight} value={weight}>{weight}</option>
                        ))}
                      </Select>
                    </Field>
                  </Row>
                  <Row>
                    <NumberField label="Label size" value={config.labelFontSize ?? 10.5} min={6} max={24} step={0.5} unit="px" onChange={(value) => update({ labelFontSize: value })} />
                    <NumberField label="Value size" value={config.valueFontSize ?? 11.5} min={6} max={24} step={0.5} unit="px" onChange={(value) => update({ valueFontSize: value })} />
                  </Row>
                  <Row>
                    <NumberField label="Label spacing" value={config.labelLetterSpacing ?? 1.1} min={0} max={4} step={0.1} unit="px" onChange={(value) => update({ labelLetterSpacing: value })} />
                    <NumberField label="Value spacing" value={config.valueLetterSpacing ?? 0} min={0} max={4} step={0.1} unit="px" onChange={(value) => update({ valueLetterSpacing: value })} />
                  </Row>
                  <div className="flex items-center justify-between gap-3 rounded-lg border border-border bg-background/40 p-3">
                    <div>
                      <div className="text-sm font-medium">Uppercase label</div>
                      <div className="text-xs text-muted-foreground">Transform the label to uppercase before measuring.</div>
                    </div>
                    <Switch checked={config.uppercase ?? true} onCheckedChange={(checked) => update({ uppercase: checked })} aria-label="Uppercase label" />
                  </div>
                </div>

                <div className="space-y-3">
                  <SectionTitle description="Widths are calculated from measured text. Nothing is hardcoded.">Dimensions and spacing</SectionTitle>
                  <Row>
                    <NumberField label="Height" value={config.height ?? 28} min={16} max={56} unit="px" hint="Typography, icon and padding scale with height." onChange={setHeight} />
                    <NumberField label="Icon gap" value={config.gap ?? 6} min={0} max={12} unit="px" onChange={(value) => update({ gap: value })} />
                  </Row>
                  <NumberField label="Padding" value={config.padding ?? 10} min={2} max={20} unit="px" hint="Horizontal padding inside each section. The value section never shrinks below 48px." onChange={(value) => update({ padding: value })} />
                </div>
              </TabsContent>

              {/* Motion */}
              <TabsContent value="motion" className="space-y-5">
                <SectionTitle description="Animations are optional and use CSS or SMIL only. No JavaScript is embedded, and a static badge is always present as the fallback.">
                  Animation
                </SectionTitle>
                <div className="grid gap-2 sm:grid-cols-2">
                  {ANIMATION_OPTIONS.map((option) => (
                    <button
                      key={option.id}
                      type="button"
                      aria-pressed={(config.animation ?? "none") === option.id}
                      onClick={() => update({ animation: option.id })}
                      className={cn(
                        "rounded-lg border border-border bg-background/40 p-3 text-left transition-colors hover:border-primary/50",
                        (config.animation ?? "none") === option.id && "border-primary/70 bg-primary/10",
                      )}
                    >
                      <div className="text-sm font-medium">{option.name}</div>
                      <div className="mt-0.5 text-xs text-muted-foreground">{option.description}</div>
                    </button>
                  ))}
                </div>
                <NumberField
                  label="Animation speed"
                  value={config.animationSpeed ?? 1.8}
                  min={0.3}
                  max={30}
                  step={0.1}
                  unit="seconds"
                  hint="One cycle duration. Defaults to 0.9s for value reveal and 4s for gradient."
                  onChange={(value) => update({ animationSpeed: value })}
                />
                <p className="rounded-lg border border-border bg-background/40 p-3 text-xs text-muted-foreground">
                  Animations respect <span className="font-mono">prefers-reduced-motion</span>. GitHub README images render the
                  static base layer first, so badges stay readable even when motion is blocked.
                </p>
              </TabsContent>

              {/* Live data */}
              <TabsContent value="live" className="space-y-4">
                <SectionTitle description="Pick a provider and metric, fill in the parameters, and the preview updates from the production API.">
                  Live data source
                </SectionTitle>
                <Row>
                  <Field label="Provider">
                    <Select
                      value={source.provider}
                      onChange={(event) => {
                        setSource(defaultSource(providers, event.target.value));
                        setMode("live");
                      }}
                    >
                      {providers.map((item) => (
                        <option key={item.id} value={item.id}>{item.name}</option>
                      ))}
                    </Select>
                  </Field>
                  <Field label="Metric">
                    <Select
                      value={source.metric}
                      onChange={(event) => {
                        setSource(defaultSource(providers, source.provider, event.target.value));
                        setMode("live");
                      }}
                    >
                      {(provider?.metrics ?? []).map((item) => (
                        <option key={item.id} value={item.id}>{item.name}</option>
                      ))}
                    </Select>
                  </Field>
                </Row>

                {metric ? (
                  <div className="space-y-3">
                    {metric.params.map((param) => (
                      <Field key={param.name} label={param.name} hint={param.description}>
                        <Input
                          value={source.params[param.name] ?? ""}
                          placeholder={param.example}
                          spellCheck={false}
                          onChange={(event) =>
                            setSource((current) => ({
                              ...current,
                              params: { ...current.params, [param.name]: event.target.value },
                            }))
                          }
                        />
                      </Field>
                    ))}
                    {metric.params.length === 0 ? (
                      <p className="text-xs text-muted-foreground">This metric has no parameters.</p>
                    ) : null}
                  </div>
                ) : null}

                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setMode("live");
                      setTick((value) => value + 1);
                    }}
                  >
                    <RefreshCw className="h-3.5 w-3.5" /> Refresh preview
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setMode("design");
                      setTab("content");
                    }}
                  >
                    <Sparkles className="h-3.5 w-3.5" /> Edit label and style
                  </Button>
                </div>

                <div className="flex items-center justify-between gap-3 rounded-lg border border-border bg-background/40 p-3">
                  <div>
                    <div className="text-sm font-medium">Auto refresh preview</div>
                    <div className="text-xs text-muted-foreground">Re-requests the badge on an interval. Saved badges refresh from the edge cache instead.</div>
                  </div>
                  <Switch checked={autoRefresh} onCheckedChange={setAutoRefresh} aria-label="Auto refresh preview" />
                </div>

                <NumberField
                  label="Live badge refresh interval"
                  value={refreshSeconds}
                  min={15}
                  max={86400}
                  unit="seconds"
                  hint="Used as the CDN cache time for saved live badges and by webhook refreshes."
                  onChange={setRefreshSeconds}
                />

                <div className="rounded-lg border border-border bg-background/40 p-3 text-xs text-muted-foreground">
                  <div className="font-medium text-foreground">Provider hints</div>
                  <ul className="mt-1 space-y-1">
                    <li>Use <span className="font-mono">/badge/{"{provider}"}/{"{metric}"}.svg</span> or path parameters like <span className="font-mono">/badge/github/stars/vercel/next.js.svg</span>.</li>
                    <li>Tokens for GitHub, Twitch, YouTube and Telegram are read from server env only and never appear in SVGs.</li>
                    <li>Default provider cache is {(metric?.cacheSeconds ?? 300)} seconds for {metric?.name ?? "this metric"}.</li>
                  </ul>
                </div>
              </TabsContent>
            </div>
          </Tabs>
          )}
        </div>
      </div>
    </div>
  );
}
