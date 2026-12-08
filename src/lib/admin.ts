import { hasDatabase } from "@/db";

/**
 * Single flag that controls admin access.
 * Admin UI and all admin API mutations require ADMIN_ENABLED=true AND a
 * configured database (DATABASE_URL), because edits need somewhere to persist.
 *
 * On Vercel (or any production deploy), simply do NOT set ADMIN_ENABLED
 * (or set it to "false") and the admin panel disappears completely
 * and the admin API endpoints return 403.
 */
export function adminEnabled(): boolean {
  return process.env.ADMIN_ENABLED === "true" && hasDatabase();
}
