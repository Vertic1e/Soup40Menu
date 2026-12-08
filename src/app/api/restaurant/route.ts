import { NextResponse } from "next/server";
import { adminEnabled } from "@/lib/admin";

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
  if (!adminEnabled()) {
    return NextResponse.json({ error: "Admin is disabled" }, { status: 403 });
  }
  try {
    const db = getDb();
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
