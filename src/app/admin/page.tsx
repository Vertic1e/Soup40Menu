import type { Metadata } from "next";

import AdminDisabled from "@/components/AdminDisabled";
import AdminLoginGate from "@/components/AdminLoginGate";
import AdminOrders from "@/components/AdminOrders";
import { adminEnabled, isAdminSession } from "@/lib/admin";
import { khrPerUsd } from "@/lib/money";
import { getRestaurant } from "@/lib/store";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Orders · Admin",
  robots: { index: false, follow: false },
};

export default async function AdminPage() {
  if (!adminEnabled()) return <AdminDisabled />;
  if (!(await isAdminSession())) return <AdminLoginGate />;
  // Sequential: the board needs one query at a time on single-connection proxies.
  const restaurant = await getRestaurant().catch(() => null);
  return <AdminOrders rate={khrPerUsd()} defaultDiscount={restaurant?.discountPercent ?? 7} />;
}
