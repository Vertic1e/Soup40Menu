import { NextResponse } from "next/server";
import { adminDenied } from "@/lib/admin";

import { getDb } from "@/db";
import { menuItems } from "@/db/schema";
import { eq } from "drizzle-orm";

/**
 * Saves the order dishes appear inside their category. Ids arrive in display
 * order; each one gets sort_order = its index. Only categories are rendered
 * as separate lists, so numbering per category is enough. Updates run one at a
 * time because hosted Postgres proxies often allow a single connection.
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
      await db.update(menuItems).set({ sortOrder: index }).where(eq(menuItems.id, ids[index]));
    }

    return NextResponse.json({ success: true, order: ids });
  } catch (error) {
    console.error("menu item reorder failed:", error);
    return NextResponse.json({ error: "Failed to reorder items" }, { status: 500 });
  }
}
