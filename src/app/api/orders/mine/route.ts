import { NextResponse } from "next/server";

import { hasDatabase } from "@/db";
import { listOrders } from "@/lib/orders";

export const dynamic = "force-dynamic";

/** Customer: the orders placed from this phone. */
export async function GET(req: Request) {
  if (!hasDatabase()) return NextResponse.json({ orders: [] });

  const cookieHeader = req.headers.get("cookie") ?? "";
  const match = cookieHeader.match(/menu_guest=([^;]+)/);
  if (!match) return NextResponse.json({ orders: [] });

  try {
    const orders = await listOrders({ customerToken: decodeURIComponent(match[1]), limit: 20 });
    return NextResponse.json({ orders });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ orders: [] });
  }
}
