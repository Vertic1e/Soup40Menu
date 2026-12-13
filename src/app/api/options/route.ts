import { NextResponse } from "next/server";

import { adminDenied } from "@/lib/admin";
import { getDb } from "@/db";
import { menuOptions } from "@/db/schema";
import { getOptions, replaceOptionRequiredItems } from "@/lib/store";

export const dynamic = "force-dynamic";

/** Public: the cards shown right after a customer scans a table QR. */
export async function GET() {
  try {
    return NextResponse.json(await getOptions());
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "Failed to fetch options" }, { status: 500 });
  }
}

export async function POST(req: Request) {
  const denied = adminDenied(req);
  if (denied) return denied;
  try {
    const body = await req.json();
    const name = String(body.name ?? "").trim();
    if (!name) return NextResponse.json({ error: "Give the option a name" }, { status: 400 });

    const existing = await getOptions();
    const [created] = await getDb()
      .insert(menuOptions)
      .values({
        name,
        icon: String(body.icon ?? "🍽️").slice(0, 8) || "🍽️",
        imageUrl: body.imageUrl ? String(body.imageUrl) : null,
        sortOrder: existing.length,
      })
      .returning();
    const requiredItemIds = await replaceOptionRequiredItems(created.id, body.requiredItemIds);
    return NextResponse.json({ ...created, requiredItemIds }, { status: 201 });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "Failed to create the option" }, { status: 500 });
  }
}
