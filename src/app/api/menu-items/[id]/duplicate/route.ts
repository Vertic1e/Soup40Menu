import { NextResponse } from "next/server";
import { eq, sql } from "drizzle-orm";

import { adminDenied } from "@/lib/admin";
import { getDb } from "@/db";
import { menuItems } from "@/db/schema";

export const dynamic = "force-dynamic";

/**
 * Admin: copy a dish into another category.
 *
 * Name, description, price, photo and the staff-only flag come along; the copy
 * lands at the end of the target category, so the original stays exactly where
 * it was.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const denied = adminDenied(req);
  if (denied) return denied;

  const { id } = await params;
  const sourceId = Number(id);
  const body = (await req.json().catch(() => ({}))) as { categoryId?: number };
  const categoryId = Number(body.categoryId);

  if (!Number.isInteger(sourceId) || sourceId <= 0) {
    return NextResponse.json({ error: "Unknown dish" }, { status: 400 });
  }
  if (!Number.isInteger(categoryId) || categoryId <= 0) {
    return NextResponse.json({ error: "Pick a category" }, { status: 400 });
  }

  try {
    const db = getDb();
    const [source] = await db.select().from(menuItems).where(eq(menuItems.id, sourceId)).limit(1);
    if (!source) return NextResponse.json({ error: "Dish not found" }, { status: 404 });

    const [{ next }] = await db
      .select({ next: sql<number>`coalesce(max(sort_order), -1)::int + 1` })
      .from(menuItems)
      .where(eq(menuItems.categoryId, categoryId));

    const [created] = await db
      .insert(menuItems)
      .values({
        categoryId,
        name: source.name,
        description: source.description,
        price: source.price,
        imageUrl: source.imageUrl,
        available: source.available,
        hidden: source.hidden,
        sortOrder: Number(next),
      })
      .returning();

    return NextResponse.json({ item: created }, { status: 201 });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "Could not copy the dish" }, { status: 500 });
  }
}
