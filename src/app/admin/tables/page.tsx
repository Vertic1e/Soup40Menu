import { headers } from "next/headers";
import type { Metadata } from "next";

import AdminDisabled from "@/components/AdminDisabled";
import AdminLoginGate from "@/components/AdminLoginGate";
import TableManager from "@/components/TableManager";
import { adminEnabled, isAdminSession } from "@/lib/admin";
import { ensureTables, listTables } from "@/lib/orders";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Tables & QR · Admin",
  robots: { index: false, follow: false },
};

async function siteUrl(): Promise<string> {
  const configured = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (configured) return configured.replace(/\/+$/, "");
  const headerList = await headers();
  const host = headerList.get("x-forwarded-host") ?? headerList.get("host") ?? "localhost:3000";
  const proto = headerList.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

export default async function TablesPage() {
  if (!adminEnabled()) return <AdminDisabled />;
  if (!(await isAdminSession())) return <AdminLoginGate />;

  await ensureTables();
  const [tables, baseUrl] = await Promise.all([listTables(), siteUrl()]);
  return <TableManager tables={tables} siteUrl={baseUrl} />;
}
