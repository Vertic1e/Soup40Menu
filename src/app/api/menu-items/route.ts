import { NextResponse } from "next/server";
import { adminDenied, isAdmin } from "@/lib/admin";

import { getDb } from "@/db";
import { menuItems } from "@/db/schema";
import { getCategories, getMenuItems } from "@/lib/store";

export async function GET(req: Request) {
  try {
    const items = await getMenuItems();
    // Same rule as categories: the public list is public for everybody, and
    // staff ask for the full list with ?all=1 (their admin cookie is checked).
    const wantsAll = new URL(req.url).searchParams.get("all") === "1";
    if (wantsAll && isAdmin(req)) return NextResponse.json(items);

    // Staff-only dishes — flagged individually or living in a staff-only
    // section — never reach a customer's screen.
    const categories = await getCategories();
    const hiddenSections = new Set(categories.filter((category) => category.hidden).map((category) => category.id));
    return NextResponse.json(
      items.filter((item) => !item.hidden && !hiddenSections.has(item.categoryId)),
    );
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
