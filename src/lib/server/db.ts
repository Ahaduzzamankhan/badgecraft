/** Neon Postgres connection (optional). Without DATABASE_URL, saved badges use memory. */
import { neon } from "@neondatabase/serverless";

type NeonClient = ReturnType<typeof neon>;

interface DbGlobal {
  __badgecraftSql?: { url: string; client: NeonClient } | null;
  __badgecraftSchema?: Promise<void> | null;
}

const g = globalThis as unknown as DbGlobal;

export function databaseUrl(): string | null {
  const url = process.env.DATABASE_URL?.trim();
  return url ? url : null;
}

export function hasDatabase(): boolean {
  return databaseUrl() !== null;
}

export function getSql(): NeonClient | null {
  const url = databaseUrl();
  if (!url) return null;
  if (!g.__badgecraftSql || g.__badgecraftSql.url !== url) {
    g.__badgecraftSql = { url, client: neon(url) };
    g.__badgecraftSchema = null;
  }
  return g.__badgecraftSql.client;
}

/** Run schema setup once per process. */
export async function ensureSchema(sql: NeonClient): Promise<void> {
  if (!g.__badgecraftSchema) {
    g.__badgecraftSchema = (async () => {
      await sql`CREATE TABLE IF NOT EXISTS badgecraft_badges (
        id TEXT PRIMARY KEY,
        owner TEXT NOT NULL,
        name TEXT NOT NULL DEFAULT '',
        definition JSONB NOT NULL,
        refresh_seconds INTEGER NOT NULL DEFAULT 300,
        webhook_token TEXT NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )`;
      await sql`CREATE INDEX IF NOT EXISTS badgecraft_badges_owner_idx ON badgecraft_badges (owner)`;
      await sql`CREATE TABLE IF NOT EXISTS badgecraft_usage (
        owner TEXT NOT NULL,
        endpoint TEXT NOT NULL,
        day DATE NOT NULL DEFAULT CURRENT_DATE,
        count INTEGER NOT NULL DEFAULT 1,
        PRIMARY KEY (owner, endpoint, day)
      )`;
    })().catch((error) => {
      g.__badgecraftSchema = null;
      throw error;
    });
  }
  await g.__badgecraftSchema;
}
