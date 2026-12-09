import { NextResponse } from "next/server";

import { kitchenDenied } from "@/lib/admin";
import { getOrder, setOrderStatus } from "@/lib/orders";

export const dynamic = "force-dynamic";

/**
 * Kitchen: mark a whole bill served (or back to waiting).
 * Only the served flag is accepted — quantities, notes and dishes are the
 * manager's business, so this route never looks at them.
 */
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const denied = kitchenDenied(req);
  if (denied) return denied;

  const { id } = await params;
  const orderId = Number(id);
  const order = await getOrder(orderId);
  if (!order) return NextResponse.json({ error: "Order not found" }, { status: 404 });
  if (order.status === "paid" || order.status === "cancelled") {
    return NextResponse.json({ error: "This bill is closed" }, { status: 409 });
  }

  const body = (await req.json().catch(() => ({}))) as { served?: boolean };
  if (typeof body.served !== "boolean") {
    return NextResponse.json({ error: "Nothing to change" }, { status: 400 });
  }

  try {
    const updated = await setOrderStatus(orderId, body.served ? "served" : "open");
    return NextResponse.json({ order: updated });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "Could not update the bill" }, { status: 500 });
  }
}
