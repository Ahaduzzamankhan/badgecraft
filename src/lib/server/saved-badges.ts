/**
 * Persistent storage for saved badges, live sources and API usage.
 * Uses Neon Postgres when DATABASE_URL is set, otherwise a process memory store.
 * Owners are identified by a SHA-256 hash of their workspace token.
 */
import { createHash, randomBytes } from "node:crypto";
import type { BadgeConfig } from "@/lib/badge/types";
import { ensureSchema, getSql } from "./db";

export interface LiveSource {
  provider: string;
  metric: string;
  params: Record<string, string>;
}

export interface SavedBadgeDefinition {
  config: BadgeConfig;
  /** When set, the badge pulls live data from a provider on every refresh. */
  source?: LiveSource | null;
}

export interface SavedBadge {
  id: string;
  name: string;
  definition: SavedBadgeDefinition;
  refreshSeconds: number;
  webhookToken: string;
  createdAt: string;
  updatedAt: string;
}

/** Internal record; includes the owner hash. Never return directly. */
export interface StoredBadge extends SavedBadge {
  owner: string;
}

interface UsageRow {
  owner: string;
  endpoint: string;
  day: string;
  count: number;
}

interface StoreGlobal {
  __badgecraftBadges?: Map<string, StoredBadge>;
  __badgecraftUsage?: Map<string, UsageRow>;
}

const g = globalThis as unknown as StoreGlobal;

function badgeMemory(): Map<string, StoredBadge> {
  if (!g.__badgecraftBadges) g.__badgecraftBadges = new Map();
  return g.__badgecraftBadges;
}

function usageMemory(): Map<string, UsageRow> {
  if (!g.__badgecraftUsage) g.__badgecraftUsage = new Map();
  return g.__badgecraftUsage;
}

export function resetMemoryStore(): void {
  badgeMemory().clear();
  usageMemory().clear();
}

export const WORKSPACE_HEADER = "x-workspace-token";
export const WEBHOOK_HEADER = "x-webhook-token";

export function isValidWorkspaceToken(token: unknown): token is string {
  return typeof token === "string" && /^[A-Za-z0-9_-]{16,128}$/.test(token);
}

export function hashWorkspaceToken(token: string): string {
  return createHash("sha256").update(`badgecraft:${token}`).digest("hex");
}

export function isValidBadgeId(id: unknown): id is string {
  return typeof id === "string" && /^[A-Za-z0-9_-]{6,24}$/.test(id);
}

function newBadgeId(): string {
  return randomBytes(6).toString("base64url").replace(/[^A-Za-z0-9]/g, "x");
}

function newWebhookToken(): string {
  return randomBytes(18).toString("base64url");
}

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

function toIso(value: unknown): string {
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "string") return new Date(value).toISOString();
  return new Date().toISOString();
}

function parseDefinition(value: unknown): SavedBadgeDefinition {
  if (typeof value === "string") {
    try {
      return JSON.parse(value) as SavedBadgeDefinition;
    } catch {
      return { config: { label: "", value: "" } };
    }
  }
  if (value && typeof value === "object") return value as SavedBadgeDefinition;
  return { config: { label: "", value: "" } };
}

type DbRow = Record<string, unknown>;

function mapRow(row: DbRow): StoredBadge {
  return {
    id: String(row.id),
    owner: String(row.owner),
    name: String(row.name ?? ""),
    definition: parseDefinition(row.definition),
    refreshSeconds: Number(row.refresh_seconds ?? 300),
    webhookToken: String(row.webhook_token ?? ""),
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at),
  };
}

/** Strip owner. Returns the record shown to its owner (includes webhook token). */
export function toOwnerView(record: StoredBadge): SavedBadge {
  const { owner: _owner, ...rest } = record;
  return rest;
}

// ---------------------------------------------------------------------------
// CRUD
// ---------------------------------------------------------------------------

export interface CreateBadgeInput {
  name: string;
  definition: SavedBadgeDefinition;
  refreshSeconds: number;
}

export async function createSavedBadge(owner: string, input: CreateBadgeInput): Promise<SavedBadge> {
  const id = newBadgeId();
  const webhookToken = newWebhookToken();
  const now = new Date().toISOString();
  const record: StoredBadge = {
    id,
    owner,
    name: input.name,
    definition: input.definition,
    refreshSeconds: input.refreshSeconds,
    webhookToken,
    createdAt: now,
    updatedAt: now,
  };

  const sql = getSql();
  if (sql) {
    await ensureSchema(sql);
    const rows = await sql`INSERT INTO badgecraft_badges (id, owner, name, definition, refresh_seconds, webhook_token)
      VALUES (${id}, ${owner}, ${input.name}, ${JSON.stringify(input.definition)}::jsonb, ${input.refreshSeconds}, ${webhookToken})
      RETURNING *`;
    const row = (rows as DbRow[])[0];
    if (row) return toOwnerView(mapRow(row));
  }

  badgeMemory().set(id, record);
  return toOwnerView(record);
}

