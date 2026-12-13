import { NextResponse } from "next/server";
import { adminDenied } from "@/lib/admin";

import { getDb } from "@/db";
import { categories, categoryOptions, menuOptions } from "@/db/schema";
import { and, eq, inArray } from "drizzle-orm";

/** Replaces the option links of one category. Only real option ids are kept. */
async function setCategoryOptions(categoryId: number, value: unknown) {
  const db = getDb();
  const requested = (Array.isArray(value) ? value : [])
    .map((id) => Number(id))
    .filter((id) => Number.isInteger(id) && id > 0);

  let ids = requested;
  if (requested.length > 0) {
    const existing = await db
      .select({ id: menuOptions.id })
      .from(menuOptions)
      .where(inArray(menuOptions.id, requested));
    const allowed = new Set(existing.map((row) => row.id));
    ids = requested.filter((id) => allowed.has(id));
  }

  await db.delete(categoryOptions).where(eq(categoryOptions.categoryId, categoryId));
  for (const optionId of ids) {
    await db.insert(categoryOptions).values({ categoryId, optionId }).onConflictDoNothing();
  }
  return ids;
}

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
        hidden: body.hidden === undefined ? undefined : body.hidden === true,
        sortOrder: body.sortOrder,
      })
      .where(eq(categories.id, parseInt(id)))
      .returning();
    if (!updated[0]) return NextResponse.json({ error: "Not found" }, { status: 404 });
    const optionIds = await setCategoryOptions(updated[0].id, body.optionIds);
    return NextResponse.json({ ...updated[0], optionIds });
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
