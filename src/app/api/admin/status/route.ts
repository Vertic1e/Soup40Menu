import { NextResponse } from "next/server";
import { adminEnabled } from "@/lib/admin";

export async function GET() {
  return NextResponse.json({ enabled: adminEnabled() });
}
