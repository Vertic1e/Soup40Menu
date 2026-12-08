import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";

/**
 * The menu can run with or without a database.
 *
 * - If `DATABASE_URL` is set (local dev, or a managed Postgres like Neon on
 *   Vercel) the app reads/writes Postgres and the admin panel can be enabled.
 * - If it is NOT set the app serves the menu from `src/data/menu.json`, which
 *   makes the public page deployable to Vercel with zero infrastructure.
 */
export function hasDatabase(): boolean {
  return Boolean(process.env.DATABASE_URL);
}

const globalForDb = globalThis as typeof globalThis & {
  __arenaNextJsPostgresqlPool?: Pool;
  __arenaNextJsPostgresqlDb?: NodePgDatabase;
};

/**
 * Lazily creates the connection pool so that importing this module never
 * throws when no DATABASE_URL is configured (static-JSON mode).
 */
export function getDb(): NodePgDatabase {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error("DATABASE_URL is not set — the menu is running in static JSON mode.");
  }

  if (!globalForDb.__arenaNextJsPostgresqlPool) {
    globalForDb.__arenaNextJsPostgresqlPool = new Pool({ connectionString: databaseUrl });
  }
  if (!globalForDb.__arenaNextJsPostgresqlDb) {
    globalForDb.__arenaNextJsPostgresqlDb = drizzle(globalForDb.__arenaNextJsPostgresqlPool);
  }
  return globalForDb.__arenaNextJsPostgresqlDb;
}
