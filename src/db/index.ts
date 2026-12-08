import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";

/**
 * The menu can run with or without a database.
 *
 * - If a Postgres URL is configured (local dev, Neon, Vercel Postgres, …) the
 *   app reads/writes Postgres and the admin panel can be enabled.
 * - If it is NOT configured the app serves the menu from `src/data/menu.json`,
 *   which keeps the public page deployable with zero infrastructure.
 */

/** Accepts the variable names used by the common Postgres integrations. */
export function databaseUrl(): string | null {
  const candidates = [
    process.env.DATABASE_URL,
    process.env.POSTGRES_URL,
    process.env.POSTGRES_PRISMA_URL,
    process.env.NEON_DATABASE_URL,
  ];
  for (const candidate of candidates) {
    const value = candidate?.trim();
    if (value) return value;
  }
  return null;
}

export function hasDatabase(): boolean {
  return databaseUrl() !== null;
}

const globalForDb = globalThis as typeof globalThis & {
  __menuPgPool?: Pool;
  __menuPgDb?: NodePgDatabase;
  __menuPgUrl?: string;
};

/**
 * Lazily creates the connection pool so that importing this module never
 * throws when no database is configured (static-JSON mode).
 */
export function getDb(): NodePgDatabase {
  const url = databaseUrl();
  if (!url) {
    throw new Error("No Postgres URL configured — the menu is running in static JSON mode.");
  }

  if (!globalForDb.__menuPgPool || globalForDb.__menuPgUrl !== url) {
    globalForDb.__menuPgPool = new Pool({
      connectionString: url,
      // Managed providers (Neon, Supabase, Vercel) use self-signed chains.
      ssl: url.includes("sslmode=") || url.includes("localhost") || url.includes("127.0.0.1")
        ? undefined
        : { rejectUnauthorized: false },
      max: 5,
      // Keep the public page fast even when the database is unreachable.
      connectionTimeoutMillis: 5000,
      query_timeout: 5000,
    });
    globalForDb.__menuPgDb = drizzle(globalForDb.__menuPgPool);
    globalForDb.__menuPgUrl = url;
  }

  return globalForDb.__menuPgDb as NodePgDatabase;
}
