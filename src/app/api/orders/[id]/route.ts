import { NextResponse } from "next/server";

import { adminDenied } from "@/lib/admin";
import { getOrder, setOrderStatus, type OrderStatus } from "@/lib/orders";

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
    payment?: { currency?: string; amountCents?: number };
  };

  if (!body.status || !STATUSES.includes(body.status as OrderStatus)) {
    return NextResponse.json({ error: "Invalid status" }, { status: 400 });
  }

  try {
    const currency = body.payment?.currency;
    const payment: { currency: "USD" | "KHR"; amountCents: number } | undefined =
      currency === "USD" || currency === "KHR"
        ? {
            currency: currency === "USD" ? "USD" : "KHR",
            amountCents: Number.isFinite(body.payment?.amountCents) ? Number(body.payment?.amountCents) : 0,
          }
        : undefined;

    const order = await setOrderStatus(Number(id), body.status as OrderStatus, payment);
    if (!order) return NextResponse.json({ error: "Order not found" }, { status: 404 });
    return NextResponse.json({ order });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "Failed to update the order" }, { status: 500 });
  }
}
