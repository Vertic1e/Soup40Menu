import { NextResponse } from "next/server";
import { adminEnabled } from "@/lib/admin";

import { db } from "@/db";
import { menuItems } from "@/db/schema";
import { asc } from "drizzle-orm";

export async function GET() {
  try {
    const items = await db.select().from(menuItems).orderBy(asc(menuItems.sortOrder));
    return NextResponse.json(items);
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "Failed to fetch menu items" }, { status: 500 });
  }
}

export async function POST(req: Request) {
  if (!adminEnabled()) {
    return NextResponse.json({ error: "Admin is disabled" }, { status: 403 });
  }
  try {
    const body = await req.json();
    const created = await db.insert(menuItems).values({
      categoryId: body.categoryId,
      name: body.name,
      description: body.description ?? null,
      price: body.price ?? null,
      imageUrl: body.imageUrl ?? null,
      available: body.available ?? true,
      sortOrder: body.sortOrder ?? 0,
    }).returning();
    return NextResponse.json(created[0]);
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "Failed to create menu item" }, { status: 500 });
  }
}
