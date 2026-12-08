"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { Category, MenuItem } from "@/types/menu";
import { formatKhr, formatUsd, parsePriceToCents } from "@/lib/money";

type OrderItem = {
  id: number;
  name: string;
  quantity: number;
  unitPriceCents: number;
  note: string | null;
};

type Order = {
  id: number;
  status: "open" | "served" | "paid" | "cancelled";
  totalCents: number;
  createdAt: string | null;
  paidAt: string | null;
  items: OrderItem[];
};

type CartLine = { menuItemId: number; name: string; unitPriceCents: number; quantity: number };

const STATUS_LABEL: Record<Order["status"], string> = {
  open: "Received",
  served: "Served",
  paid: "Paid",
  cancelled: "Cancelled",
};

const STATUS_STYLE: Record<Order["status"], string> = {
  open: "bg-amber-100 text-amber-800",
  served: "bg-emerald-100 text-emerald-800",
  paid: "bg-gray-200 text-gray-700",
  cancelled: "bg-red-100 text-red-700",
};

export default function TableOrder({
  table,
  rate,
  orderingEnabled,
}: {
  table: { id: number; number: string; token: string };
  rate: number;
  orderingEnabled: boolean;
}) {
  const cartKey = `soup40-cart-${table.id}`;

  const [categories, setCategories] = useState<Category[]>([]);
  const [items, setItems] = useState<MenuItem[]>([]);
  const [activeCategory, setActiveCategory] = useState<number | null>(null);
  const [cart, setCart] = useState<CartLine[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [orderNote, setOrderNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [orders, setOrders] = useState<Order[]>([]);
  const [placedId, setPlacedId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);

  const loadMenu = useCallback(async () => {
    try {
      const [catsRes, itemsRes] = await Promise.all([fetch("/api/categories"), fetch("/api/menu-items")]);
      const cats: Category[] = await catsRes.json();
      const menu: MenuItem[] = await itemsRes.json();
      setCategories(cats);
      setItems(menu);
      setActiveCategory((current) => current ?? cats[0]?.id ?? null);
    } catch {
      setError("Could not load the menu. Check your connection.");
    } finally {
      setLoading(false);
    }
  }, []);

  const loadOrders = useCallback(async () => {
    try {
      const res = await fetch("/api/orders/mine", { cache: "no-store" });
      const data = await res.json();
      setOrders(data.orders ?? []);
    } catch {
      /* keep the last known list */
    }
  }, []);

  useEffect(() => {
    loadMenu();
    loadOrders();
  }, [loadMenu, loadOrders]);

  // Poll while there is something live to watch.
  useEffect(() => {
    if (!orders.some((order) => order.status === "open" || order.status === "served")) return;
    const timer = setInterval(loadOrders, 8000);
    return () => clearInterval(timer);
  }, [orders, loadOrders]);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(cartKey);
      if (saved) setCart(JSON.parse(saved));
    } catch {
      /* ignore corrupt storage */
    }
  }, [cartKey]);

  useEffect(() => {
    try {
      if (cart.length === 0) localStorage.removeItem(cartKey);
      else localStorage.setItem(cartKey, JSON.stringify(cart));
    } catch {
      /* storage may be unavailable (private mode) */
    }
  }, [cart, cartKey]);

  const totalCents = useMemo(
    () => cart.reduce((sum, line) => sum + line.unitPriceCents * line.quantity, 0),
    [cart],
  );
  const totalQuantity = useMemo(() => cart.reduce((sum, line) => sum + line.quantity, 0), [cart]);

  function addToCart(item: MenuItem) {
    if (!orderingEnabled) return;
    setPlacedId(null);
    setCart((current) => {
      const existing = current.find((line) => line.menuItemId === item.id);
      if (existing) {
        return current.map((line) =>
          line.menuItemId === item.id ? { ...line, quantity: Math.min(99, line.quantity + 1) } : line,
        );
      }
      return [
        ...current,
        { menuItemId: item.id, name: item.name, unitPriceCents: parsePriceToCents(item.price, rate), quantity: 1 },
      ];
    });
  }

  function changeQuantity(menuItemId: number, delta: number) {
    setCart((current) =>
      current
        .map((line) => (line.menuItemId === menuItemId ? { ...line, quantity: line.quantity + delta } : line))
        .filter((line) => line.quantity > 0),
    );
  }

  async function placeOrder() {
    if (cart.length === 0 || submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tableToken: table.token,
          note: orderNote,
          items: cart.map((line) => ({ menuItemId: line.menuItemId, quantity: line.quantity })),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error ?? "Could not place the order");
        return;
      }
      setCart([]);
      setOrderNote("");
      setCartOpen(false);
      setPlacedId(data.order?.id ?? null);
      await loadOrders();
    } catch {
      setError("Network error — please try again");
    } finally {
      setSubmitting(false);
    }
  }

  const visibleItems = items.filter((item) => item.categoryId === activeCategory && item.available);
  const quantityFor = (id: number) => cart.find((line) => line.menuItemId === id)?.quantity ?? 0;

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ background: "#f5f0eb" }}>
        <div className="w-10 h-10 border-4 border-amber-400 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="min-h-screen pb-28" style={{ background: "#f5f0eb" }}>
      <header className="pt-8 pb-4 px-5 text-center">
        <span className="inline-flex items-center gap-2 rounded-full bg-white px-4 py-1.5 text-xs font-bold tracking-wide text-amber-700 shadow-sm">
          TABLE {table.number}
        </span>
        <h1 className="text-2xl font-black mt-3 text-gray-900">Tap a dish to order</h1>
        <p className="text-gray-500 text-sm mt-1">Your order goes straight to the kitchen</p>
      </header>

      {!orderingEnabled && (
        <div className="mx-5 mb-4 rounded-2xl bg-amber-50 border border-amber-200 px-4 py-3 text-xs text-amber-900">
          Online ordering is not switched on yet — please order with the staff.
        </div>
      )}

      {categories.length > 0 && (
        <div className="px-5 mb-5">
          <div className="flex gap-2 overflow-x-auto pb-1">
            {categories.map((category) => (
              <button
                key={category.id}
                onClick={() => setActiveCategory(category.id)}
                className="shrink-0 flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold transition"
                style={
                  activeCategory === category.id
                    ? { background: "#fff", color: "#1a1a1a", boxShadow: "0 2px 8px rgba(0,0,0,0.08)" }
                    : { background: "#ece8e1", color: "#888" }
                }
              >
                <span>{category.icon}</span>
                {category.name}
              </button>
            ))}
          </div>
        </div>
      )}

      <main className="px-4">
        <div className="grid grid-cols-2 gap-4 max-w-2xl mx-auto">
          {visibleItems.map((item) => {
            const quantity = quantityFor(item.id);
            const cents = parsePriceToCents(item.price, rate);
            return (
              <div key={item.id} className="bg-white rounded-3xl overflow-hidden shadow-sm flex flex-col">
                <div className="w-full aspect-square relative" style={{ background: "#ede9e3" }}>
                  {item.imageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={item.imageUrl} alt={item.name} className="w-full h-full object-contain" />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-4xl">
                      {categories.find((category) => category.id === item.categoryId)?.icon ?? "🍽️"}
                    </div>
                  )}
                  {quantity > 0 && (
                    <span className="absolute top-2 right-2 min-w-7 h-7 px-1.5 rounded-full bg-amber-500 text-white text-xs font-bold flex items-center justify-center">
                      {quantity}
                    </span>
                  )}
                </div>
                <div className="p-3 flex flex-col flex-1">
                  <p className="font-bold text-sm leading-tight text-gray-900">{item.name}</p>
                  {cents > 0 && (
                    <p className="text-amber-700 font-semibold text-xs mt-1">
                      {formatUsd(cents)}
                      <span className="text-gray-400 font-normal"> · {formatKhr(cents, rate)}</span>
                    </p>
                  )}
                  <button
                    onClick={() => addToCart(item)}
                    disabled={!orderingEnabled}
                    className="mt-3 w-full py-2 rounded-xl bg-amber-500 hover:bg-amber-600 disabled:bg-gray-200 disabled:text-gray-400 text-white text-xs font-bold transition"
                  >
                    {quantity > 0 ? "Add another" : "Add"}
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {visibleItems.length === 0 && (
          <p className="text-center text-gray-400 py-16">No dishes in this category.</p>
        )}
      </main>

      {/* My orders */}
      {orders.length > 0 && (
        <section className="px-4 mt-10 max-w-2xl mx-auto">
          <h2 className="text-sm font-bold text-gray-500 uppercase tracking-wide mb-3">My orders</h2>
          <div className="space-y-3">
            {orders.map((order) => (
              <div
                key={order.id}
                className={`bg-white rounded-2xl p-4 shadow-sm ${placedId === order.id ? "ring-2 ring-amber-400" : ""}`}
              >
                <div className="flex items-center justify-between">
                  <p className="font-bold text-sm text-gray-900">Order #{order.id}</p>
                  <span className={`text-[11px] font-bold px-2.5 py-1 rounded-full ${STATUS_STYLE[order.status]}`}>
                    {STATUS_LABEL[order.status]}
                  </span>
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
                <p className="mt-2 pt-2 border-t border-gray-100 text-sm font-bold text-gray-900 flex justify-between">
                  <span>Total</span>
                  <span>
                    {formatUsd(order.totalCents)}
                    <span className="text-gray-400 font-normal text-xs"> · {formatKhr(order.totalCents, rate)}</span>
                  </span>
                </p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Cart bar */}
      {orderingEnabled && totalQuantity > 0 && (
        <div className="fixed bottom-0 left-0 right-0 p-4" style={{ background: "linear-gradient(transparent, #f5f0eb 30%)" }}>
          <button
            onClick={() => setCartOpen(true)}
            className="max-w-md mx-auto w-full bg-gray-900 text-white rounded-2xl px-5 py-4 flex items-center justify-between shadow-xl"
          >
            <span className="text-sm font-semibold">
              {totalQuantity} item{totalQuantity > 1 ? "s" : ""}
            </span>
            <span className="text-sm font-bold">
              {formatUsd(totalCents)} · {formatKhr(totalCents, rate)}
            </span>
            <span className="text-sm font-bold text-amber-300">Review →</span>
          </button>
        </div>
      )}

      {/* Cart sheet */}
      {cartOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center" style={{ background: "rgba(0,0,0,0.5)" }}>
          <div className="w-full sm:max-w-md bg-white rounded-t-3xl max-h-[85vh] flex flex-col">
            <div className="flex items-center justify-between px-5 pt-5 pb-3 border-b border-gray-100">
              <h2 className="font-bold text-gray-900">Your order · Table {table.number}</h2>
              <button onClick={() => setCartOpen(false)} className="w-8 h-8 rounded-full bg-gray-100 text-gray-500">
                ✕
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3">
              {cart.map((line) => (
                <div key={line.menuItemId} className="flex items-center gap-3">
                  <div className="flex-1">
                    <p className="text-sm font-semibold text-gray-900">{line.name}</p>
                    <p className="text-xs text-gray-500">
                      {formatUsd(line.unitPriceCents)} · {formatKhr(line.unitPriceCents, rate)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => changeQuantity(line.menuItemId, -1)}
                      className="w-8 h-8 rounded-full bg-gray-100 text-gray-700 font-bold"
                    >
                      −
                    </button>
                    <span className="w-6 text-center text-sm font-bold">{line.quantity}</span>
                    <button
                      onClick={() => changeQuantity(line.menuItemId, 1)}
                      className="w-8 h-8 rounded-full bg-amber-500 text-white font-bold"
                    >
                      +
                    </button>
                  </div>
                </div>
              ))}

              <div className="pt-2">
                <label className="block text-xs font-semibold text-gray-500 mb-1">Note for the kitchen</label>
                <textarea
                  value={orderNote}
                  onChange={(event) => setOrderNote(event.target.value)}
                  rows={2}
                  placeholder="No chilli, extra lime…"
                  className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-300"
                />
              </div>

              {error && <p className="text-red-500 text-xs">{error}</p>}
            </div>

            <div className="px-5 py-4 border-t border-gray-100">
              <div className="flex items-center justify-between mb-3">
                <span className="text-sm font-semibold text-gray-600">Total</span>
                <span className="text-base font-black text-gray-900">
                  {formatUsd(totalCents)}
                  <span className="text-gray-400 font-normal text-xs"> · {formatKhr(totalCents, rate)}</span>
                </span>
              </div>
              <button
                onClick={placeOrder}
                disabled={submitting}
                className="w-full py-3.5 rounded-2xl bg-amber-500 hover:bg-amber-600 text-white font-bold text-sm disabled:opacity-50"
              >
                {submitting ? "Sending…" : `Place order · ${formatUsd(totalCents)}`}
              </button>
            </div>
          </div>
        </div>
      )}

      {placedId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center px-6" style={{ background: "rgba(0,0,0,0.5)" }}>
          <div className="bg-white rounded-3xl px-6 py-8 text-center max-w-xs w-full">
            <div className="text-4xl mb-3">✅</div>
            <h2 className="text-lg font-bold text-gray-900">Order sent</h2>
            <p className="text-gray-500 text-sm mt-2">
              Order #{placedId} is with the kitchen. You can follow its status below.
            </p>
            <button
              onClick={() => setPlacedId(null)}
              className="mt-5 w-full py-3 rounded-2xl bg-gray-900 text-white text-sm font-semibold"
            >
              Back to menu
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
