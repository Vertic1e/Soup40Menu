import { NextResponse } from "next/server";

import { adminDenied } from "@/lib/admin";
import { chargeOrder, getOrder, setOrderStatus, type OrderStatus } from "@/lib/orders";

export const dynamic = "force-dynamic";

const STATUSES: OrderStatus[] = ["open", "served", "paid", "cancelled"];

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const denied = adminDenied(req);
  if (denied) return denied;
  const { id } = await params;
  const order = await getOrder(Number(id));
  if (!order) return NextResponse.json({ error: "Order not found" }, { status: 404 });
  return NextResponse.json({ order });
}

/** Admin: mark served / paid / cancelled / reopened. */
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const denied = adminDenied(req);
  if (denied) return denied;

  const { id } = await params;
  const body = (await req.json().catch(() => ({}))) as {
    status?: string;
    payment?: { currency?: string; amountCents?: number; discountPercent?: number };
  };

  if (!body.status || !STATUSES.includes(body.status as OrderStatus)) {
    return NextResponse.json({ error: "Invalid status" }, { status: 400 });
  }

  try {
    const currency = body.payment?.currency;
    const payCurrency: "USD" | "KHR" = currency === "KHR" ? "KHR" : "USD";

    // Paying goes through chargeOrder so the discount is applied (and stored)
    // in one place. Everything else is a plain status change.
    const order =
      body.status === "paid"
        ? await chargeOrder(Number(id), {
            currency: payCurrency,
            discountPercent: Number(body.payment?.discountPercent) || 0,
          })
        : await setOrderStatus(Number(id), body.status as OrderStatus);
    if (!order) return NextResponse.json({ error: "Order not found" }, { status: 404 });
    return NextResponse.json({ order });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "Failed to update the order" }, { status: 500 });
  }
}
