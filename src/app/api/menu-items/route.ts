import { NextResponse } from "next/server";
import { adminDenied, isAdmin } from "@/lib/admin";

import { getDb } from "@/db";
import { menuItems } from "@/db/schema";
import { getMenuItems } from "@/lib/store";

export async function GET(req: Request) {
  try {
    const items = await getMenuItems();
    // Hidden dishes are staff-only: they never reach a customer's screen.
    return NextResponse.json(isAdmin(req) ? items : items.filter((item) => !item.hidden));
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "Failed to fetch menu items" }, { status: 500 });
  }
}

export async function POST(req: Request) {
  const denied = adminDenied(req);
  if (denied) return denied;
  try {
    const db = getDb();
    const body = await req.json();
    const created = await db.insert(menuItems).values({
      categoryId: body.categoryId,
      name: body.name,
      description: body.description ?? null,
      price: body.price ?? null,
      imageUrl: body.imageUrl ?? null,
      available: body.available ?? true,
      hidden: body.hidden ?? false,
      sortOrder: body.sortOrder ?? 0,
    }).returning();
    return NextResponse.json(created[0]);
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "Failed to create menu item" }, { status: 500 });
  }
}