export async function listSavedBadges(owner: string): Promise<SavedBadge[]> {
  const sql = getSql();
  if (sql) {
    await ensureSchema(sql);
    const rows = (await sql`SELECT * FROM badgecraft_badges WHERE owner = ${owner} ORDER BY updated_at DESC LIMIT 100`) as DbRow[];
    return rows.map((row) => toOwnerView(mapRow(row)));
  }
  return [...badgeMemory().values()]
    .filter((record) => record.owner === owner)
    .sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1))
    .map(toOwnerView);
}

export async function getSavedBadge(id: string): Promise<StoredBadge | null> {
  if (!isValidBadgeId(id)) return null;
  const sql = getSql();
  if (sql) {
    await ensureSchema(sql);
    const rows = (await sql`SELECT * FROM badgecraft_badges WHERE id = ${id} LIMIT 1`) as DbRow[];
    const row = rows[0];
    return row ? mapRow(row) : null;
  }
  return badgeMemory().get(id) ?? null;
}

export async function getSavedBadgeForOwner(id: string, owner: string): Promise<StoredBadge | null> {
  const record = await getSavedBadge(id);
  if (!record || record.owner !== owner) return null;
  return record;
}

export interface UpdateBadgeInput {
  name?: string;
  definition?: SavedBadgeDefinition;
  refreshSeconds?: number;
}

export async function updateSavedBadge(owner: string, id: string, patch: UpdateBadgeInput): Promise<SavedBadge | null> {
  const existing = await getSavedBadgeForOwner(id, owner);
  if (!existing) return null;
  const next: StoredBadge = {
    ...existing,
    name: patch.name ?? existing.name,
    definition: patch.definition ?? existing.definition,
    refreshSeconds: patch.refreshSeconds ?? existing.refreshSeconds,
    updatedAt: new Date().toISOString(),
  };

  const sql = getSql();
  if (sql) {
    await ensureSchema(sql);
    const rows = (await sql`UPDATE badgecraft_badges
      SET name = ${next.name}, definition = ${JSON.stringify(next.definition)}::jsonb,
          refresh_seconds = ${next.refreshSeconds}, updated_at = ${next.updatedAt}
      WHERE id = ${id} AND owner = ${owner}
      RETURNING *`) as DbRow[];
    const row = rows[0];
    return row ? toOwnerView(mapRow(row)) : null;
  }

  badgeMemory().set(id, next);
  return toOwnerView(next);
}

export async function deleteSavedBadge(owner: string, id: string): Promise<boolean> {
  const existing = await getSavedBadgeForOwner(id, owner);
  if (!existing) return false;
  const sql = getSql();
  if (sql) {
    await ensureSchema(sql);
    await sql`DELETE FROM badgecraft_badges WHERE id = ${id} AND owner = ${owner}`;
    return true;
  }
  return badgeMemory().delete(id);
}

// ---------------------------------------------------------------------------
// Usage tracking
// ---------------------------------------------------------------------------

export async function recordUsage(owner: string, endpoint: string): Promise<void> {
  const cleanEndpoint = endpoint.slice(0, 64);
  const day = today();
  const sql = getSql();
  if (sql) {
    try {
      await ensureSchema(sql);
      await sql`INSERT INTO badgecraft_usage (owner, endpoint, day, count)
        VALUES (${owner}, ${cleanEndpoint}, ${day}::date, 1)
        ON CONFLICT (owner, endpoint, day) DO UPDATE SET count = badgecraft_usage.count + 1`;
    } catch {
      // Usage metrics must never break a badge request.
    }
    return;
  }
  const key = `${owner}|${cleanEndpoint}|${day}`;
  const existing = usageMemory().get(key);
  if (existing) existing.count += 1;
  else usageMemory().set(key, { owner, endpoint: cleanEndpoint, day, count: 1 });
}

export interface UsageSummary {
  total: number;
  today: number;
  days: Array<{ day: string; count: number }>;
  endpoints: Array<{ endpoint: string; count: number }>;
}

export async function getUsageSummary(owner: string): Promise<UsageSummary> {
  const sql = getSql();
  let rows: UsageRow[] = [];
  if (sql) {
    await ensureSchema(sql);
    const result = (await sql`SELECT owner, endpoint, TO_CHAR(day, 'YYYY-MM-DD') AS day, count FROM badgecraft_usage WHERE owner = ${owner}`) as DbRow[];
    rows = result.map((row) => ({
      owner: String(row.owner),
      endpoint: String(row.endpoint),
      day: String(row.day),
      count: Number(row.count),
    }));
  } else {
    rows = [...usageMemory().values()].filter((row) => row.owner === owner);
  }

  const todayStr = today();
  const byDay = new Map<string, number>();
  const byEndpoint = new Map<string, number>();
  let total = 0;
  let todayCount = 0;

  for (const row of rows) {
    total += row.count;
    if (row.day === todayStr) todayCount += row.count;
    byDay.set(row.day, (byDay.get(row.day) ?? 0) + row.count);
    byEndpoint.set(row.endpoint, (byEndpoint.get(row.endpoint) ?? 0) + row.count);
  }

  const days: Array<{ day: string; count: number }> = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(Date.now() - i * 86400000).toISOString().slice(0, 10);
    days.push({ day: d, count: byDay.get(d) ?? 0 });
  }

  return {
    total,
    today: todayCount,
    days,
    endpoints: [...byEndpoint.entries()]
      .map(([endpoint, count]) => ({ endpoint, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 10),
  };
}
