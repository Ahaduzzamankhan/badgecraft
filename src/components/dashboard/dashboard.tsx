"use client";

import * as React from "react";
import Link from "next/link";
import { BarChart3, Download, ExternalLink, Loader2, Pencil, RefreshCw, Trash2, Upload } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { CopyButton } from "@/components/copy-button";
import { htmlSnippet, markdownSnippet } from "@/lib/client/badge-url";
import { getBaseUrl, workspaceHeaders } from "@/lib/client/workspace";
import { cn } from "@/lib/utils";

interface SavedBadge {
  id: string;
  name: string;
  refreshSeconds: number;
  webhookToken: string;
  createdAt: string;
  updatedAt: string;
  definition: {
    config: Record<string, unknown>;
    source?: { provider: string; metric: string; params: Record<string, string> } | null;
  };
}

interface UsageSummary {
  total: number;
  today: number;
  days: Array<{ day: string; count: number }>;
  endpoints: Array<{ endpoint: string; count: number }>;
}

export function Dashboard() {
  const [badges, setBadges] = React.useState<SavedBadge[]>([]);
  const [usage, setUsage] = React.useState<UsageSummary | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [message, setMessage] = React.useState("");
  const [origin, setOrigin] = React.useState("");
  const [previewTick, setPreviewTick] = React.useState(0);
  const [busyId, setBusyId] = React.useState<string | null>(null);
  const fileInput = React.useRef<HTMLInputElement | null>(null);

  const load = React.useCallback(async () => {
    try {
      const headers = workspaceHeaders();
      const [badgesRes, usageRes] = await Promise.all([
        fetch("/api/v1/badges", { headers, cache: "no-store" }),
        fetch("/api/v1/usage", { headers, cache: "no-store" }),
      ]);
      const badgesData = (await badgesRes.json().catch(() => ({}))) as { badges?: SavedBadge[]; error?: string };
      const usageData = (await usageRes.json().catch(() => ({}))) as { usage?: UsageSummary };
      if (!badgesRes.ok) throw new Error(badgesData.error ?? "Could not load saved badges.");
      setBadges(badgesData.badges ?? []);
      setUsage(usageData.usage ?? null);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load the dashboard.");
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    setOrigin(getBaseUrl());
    void load();
  }, [load]);

  const refreshBadge = async (badge: SavedBadge) => {
    setBusyId(badge.id);
    setMessage("");
    try {
      const response = await fetch(`/api/v1/badge/live/${badge.id}/refresh`, {
        method: "POST",
        headers: workspaceHeaders(),
      });
      if (!response.ok) throw new Error(`Refresh failed (${response.status})`);
      setPreviewTick((value) => value + 1);
      setMessage(`Cache cleared for "${badge.name || badge.id}".`);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Refresh failed.");
    } finally {
      setBusyId(null);
    }
  };

  const deleteBadge = async (badge: SavedBadge) => {
    if (!window.confirm(`Delete saved badge "${badge.name || badge.id}"? The live URL will stop working.`)) return;
    setBusyId(badge.id);
    try {
      const response = await fetch(`/api/v1/badges/${badge.id}`, {
        method: "DELETE",
        headers: workspaceHeaders(),
      });
      if (!response.ok) throw new Error(`Delete failed (${response.status})`);
      setBadges((list) => list.filter((item) => item.id !== badge.id));
      setMessage(`Deleted "${badge.name || badge.id}".`);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Delete failed.");
    } finally {
      setBusyId(null);
    }
  };

  const exportBadges = () => {
    const payload = {
      version: 1,
      exportedAt: new Date().toISOString(),
      badges: badges.map((badge) => ({
        name: badge.name,
        refreshSeconds: badge.refreshSeconds,
        definition: badge.definition,
      })),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "badgecraft-badges.json";
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const importBadges = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setMessage("");
    try {
      const parsed = JSON.parse(await file.text()) as { badges?: unknown[] } | unknown[];
      const items = Array.isArray(parsed) ? parsed : Array.isArray(parsed.badges) ? parsed.badges : null;
      if (!items) throw new Error("Invalid export file.");
      let created = 0;
      let failed = 0;
      let firstError = "";
      for (const raw of items.slice(0, 100)) {
        const item = raw as { name?: unknown; refreshSeconds?: unknown; definition?: unknown };
        const response = await fetch("/api/v1/badges", {
          method: "POST",
          headers: workspaceHeaders(),
          body: JSON.stringify({
            name: typeof item.name === "string" ? item.name : "Imported badge",
            refreshSeconds: typeof item.refreshSeconds === "number" ? item.refreshSeconds : undefined,
            definition: item.definition,
          }),
        });
        if (response.ok) created += 1;
        else {
          failed += 1;
          if (!firstError) {
            const data = (await response.json().catch(() => ({}))) as { error?: string };
            firstError = data.error ?? `HTTP ${response.status}`;
          }
        }
      }
      setMessage(`Imported ${created} badge${created === 1 ? "" : "s"}${failed ? `, ${failed} failed (${firstError})` : ""}.`);
      await load();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Import failed.");
    }
  };

  const maxDay = Math.max(1, ...(usage?.days.map((day) => day.count) ?? [1]));

  return (
    <div className="space-y-8">
      {/* Stats */}
      <div className="grid gap-px overflow-hidden rounded-xl border border-white/10 bg-white/[.08] sm:grid-cols-3">
        {[
          [usage ? String(usage.total) : "–", "API requests (this workspace)"],
          [usage ? String(usage.today) : "–", "Requests today"],
          [loading ? "–" : String(badges.length), "Saved badges"],
        ].map(([value, label]) => (
          <div key={label} className="bg-[#050505] p-5">
            <div className="text-2xl font-semibold tracking-tight">{value}</div>
            <div className="mt-1 text-xs text-white/45">{label}</div>
          </div>
        ))}
      </div>

      {/* Usage */}
      <Card className="border-white/10 bg-[#050505]">
        <CardContent className="p-5">
          <div className="flex items-center gap-2 text-sm font-medium">
            <BarChart3 className="h-4 w-4 text-white/60" /> Usage, last 7 days
          </div>
          {usage ? (
            <div className="mt-5 grid gap-8 lg:grid-cols-[1.2fr_1fr]">
              <div className="flex h-36 items-end gap-2">
                {usage.days.map((day) => (
                  <div key={day.day} className="flex min-w-0 flex-1 flex-col items-center gap-2">
                    <div className="flex h-28 w-full items-end">
                      <div
                        className="w-full rounded-t bg-gradient-to-t from-white/15 to-white/70 transition-all"
                        style={{ height: `${Math.max(3, (day.count / maxDay) * 100)}%` }}
                        title={`${day.day}: ${day.count} requests`}
                      />
                    </div>
                    <span className="font-mono text-[10px] text-white/35">{day.day.slice(5)}</span>
                  </div>
                ))}
              </div>
              <div>
                <div className="text-xs font-medium text-white/40">Top endpoints</div>
                {usage.endpoints.length === 0 ? (
                  <p className="mt-2 text-xs text-white/40">
                    No requests recorded yet. Badge requests sent with your workspace token appear here.
                  </p>
                ) : (
                  <ul className="mt-3 space-y-1.5">
                    {usage.endpoints.slice(0, 6).map((entry) => (
                      <li key={entry.endpoint} className="flex items-center justify-between gap-3 text-xs">
                        <code className="truncate font-mono text-white/55">{entry.endpoint}</code>
                        <span className="font-mono text-white/80">{entry.count}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          ) : (
            <p className="mt-4 text-xs text-white/40">Usage data is not available yet.</p>
          )}
        </CardContent>
      </Card>

      {/* Saved badges */}
      <section className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-lg font-semibold tracking-tight">Saved badges</h2>
            <p className="mt-0.5 text-xs text-white/45">
              Stored under your workspace token in this browser. Live URLs are public.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input ref={fileInput} type="file" accept="application/json,.json" className="hidden" onChange={importBadges} />
            <Button variant="outline" size="sm" onClick={() => fileInput.current?.click()}>
              <Upload className="h-3.5 w-3.5" /> Import
            </Button>
            <Button variant="outline" size="sm" onClick={exportBadges} disabled={badges.length === 0}>
              <Download className="h-3.5 w-3.5" /> Export
            </Button>
            <Link href="/editor" className={cn(buttonVariants({ size: "sm" }), "h-8 rounded-md px-3 text-xs font-medium")}>
              New badge
            </Link>
          </div>
        </div>

        {message ? <p className="text-xs text-white/55">{message}</p> : null}
        {error ? <p className="text-xs text-red-400">{error}</p> : null}

        {loading ? (
          <div className="flex items-center gap-2 rounded-xl border border-white/10 bg-[#050505] p-6 text-sm text-white/45">
            <Loader2 className="h-4 w-4 animate-spin" /> Loading saved badges...
          </div>
        ) : badges.length === 0 ? (
          <div className="rounded-xl border border-dashed border-white/15 bg-[#050505] p-10 text-center">
            <p className="text-sm text-white/60">No saved badges yet.</p>
            <p className="mx-auto mt-1 max-w-sm text-xs text-white/40">
              Design a badge in the editor or connect a provider, then press Save badge to get a live URL.
            </p>
            <Link href="/editor" className={cn(buttonVariants({ size: "sm" }), "mt-5")}>
              Open editor
            </Link>
          </div>
        ) : (
          <div className="space-y-3">
            {badges.map((badge) => {
              const liveUrl = `${origin}/api/v1/badge/live/${badge.id}.svg`;
              const alt = badge.name || "badge";
              const isLiveProvider = Boolean(badge.definition.source);
              return (
                <Card key={badge.id} className="border-white/10 bg-[#050505]">
                  <CardContent className="space-y-4 p-5">
                    <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="truncate text-sm font-medium">{badge.name || "Untitled badge"}</h3>
                          <span className="rounded-full border border-white/10 px-2 py-0.5 font-mono text-[10px] text-white/40">{badge.id}</span>
                          <span className="rounded-full border border-white/10 px-2 py-0.5 text-[10px] text-white/40">
                            {isLiveProvider
                              ? `${badge.definition.source?.provider}/${badge.definition.source?.metric}`
                              : "custom"}
                          </span>
                        </div>
                        <p className="mt-1 text-[11px] text-white/35">
                          Refreshes from cache every {badge.refreshSeconds}s · updated {new Date(badge.updatedAt).toLocaleString()}
                        </p>
                      </div>
                      <div className="flex min-h-[44px] shrink-0 items-center rounded-lg border border-white/[.08] bg-dots px-4">
                        {/* Real live endpoint preview */}
                        <img
                          key={`${badge.id}-${previewTick}`}
                          src={`/api/v1/badge/live/${badge.id}.svg?v=${previewTick}`}
                          alt={alt}
                          height={28}
                          className="h-7 w-auto max-w-full"
                        />
                      </div>
                    </div>

                    <div className="flex items-center gap-2 rounded-md border border-white/[.08] bg-black px-3 py-2">
                      <code className="min-w-0 flex-1 break-all font-mono text-[11px] text-white/50">{liveUrl}</code>
                      <CopyButton text={liveUrl} label="Copy URL" iconOnly variant="ghost" />
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <CopyButton text={markdownSnippet(alt, liveUrl)} label="Markdown" variant="outline" size="sm" />
                      <CopyButton text={htmlSnippet(alt, liveUrl)} label="HTML" variant="outline" size="sm" />
                      <Button variant="outline" size="sm" onClick={() => refreshBadge(badge)} disabled={busyId === badge.id}>
                        {busyId === badge.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
                        Refresh cache
                      </Button>
                      <Link href={`/editor?badge=${badge.id}`} className={cn(buttonVariants({ variant: "outline", size: "sm" }), "h-8 px-3 text-xs")}>
                        <Pencil className="h-3.5 w-3.5" /> Edit
                      </Link>
                      <a href={liveUrl} target="_blank" rel="noreferrer noopener" className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "h-8 px-3 text-xs text-white/60")}>
                        <ExternalLink className="h-3.5 w-3.5" /> Open
                      </a>
                      <Button variant="ghost" size="sm" onClick={() => deleteBadge(badge)} disabled={busyId === badge.id} className="text-red-400 hover:bg-red-500/10 hover:text-red-300">
                        <Trash2 className="h-3.5 w-3.5" /> Delete
                      </Button>
                    </div>

                    <details>
                      <summary className="cursor-pointer list-none text-[11px] text-white/35 transition-colors hover:text-white/70">
                        Webhook refresh
                      </summary>
                      <div className="mt-2 space-y-1.5 rounded-lg border border-white/[.07] bg-black p-3 font-mono text-[10.5px] leading-relaxed text-white/45">
                        <div className="break-all">POST {origin}/api/v1/badge/live/{badge.id}/refresh</div>
                        <div className="break-all">X-Webhook-Token: {badge.webhookToken}</div>
                        <div className="pt-1">
                          <CopyButton
                            text={`curl -X POST ${origin}/api/v1/badge/live/${badge.id}/refresh -H "X-Webhook-Token: ${badge.webhookToken}"`}
                            label="Copy curl"
                            variant="outline"
                            size="sm"
                          />
                        </div>
                      </div>
                    </details>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
