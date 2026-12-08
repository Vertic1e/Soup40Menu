import type { Metadata } from "next";

import AdminAnalytics from "@/components/AdminAnalytics";
import AdminDisabled from "@/components/AdminDisabled";
import AdminLoginGate from "@/components/AdminLoginGate";
import { adminEnabled, isAdminSession } from "@/lib/admin";
import { khrPerUsd } from "@/lib/money";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Sales · Admin",
  robots: { index: false, follow: false },
};

export default async function AnalyticsPage() {
  if (!adminEnabled()) return <AdminDisabled />;
  if (!(await isAdminSession())) return <AdminLoginGate />;
  return <AdminAnalytics rate={khrPerUsd()} />;
}
