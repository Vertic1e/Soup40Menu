import { NextResponse } from "next/server";

import { adminDenied } from "@/lib/admin";
import { deleteTable, tableHasOpenOrders } from "@/lib/orders";

export const dynamic = "force-dynamic";

export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const denied = adminDenied(req);
  if (denied) return denied;

  const { id } = await params;
  const tableId = Number(id);
  if (await tableHasOpenOrders(tableId)) {
    return NextResponse.json({ error: "Close or cancel this table's open orders first" }, { status: 409 });
  }

  await deleteTable(tableId);
  return NextResponse.json({ ok: true });
}
