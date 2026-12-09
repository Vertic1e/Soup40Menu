import { NextResponse } from "next/server";

import { adminDenied } from "@/lib/admin";
import { deleteTable, tableHasOpenOrders, updateTableNumber } from "@/lib/orders";

export const dynamic = "force-dynamic";

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const denied = adminDenied(req);
  if (denied) return denied;

  const { id } = await params;
  const body = (await req.json().catch(() => ({}))) as { number?: string };
  const number = String(body.number ?? "").trim();
  if (!number) return NextResponse.json({ error: "Table name is required" }, { status: 400 });

  try {
    const table = await updateTableNumber(Number(id), number.slice(0, 12));
    if (!table) return NextResponse.json({ error: "Table not found" }, { status: 404 });
    return NextResponse.json({ table });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "That table number is already taken" }, { status: 409 });
  }
}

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
