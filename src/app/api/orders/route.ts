import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";

import { adminDenied } from "@/lib/admin";
import { hasDatabase } from "@/db";
import {
  createOrder,
  getTableByToken,
  listOrders,
  salesSummary,
  type OrderStatus,
} from "@/lib/orders";

export const dynamic = "force-dynamic";

const GUEST_COOKIE = "menu_guest";

/** A customer's phone stays linked to its table for four hours. */
const GUEST_SESSION_SECONDS = 60 * 60 * 4;

/** Admin: every order, newest first. */
export async function GET(req: Request) {
  const denied = adminDenied(req);
  if (denied) return denied;

  const url = new URL(req.url);
  const status = url.searchParams.get("status");
  const tableId = Number(url.searchParams.get("tableId"));

  try {
    const filter =
      status === "all" ? undefined : ((status as OrderStatus | "active" | null) ?? "active");

    // Sequential on purpose: one pooled connection is enough here and it keeps
    // concurrent queries away from single-connection Postgres proxies.
    const orders = await listOrders({
      status: filter ?? undefined,
      tableId: Number.isFinite(tableId) && tableId > 0 ? tableId : undefined,
    });
    const summary = await salesSummary();
    return NextResponse.json({ orders, summary });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "Failed to load orders" }, { status: 500 });
  }
}

/** Customer: place an order from a table QR code. */
export async function POST(req: Request) {
  if (!hasDatabase()) {
    return NextResponse.json({ error: "Ordering is not available yet" }, { status: 503 });
  }

  try {
    const body = (await req.json().catch(() => ({}))) as {
      tableToken?: string;
      note?: string;
      items?: { menuItemId?: number; quantity?: number; note?: string; optionId?: number }[];
    };

    if (!body.tableToken) {
      return NextResponse.json({ error: "Missing table" }, { status: 400 });
    }
    const table = await getTableByToken(body.tableToken);
    if (!table) {
      return NextResponse.json({ error: "Unknown table — rescan the QR code" }, { status: 404 });
    }

    const items = (body.items ?? [])
      .filter((item): item is { menuItemId: number; quantity: number; note?: string; optionId?: number } =>
        Number.isFinite(item.menuItemId) && Number(item.menuItemId) > 0,
      )
      .map((item) => ({
        menuItemId: Number(item.menuItemId),
        quantity: Number(item.quantity) || 1,
        note: item.note ?? null,
        optionId: Number(item.optionId) > 0 ? Number(item.optionId) : null,
      }));

    if (items.length === 0) {
      return NextResponse.json({ error: "Your order is empty" }, { status: 400 });
    }

    const cookieHeader = req.headers.get("cookie") ?? "";
    const match = cookieHeader.match(new RegExp(`${GUEST_COOKIE}=([^;]+)`));
    const guestToken = match ? decodeURIComponent(match[1]) : randomUUID();

    const { order, appended } = await createOrder({
      tableId: table.id,
      customerToken: guestToken,
      note: body.note?.slice(0, 300) ?? null,
      items,
    });

    const response = NextResponse.json({ order, appended }, { status: 201 });
    if (!match) {
      response.cookies.set(GUEST_COOKIE, guestToken, {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        path: "/",
        maxAge: GUEST_SESSION_SECONDS,
      });
    }
    return response;
  } catch (error) {
    console.error(error);
    const message = error instanceof Error ? error.message : "Could not place the order";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
