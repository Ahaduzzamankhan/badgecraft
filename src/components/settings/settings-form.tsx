"use client";

import * as React from "react";
import { Check, RefreshCw, Save } from "lucide-react";
import { BADGE_ANIMATIONS, type BadgeAnimation, type ThemeName } from "@/lib/badge/types";
import { THEME_LIST } from "@/lib/badge/themes";
import {
  DEFAULT_SETTINGS,
  getSettings,
  getWorkspaceToken,
  regenerateWorkspaceToken,
  saveSettings,
  type UserSettings,
} from "@/lib/client/workspace";
import { Button } from "@/components/ui/button";
import { CopyButton } from "@/components/copy-button";
import { Field, NumberField } from "@/components/editor/fields";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";

const ANIMATION_LABELS: Record<BadgeAnimation, string> = {
  none: "None (static)",
  pulse: "Pulse",
  shine: "Shine",
  count: "Value reveal",
  loading: "Loading",
  gradient: "Gradient",
  icon: "Icon motion",
};

export function SettingsForm() {
  const [settings, setSettings] = React.useState<UserSettings>(DEFAULT_SETTINGS);
  const [token, setToken] = React.useState("");
  const [mounted, setMounted] = React.useState(false);
  const [message, setMessage] = React.useState("");

  React.useEffect(() => {
    setSettings(getSettings());
    setToken(getWorkspaceToken());
    setMounted(true);
  }, []);

  const save = () => {
    const next = saveSettings({
      ...settings,
      baseUrl: settings.baseUrl.trim().replace(/\/+$/, ""),
      refreshSeconds: Math.min(86400, Math.max(15, Math.round(settings.refreshSeconds))),
    });
    setSettings(next);
    setMessage("Settings saved in this browser.");
  };

  const regenerate = () => {
    if (!window.confirm("Generate a new workspace token? Saved badges from the old token will no longer appear in this browser's dashboard. Existing live URLs keep working.")) {
      return;
    }
    const next = regenerateWorkspaceToken();
    setToken(next);
    setMessage("New workspace token generated. The dashboard now shows badges for the new token.");
  };

  if (!mounted) {
    return <div className="rounded-xl border border-white/10 bg-[#050505] p-6 text-sm text-white/45">Loading settings...</div>;
  }

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-white/10 bg-[#050505] p-5 sm:p-6">
        <h2 className="text-base font-semibold tracking-tight">Workspace token</h2>
        <p className="mt-1 max-w-2xl text-xs leading-relaxed text-white/45">
          Saved badges belong to this anonymous token. It stays in this browser and authorizes dashboard
          requests. The server stores only a hash. Treat it like a password.
        </p>
        <div className="mt-4 flex flex-col gap-2 sm:flex-row">
          <Input readOnly value={token} className="h-9 flex-1 font-mono text-xs text-white/70" aria-label="Workspace token" />
          <div className="flex gap-2">
            <CopyButton text={token} label="Copy token" variant="outline" size="default" className="h-9" />
            <Button variant="outline" onClick={regenerate} className="h-9">
              <RefreshCw className="h-3.5 w-3.5" /> Regenerate
            </Button>
          </div>
        </div>
      </section>

      <section className="rounded-xl border border-white/10 bg-[#050505] p-5 sm:p-6">
        <h2 className="text-base font-semibold tracking-tight">Editor defaults</h2>
        <p className="mt-1 text-xs text-white/45">Used when the editor starts fresh or when you press Reset.</p>
        <div className="mt-5 grid gap-5 sm:grid-cols-2">
          <Field label="Default theme" hint="Applied to new design badges.">
            <Select value={settings.defaultTheme} onChange={(event) => setSettings((current) => ({ ...current, defaultTheme: event.target.value as ThemeName }))}>
              {THEME_LIST.map((theme) => (
                <option key={theme.id} value={theme.id}>{theme.name}</option>
              ))}
            </Select>
          </Field>
          <Field label="Default animation" hint="Static (none) is the most compatible choice.">
            <Select
              value={settings.defaultAnimation}
              onChange={(event) => setSettings((current) => ({ ...current, defaultAnimation: event.target.value as BadgeAnimation }))}
            >
              {BADGE_ANIMATIONS.map((animation) => (
                <option key={animation} value={animation}>{ANIMATION_LABELS[animation]}</option>
              ))}
            </Select>
          </Field>
          <Field label="Public base URL" hint="Used in copied Markdown, HTML and URLs. Leave empty to use this browser's origin.">
            <Input
              value={settings.baseUrl}
              onChange={(event) => setSettings((current) => ({ ...current, baseUrl: event.target.value }))}
              placeholder="https://badges.example.com"
              spellCheck={false}
            />
          </Field>
          <NumberField
            label="Default live refresh interval"
            value={settings.refreshSeconds}
            min={15}
            max={86400}
            unit="seconds"
            hint="CDN cache time for newly saved live badges."
            onChange={(value) => setSettings((current) => ({ ...current, refreshSeconds: value }))}
          />
        </div>
        <div className="mt-6 flex flex-wrap items-center gap-3">
          <Button onClick={save}>
            <Save className="h-3.5 w-3.5" /> Save settings
          </Button>
          {message ? (
            <span className="inline-flex items-center gap-1.5 text-xs text-white/55">
              <Check className="h-3.5 w-3.5 text-[#34D399]" /> {message}
            </span>
          ) : null}
        </div>
      </section>

      <section className="rounded-xl border border-white/10 bg-[#050505] p-5 sm:p-6">
        <h2 className="text-base font-semibold tracking-tight">API usage tracking</h2>
        <p className="mt-1 max-w-2xl text-xs leading-relaxed text-white/45">
          Requests sent with the <code className="font-mono text-white/70">X-Workspace-Token</code> header are counted
          in the dashboard. Badges embedded in READMEs do not send that header, so public image views are
          not counted per workspace.
        </p>
      </section>
    </div>
  );
}
