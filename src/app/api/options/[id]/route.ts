import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";

import { adminDenied } from "@/lib/admin";
import { getDb } from "@/db";
import { menuOptions } from "@/db/schema";
import { replaceOptionRequiredItems } from "@/lib/store";

export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const denied = adminDenied(req);
  if (denied) return denied;
  try {
    const { id } = await params;
    const body = await req.json();
    const name = String(body.name ?? "").trim();
    if (!name) return NextResponse.json({ error: "Give the option a name" }, { status: 400 });

    const [updated] = await getDb()
      .update(menuOptions)
      .set({
        name,
        icon: String(body.icon ?? "🍽️").slice(0, 8) || "🍽️",
        imageUrl: body.imageUrl ? String(body.imageUrl) : null,
        sortOrder: Number.isFinite(Number(body.sortOrder)) ? Number(body.sortOrder) : 0,
      })
      .where(eq(menuOptions.id, Number(id)))
      .returning();
    if (!updated) return NextResponse.json({ error: "Not found" }, { status: 404 });
    const requiredItemIds = await replaceOptionRequiredItems(updated.id, body.requiredItemIds);
    return NextResponse.json({ ...updated, requiredItemIds });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "Failed to update the option" }, { status: 500 });
  }
}

/** Deleting an option keeps its categories — they fall back to "every option". */
export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const denied = adminDenied(req);
  if (denied) return denied;
  try {
    const { id } = await params;
    await getDb().delete(menuOptions).where(eq(menuOptions.id, Number(id)));
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "Failed to delete the option" }, { status: 500 });
  }
}
