import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";

import { adminDenied } from "@/lib/admin";
import { getDb } from "@/db";
import { menuOptions } from "@/db/schema";

/** Saves the order the option cards appear in after the QR scan. */
export async function POST(req: Request) {
  const denied = adminDenied(req);
  if (denied) return denied;

  try {
    const body = await req.json();
    const order: unknown[] = Array.isArray(body?.order) ? body.order : [];
    const ids = order.map((value) => Number(value)).filter((id) => Number.isInteger(id) && id > 0);
    if (ids.length === 0) return NextResponse.json({ error: "Nothing to reorder" }, { status: 400 });

    const db = getDb();
    for (let index = 0; index < ids.length; index += 1) {
      await db.update(menuOptions).set({ sortOrder: index }).where(eq(menuOptions.id, ids[index]));
    }
    return NextResponse.json({ success: true, order: ids });
  } catch (error) {
    console.error("option reorder failed:", error);
    return NextResponse.json({ error: "Failed to reorder options" }, { status: 500 });
  }
}
