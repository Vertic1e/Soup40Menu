import { NextResponse } from "next/server";

import { adminDenied } from "@/lib/admin";
import { addOrderItem, getOrder } from "@/lib/orders";

export const dynamic = "force-dynamic";

/** Admin: add a dish to an existing order. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const denied = adminDenied(req);
  if (denied) return denied;

  const { id } = await params;
  const orderId = Number(id);
  const body = (await req.json().catch(() => ({}))) as {
    menuItemId?: number;
    quantity?: number;
    note?: string;
  };

  if (!Number.isFinite(body.menuItemId)) {
    return NextResponse.json({ error: "Missing item" }, { status: 400 });
  }

  try {
    const current = await getOrder(orderId);
    if (!current) return NextResponse.json({ error: "Order not found" }, { status: 404 });
    if (current.status === "paid" || current.status === "cancelled") {
      return NextResponse.json({ error: "This order is closed" }, { status: 409 });
    }

    await addOrderItem(orderId, {
      menuItemId: Number(body.menuItemId),
      quantity: Number(body.quantity) || 1,
      note: body.note ?? null,
    });
    return NextResponse.json({ order: await getOrder(orderId) });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "Could not add the item" }, { status: 500 });
  }
}
