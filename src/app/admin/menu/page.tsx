import type { Metadata } from "next";

import AdminDisabled from "@/components/AdminDisabled";
import AdminLoginGate from "@/components/AdminLoginGate";
import AdminMenuEditor from "@/components/AdminMenuEditor";
import { adminEnabled, isAdminSession } from "@/lib/admin";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Menu · Admin",
  robots: { index: false, follow: false },
};

export default async function AdminMenuPage() {
  if (!adminEnabled()) return <AdminDisabled />;
  if (!(await isAdminSession())) return <AdminLoginGate />;
  return <AdminMenuEditor />;
}
