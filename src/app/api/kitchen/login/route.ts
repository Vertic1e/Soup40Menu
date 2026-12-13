import { NextResponse } from "next/server";

import {
  KITCHEN_COOKIE,
  SESSION_MAX_AGE_SECONDS,
  adminEnabled,
  kitchenAuthRequired,
  kitchenPasswordMatches,
  kitchenSessionValue,
} from "@/lib/admin";

export const dynamic = "force-dynamic";

/** Cook signs in with the kitchen PIN (KITCHEN_PASSWORD, else ADMIN_PASSWORD). */
export async function POST(req: Request) {
  if (!adminEnabled()) {
    return NextResponse.json({ error: "Ordering is not set up yet" }, { status: 403 });
  }
  if (!kitchenAuthRequired()) return NextResponse.json({ ok: true });

  const body = (await req.json().catch(() => ({}))) as { password?: unknown };
  const password = typeof body.password === "string" ? body.password : "";

  if (!kitchenPasswordMatches(password)) {
    return NextResponse.json({ ok: false, error: "Wrong PIN" }, { status: 401 });
  }

  const response = NextResponse.json({ ok: true });
  response.cookies.set(KITCHEN_COOKIE, kitchenSessionValue() as string, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    // One hour, like the manager session.
    maxAge: SESSION_MAX_AGE_SECONDS,
  });
  return response;
}

/** Leaves the kitchen screen (does not touch the manager session). */
export async function DELETE() {
  const response = NextResponse.json({ ok: true });
  response.cookies.set(KITCHEN_COOKIE, "", { path: "/", maxAge: 0 });
  return response;
}
