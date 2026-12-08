import { NextResponse } from "next/server";

import { adminDenied } from "@/lib/admin";
import { countOrderItems, getOrder, removeOrderItem, updateOrderItem } from "@/lib/orders";

export const dynamic = "force-dynamic";

async function guard(id: number) {
  const order = await getOrder(id);
  if (!order) return { error: NextResponse.json({ error: "Order not found" }, { status: 404 }) };
  if (order.status === "paid" || order.status === "cancelled") {
    return { error: NextResponse.json({ error: "This order is closed" }, { status: 409 }) };
  }
  return { order };
}

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string; itemId: string }> },
) {
  const denied = adminDenied(req);
  if (denied) return denied;

  const { id, itemId } = await params;
  const orderId = Number(id);
  const checked = await guard(orderId);
  if (checked.error) return checked.error;

  const body = (await req.json().catch(() => ({}))) as {
    quantity?: number;
    note?: string | null;
    served?: boolean;
  };

  try {
    if (typeof body.quantity === "number" && body.quantity < 1) {
      await removeOrderItem(orderId, Number(itemId));
    } else {
      await updateOrderItem(orderId, Number(itemId), body);
    }

    if ((await countOrderItems(orderId)) === 0) {
      return NextResponse.json(
        { error: "An order needs at least one item — cancel the order instead", order: await getOrder(orderId) },
        { status: 409 },
      );
    }

    return NextResponse.json({ order: await getOrder(orderId) });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "Could not update the item" }, { status: 500 });
  }
}

export async function DELETE(
  req: Request,
  { params }: { params: Promise<{ id: string; itemId: string }> },
) {
  const denied = adminDenied(req);
  if (denied) return denied;

  const { id, itemId } = await params;
  const orderId = Number(id);
  const checked = await guard(orderId);
  if (checked.error) return checked.error;

  try {
    await removeOrderItem(orderId, Number(itemId));
    if ((await countOrderItems(orderId)) === 0) {
      return NextResponse.json(
        { error: "An order needs at least one item — cancel the order instead", order: await getOrder(orderId) },
        { status: 409 },
      );
    }
    return NextResponse.json({ order: await getOrder(orderId) });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "Could not remove the item" }, { status: 500 });
  }
}
