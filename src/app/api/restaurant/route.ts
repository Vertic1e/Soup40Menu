import { NextResponse } from "next/server";
import { adminDenied } from "@/lib/admin";

import { getDb } from "@/db";
import { restaurantInfo } from "@/db/schema";
import { getRestaurant } from "@/lib/store";
import { eq } from "drizzle-orm";

export async function GET() {
  try {
    return NextResponse.json(await getRestaurant());
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "Failed to fetch restaurant info" }, { status: 500 });
  }
}

export async function PUT(req: Request) {
  const denied = adminDenied(req);
  if (denied) return denied;
  try {
    const db = getDb();
    const body = (await req.json()) as Record<string, unknown>;

    // Only known fields are written, so a stray key cannot break the row.
    type Patch = {
      name?: string;
      subtitle?: string | null;
      phone?: string | null;
      telegramUrl?: string | null;
      locationUrl?: string | null;
      wifiPassword?: string | null;
      logoUrl?: string | null;
      footerNote?: string | null;
      discountPercent?: number;
      receiptWidth?: number;
    };
    const patch: Patch = {};
    const texts = ["name", "subtitle", "phone", "telegramUrl", "locationUrl", "wifiPassword", "logoUrl", "footerNote"] as const;
    for (const key of texts) {
      const value = body[key];
      if (value === undefined) continue;
      if (key === "name") patch.name = String(value ?? "").trim() || "Restaurant";
      else patch[key] = value === null ? null : String(value);
    }
    if (body.receiptWidth !== undefined) {
      const width = Number(body.receiptWidth);
      // only the two roll sizes thermal printers actually come in
      if (Number.isFinite(width)) patch.receiptWidth = width === 58 ? 58 : 80;
    }
    if (body.discountPercent !== undefined) {
      const percent = Number(body.discountPercent);
      if (Number.isFinite(percent)) patch.discountPercent = Math.max(0, Math.min(100, Math.round(percent)));
    }

    const existing = await db.select().from(restaurantInfo).limit(1);
    if (existing.length === 0) {
      const created = await db
        .insert(restaurantInfo)
        .values({ ...patch, name: patch.name ?? "Restaurant" })
        .returning();
      return NextResponse.json(created[0]);
    } else {
      const updated = await db
        .update(restaurantInfo)
        .set({ ...patch, updatedAt: new Date() })
        .where(eq(restaurantInfo.id, existing[0].id))
        .returning();
      return NextResponse.json(updated[0]);
    }
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "Failed to update restaurant info" }, { status: 500 });
  }
}
