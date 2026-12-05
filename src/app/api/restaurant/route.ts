import { NextResponse } from "next/server";
import { adminEnabled } from "@/lib/admin";

import { db } from "@/db";
import { restaurantInfo } from "@/db/schema";
import { eq } from "drizzle-orm";

export async function GET() {
  try {
    const info = await db.select().from(restaurantInfo).limit(1);
    return NextResponse.json(info[0] ?? null);
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "Failed to fetch restaurant info" }, { status: 500 });
  }
}

export async function PUT(req: Request) {
  if (!adminEnabled()) {
    return NextResponse.json({ error: "Admin is disabled" }, { status: 403 });
  }
  try {
    const body = await req.json();
    const existing = await db.select().from(restaurantInfo).limit(1);
    if (existing.length === 0) {
      const created = await db.insert(restaurantInfo).values(body).returning();
      return NextResponse.json(created[0]);
    } else {
      const updated = await db
        .update(restaurantInfo)
        .set({ ...body, updatedAt: new Date() })
        .where(eq(restaurantInfo.id, existing[0].id))
        .returning();
      return NextResponse.json(updated[0]);
    }
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "Failed to update restaurant info" }, { status: 500 });
  }
}
