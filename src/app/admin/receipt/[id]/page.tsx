import Link from "next/link";
import type { Metadata } from "next";

import PrintButton from "@/components/PrintButton";
import ReceiptPaper from "@/components/ReceiptPaper";
import { adminEnabled, isAdminSession } from "@/lib/admin";
import { getOrder } from "@/lib/orders";
import { getRestaurant } from "@/lib/store";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Receipt",
  robots: { index: false, follow: false },
};

export default async function ReceiptPage({ params }: { params: Promise<{ id: string }> }) {
  if (!adminEnabled() || !(await isAdminSession())) {
    return (
      <main className="min-h-screen flex items-center justify-center px-6" style={{ background: "#f5f0eb" }}>
        <p className="text-gray-500 text-sm">Open this receipt from the admin panel.</p>
      </main>
    );
  }

  const { id } = await params;
  // Sequential: receipts are printed one at a time and some Postgres proxies
  // only allow one query at a time.
  const order = await getOrder(Number(id)).catch(() => null);
  const restaurant = await getRestaurant().catch(() => null);

  if (!order) {
    return (
      <main className="min-h-screen flex items-center justify-center px-6" style={{ background: "#f5f0eb" }}>
        <p className="text-gray-500 text-sm">Order not found.</p>
      </main>
    );
  }

  const rate = order.exchangeRate || 4000;

  return (
    <main
      className="min-h-screen py-6 px-4 flex flex-col items-center gap-4 print:p-0 print:gap-0"
      style={{ background: "#f5f0eb" }}
    >
      <div className="print:hidden flex items-center gap-2">
        <PrintButton />
        <Link href="/admin" className="px-5 py-3 rounded-full bg-white text-gray-700 text-sm font-semibold shadow-sm">
          Back to orders
        </Link>
      </div>

      <ReceiptPaper order={order} restaurant={restaurant} rate={rate} />
    </main>
  );
}
