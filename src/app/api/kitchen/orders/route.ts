import { NextResponse } from "next/server";

import { kitchenDenied } from "@/lib/admin";
import { listOrders } from "@/lib/orders";

export const dynamic = "force-dynamic";

/** Kitchen: every bill still open on the floor, with per-line served flags. */
export async function GET(req: Request) {
  const denied = kitchenDenied(req);
  if (denied) return denied;

  try {
    const orders = await listOrders({ status: "active" });
    return NextResponse.json({ orders });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "Failed to load orders" }, { status: 500 });
  }
}
