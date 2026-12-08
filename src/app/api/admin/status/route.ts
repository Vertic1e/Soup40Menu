import { NextResponse } from "next/server";

import { adminEnabled, authRequired, isAdmin } from "@/lib/admin";
import { hasDatabase } from "@/db";
import { tablesExist } from "@/lib/provision";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  if (!adminEnabled()) {
    return NextResponse.json({
      enabled: false,
      authRequired: false,
      authenticated: false,
      setupRequired: false,
      hasDatabase: hasDatabase(),
    });
  }

  const authenticated = isAdmin(req);
  return NextResponse.json({
    enabled: true,
    authRequired: authRequired(),
    authenticated,
    // Only probe the schema once the owner is authenticated.
    setupRequired: authenticated ? !(await tablesExist()) : false,
    hasDatabase: true,
  });
}
