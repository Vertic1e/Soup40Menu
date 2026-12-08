import { NextResponse } from "next/server";

import { adminDenied } from "@/lib/admin";
import { createTable, ensureTables, listTables } from "@/lib/orders";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const denied = adminDenied(req);
  if (denied) return denied;
  await ensureTables();
  return NextResponse.json({ tables: await listTables() });
}

export async function POST(req: Request) {
  const denied = adminDenied(req);
  if (denied) return denied;

  const body = (await req.json().catch(() => ({}))) as { number?: string };
  const number = String(body.number ?? "").trim();
  if (!number) return NextResponse.json({ error: "Table name is required" }, { status: 400 });

  try {
    return NextResponse.json({ table: await createTable(number.slice(0, 12)) }, { status: 201 });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "That table already exists" }, { status: 409 });
  }
}
