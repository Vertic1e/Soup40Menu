import { notFound } from "next/navigation";
import type { Metadata } from "next";

import TableOrder from "@/components/TableOrder";
import { hasDatabase } from "@/db";
import { getTableByToken } from "@/lib/orders";
import { khrPerUsd } from "@/lib/money";
import { getRestaurant } from "@/lib/store";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Order at your table",
  robots: { index: false, follow: false },
};

export default async function TablePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;

  if (!hasDatabase()) {
    return (
      <main className="min-h-screen flex items-center justify-center px-6" style={{ background: "#f5f0eb" }}>
        <div className="bg-white rounded-3xl shadow-sm px-6 py-8 max-w-sm text-center">
          <div className="text-3xl mb-3">🍽️</div>
          <h1 className="font-bold text-gray-900">Ordering is not set up yet</h1>
          <p className="text-gray-500 text-sm mt-2">Please call the staff — the menu is being prepared.</p>
        </div>
      </main>
    );
  }

  const table = await getTableByToken(token);
  if (!table) notFound();

  const restaurant = await getRestaurant().catch(() => null);

  return (
    <TableOrder
      table={{ id: table.id, number: table.number, token: table.token }}
      restaurant={restaurant}
      rate={khrPerUsd()}
      orderingEnabled
    />
  );
}
