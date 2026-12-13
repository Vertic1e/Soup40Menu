"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Category, MenuItem } from "@/types/menu";
import { formatKhr, formatUsd, parsePriceToCents } from "@/lib/money";
import { playChime, unlockAudio } from "@/lib/chime";
import LogoutButton from "@/components/LogoutButton";
import ReceiptPaper, { type ReceiptRestaurant } from "@/components/ReceiptPaper";
import ConfirmDialog from "@/components/ConfirmDialog";

type OrderItem = {
  id: number;
  name: string;
  quantity: number;
  unitPriceCents: number;
  note: string | null;
  /** dining option the guest picked ("Dine in", "Takeaway"…) */
  optionName?: string | null;
  source?: string;
  servedAt?: string | null;
};
type Order = {
  id: number;
  tableId: number;
  tableNumber: string;
  status: "open" | "served" | "paid" | "cancelled";
  totalCents: number;
  exchangeRate: number;
  createdAt: string | null;
  paidAt: string | null;
  paidCurrency: string | null;
  paidAmountCents: number | null;
  discountPercent: number;
  discountCents: number;
  note: string | null;
  items: OrderItem[];
};
type Table = { id: number; number: string; token: string; sortOrder: number };
type Summary = { paidToday: number; open: number; activeTables: number };

const TABS = [
  { id: "active", label: "Open bills" },
  { id: "paid", label: "Paid" },
  { id: "all", label: "All" },
] as const;

function timeOf(iso: string | null): string {
  if (!iso) return "";
  return new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
}

