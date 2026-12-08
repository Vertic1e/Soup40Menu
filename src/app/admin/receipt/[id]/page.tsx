import Link from "next/link";
import type { Metadata } from "next";

import PrintButton from "@/components/PrintButton";
import { adminEnabled, isAdminSession } from "@/lib/admin";
import { formatKhr, formatUsd } from "@/lib/money";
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
  const paidCents = order.paidAmountCents ?? 0;
  const changeCents = Math.max(0, paidCents - order.totalCents);
  const when = new Date(order.paidAt ?? order.createdAt ?? Date.now());

  return (
    <main className="min-h-screen py-6 px-4 flex flex-col items-center gap-4" style={{ background: "#f5f0eb" }}>
      <div className="print:hidden flex items-center gap-2">
        <PrintButton />
        <Link href="/admin" className="px-5 py-3 rounded-full bg-white text-gray-700 text-sm font-semibold shadow-sm">
          Back to orders
        </Link>
      </div>

      <article className="receipt bg-white w-full max-w-[340px] px-5 py-6 shadow-sm text-gray-900">
        <header className="text-center">
          <h1 className="text-lg font-black">{restaurant?.name ?? "Restaurant"}</h1>
          {restaurant?.subtitle && <p className="text-[11px] text-gray-500">{restaurant.subtitle}</p>}
          {restaurant?.phone && <p className="text-[11px] text-gray-500">{restaurant.phone}</p>}
        </header>

        <div className="border-t border-dashed border-gray-300 my-3" />

        <div className="flex justify-between text-[12px]">
          <span className="font-bold">Table {order.tableNumber}</span>
          <span>Order #{order.id}</span>
        </div>
        <p className="text-[11px] text-gray-500 mt-0.5">
          {when.toLocaleString("en-GB", {
            day: "2-digit",
            month: "short",
            year: "numeric",
            hour: "2-digit",
            minute: "2-digit",
          })}
        </p>

        <div className="border-t border-dashed border-gray-300 my-3" />

        <table className="w-full text-[12px]">
          <tbody>
            {order.items.map((item) => (
              <tr key={item.id} className="align-top">
                <td className="py-0.5 pr-1 w-6">{item.quantity}×</td>
                <td className="py-0.5">
                  {item.name}
                  <span className="block text-[10px] text-gray-400">
                    {formatUsd(item.unitPriceCents)} · {formatKhr(item.unitPriceCents, rate)}
                  </span>
                </td>
                <td className="py-0.5 text-right whitespace-nowrap">
                  {formatUsd(item.unitPriceCents * item.quantity)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="border-t border-dashed border-gray-300 my-3" />

        <div className="flex justify-between text-base font-black">
          <span>TOTAL</span>
          <span>{formatUsd(order.totalCents)}</span>
        </div>
        <div className="flex justify-between text-[12px] text-gray-600">
          <span>In riel</span>
          <span>{formatKhr(order.totalCents, rate)}</span>
        </div>
        <p className="text-[10px] text-gray-400 mt-1">Rate 1 USD = {rate.toLocaleString("en-US")} ៛</p>

        {order.paidAt && (
          <>
            <div className="border-t border-dashed border-gray-300 my-3" />
            <div className="flex justify-between text-[12px]">
              <span>Cash received ({order.paidCurrency ?? "USD"})</span>
              <span>
                {order.paidCurrency === "KHR"
                  ? `${formatKhr(paidCents, rate)} (${formatUsd(paidCents)})`
                  : formatUsd(paidCents)}
              </span>
            </div>
            <div className="flex justify-between text-[12px]">
              <span>Change</span>
              <span>
                {formatUsd(changeCents)} · {formatKhr(changeCents, rate)}
              </span>
            </div>
          </>
        )}

        <div className="border-t border-dashed border-gray-300 my-3" />
        <p className="text-center text-[11px] font-semibold">Thank you — please come again!</p>
      </article>

      <style>{`
        @media print {
          @page { size: 80mm auto; margin: 4mm; }
          body { background: #fff !important; }
          .receipt { box-shadow: none !important; max-width: none !important; width: auto !important; padding: 0 !important; }
        }
      `}</style>
    </main>
  );
}
