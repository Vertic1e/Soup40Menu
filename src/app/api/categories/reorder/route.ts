import { NextResponse } from "next/server";
import { adminDenied } from "@/lib/admin";

import { getDb } from "@/db";
import { categories } from "@/db/schema";
import { eq } from "drizzle-orm";

/**
 * Saves the order categories appear on the customer page: the id at index 0 is
 * shown first. Rewrites `sort_order` 0..n-1 for every listed category, which
 * also repairs rows that share the same sort order. Updates run one at a time
 * because hosted Postgres proxies often allow a single connection.
 */
export async function POST(req: Request) {
  const denied = adminDenied(req);
  if (denied) return denied;

  try {
    const body = await req.json();
    const order: unknown[] = Array.isArray(body?.order) ? body.order : [];
    const ids = order.map((value) => Number(value)).filter((id) => Number.isInteger(id) && id > 0);

    if (ids.length === 0) {
      return NextResponse.json({ error: "Nothing to reorder" }, { status: 400 });
    }

    const db = getDb();
    for (let index = 0; index < ids.length; index += 1) {
      await db.update(categories).set({ sortOrder: index }).where(eq(categories.id, ids[index]));
    }

    return NextResponse.json({ success: true, order: ids });
  } catch (error) {
    console.error("category reorder failed:", error);
    return NextResponse.json({ error: "Failed to reorder categories" }, { status: 500 });
  }
}