export default function AdminOrders({
  rate,
  restaurant,
}: {
  rate: number;
  restaurant: ReceiptRestaurant;
}) {
  const [tab, setTab] = useState<(typeof TABS)[number]["id"]>("active");
  const [orders, setOrders] = useState<Order[]>([]);
  const [tables, setTables] = useState<Table[]>([]);
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [summary, setSummary] = useState<Summary>({ paidToday: 0, open: 0, activeTables: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [payOrder, setPayOrder] = useState<Order | null>(null);
  const [editOrder, setEditOrder] = useState<Order | null>(null);
  const [addToTable, setAddToTable] = useState<{ id: number; number: string } | null>(null);
  const [soldOutOpen, setSoldOutOpen] = useState(false);
  const [confirmAction, setConfirmAction] = useState<{
    title: string;
    body: string;
    run: () => Promise<void>;
    confirmLabel?: string;
    cancelLabel?: string;
    tone?: "danger" | "warn";
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const [soundOn, setSoundOn] = useState(true);
  const [alert, setAlert] = useState<string | null>(null);
  // Bill that was just charged: its receipt is printed from this page, so the
  // board stays where it is (no extra tab, nothing to close afterwards).
  const [printedOrder, setPrintedOrder] = useState<Order | null>(null);
  const seenItemIdsRef = useRef<Set<number> | null>(null);
  const billIdsRef = useRef<Set<number> | null>(null);

  useEffect(() => {
    if (!printedOrder) return;
    // let the receipt paint before the print dialog opens
    const timer = window.setTimeout(() => window.print(), 350);
    return () => window.clearTimeout(timer);
  }, [printedOrder]);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/orders?status=${tab}`, { cache: "no-store" });
      if (res.status === 401 || res.status === 403) {
        window.location.reload();
        return;
      }
      const data = await res.json();
      const next: Order[] = data.orders ?? [];
      setOrders(next);
      if (data.summary) setSummary(data.summary);
      setError(null);

      // Ring only for the customer's own orders: every line records whether it
      // came from a QR order ("customer") or from the staff board ("staff").
      const live = next.filter((order) => order.status === "open" || order.status === "served");
      const lines = live.flatMap((order) => order.items.map((item) => ({ order, item })));
      const seen = seenItemIdsRef.current;
      const knownBills = billIdsRef.current;

      if (seen !== null) {
        const fresh = lines.filter(
          ({ item }) => !seen.has(item.id) && (item.source ?? "customer") !== "staff",
        );
        if (fresh.length > 0) {
          const { order } = fresh[0];
          setAlert(
            knownBills?.has(order.id)
              ? `New items · Table ${order.tableNumber}`
              : `New order · Table ${order.tableNumber}`,
          );
        }
      }

      seenItemIdsRef.current = new Set(lines.map(({ item }) => item.id));
      billIdsRef.current = new Set(live.map((order) => order.id));
    } catch {
      setError("Could not load the board — retrying…");
    } finally {
      setLoading(false);
    }
  }, [tab]);

  const loadTables = useCallback(async () => {
    const res = await fetch("/api/tables", { cache: "no-store" });
    const data = await res.json().catch(() => ({ tables: [] }));
    setTables(data.tables ?? []);
  }, []);

  const loadMenu = useCallback(async () => {
    // Staff see everything, staff-only sections included.
    const [itemsRes, catsRes] = await Promise.all([
      fetch("/api/menu-items?all=1", { cache: "no-store" }),
      fetch("/api/categories?all=1", { cache: "no-store" }),
    ]);
    setMenuItems(await itemsRes.json());
    setCategories(await catsRes.json());
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    loadTables();
    loadMenu();
    setSoundOn(localStorage.getItem("menu_sound") !== "off");
  }, [loadTables, loadMenu]);

  useEffect(() => {
    if (!alert) return;
    const timer = setTimeout(() => setAlert(null), 4000);
    return () => clearTimeout(timer);
  }, [alert]);

  useEffect(() => {
    const timer = setInterval(load, 5000);
    return () => clearInterval(timer);
  }, [load]);

  const openOrders = useMemo(
    () => orders.filter((order) => order.status === "open" || order.status === "served"),
    [orders],
  );
  const freeTables = useMemo(() => {
    const busyTables = new Set(openOrders.map((order) => order.tableId));
    return tables.filter((table) => !busyTables.has(table.id));
  }, [tables, openOrders]);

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
      await Promise.all([load(), loadTables()]);
      return data.order as Order | undefined;
    } finally {
      setBusy(false);
    }
  }

  async function cancelOrder(order: Order) {
    setConfirmAction({
      title: `Cancel bill #${order.id}?`,
      body: `Table ${order.tableNumber} will be cleared without payment. This cannot be undone.`,
      run: async () => {
        await patchOrder(order.id, { status: "cancelled" });
      },
    });
  }

  async function removeItem(order: Order, item: OrderItem) {
    setConfirmAction({
      title: `Remove ${item.name}?`,
      body: `Bill #${order.id} will be recalculated without it.`,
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

  /**
   * Tap a line on the bill to flip it between pending and served.
   *
   * Serving needs one tap; un-serving asks first, because a miss-tap during a
   * busy service would otherwise send a plate the cook already finished back to
   * the kitchen screen.
   */
  async function toggleItemServed(order: Order, item: OrderItem) {
    if (item.servedAt) {
      setConfirmAction({
        title: `Mark ${item.quantity} × ${item.name} as not served?`,
        body: `It goes back to "waiting" on the kitchen screen for table ${order.tableNumber}.`,
        confirmLabel: "Un-serve",
        cancelLabel: "Keep served",
        tone: "warn",
        run: async () => {
          await writeItemServed(order, item, false);
        },
      });
      return;
    }
    await writeItemServed(order, item, true);
  }

  async function writeItemServed(order: Order, item: OrderItem, served: boolean) {
    try {
      const res = await fetch(`/api/orders/${order.id}/items/${item.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ served }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error ?? "Could not update that dish");
        return;
      }
      if (data.order) {
        const updated = data.order as Order;
        setOrders((current) => current.map((entry) => (entry.id === updated.id ? updated : entry)));
      }
    } catch {
      setError("Network error — try again");
    }
  }

  async function addItemToTicket(order: Order, menuItemId: number) {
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

  async function toggleAvailability(item: MenuItem) {
    setMenuItems((current) =>
      current.map((entry) => (entry.id === item.id ? { ...entry, available: !entry.available } : entry)),
    );
    const res = await fetch(`/api/menu-items/${item.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ available: !item.available }),
    });
    if (!res.ok) {
      setMenuItems((current) =>
        current.map((entry) => (entry.id === item.id ? { ...entry, available: item.available } : entry)),
      );
      setError("Could not change availability");
    }
  }

  return (
    <>
      <div className="print:hidden min-h-screen pb-16" style={{ background: "#f5f0eb" }}>
      <header className="sticky top-0 z-20 backdrop-blur bg-[#f5f0eb]/90 border-b border-black/5">
        <div className="max-w-3xl mx-auto px-4 pt-4 pb-2">
          <div className="flex items-start justify-between gap-2">
            <div className="shrink-0">
              <h1 className="text-xl font-black text-gray-900">Bills</h1>
              <p className="text-[11px] text-gray-500">Live · 1 USD = {rate.toLocaleString("en-US")} ៛</p>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                onClick={() => {
                  const next = !soundOn;
                  setSoundOn(next);
                  localStorage.setItem("menu_sound", next ? "on" : "off");
                  if (next) {
                    unlockAudio();
                    playChime();
                  }
                }}
                title={soundOn ? "Alert sound on" : "Alert sound off"}
                className="px-3 py-2 rounded-xl bg-white text-xs font-semibold text-gray-700 shadow-sm"
              >
                {soundOn ? "🔔" : "🔕"}
              </button>
              <LogoutButton />
            </div>
          </div>

          <div className="flex gap-2 mt-3">
            <div className="flex-1 rounded-2xl bg-white px-3 py-2 shadow-sm">
              <p className="text-[10px] uppercase tracking-wide text-gray-400 font-bold">Open bills</p>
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

          <div className="flex gap-1.5 mt-3">
            <a href="/admin/menu" className="flex-1 py-2 rounded-xl bg-white text-xs font-bold text-gray-700 text-center shadow-sm">
              Menu
            </a>
            <button
              onClick={() => setSoldOutOpen(true)}
              className="flex-1 py-2 rounded-xl bg-white text-xs font-bold text-gray-700 shadow-sm"
            >
              Sold out
            </button>
            <a href="/admin/analytics" className="flex-1 py-2 rounded-xl bg-white text-xs font-bold text-gray-700 text-center shadow-sm">
              Sales
            </a>
            <a href="/admin/tables" className="flex-1 py-2 rounded-xl bg-white text-xs font-bold text-gray-700 text-center shadow-sm">
              Tables
            </a>
            <a href="/kitchen" className="flex-1 py-2 rounded-xl bg-gray-900 text-xs font-bold text-white text-center shadow-sm">
              Kitchen
            </a>
          </div>

          <div className="flex gap-1 mt-2">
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
        {loading && <p className="text-center text-gray-400 text-sm py-10">Loading bills…</p>}

        {!loading && openOrders.length === 0 && tab === "active" && (
          <p className="text-center text-gray-400 text-sm py-10">No open bills — every table is free.</p>
        )}

        {openOrders.map((order) => (
          <article key={order.id} className="bg-white rounded-2xl shadow-sm p-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="w-9 h-9 rounded-xl bg-amber-500 text-white font-black flex items-center justify-center text-sm">
                  {order.tableNumber}
                </span>
                <div>
                  <p className="font-bold text-sm text-gray-900 leading-tight">Bill #{order.id}</p>
                  <p className="text-[11px] text-gray-400">
                    opened {timeOf(order.createdAt)} ·{" "}
                    <span className={order.items.every((item) => item.servedAt) ? "text-emerald-600 font-bold" : "text-amber-600 font-bold"}>
                      {order.items.filter((item) => item.servedAt).length}/{order.items.length} served
                    </span>
                  </p>
                </div>
              </div>
              <span className="text-base font-black text-gray-900">{formatUsd(order.totalCents)}</span>
            </div>

            <ul className="mt-3 divide-y divide-gray-50">
              {order.items.map((item) => {
                const served = Boolean(item.servedAt);
                return (
                  <li key={item.id}>
                    <button
                      onClick={() => toggleItemServed(order, item)}
                      title={served ? "Tap to mark as not served" : "Tap to mark as served"}
                      className="w-full flex items-center gap-2.5 py-1.5 text-left"
                    >
                      <span
                        className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${
                          served ? "bg-emerald-500 border-emerald-500 text-white" : "bg-white border-amber-400"
                        }`}
                      >
                        {served && (
                          <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3.5} d="M5 13l4 4L19 7" />
                          </svg>
                        )}
                      </span>
                      <span
                        className={`flex-1 text-xs leading-snug ${
                          served ? "text-gray-400 line-through" : "text-gray-800 font-semibold"
                        }`}
                        style={{ fontFamily: "'Noto Sans Khmer', sans-serif" }}
                      >
                        {item.quantity} × {item.name}
                        {item.optionName && (
                          <span className="ml-1.5 rounded bg-amber-100 px-1.5 py-0.5 align-middle text-[10px] font-bold uppercase tracking-wide text-amber-800 no-underline">
                            {item.optionName}
                          </span>
                        )}
                        {item.note && <span className="ml-1 text-amber-700 no-underline"> · {item.note}</span>}
                      </span>
                      <span className={`text-xs shrink-0 ${served ? "text-gray-300" : "text-gray-600"}`}>
                        {formatUsd(item.unitPriceCents * item.quantity)}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
            <p className="text-[10px] text-gray-400 mt-1">
              Tap a dish to mark it served · un-serving asks first
            </p>
            <p className="text-[11px] text-gray-400 mt-1">{formatKhr(order.totalCents, rate)}</p>

            {order.note && (
              <p className="mt-2 text-xs text-amber-800 bg-amber-50 rounded-lg px-2 py-1.5">📝 {order.note}</p>
            )}

            <div className="flex flex-wrap gap-2 mt-3">
              <button
                onClick={() => setPayOrder(order)}
                className="px-3 py-2 rounded-xl bg-gray-900 text-white text-xs font-bold"
              >
                Charge
              </button>
              <button
                onClick={() => setAddToTable({ id: order.tableId, number: order.tableNumber })}
                className="px-3 py-2 rounded-xl bg-amber-100 text-amber-900 text-xs font-bold"
              >
                + Add dish
              </button>
              <button
                onClick={() => setEditOrder(order)}
                className="px-3 py-2 rounded-xl bg-white border border-gray-200 text-gray-700 text-xs font-bold"
              >
                Modify
              </button>
              {order.items.some((item) => !item.servedAt) && (
                <button
                  onClick={() => patchOrder(order.id, { status: "served" })}
                  disabled={busy}
                  className="px-3 py-2 rounded-xl bg-emerald-500 text-white text-xs font-bold disabled:opacity-50"
                >
                  ✓ All served
                </button>
              )}
              <button
                onClick={() => cancelOrder(order)}
                className="px-3 py-2 rounded-xl text-red-600 text-xs font-bold"
              >
                Cancel
              </button>
            </div>
          </article>
        ))}

        {tab !== "active" &&
          orders.map((order) => (
            <article key={order.id} className="bg-white rounded-2xl shadow-sm p-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="w-9 h-9 rounded-xl bg-gray-200 text-gray-700 font-black flex items-center justify-center text-sm">
                    {order.tableNumber}
                  </span>
                  <div>
                    <p className="font-bold text-sm text-gray-900 leading-tight">
                      Bill #{order.id}
                      <span
                        className={`ml-2 text-[10px] font-bold px-2 py-0.5 rounded-full ${
                          order.status === "paid" ? "bg-gray-200 text-gray-700" : "bg-red-100 text-red-700"
                        }`}
                      >
                        {order.status}
                      </span>
                    </p>
                    <p className="text-[11px] text-gray-400">
                      {timeOf(order.paidAt ?? order.createdAt)} · {order.items.length} lines
                      {order.discountCents > 0 && ` · −${order.discountPercent}%`}
                    </p>
                  </div>
                </div>
                <div className="text-right">
                  <p className="font-black text-sm text-gray-900">{formatUsd(order.totalCents)}</p>
                  <a href={`/admin/receipt/${order.id}`} target="_blank" rel="noreferrer" className="text-[11px] font-bold text-amber-700">
                    Receipt →
                  </a>
                </div>
              </div>
            </article>
          ))}

        {tab === "active" && freeTables.length > 0 && (
          <section>
            <h2 className="text-xs font-black uppercase tracking-wider text-gray-500 mb-2">Free tables — start a bill</h2>
            <div className="flex flex-wrap gap-2">
              {freeTables.map((table) => (
                <button
                  key={table.id}
                  onClick={() => setAddToTable({ id: table.id, number: table.number })}
                  className="px-4 py-2.5 rounded-xl bg-white text-sm font-bold text-gray-700 shadow-sm"
                >
                  Table {table.number} +
                </button>
              ))}
            </div>
          </section>
        )}
      </main>

      {alert && (
        <div className="fixed top-3 left-0 right-0 z-[70] flex justify-center px-4">
          <p className="bg-amber-500 text-white text-sm font-bold px-4 py-2.5 rounded-full shadow-lg">
            🔔 {alert}
          </p>
        </div>
      )}

      {payOrder && (
        <PaymentSheet
          order={payOrder}
          rate={rate}
          onClose={() => setPayOrder(null)}
          onPaid={async (discountPercent) => {
            const updated = await patchOrder(payOrder.id, {
              status: "paid",
              payment: { currency: "USD", discountPercent },
            });
            setPayOrder(null);
            // Print here instead of opening a tab: the dialog is already sized
            // for the paper roll (Admin → Menu → Info).
            if (updated) setPrintedOrder(updated);
          }}
        />
      )}

      {addToTable && (
        <AddDishesSheet
          table={addToTable}
          menuItems={menuItems}
          categories={categories}
          rate={rate}
          onClose={() => setAddToTable(null)}
          onAdded={async () => {
            await Promise.all([load(), loadTables()]);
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
          onAdd={(menuItemId) => addItemToTicket(editOrder, menuItemId)}
          onChangeQuantity={(item, delta) => changeItemQuantity(editOrder, item, delta)}
          onRemove={(item) => removeItem(editOrder, item)}
        />
      )}

      {soldOutOpen && (
        <SoldOutSheet
          items={menuItems}
          categories={categories}
          onToggle={toggleAvailability}
          onClose={() => setSoldOutOpen(false)}
        />
      )}

      {confirmAction && (
        <ConfirmDialog
          title={confirmAction.title}
          body={confirmAction.body}
          confirmLabel={confirmAction.confirmLabel}
          cancelLabel={confirmAction.cancelLabel}
          tone={confirmAction.tone}
          onCancel={() => setConfirmAction(null)}
          onConfirm={() => {
            const action = confirmAction;
            setConfirmAction(null);
            void action.run();
          }}
        />
      )}

      {/* Just charged: print the receipt right here, sized for the paper roll */}
      {printedOrder && (
        <div className="fixed bottom-4 left-0 right-0 z-[75] flex justify-center px-4 print:hidden">
          <div className="flex items-center gap-2 rounded-2xl bg-gray-900 text-white shadow-xl px-3 py-2">
            <span className="text-xs font-bold pl-1">🧾 Table {printedOrder.tableNumber} · printed</span>
            <button
              onClick={() => window.print()}
              className="px-3 py-2 rounded-xl bg-white/10 text-[11px] font-bold"
            >
              Print again
            </button>
            <button
              onClick={() => setPrintedOrder(null)}
              className="px-3 py-2 rounded-xl bg-amber-500 text-black text-[11px] font-bold"
            >
              Done
            </button>
          </div>
        </div>
      )}
      </div>

      {printedOrder && (
        <div className="hidden print:block">
          <ReceiptPaper order={printedOrder} restaurant={restaurant} rate={rate} />
        </div>
      )}
    </>
  );
}

/* ------------------------------------------------------------------ sheets */

function PaymentSheet({
  order,
  rate,
  onClose,
  onPaid,
}: {
  order: Order;
  rate: number;
  onClose: () => void;
  onPaid: (discountPercent: number) => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  // Starts on "No discount"; the cashier picks one of the house presets or
  // types another percentage for this bill only.
  const [percent, setPercent] = useState("0");

  const subtotal = order.items.reduce((sum, item) => sum + item.unitPriceCents * item.quantity, 0);
  const pct = Math.max(0, Math.min(100, Math.round(Number(percent) || 0)));
  const discountCents = Math.round((subtotal * pct) / 100);
  const total = Math.max(0, subtotal - discountCents);

  function setPct(value: number) {
    setPercent(String(Math.max(0, Math.min(100, value))));
  }

  async function charge() {
    if (busy) return;
    setBusy(true);
    try {
      await onPaid(pct);
    } finally {
      setBusy(false);
    }
  }

  const presets = [0, 7, 15, 20];

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center" style={{ background: "rgba(0,0,0,0.55)" }}>
      <div className="w-full sm:max-w-sm bg-white rounded-t-3xl sm:rounded-3xl p-5 max-h-[92vh] overflow-y-auto">
        <div className="flex items-center justify-between">
          <h3 className="font-bold text-gray-900">Charge · Table {order.tableNumber}</h3>
          <button onClick={onClose} className="w-8 h-8 rounded-full bg-gray-100 text-gray-500">✕</button>
        </div>
        <p className="text-[11px] text-gray-400 mt-0.5">Bill #{order.id}</p>

        {/* Discount, asked before every charge */}
        <div className="mt-4 rounded-2xl border border-amber-200 bg-amber-50/60 p-3">
          <div className="flex items-center justify-between">
            <p className="text-[11px] uppercase tracking-wide text-amber-800 font-black">Discount</p>
            <div className="flex items-center gap-1.5">
              <button
                onClick={() => setPct(pct - 1)}
                disabled={pct <= 0}
                aria-label="Less discount"
                className="w-9 h-9 rounded-xl bg-white border border-amber-200 text-amber-700 font-black disabled:opacity-40"
              >
                −
              </button>
              <div className="flex items-baseline gap-0.5 rounded-xl bg-white border border-amber-200 px-2 py-1.5">
                <input
                  type="number"
                  min={0}
                  max={100}
                  inputMode="numeric"
                  value={percent}
                  onChange={(event) => setPercent(event.target.value)}
                  onBlur={() => setPercent(String(pct))}
                  className="w-10 text-center text-lg font-black text-gray-900 focus:outline-none"
                />
                <span className="text-xs font-bold text-gray-500">%</span>
              </div>
              <button
                onClick={() => setPct(pct + 1)}
                disabled={pct >= 100}
                aria-label="More discount"
                className="w-9 h-9 rounded-xl bg-white border border-amber-200 text-amber-700 font-black disabled:opacity-40"
              >
                +
              </button>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-1.5 mt-2">
            {presets.map((value) => (
              <button
                key={value}
                onClick={() => setPct(value)}
                className={`py-2 rounded-xl text-xs font-bold ${
                  pct === value ? "bg-amber-500 text-white" : "bg-white text-gray-600 border border-amber-200"
                }`}
              >
                {value === 0 ? "No discount" : `${value}%`}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-3 rounded-2xl bg-gray-50 p-4">
          <div className="flex justify-between text-xs text-gray-500">
            <span>Subtotal</span>
            <span>{formatUsd(subtotal)}</span>
          </div>
          {discountCents > 0 && (
            <div className="flex justify-between text-xs text-emerald-700 mt-1">
              <span>Discount {pct}%</span>
              <span>−{formatUsd(discountCents)}</span>
            </div>
          )}
          <div className="border-t border-gray-200 my-2" />
          <div className="text-center">
            <p className="text-[11px] uppercase tracking-wide text-gray-400 font-bold">Total due</p>
            <p className="text-4xl font-black text-gray-900 leading-tight">{formatUsd(total)}</p>
            <p className="text-base text-gray-500">{formatKhr(total, rate)}</p>
          </div>
        </div>

        <ul className="mt-3 space-y-1 max-h-32 overflow-y-auto">
          {order.items.map((item) => (
            <li key={item.id} className="flex justify-between text-xs text-gray-600">
              <span>{item.quantity} × {item.name}</span>
              <span>{formatUsd(item.unitPriceCents * item.quantity)}</span>
            </li>
          ))}
        </ul>

        <button
          onClick={charge}
          disabled={busy}
          className="w-full mt-4 py-4 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm disabled:opacity-50"
        >
          {busy ? "Saving…" : `Charge ${formatUsd(total)} & print receipt`}
        </button>
        <p className="text-[10px] text-gray-400 text-center mt-2">
          Table {order.tableNumber} is cleared for the next customer.
        </p>
      </div>
    </div>
  );
}

function AddDishesSheet({
  table,
  menuItems,
  categories,
  rate,
  onClose,
  onAdded,
}: {
  table: { id: number; number: string };
  menuItems: MenuItem[];
  categories: Category[];
  rate: number;
  onClose: () => void;
  onAdded: () => Promise<void>;
}) {
  const STAFF_ONLY = -1;
  const [quantities, setQuantities] = useState<Record<number, number>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeCategory, setActiveCategory] = useState<number | null>(categories[0]?.id ?? null);
  // Staff-only = the dish is flagged, or its whole section is staff-only.
  const hiddenSections = new Set(categories.filter((cat) => cat.hidden).map((cat) => cat.id));
  const staffOnly = (item: MenuItem) => item.hidden || hiddenSections.has(item.categoryId);
  const hiddenItems = menuItems.filter(staffOnly);
  const shownItems =
    activeCategory === STAFF_ONLY
      ? hiddenItems
      : menuItems.filter((item) => item.categoryId === activeCategory && !staffOnly(item));

  const lines = Object.entries(quantities)
    .map(([id, quantity]) => ({ item: menuItems.find((entry) => entry.id === Number(id)), quantity }))
    .filter((line): line is { item: MenuItem; quantity: number } => Boolean(line.item) && line.quantity > 0);

  const total = lines.reduce((sum, line) => sum + parsePriceToCents(line.item.price, rate) * line.quantity, 0);

  async function submit() {
    if (lines.length === 0 || busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/tickets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tableId: table.id,
          items: lines.map((line) => ({ menuItemId: line.item.id, quantity: line.quantity })),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error ?? "Could not add the dishes");
        return;
      }
      await onAdded();
      onClose();
    } catch {
      setError("Network error — try again");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center" style={{ background: "rgba(0,0,0,0.55)" }}>
      <div className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-3xl max-h-[88vh] flex flex-col">
        <div className="flex items-center justify-between px-5 pt-5 pb-3 border-b border-gray-100">
          <div>
            <h3 className="font-bold text-gray-900">Add dish · Table {table.number}</h3>
            <p className="text-[11px] text-gray-400">Goes straight onto the table&apos;s bill</p>
          </div>
          <button onClick={onClose} className="w-8 h-8 rounded-full bg-gray-100 text-gray-500">✕</button>
        </div>

        <div className="px-4 pt-3 flex gap-2 overflow-x-auto">
          {categories
            .filter((category) => !category.hidden)
            .map((category) => (
            <button
              key={category.id}
              onClick={() => setActiveCategory(category.id)}
              className={`shrink-0 px-3 py-1.5 rounded-lg text-xs font-bold ${
                activeCategory === category.id ? "bg-amber-500 text-white" : "bg-gray-100 text-gray-600"
              }`}
            >
              {category.name}
            </button>
          ))}
          {hiddenItems.length > 0 && (
            <button
              onClick={() => setActiveCategory(STAFF_ONLY)}
              className={`shrink-0 px-3 py-1.5 rounded-lg text-xs font-bold ${
                activeCategory === STAFF_ONLY ? "bg-amber-500 text-white" : "bg-gray-100 text-gray-600"
              }`}
            >
              🙈 Staff only
            </button>
          )}
        </div>

        <div className="flex-1 overflow-y-auto px-4 py-3 space-y-1">
          {shownItems
            .map((item) => {
              const quantity = quantities[item.id] ?? 0;
              return (
                <div key={item.id} className="flex items-center gap-3 py-2">
                  <div className="flex-1">
                    <p className={`text-sm font-semibold ${item.available ? "text-gray-900" : "text-gray-400 line-through"}`}>
                      {item.name}
                      {item.hidden && (
                        <span className="ml-2 align-middle text-[9px] font-bold uppercase tracking-wide text-gray-400 border border-gray-200 rounded px-1">
                          staff only
                        </span>
                      )}
                    </p>
                    <p className="text-[11px] text-gray-500">{item.price ?? "—"}</p>
                  </div>
                  {item.available ? (
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() =>
                          setQuantities((current) => ({ ...current, [item.id]: Math.max(0, quantity - 1) }))
                        }
                        className="w-8 h-8 rounded-full bg-gray-100 font-bold"
                      >
                        −
                      </button>
                      <span className="w-5 text-center text-sm font-bold">{quantity}</span>
                      <button
                        onClick={() => setQuantities((current) => ({ ...current, [item.id]: quantity + 1 }))}
                        className="w-8 h-8 rounded-full bg-amber-500 text-white font-bold"
                      >
                        +
                      </button>
                    </div>
                  ) : (
                    <span className="text-[10px] font-bold text-gray-400">SOLD OUT</span>
                  )}
                </div>
              );
            })}
        </div>

        <div className="px-5 py-4 border-t border-gray-100">
          {error && <p className="text-xs text-red-500 mb-2">{error}</p>}
          <div className="flex items-center justify-between mb-3">
            <span className="text-sm text-gray-500">Adding</span>
            <span className="text-base font-black text-gray-900">
              {formatUsd(total)}
              <span className="text-gray-400 font-normal text-xs"> · {formatKhr(total, rate)}</span>
            </span>
          </div>
          <button
            onClick={submit}
            disabled={lines.length === 0 || busy}
            className="w-full py-3.5 rounded-2xl bg-amber-500 text-white font-bold text-sm disabled:opacity-40"
          >
            {busy ? "Adding…" : "Add to bill"}
          </button>
        </div>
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
              {menuItems
                .filter((item) => item.available)
                .map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name} {item.price ? `· ${item.price}` : ""}
                    {item.hidden ? " · staff only" : ""}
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

function SoldOutSheet({
  items,
  categories,
  onToggle,
  onClose,
}: {
  items: MenuItem[];
  categories: Category[];
  onToggle: (item: MenuItem) => Promise<void>;
  onClose: () => void;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center" style={{ background: "rgba(0,0,0,0.55)" }}>
      <div className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-3xl max-h-[88vh] flex flex-col">
        <div className="flex items-center justify-between px-5 pt-5 pb-3 border-b border-gray-100">
          <div>
            <h3 className="font-bold text-gray-900">Sold out</h3>
            <p className="text-[11px] text-gray-400">Switch a dish off the menu for customers</p>
          </div>
          <button onClick={onClose} className="w-8 h-8 rounded-full bg-gray-100 text-gray-500">✕</button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-3">
          {categories.map((category) => {
            const list = items.filter((item) => item.categoryId === category.id);
            if (list.length === 0) return null;
            return (
              <div key={category.id} className="mb-4">
                <p className="text-[11px] font-black uppercase tracking-wider text-gray-400 mb-1">
                  {category.name}
                </p>
                {list.map((item) => (
                  <div key={item.id} className="flex items-center justify-between py-2">
                    <span className={`text-sm ${item.available ? "text-gray-800" : "text-gray-400 line-through"}`}>
                      {item.name}
                    </span>
                    <button
                      onClick={() => onToggle(item)}
                      role="switch"
                      aria-checked={item.available}
                      className={`w-12 h-7 rounded-full transition relative ${
                        item.available ? "bg-emerald-500" : "bg-gray-300"
                      }`}
                    >
                      <span
                        className={`absolute top-0.5 w-6 h-6 rounded-full bg-white shadow transition-all ${
                          item.available ? "left-5.5 translate-x-0" : "left-0.5"
                        }`}
                        style={{ left: item.available ? 22 : 2 }}
                      />
                    </button>
                  </div>
                ))}
              </div>
            );
          })}
        </div>

        <div className="px-5 py-4 border-t border-gray-100">
          <button onClick={onClose} className="w-full py-3 rounded-2xl bg-gray-900 text-white text-sm font-bold">
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
