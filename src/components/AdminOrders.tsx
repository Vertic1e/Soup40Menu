"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { MenuItem } from "@/types/menu";
import { changeCents, formatKhr, formatUsd, khrToUsdCents, usdCentsToKhr } from "@/lib/money";

type OrderItem = { id: number; name: string; quantity: number; unitPriceCents: number; note: string | null };
type Order = {
  id: number;
  tableNumber: string;
  status: "open" | "served" | "paid" | "cancelled";
  totalCents: number;
  createdAt: string | null;
  paidAt: string | null;
  paidCurrency: string | null;
  paidAmountCents: number | null;
  note: string | null;
  items: OrderItem[];
};
type Summary = { paidToday: number; open: number; activeTables: number };

const TABS = [
  { id: "active", label: "Active" },
  { id: "served", label: "Served" },
  { id: "paid", label: "Paid" },
  { id: "all", label: "All" },
] as const;

const STATUS_STYLE: Record<Order["status"], string> = {
  open: "bg-amber-100 text-amber-800",
  served: "bg-emerald-100 text-emerald-800",
  paid: "bg-gray-200 text-gray-700",
  cancelled: "bg-red-100 text-red-700",
};

function timeOf(iso: string | null): string {
  if (!iso) return "";
  return new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
}

export default function AdminOrders({ rate }: { rate: number }) {
  const [tab, setTab] = useState<(typeof TABS)[number]["id"]>("active");
  const [orders, setOrders] = useState<Order[]>([]);
  const [summary, setSummary] = useState<Summary>({ paidToday: 0, open: 0, activeTables: 0 });
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [payOrder, setPayOrder] = useState<Order | null>(null);
  const [editOrder, setEditOrder] = useState<Order | null>(null);
  const [confirmAction, setConfirmAction] = useState<{ title: string; body: string; run: () => Promise<void> } | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/orders?status=${tab}`, { cache: "no-store" });
      if (res.status === 401 || res.status === 403) {
        window.location.reload();
        return;
      }
      const data = await res.json();
      setOrders(data.orders ?? []);
      if (data.summary) setSummary(data.summary);
      setError(null);
    } catch {
      setError("Could not load orders — retrying…");
    } finally {
      setLoading(false);
    }
  }, [tab]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    const timer = setInterval(load, 5000);
    return () => clearInterval(timer);
  }, [load]);

  useEffect(() => {
    fetch("/api/menu-items")
      .then((res) => res.json())
      .then((data) => setMenuItems((data as MenuItem[]).filter((item) => item.available)))
      .catch(() => {});
  }, []);

  const grouped = useMemo(() => {
    const map = new Map<string, Order[]>();
    for (const order of orders) {
      const list = map.get(order.tableNumber) ?? [];
      list.push(order);
      map.set(order.tableNumber, list);
    }
    return [...map.entries()].sort((a, b) => Number(a[0]) - Number(b[0]) || a[0].localeCompare(b[0]));
  }, [orders]);

  async function patchOrder(id: number, body: Record<string, unknown>) {
    setBusy(true);
    try {
      const res = await fetch(`/api/orders/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) setError(data.error ?? "Update failed");
      await load();
      return data.order as Order | undefined;
    } finally {
      setBusy(false);
    }
  }

  async function markServed(order: Order) {
    await patchOrder(order.id, { status: "served" });
  }

  async function cancelOrder(order: Order) {
    setConfirmAction({
      title: `Cancel order #${order.id}?`,
      body: "This removes it from the kitchen queue and cannot be undone.",
      run: async () => {
        await patchOrder(order.id, { status: "cancelled" });
      },
    });
  }

  async function removeItem(order: Order, item: OrderItem) {
    setConfirmAction({
      title: `Remove ${item.name}?`,
      body: `Order #${order.id} will be recalculated without it.`,
      run: async () => {
        setBusy(true);
        try {
          const res = await fetch(`/api/orders/${order.id}/items/${item.id}`, { method: "DELETE" });
          const data = await res.json().catch(() => ({}));
          if (!res.ok) setError(data.error ?? "Could not remove the item");
          if (data.order) setEditOrder(data.order);
          await load();
        } finally {
          setBusy(false);
        }
      },
    });
  }

  async function changeItemQuantity(order: Order, item: OrderItem, delta: number) {
    if (item.quantity + delta < 1) {
      await removeItem(order, item);
      return;
    }
    setBusy(true);
    try {
      const res = await fetch(`/api/orders/${order.id}/items/${item.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ quantity: item.quantity + delta }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) setError(data.error ?? "Could not change the quantity");
      if (data.order) setEditOrder(data.order);
      await load();
    } finally {
      setBusy(false);
    }
  }

  async function addItem(order: Order, menuItemId: number) {
    setBusy(true);
    try {
      const res = await fetch(`/api/orders/${order.id}/items`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ menuItemId, quantity: 1 }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) setError(data.error ?? "Could not add the item");
      if (data.order) setEditOrder(data.order);
      await load();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen pb-16" style={{ background: "#f5f0eb" }}>
      <header className="sticky top-0 z-20 backdrop-blur bg-[#f5f0eb]/90 border-b border-black/5">
        <div className="max-w-3xl mx-auto px-4 pt-4 pb-2">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-xl font-black text-gray-900">Orders</h1>
              <p className="text-[11px] text-gray-500">
                Live · updates every 5s · 1 USD = {rate.toLocaleString("en-US")} ៛
              </p>
            </div>
            <div className="flex gap-2">
              <a href="/admin/tables" className="px-3 py-2 rounded-xl bg-white text-xs font-semibold text-gray-700 shadow-sm">
                Tables & QR
              </a>
              <a 
                href="/"
                className="px-3 py-2 rounded-xl bg-white text-xs font-semibold text-gray-700 shadow-sm"
              >
                Menu
              </a>
            </div>
          </div>

          <div className="flex gap-2 mt-3">
            <div className="flex-1 rounded-2xl bg-white px-3 py-2 shadow-sm">
              <p className="text-[10px] uppercase tracking-wide text-gray-400 font-bold">Open orders</p>
              <p className="text-lg font-black text-gray-900 leading-tight">{summary.open}</p>
            </div>
            <div className="flex-1 rounded-2xl bg-white px-3 py-2 shadow-sm">
              <p className="text-[10px] uppercase tracking-wide text-gray-400 font-bold">Tables</p>
              <p className="text-lg font-black text-gray-900 leading-tight">{summary.activeTables}</p>
            </div>
            <div className="flex-[1.4] rounded-2xl bg-white px-3 py-2 shadow-sm">
              <p className="text-[10px] uppercase tracking-wide text-gray-400 font-bold">Paid today</p>
              <p className="text-lg font-black text-emerald-700 leading-tight">{formatUsd(summary.paidToday)}</p>
              <p className="text-[10px] text-gray-400 leading-tight">{formatKhr(summary.paidToday, rate)}</p>
            </div>
          </div>

          <div className="flex gap-1 mt-3">
            {TABS.map((item) => (
              <button
                key={item.id}
                onClick={() => setTab(item.id)}
                className={`flex-1 py-2 rounded-xl text-xs font-bold transition ${
                  tab === item.id ? "bg-gray-900 text-white" : "bg-white text-gray-500"
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-4 pt-4 space-y-6">
        {error && <p className="text-xs text-red-600 bg-red-50 border border-red-100 rounded-xl px-3 py-2">{error}</p>}
        {loading && <p className="text-center text-gray-400 text-sm py-10">Loading orders…</p>}
        {!loading && orders.length === 0 && (
          <p className="text-center text-gray-400 text-sm py-16">No orders here yet.</p>
        )}

        {grouped.map(([tableNumber, tableOrders]) => (
          <section key={tableNumber}>
            <h2 className="text-xs font-black uppercase tracking-wider text-gray-500 mb-2">Table {tableNumber}</h2>
            <div className="space-y-3">
              {tableOrders.map((order) => (
                <article key={order.id} className="bg-white rounded-2xl shadow-sm p-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-sm text-gray-900">#{order.id}</span>
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${STATUS_STYLE[order.status]}`}>
                        {order.status}
                      </span>
                      <span className="text-[11px] text-gray-400">{timeOf(order.createdAt)}</span>
                    </div>
                    <span className="text-sm font-black text-gray-900">{formatUsd(order.totalCents)}</span>
                  </div>

                  <ul className="mt-2 space-y-1">
                    {order.items.map((item) => (
                      <li key={item.id} className="flex justify-between text-xs text-gray-600">
                        <span>
                          {item.quantity} × {item.name}
                        </span>
                        <span>{formatUsd(item.unitPriceCents * item.quantity)}</span>
                      </li>
                    ))}
                  </ul>
                  <p className="text-[11px] text-gray-400 mt-1">{formatKhr(order.totalCents, rate)}</p>

                  {order.note && (
                    <p className="mt-2 text-xs text-amber-800 bg-amber-50 rounded-lg px-2 py-1.5">📝 {order.note}</p>
                  )}

                  {order.status !== "paid" && order.status !== "cancelled" && (
                    <div className="flex flex-wrap gap-2 mt-3">
                      {order.status === "open" && (
                        <button
                          onClick={() => markServed(order)}
                          disabled={busy}
                          className="px-3 py-2 rounded-xl bg-emerald-500 text-white text-xs font-bold disabled:opacity-50"
                        >
                          Mark served
                        </button>
                      )}
                      <button
                        onClick={() => setPayOrder(order)}
                        className="px-3 py-2 rounded-xl bg-gray-900 text-white text-xs font-bold"
                      >
                        Charge
                      </button>
                      <button
                        onClick={() => setEditOrder(order)}
                        className="px-3 py-2 rounded-xl bg-white border border-gray-200 text-gray-700 text-xs font-bold"
                      >
                        Modify
                      </button>
                      <button
                        onClick={() => cancelOrder(order)}
                        className="px-3 py-2 rounded-xl text-red-600 text-xs font-bold"
                      >
                        Cancel
                      </button>
                    </div>
                  )}

                  {order.status === "paid" && (
                    <div className="flex items-center justify-between mt-3">
                      <p className="text-[11px] text-gray-500">
                        Paid {order.paidCurrency ?? ""} ·{" "}
                        {order.paidAmountCents != null
                          ? order.paidCurrency === "KHR"
                            ? `${formatKhr(order.paidAmountCents, rate)} (${formatUsd(order.paidAmountCents)})`
                            : formatUsd(order.paidAmountCents)
                          : ""}
                      </p>
                      <a
                        href={`/admin/receipt/${order.id}`}
                        target="_blank"
                        rel="noreferrer"
                        className="text-xs font-bold text-amber-700"
                      >
                        Receipt →
                      </a>
                    </div>
                  )}
                </article>
              ))}
            </div>
          </section>
        ))}
      </main>

      {payOrder && (
        <PaymentSheet
          order={payOrder}
          rate={rate}
          onClose={() => setPayOrder(null)}
          onPaid={async (payment) => {
            const updated = await patchOrder(payOrder.id, { status: "paid", payment });
            setPayOrder(null);
            if (updated) window.open(`/admin/receipt/${updated.id}`, "_blank", "noopener");
          }}
        />
      )}

      {editOrder && (
        <EditOrderSheet
          order={editOrder}
          menuItems={menuItems}
          rate={rate}
          busy={busy}
          onClose={() => setEditOrder(null)}
          onAdd={(menuItemId) => addItem(editOrder, menuItemId)}
          onChangeQuantity={(item, delta) => changeItemQuantity(editOrder, item, delta)}
          onRemove={(item) => removeItem(editOrder, item)}
        />
      )}

      {confirmAction && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center px-5" style={{ background: "rgba(0,0,0,0.55)" }}>
          <div className="bg-white rounded-3xl p-6 max-w-xs w-full">
            <h3 className="font-bold text-gray-900">{confirmAction.title}</h3>
            <p className="text-sm text-gray-500 mt-2">{confirmAction.body}</p>
            <div className="flex gap-2 mt-5">
              <button
                onClick={() => setConfirmAction(null)}
                className="flex-1 py-2.5 rounded-xl bg-gray-100 text-gray-700 text-sm font-semibold"
              >
                Keep
              </button>
              <button
                onClick={async () => {
                  const action = confirmAction;
                  setConfirmAction(null);
                  await action.run();
                }}
                className="flex-1 py-2.5 rounded-xl bg-red-600 text-white text-sm font-semibold"
              >
                Confirm
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function PaymentSheet({
  order,
  rate,
  onClose,
  onPaid,
}: {
  order: Order;
  rate: number;
  onClose: () => void;
  onPaid: (payment: { currency: "USD" | "KHR"; amountCents: number }) => Promise<void>;
}) {
  const [currency, setCurrency] = useState<"USD" | "KHR">("USD");
  const [tendered, setTendered] = useState("");
  const [busy, setBusy] = useState(false);

  const totalKhr = usdCentsToKhr(order.totalCents, rate);
  const entered = Number(tendered.replace(/,/g, "")) || 0;
  const tenderedCents = currency === "USD" ? Math.round(entered * 100) : khrToUsdCents(entered, rate);
  const change = changeCents(order.totalCents, { currency, tendered: entered }, rate);
  const short = tenderedCents > 0 && tenderedCents < order.totalCents;

  async function confirm(exact: boolean) {
    setBusy(true);
    try {
      await onPaid({
        currency,
        amountCents: exact ? order.totalCents : Math.max(order.totalCents, tenderedCents),
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center" style={{ background: "rgba(0,0,0,0.55)" }}>
      <div className="w-full sm:max-w-sm bg-white rounded-t-3xl sm:rounded-3xl p-5">
        <div className="flex items-center justify-between">
          <h3 className="font-bold text-gray-900">Charge · Table {order.tableNumber}</h3>
          <button onClick={onClose} className="w-8 h-8 rounded-full bg-gray-100 text-gray-500">✕</button>
        </div>

        <div className="mt-4 rounded-2xl bg-gray-50 p-4 text-center">
          <p className="text-[11px] uppercase tracking-wide text-gray-400 font-bold">Total due</p>
          <p className="text-3xl font-black text-gray-900">{formatUsd(order.totalCents)}</p>
          <p className="text-sm text-gray-500">{formatKhr(order.totalCents, rate)}</p>
        </div>

        <div className="flex gap-2 mt-4">
          {(["USD", "KHR"] as const).map((option) => (
            <button
              key={option}
              onClick={() => {
                setCurrency(option);
                setTendered("");
              }}
              className={`flex-1 py-2.5 rounded-xl text-sm font-bold ${
                currency === option ? "bg-gray-900 text-white" : "bg-gray-100 text-gray-600"
              }`}
            >
              {option === "USD" ? "Dollars" : "Riel"}
            </button>
          ))}
        </div>

        <label className="block text-[11px] font-bold uppercase tracking-wide text-gray-400 mt-4 mb-1">
          Cash received ({currency === "USD" ? "$" : "៛"})
        </label>
        <input
          value={tendered}
          onChange={(event) => setTendered(event.target.value)}
          inputMode="decimal"
          placeholder={currency === "USD" ? formatUsd(order.totalCents).replace("$", "") : String(totalKhr)}
          className="w-full border border-gray-200 rounded-xl px-4 py-3 text-lg font-bold focus:outline-none focus:ring-2 focus:ring-amber-300"
        />

        <div className="flex gap-2 mt-2 flex-wrap">
          {currency === "USD" ? (
            ["5", "10", "20", "50"].map((value) => (
              <button
                key={value}
                onClick={() => setTendered(value)}
                className="px-3 py-1.5 rounded-lg bg-gray-100 text-xs font-bold text-gray-700"
              >
                ${value}
              </button>
            ))
          ) : (
            [1000, 2000, 5000, 10000].map((value) => (
              <button
                key={value}
                onClick={() => setTendered(String(value))}
                className="px-3 py-1.5 rounded-lg bg-gray-100 text-xs font-bold text-gray-700"
              >
                {value.toLocaleString("en-US")}៛
              </button>
            ))
          )}
          <button
            onClick={() => setTendered(currency === "USD" ? (order.totalCents / 100).toFixed(2) : String(totalKhr))}
            className="px-3 py-1.5 rounded-lg bg-amber-100 text-xs font-bold text-amber-800"
          >
            Exact
          </button>
        </div>

        <div className="flex items-center justify-between mt-4 text-sm">
          <span className="text-gray-500">Change</span>
          <span className={`font-black ${short ? "text-red-500" : "text-emerald-700"}`}>
            {short ? "Not enough" : `${formatUsd(Math.max(0, change))} · ${formatKhr(Math.max(0, change), rate)}`}
          </span>
        </div>

        <button
          onClick={() => confirm(!tendered)}
          disabled={busy || short}
          className="w-full mt-4 py-3.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm disabled:opacity-50"
        >
          {busy ? "Saving…" : "Mark as paid"}
        </button>
        <p className="text-[10px] text-gray-400 text-center mt-2">A receipt opens after payment.</p>
      </div>
    </div>
  );
}

function EditOrderSheet({
  order,
  menuItems,
  rate,
  busy,
  onClose,
  onAdd,
  onChangeQuantity,
  onRemove,
}: {
  order: Order;
  menuItems: MenuItem[];
  rate: number;
  busy: boolean;
  onClose: () => void;
  onAdd: (menuItemId: number) => Promise<void>;
  onChangeQuantity: (item: OrderItem, delta: number) => Promise<void>;
  onRemove: (item: OrderItem) => Promise<void>;
}) {
  const [selected, setSelected] = useState("");

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center" style={{ background: "rgba(0,0,0,0.55)" }}>
      <div className="w-full sm:max-w-sm bg-white rounded-t-3xl sm:rounded-3xl p-5 max-h-[85vh] flex flex-col">
        <div className="flex items-center justify-between">
          <h3 className="font-bold text-gray-900">Modify #{order.id} · Table {order.tableNumber}</h3>
          <button onClick={onClose} className="w-8 h-8 rounded-full bg-gray-100 text-gray-500">✕</button>
        </div>

        <div className="flex-1 overflow-y-auto mt-4 space-y-3">
          {order.items.map((item) => (
            <div key={item.id} className="flex items-center gap-3">
              <div className="flex-1">
                <p className="text-sm font-semibold text-gray-900">{item.name}</p>
                <p className="text-[11px] text-gray-500">
                  {formatUsd(item.unitPriceCents)} · {formatKhr(item.unitPriceCents, rate)}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => onChangeQuantity(item, -1)}
                  disabled={busy}
                  className="w-8 h-8 rounded-full bg-gray-100 font-bold disabled:opacity-40"
                >
                  −
                </button>
                <span className="w-5 text-center text-sm font-bold">{item.quantity}</span>
                <button
                  onClick={() => onChangeQuantity(item, 1)}
                  disabled={busy}
                  className="w-8 h-8 rounded-full bg-amber-500 text-white font-bold disabled:opacity-40"
                >
                  +
                </button>
                <button onClick={() => onRemove(item)} disabled={busy} className="text-red-500 text-xs font-bold ml-1">
                  Remove
                </button>
              </div>
            </div>
          ))}
        </div>

        <div className="border-t border-gray-100 pt-4 mt-4">
          <label className="block text-[11px] font-bold uppercase tracking-wide text-gray-400 mb-1">Add a dish</label>
          <div className="flex gap-2">
            <select
              value={selected}
              onChange={(event) => setSelected(event.target.value)}
              className="flex-1 border border-gray-200 rounded-xl px-3 py-2.5 text-sm"
            >
              <option value="">Choose…</option>
              {menuItems.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name} {item.price ? `· ${item.price}` : ""}
                </option>
              ))}
            </select>
            <button
              onClick={async () => {
                if (!selected) return;
                await onAdd(Number(selected));
                setSelected("");
              }}
              disabled={!selected || busy}
              className="px-4 rounded-xl bg-amber-500 text-white text-sm font-bold disabled:opacity-40"
            >
              Add
            </button>
          </div>

          <div className="flex items-center justify-between mt-4">
            <span className="text-sm text-gray-500">New total</span>
            <span className="text-base font-black text-gray-900">
              {formatUsd(order.totalCents)}
              <span className="text-gray-400 font-normal text-xs"> · {formatKhr(order.totalCents, rate)}</span>
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
