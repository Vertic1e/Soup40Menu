import { NextResponse } from "next/server";
import { adminDenied } from "@/lib/admin";

import { eq, inArray } from "drizzle-orm";

import { getDb } from "@/db";
import { categories, categoryOptions, menuOptions } from "@/db/schema";
import { getCategories } from "@/lib/store";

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

export async function GET() {
  try {
    return NextResponse.json(await getCategories());
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "Failed to fetch categories" }, { status: 500 });
  }
}

export async function POST(req: Request) {
  const denied = adminDenied(req);
  if (denied) return denied;
  try {
    const db = getDb();
    const body = await req.json();
    const created = await db.insert(categories).values({
      name: body.name,
      icon: body.icon ?? "🍽️",
      sortOrder: body.sortOrder ?? 0,
    }).returning();
    const optionIds = await setCategoryOptions(created[0].id, body.optionIds);
    return NextResponse.json({ ...created[0], optionIds }, { status: 201 });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "Failed to create category" }, { status: 500 });
  }
}
