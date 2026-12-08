import { NextResponse } from "next/server";

import { adminDenied } from "@/lib/admin";
import { provisionDatabase, tablesExist } from "@/lib/provision";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const denied = adminDenied(req);
  if (denied) return denied;
  return NextResponse.json({ tables: await tablesExist() });
}

/** Creates the tables and (only when empty) loads src/data/menu.json. */
export async function POST(req: Request) {
  const denied = adminDenied(req);
  if (denied) return denied;
  try {
    const result = await provisionDatabase();
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    console.error(error);
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : "Setup failed" },
      { status: 500 },
    );
  }
}
