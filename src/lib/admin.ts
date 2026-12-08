import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

import { hasDatabase } from "@/db";

/**
 * Admin access control.
 *
 *  ADMIN_ENABLED=true   → the ⚙️ button and the write APIs exist at all.
 *  DATABASE_URL         → required, because edits have to be stored somewhere.
 *  ADMIN_PASSWORD       → optional PIN. If set, the panel asks for it before
 *                         allowing edits (strongly recommended on a public site,
 *                         since the QR code is on every table).
 */

export const ADMIN_COOKIE = "menu_admin";

export function adminEnabled(): boolean {
  return process.env.ADMIN_ENABLED === "true" && hasDatabase();
}

export function adminPassword(): string | null {
  const value = process.env.ADMIN_PASSWORD?.trim();
  return value ? value : null;
}

export function authRequired(): boolean {
  return adminPassword() !== null;
}

/** Deterministic session token derived from the PIN — nothing sensitive stored. */
function sessionToken(secret: string): string {
  return createHmac("sha256", secret).update("menu-admin-session-v1").digest("hex");
}

export function passwordMatches(input: string): boolean {
  const password = adminPassword();
  if (!password) return false;
  const a = Buffer.from(sessionToken(input));
  const b = Buffer.from(sessionToken(password));
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export function sessionCookieValue(): string | null {
  const password = adminPassword();
  return password ? sessionToken(password) : null;
}

function readCookie(req: Request, name: string): string | null {
  const header = req.headers.get("cookie");
  if (!header) return null;
  for (const part of header.split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === name) return decodeURIComponent(rest.join("="));
  }
  return null;
}

function tokenIsValid(provided: string | null | undefined): boolean {
  const password = adminPassword();
  if (!password) return true; // no PIN configured → open admin (local dev)
  if (!provided) return false;
  const a = Buffer.from(provided);
  const b = Buffer.from(sessionToken(password));
  return a.length === b.length && timingSafeEqual(a, b);
}

/** True when this request may mutate the menu. */
export function isAdmin(req: Request): boolean {
  if (!adminEnabled()) return false;
  if (!adminPassword()) return true;
  return tokenIsValid(readCookie(req, ADMIN_COOKIE));
}

/** Same check for server components that read cookies directly. */
export async function isAdminSession(): Promise<boolean> {
  if (!adminEnabled()) return false;
  if (!adminPassword()) return true;
  const store = await cookies();
  return tokenIsValid(store.get(ADMIN_COOKIE)?.value);
}

/** 403 when the admin panel is off, 401 when the PIN is missing/wrong. */
export function adminDenied(req: Request): Response | null {
  if (!adminEnabled()) {
    return Response.json({ error: "Admin is disabled" }, { status: 403 });
  }
  if (!isAdmin(req)) {
    return Response.json({ error: "Admin login required" }, { status: 401 });
  }
  return null;
}
