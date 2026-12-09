import { NextResponse } from "next/server";

import { kitchenDenied } from "@/lib/admin";
import { getOrder, updateOrderItem } from "@/lib/orders";

export const dynamic = "force-dynamic";

/** Kitchen: flip one dish between waiting and served. Nothing else is accepted. */
export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string; itemId: string }> },
) {
  const denied = kitchenDenied(req);
  if (denied) return denied;

  const { id, itemId } = await params;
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
    await updateOrderItem(orderId, Number(itemId), { served: body.served });
    return NextResponse.json({ order: await getOrder(orderId) });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "Could not update the dish" }, { status: 500 });
  }
}
