import { getDb, hasDatabase } from "@/db";
import { sql } from "drizzle-orm";

export const dynamic = "force-dynamic";

export async function GET() {
  const mode = hasDatabase() ? "database" : "static";
  if (!hasDatabase()) {
    return Response.json({ ok: true, mode });
  }
  try {
    await getDb().execute(sql`select 1`);
    return Response.json({ ok: true, mode });
  } catch {
    return Response.json({ ok: false, mode }, { status: 500 });
  }
}
