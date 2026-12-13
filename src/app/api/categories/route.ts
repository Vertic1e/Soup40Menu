import { NextResponse } from "next/server";
import { adminDenied, isAdmin } from "@/lib/admin";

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

export async function GET(req: Request) {
  try {
    const categories = await getCategories();
    // A staff-only section never reaches a customer's screen — not even when
    // the phone asking is the manager's own phone with the admin cookie on it
    // (that is exactly how a hidden section used to leak back into the menu).
    // Staff who need the full list ask for it explicitly with ?all=1.
    const wantsAll = new URL(req.url).searchParams.get("all") === "1";
    if (wantsAll && isAdmin(req)) return NextResponse.json(categories);
    return NextResponse.json(categories.filter((category) => !category.hidden));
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
      hidden: body.hidden === true,
      sortOrder: body.sortOrder ?? 0,
    }).returning();
    const optionIds = await setCategoryOptions(created[0].id, body.optionIds);
    return NextResponse.json({ ...created[0], optionIds }, { status: 201 });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "Failed to create category" }, { status: 500 });
  }
}
