/** Browser-side workspace identity and settings, persisted in localStorage. */
import type { BadgeAnimation, ThemeName } from "@/lib/badge/types";

const TOKEN_KEY = "badgecraft.workspace.v1";
const SETTINGS_KEY = "badgecraft.settings.v1";

export interface UserSettings {
  defaultTheme: ThemeName;
  defaultAnimation: BadgeAnimation;
  refreshSeconds: number;
  /** Optional public origin used in generated snippets. Empty = current origin. */
  baseUrl: string;
}

export const DEFAULT_SETTINGS: UserSettings = {
  defaultTheme: "premium-dark",
  defaultAnimation: "none",
  refreshSeconds: 300,
  baseUrl: "",
};

const TOKEN_RE = /^[A-Za-z0-9_-]{16,128}$/;

function randomToken(): string {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/**
 * The workspace token is an anonymous secret stored only in this browser.
 * It authorizes saved badge management. The server stores only its hash.
 */
export function getWorkspaceToken(): string {
  if (typeof window === "undefined") return "";
  let token = window.localStorage.getItem(TOKEN_KEY);
  if (!token || !TOKEN_RE.test(token)) {
    token = randomToken();
    window.localStorage.setItem(TOKEN_KEY, token);
  }
  return token;
}

export function regenerateWorkspaceToken(): string {
  if (typeof window === "undefined") return "";
  const token = randomToken();
  window.localStorage.setItem(TOKEN_KEY, token);
  return token;
}

export function workspaceHeaders(): Record<string, string> {
  return {
    "Content-Type": "application/json",
    "X-Workspace-Token": getWorkspaceToken(),
  };
}

export function getSettings(): UserSettings {
  if (typeof window === "undefined") return { ...DEFAULT_SETTINGS };
  try {
    const raw = window.localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<UserSettings>;
    return {
      defaultTheme: parsed.defaultTheme ?? DEFAULT_SETTINGS.defaultTheme,
      defaultAnimation: parsed.defaultAnimation ?? DEFAULT_SETTINGS.defaultAnimation,
      refreshSeconds:
        typeof parsed.refreshSeconds === "number" && Number.isFinite(parsed.refreshSeconds)
          ? Math.min(86400, Math.max(15, Math.round(parsed.refreshSeconds)))
          : DEFAULT_SETTINGS.refreshSeconds,
      baseUrl: typeof parsed.baseUrl === "string" ? parsed.baseUrl : "",
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(patch: Partial<UserSettings>): UserSettings {
  const next = { ...getSettings(), ...patch };
  if (typeof window !== "undefined") {
    window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(next));
  }
  return next;
}

/** Public origin for generated URLs. Settings override the current origin. */
export function getBaseUrl(): string {
  if (typeof window === "undefined") return "";
  const settings = getSettings();
  const base = settings.baseUrl.trim() || window.location.origin;
  return base.replace(/\/+$/, "");
}
