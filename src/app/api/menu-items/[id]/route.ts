import { NextResponse } from "next/server";
import { adminEnabled } from "@/lib/admin";

import { getDb } from "@/db";
import { menuItems } from "@/db/schema";
import { eq } from "drizzle-orm";

export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!adminEnabled()) {
    return NextResponse.json({ error: "Admin is disabled" }, { status: 403 });
  }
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

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!adminEnabled()) {
    return NextResponse.json({ error: "Admin is disabled" }, { status: 403 });
  }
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
