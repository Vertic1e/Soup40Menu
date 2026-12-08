import { NextResponse } from "next/server";
import { adminDenied } from "@/lib/admin";

import { getDb } from "@/db";
import { menuItems } from "@/db/schema";

type IncomingItem = { name?: unknown; price?: unknown };

/** Case/space-insensitive key so "Tiger" and " tiger " are the same dish. */
function key(name: string): string {
  return name.trim().replace(/\s+/g, " ").toLowerCase();
}

/**
 * Bulk create. Used by the "add a whole list at once" box in the menu editor.
 * Names that already exist (or repeat inside the payload) are skipped, so
 * pressing the button twice never doubles the menu. Inserts run one at a time
 * because hosted Postgres proxies often allow a single connection.
 */
export async function POST(req: Request) {
  const denied = adminDenied(req);
  if (denied) return denied;

  try {
    const body = await req.json();
    const categoryId = Number(body?.categoryId);
    const raw = Array.isArray(body?.items) ? (body.items as IncomingItem[]) : [];

    if (!Number.isFinite(categoryId) || categoryId <= 0) {
      return NextResponse.json({ error: "Pick a category first" }, { status: 400 });
    }
    if (raw.length === 0) {
      return NextResponse.json({ error: "Nothing to add" }, { status: 400 });
    }
    if (raw.length > 500) {
      return NextResponse.json({ error: "Too many items in one go (max 500)" }, { status: 400 });
    }

    const db = getDb();
    const existing = await db.select({ name: menuItems.name }).from(menuItems);
    const seen = new Set(existing.map((row) => key(row.name)));

    let sortOrder = existing.length;
    let created = 0;
    const skipped: { name: string; reason: "duplicate" | "empty" }[] = [];

    for (const item of raw) {
      const name = String(item?.name ?? "").trim();
      if (!name) {
        skipped.push({ name: "(blank)", reason: "empty" });
        continue;
      }
      const k = key(name);
      if (seen.has(k)) {
        skipped.push({ name, reason: "duplicate" });
        continue;
      }
      seen.add(k);

      const priceRaw = item?.price;
      const price =
        priceRaw === null || priceRaw === undefined || `${priceRaw}`.trim() === ""
          ? null
          : `${priceRaw}`.trim();

      await db.insert(menuItems).values({
        categoryId,
        name,
        price,
        description: null,
        imageUrl: null,
        available: true,
        sortOrder: sortOrder++,
      });
      created += 1;
    }

    return NextResponse.json({ created, skipped });
  } catch (error) {
    console.error("bulk menu import failed:", error);
    return NextResponse.json({ error: "Failed to add items" }, { status: 500 });
  }
}
