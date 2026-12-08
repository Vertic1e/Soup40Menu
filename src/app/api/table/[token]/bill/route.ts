import { NextResponse } from "next/server";

import { hasDatabase } from "@/db";
import { getActiveTicket, getTableByToken } from "@/lib/orders";

export const dynamic = "force-dynamic";

/** Public: the open bill for this table (only reachable with its QR token). */
export async function GET(_req: Request, { params }: { params: Promise<{ token: string }> }) {
  if (!hasDatabase()) return NextResponse.json({ table: null, ticket: null });

  const { token } = await params;
  const table = await getTableByToken(token).catch(() => null);
  if (!table) return NextResponse.json({ error: "Unknown table" }, { status: 404 });

  const ticket = await getActiveTicket(table.id).catch(() => null);
  return NextResponse.json({
    table: { id: table.id, number: table.number },
    ticket,
  });
}
