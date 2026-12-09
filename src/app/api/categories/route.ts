import { NextResponse } from "next/server";
import { adminDenied } from "@/lib/admin";

import { getDb } from "@/db";
import { categories } from "@/db/schema";
import { getCategories } from "@/lib/store";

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
      optionId: Number.isFinite(Number(body.optionId)) && Number(body.optionId) > 0 ? Number(body.optionId) : null,
      sortOrder: body.sortOrder ?? 0,
    }).returning();
    return NextResponse.json(created[0]);
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "Failed to create category" }, { status: 500 });
  }
}
