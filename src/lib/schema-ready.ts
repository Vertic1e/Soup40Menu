import { sql } from "drizzle-orm";

import { getDb } from "@/db";
import { ORDER_SCHEMA_SQL, UPGRADE_SQL } from "@/lib/schema-sql";

let readyPromise: Promise<void> | null = null;

/**
 * Creates the ordering tables and applies column upgrades once per server
 * process. Never creates empty menu tables, so a not-yet-configured deployment
 * keeps serving the built-in sample menu.
 */
export function ensureSchemaReady(): Promise<void> {
  if (!readyPromise) {
    readyPromise = getDb()
      .execute(sql.raw(ORDER_SCHEMA_SQL))
      .then(() => getDb().execute(sql.raw(UPGRADE_SQL)))
      .then(() => undefined)
      .catch((error) => {
        readyPromise = null;
        throw error;
      });
  }
  return readyPromise;
}
