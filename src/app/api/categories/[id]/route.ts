import { NextResponse } from "next/server";
import { adminDenied } from "@/lib/admin";

import { getDb } from "@/db";
import { categories } from "@/db/schema";
import { eq } from "drizzle-orm";

export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const denied = adminDenied(req);
  if (denied) return denied;
  try {
    const db = getDb();
    const { id } = await params;
    const body = await req.json();
    const updated = await db
      .update(categories)
      .set({
        name: body.name,
        icon: body.icon,
        optionId: Number.isFinite(Number(body.optionId)) && Number(body.optionId) > 0 ? Number(body.optionId) : null,
        sortOrder: body.sortOrder,
      })
      .where(eq(categories.id, parseInt(id)))
      .returning();
    return NextResponse.json(updated[0]);
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "Failed to update category" }, { status: 500 });
  }
}

export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const denied = adminDenied(req);
  if (denied) return denied;
  try {
    const db = getDb();
    const { id } = await params;
    await db.delete(categories).where(eq(categories.id, parseInt(id)));
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "Failed to delete category" }, { status: 500 });
  }
}
