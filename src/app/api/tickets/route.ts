import { NextResponse } from "next/server";

import { adminDenied } from "@/lib/admin";
import { addItemsToTable, getTableByToken, listTables } from "@/lib/orders";

export const dynamic = "force-dynamic";

/**
 * Admin: add dishes to a table's ticket (creates the ticket when the table has
 * none yet, e.g. a walk-in ordering at the counter).
 */
export async function POST(req: Request) {
  const denied = adminDenied(req);
  if (denied) return denied;

  const body = (await req.json().catch(() => ({}))) as {
    tableId?: number;
    tableToken?: string;
    note?: string;
    items?: { menuItemId?: number; quantity?: number }[];
  };

  let tableId = Number(body.tableId);
  if (!Number.isFinite(tableId) || tableId <= 0) {
    if (!body.tableToken) return NextResponse.json({ error: "Missing table" }, { status: 400 });
    const table = await getTableByToken(String(body.tableToken));
    if (!table) return NextResponse.json({ error: "Unknown table" }, { status: 404 });
    tableId = table.id;
  }

  const items = (body.items ?? [])
    .filter((item) => Number.isFinite(item.menuItemId))
    .map((item) => ({ menuItemId: Number(item.menuItemId), quantity: Number(item.quantity) || 1 }));

  if (items.length === 0) return NextResponse.json({ error: "Choose at least one dish" }, { status: 400 });

  try {
    const result = await addItemsToTable(tableId, items, body.note ?? null);
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    console.error(error);
    const message = error instanceof Error ? error.message : "Could not add the items";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

/** Admin: tables list, used by the board to open a ticket on any table. */
export async function GET(req: Request) {
  const denied = adminDenied(req);
  if (denied) return denied;
  return NextResponse.json({ tables: await listTables() });
}
