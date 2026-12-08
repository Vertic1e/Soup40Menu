import { NextResponse } from "next/server";
import { adminDenied } from "@/lib/admin";

import { getDb } from "@/db";
import { menuItems } from "@/db/schema";
import { eq } from "drizzle-orm";

export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const denied = adminDenied(req);
  if (denied) return denied;
  try {
    const db = getDb();
    const { id } = await params;
    const body = await req.json();
    const updated = await db
      .update(menuItems)
      .set({
        categoryId: body.categoryId,
        name: body.name,
        description: body.description ?? null,
        price: body.price ?? null,
        imageUrl: body.imageUrl ?? null,
        available: body.available,
        hidden: body.hidden ?? false,
        sortOrder: body.sortOrder,
      })
      .where(eq(menuItems.id, parseInt(id)))
      .returning();
    return NextResponse.json(updated[0]);
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "Failed to update menu item" }, { status: 500 });
  }
}

export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const denied = adminDenied(req);
  if (denied) return denied;
  try {
    const db = getDb();
    const { id } = await params;
    await db.delete(menuItems).where(eq(menuItems.id, parseInt(id)));
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "Failed to delete menu item" }, { status: 500 });
  }
}

/** Quick toggle used by the staff "sold out" list. */
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const denied = adminDenied(req);
  if (denied) return denied;

  const { id } = await params;
  const body = (await req.json().catch(() => ({}))) as { available?: boolean };

  if (typeof body.available !== "boolean") {
    return NextResponse.json({ error: "available must be true or false" }, { status: 400 });
  }

  try {
    const [updated] = await getDb()
      .update(menuItems)
      .set({ available: body.available })
      .where(eq(menuItems.id, parseInt(id)))
      .returning();
    if (!updated) return NextResponse.json({ error: "Not found" }, { status: 404 });
    return NextResponse.json(updated);
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "Failed to update availability" }, { status: 500 });
  }
}
