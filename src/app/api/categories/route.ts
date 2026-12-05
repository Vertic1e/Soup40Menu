import { NextResponse } from "next/server";
import { adminEnabled } from "@/lib/admin";

import { db } from "@/db";
import { categories } from "@/db/schema";
import { asc } from "drizzle-orm";

export async function GET() {
  try {
    const cats = await db.select().from(categories).orderBy(asc(categories.sortOrder));
    return NextResponse.json(cats);
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "Failed to fetch categories" }, { status: 500 });
  }
}

export async function POST(req: Request) {
  if (!adminEnabled()) {
    return NextResponse.json({ error: "Admin is disabled" }, { status: 403 });
  }
  try {
    const body = await req.json();
    const created = await db.insert(categories).values({
      name: body.name,
      icon: body.icon ?? "🍽️",
      sortOrder: body.sortOrder ?? 0,
    }).returning();
    return NextResponse.json(created[0]);
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "Failed to create category" }, { status: 500 });
  }
}
