"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { Category, MenuItem, MenuOption, RestaurantInfo } from "@/types/menu";
import RestaurantFooter from "@/components/RestaurantFooter";
import { DISH_PLACEHOLDER } from "@/lib/brand";

type TicketItem = {
  id: number;
  menuItemId: number | null;
  name: string;
  quantity: number;
  unitPriceCents: number;
  note: string | null;
  /** dining option the line was ordered under ("Dine in", "Takeaway"…) */
  optionName?: string | null;
  servedAt: string | null;
};
type Ticket = {
  id: number;
  status: "open" | "served" | "paid" | "cancelled";
  totalCents: number;
  items: TicketItem[];
  createdAt: string | null;
};

type CartLine = { menuItemId: number; name: string; quantity: number; optionId: number | null };

const STATUS_LABEL: Record<Ticket["status"], string> = {
  open: "With the kitchen",
  served: "Served",
  paid: "Paid",
  cancelled: "Cancelled",
};

export default function TableOrder({
  table,
  restaurant: initialRestaurant,
  orderingEnabled,
}: {
  table: { id: number; number: string; token: string };
  restaurant: RestaurantInfo | null;
  orderingEnabled: boolean;
}) {
  const cartKey = `soup40-cart-${table.id}`;

  /** Same four hours the guest cookie lives: an abandoned cart does not linger. */
  const CUSTOMER_SESSION_MS = 4 * 60 * 60 * 1000;

  const [restaurant] = useState<RestaurantInfo | null>(initialRestaurant);
  const [categories, setCategories] = useState<Category[]>([]);
  const [options, setOptions] = useState<MenuOption[]>([]);
  const [choice, setChoice] = useState<number | null>(null);
  const [items, setItems] = useState<MenuItem[]>([]);
  const [activeCategory, setActiveCategory] = useState<number | null>(null);
  const [cart, setCart] = useState<CartLine[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [orderNote, setOrderNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ticket, setTicket] = useState<Ticket | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const loadMenu = useCallback(async () => {
    try {
      const [catsRes, itemsRes, optionsRes] = await Promise.all([
        fetch("/api/categories", { cache: "no-store" }),
        fetch("/api/menu-items", { cache: "no-store" }),
        fetch("/api/options"),
      ]);
      const cats: Category[] = await catsRes.json();
      setCategories(cats);
      setOptions(await optionsRes.json().catch(() => []));
      const itemsData: MenuItem[] = await itemsRes.json();
      setItems(itemsData.filter((item) => !item.hidden));
      setActiveCategory((current) => current ?? cats[0]?.id ?? null);
    } catch {
      setError("Could not load the menu. Check your connection.");
    } finally {
      setLoading(false);
    }
  }, []);

  const loadTicket = useCallback(async () => {
    try {
      const res = await fetch(`/api/table/${table.token}/bill`, { cache: "no-store" });
      const data = await res.json();
      setTicket(data.ticket ?? null);
    } catch {
      /* keep the last known bill */
    }
  }, [table.token]);

  useEffect(() => {
    loadMenu();
    loadTicket();
  }, [loadMenu, loadTicket]);

  const choiceKey = `soup40-option-${table.id}`;

  useEffect(() => {
    if (options.length === 0) {
      setChoice(null);
      return;
    }
    try {
      const saved = Number(sessionStorage.getItem(choiceKey));
      if (saved && options.some((option) => option.id === saved)) setChoice(saved);
      else setChoice(null);
    } catch {
      /* private mode */
    }
  }, [options, choiceKey]);

  /** Categories shown for the picked option (null = every option). */
  const shownCategories = useMemo(
    () =>
      options.length === 0
        ? categories
        : categories.filter(
            (cat) => cat.optionIds.length === 0 || (choice !== null && cat.optionIds.includes(choice)),
          ),
    [categories, options, choice],
  );

  // Keep the shared bill fresh (staff may add or serve dishes).
  useEffect(() => {
    if (!ticket) return;
    const timer = setInterval(loadTicket, 8000);
    return () => clearInterval(timer);
  }, [ticket, loadTicket]);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(cartKey);
      if (!saved) return;
      const parsed = JSON.parse(saved) as unknown;
      // Older versions stored a bare array; keep those, they have no age.
      if (Array.isArray(parsed)) {
        setCart(parsed);
        return;
      }
      const stored = parsed as { at?: number; lines?: unknown };
      const fresh = !stored.at || Date.now() - stored.at < CUSTOMER_SESSION_MS;
      if (fresh && Array.isArray(stored.lines)) setCart(stored.lines);
      else localStorage.removeItem(cartKey);
    } catch {
      /* ignore corrupt storage */
    }
  }, [cartKey]);

  useEffect(() => {
    try {
      if (cart.length === 0) localStorage.removeItem(cartKey);
      else localStorage.setItem(cartKey, JSON.stringify({ at: Date.now(), lines: cart }));
    } catch {
      /* private mode */
    }
  }, [cart, cartKey]);

  const totalQuantity = useMemo(() => cart.reduce((sum, line) => sum + line.quantity, 0), [cart]);

  function addToCart(item: MenuItem) {
    if (!orderingEnabled || !item.available) return;
    setCart((current) => {
      const existing = current.find((line) => line.menuItemId === item.id);
      if (existing) {
        return current.map((line) =>
          line.menuItemId === item.id ? { ...line, quantity: Math.min(99, line.quantity + 1) } : line,
        );
      }
      return [...current, { menuItemId: item.id, name: item.name, quantity: 1, optionId: choice }];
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
          items: cart.map((line) => ({
            menuItemId: line.menuItemId,
            quantity: line.quantity,
            optionId: line.optionId ?? choice,
          })),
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
      setTicket(data.order ?? null);
      setToast(
        data.appended
          ? `Added to your bill #${data.order?.id}`
          : `Added to your bill #${data.order?.id}`,
      );
    } catch {
      setError("Network error — please try again");
    } finally {
      setSubmitting(false);
    }
  }

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 3000);
    return () => clearTimeout(timer);
  }, [toast]);

  const activeTabId = shownCategories.some((cat) => cat.id === activeCategory)
    ? activeCategory
    : (shownCategories[0]?.id ?? null);
  const visibleItems = items.filter((item) => item.categoryId === activeTabId);
  const quantityFor = (id: number) => cart.find((line) => line.menuItemId === id)?.quantity ?? 0;

  const chosenOption = options.find((option) => option.id === choice) ?? null;

  /**
   * Some dining options insist on a starter ("Takeaway needs a box", "Dine in
   * starts with a drink"): the customer picks one of those dishes before the
   * rest of the menu opens. A dish already on the table's bill counts too, so a
   * second round does not ask again.
   */
  const starterItems = (chosenOption?.requiredItemIds ?? [])
    .map((id) => items.find((item) => item.id === id))
    .filter((item): item is MenuItem => Boolean(item));
  const starterTaken =
    starterItems.some((item) => quantityFor(item.id) > 0) ||
    starterItems.some((item) => ticket?.items.some((line) => line.menuItemId === item.id));
  // A sold-out starter must not lock the menu, and neither does a shop where
  // ordering is switched off.
  const openStarters = starterItems.filter((item) => item.available);
  const needsStarter = orderingEnabled && openStarters.length > 0 && !starterTaken;

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ background: "#f5f0eb" }}>
        <div className="w-10 h-10 border-4 border-amber-400 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  /** The slide-up cart, shared by the menu and the starter screen. */
  function renderCartSheet() {
    return (
        <div className="fixed inset-0 z-50 flex items-end justify-center" style={{ background: "rgba(0,0,0,0.5)" }}>
          <div className="w-full sm:max-w-md bg-white rounded-t-3xl max-h-[85vh] flex flex-col">
            <div className="flex items-center justify-between px-5 pt-5 pb-3 border-b border-gray-100">
              <h2 className="font-bold text-gray-900">Add to bill · Table {table.number}</h2>
              <button onClick={() => setCartOpen(false)} className="w-8 h-8 rounded-full bg-gray-100 text-gray-500">
                ✕
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3">
              {cart.map((line) => (
                <div key={line.menuItemId} className="flex items-center gap-3">
                  <div className="flex-1">
                    <p className="text-sm font-semibold text-gray-900">{line.name}</p>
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
              <button
                onClick={placeOrder}
                disabled={submitting}
                className="w-full py-3.5 rounded-2xl bg-amber-500 hover:bg-amber-600 text-white font-bold text-sm disabled:opacity-50"
              >
                {submitting ? "Sending…" : "Add to bill"}
              </button>
            </div>
          </div>
        </div>
    );
  }

  // Step one after scanning: pick what you are here for.
  if (options.length > 0 && choice === null) {
    return (
      <div className="min-h-[100dvh] px-5 py-10" style={{ background: "#f5f0eb" }}>
        <header className="text-center mb-8">
          {restaurant?.logoUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={restaurant.logoUrl}
              alt={restaurant.name}
              className="mx-auto mb-3 max-h-24 w-auto object-contain"
            />
          )}
          <span className="inline-flex items-center gap-2 rounded-full bg-white px-4 py-1.5 text-xs font-bold tracking-wide text-amber-700 shadow-sm">
            TABLE {table.number}
          </span>
          <h1 className="text-2xl font-black mt-3 text-gray-900">{restaurant?.name ?? "Menu"}</h1>
          <p className="text-gray-500 text-sm mt-1">Choose one to see the right menu</p>
        </header>

        <div className="max-w-2xl mx-auto grid grid-cols-2 sm:grid-cols-3 gap-3">
          {options.map((option) => {
            const sections = categories.filter(
              (cat) => cat.optionIds.length === 0 || cat.optionIds.includes(option.id),
            ).length;
            return (
              <button
                key={option.id}
                onClick={() => {
                  setChoice(option.id);
                  try {
                    sessionStorage.setItem(choiceKey, String(option.id));
                  } catch {
                    /* private mode */
                  }
                  const first = categories.find(
                    (cat) => cat.optionIds.length === 0 || cat.optionIds.includes(option.id),
                  );
                  setActiveCategory(first?.id ?? null);
                }}
                className="bg-white rounded-3xl overflow-hidden shadow-sm active:scale-[0.98] transition flex flex-col text-left"
              >
                <div className="w-full aspect-[4/3] relative" style={{ background: "#ede9e3" }}>
                  {option.imageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={option.imageUrl} alt={option.name} className="w-full h-full object-cover" />
                  ) : (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={DISH_PLACEHOLDER} alt="" className="w-full h-full object-contain p-5" />
                  )}
                </div>
                <div className="px-3 py-3">
                  <p className="font-bold text-sm text-gray-900 leading-tight line-clamp-2">{option.name}</p>
                  <p className="text-[11px] text-gray-400 mt-1">
                    {sections} {sections === 1 ? "section" : "sections"}
                  </p>
                </div>
              </button>
            );
          })}
        </div>

        <p className="text-center text-[11px] text-gray-400 mt-8">
          You can switch to another option from the menu.
        </p>
      </div>
    );
  }

  // Step two for options that insist on a starter dish.
  if (needsStarter && chosenOption) {
    return (
      <div className="min-h-screen pb-16" style={{ background: "#f5f0eb" }}>
        <header className="pt-8 pb-4 px-5 text-center">
          {restaurant?.logoUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={restaurant.logoUrl}
              alt={restaurant.name}
              className="mx-auto mb-3 max-h-24 w-auto object-contain"
            />
          )}
          <div className="flex items-center justify-center gap-2 flex-wrap">
            <span className="inline-flex items-center gap-2 rounded-full bg-white px-4 py-1.5 text-xs font-bold tracking-wide text-amber-700 shadow-sm">
              TABLE {table.number}
            </span>
            <button
              onClick={() => {
                try {
                  sessionStorage.removeItem(choiceKey);
                } catch {
                  /* private mode */
                }
                setChoice(null);
              }}
              className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-xs font-bold text-gray-700 shadow-sm"
            >
              {chosenOption.name}
              <span className="text-amber-700">· change</span>
            </button>
          </div>
          <h1 className="text-2xl font-black mt-3 text-gray-900">{restaurant?.name ?? "Menu"}</h1>
        </header>

        <main className="px-4 max-w-2xl mx-auto">
          <div className="bg-white rounded-3xl p-5 shadow-sm">
            <p className="text-[11px] font-black uppercase tracking-widest text-amber-600">
              {chosenOption.name}
            </p>
            <h2 className="mt-1 text-lg font-black text-gray-900">Start with one of these</h2>
            <p className="mt-1 text-sm text-gray-500 leading-snug">
              Your {chosenOption.name.toLowerCase()} order needs one of the dishes below. Add one and
              the rest of the menu opens.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-4 mt-4">
            {openStarters.map((item) => {
              const quantity = quantityFor(item.id);
              const soldOut = !item.available;
              return (
                <div
                  key={item.id}
                  className={`bg-white rounded-3xl overflow-hidden shadow-sm flex flex-col h-full ${
                    soldOut ? "opacity-60" : ""
                  }`}
                >
                  <div className="w-full aspect-[4/3] relative" style={{ background: "#ede9e3" }}>
                    {item.imageUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={item.imageUrl} alt={item.name} className="w-full h-full object-cover" loading="lazy" />
                    ) : (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={DISH_PLACEHOLDER} alt="" className="w-full h-full object-contain p-4" />
                    )}
                    {quantity > 0 && (
                      <span className="absolute top-2 right-2 min-w-7 h-7 px-1.5 rounded-full bg-amber-500 text-white text-xs font-bold flex items-center justify-center">
                        {quantity}
                      </span>
                    )}
                  </div>
                  <div className="p-3 flex flex-col flex-1">
                    <p className="font-bold text-base leading-tight text-gray-900 line-clamp-2 min-h-[2.5rem]">
                      {item.name}
                    </p>
                    <button
                      onClick={() => addToCart(item)}
                      disabled={!orderingEnabled || soldOut}
                      className="mt-auto w-full h-9 rounded-xl bg-amber-500 hover:bg-amber-600 disabled:bg-gray-200 disabled:text-gray-400 text-white text-xs font-bold transition"
                    >
                      {soldOut ? "Unavailable" : quantity > 0 ? "Add another" : "Add"}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {(cart.length > 0 || (ticket && ticket.items.length > 0)) && (
            <button
              onClick={() => setCartOpen(true)}
              className="mt-5 w-full rounded-2xl bg-gray-900 px-5 py-3.5 text-white text-sm font-bold flex items-center justify-between"
            >
              <span>
                {totalQuantity} item{totalQuantity === 1 ? "" : "s"} waiting
              </span>
              <span className="text-amber-300">Review →</span>
            </button>
          )}

          {cartOpen &&
            renderCartSheet()}
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen pb-32" style={{ background: "#f5f0eb" }}>
      {/* Branding */}
      <header className="pt-8 pb-4 px-5 text-center">
        {restaurant?.logoUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={restaurant.logoUrl}
            alt={restaurant.name}
            className="mx-auto mb-3 max-h-24 w-auto object-contain"
          />
        )}
        <div className="flex items-center justify-center gap-2 flex-wrap">
          <span className="inline-flex items-center gap-2 rounded-full bg-white px-4 py-1.5 text-xs font-bold tracking-wide text-amber-700 shadow-sm">
            TABLE {table.number}
          </span>
          {options.length > 0 && choice !== null && (
            <button
              onClick={() => {
                try {
                  sessionStorage.removeItem(choiceKey);
                } catch {
                  /* private mode */
                }
                setChoice(null);
              }}
              className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-xs font-bold text-gray-700 shadow-sm"
            >
              {options.find((option) => option.id === choice)?.name}
              <span className="text-amber-700">· change</span>
            </button>
          )}
        </div>
        <h1 className="text-2xl font-black mt-3 text-gray-900">
          {restaurant?.name ?? "Menu"}
        </h1>
        {restaurant?.subtitle && <p className="text-gray-500 text-sm mt-1">{restaurant.subtitle}</p>}
        <p className="text-gray-400 text-xs mt-2">Tap a dish to add it to your bill</p>
      </header>

      {!orderingEnabled && (
        <div className="mx-5 mb-4 rounded-2xl bg-amber-50 border border-amber-200 px-4 py-3 text-xs text-amber-900">
          Online ordering is not switched on yet — please order with the staff.
        </div>
      )}

      {/* Category tabs */}
      {shownCategories.length > 0 && (
        <div className="px-5 mb-5">
          <div className="flex gap-2 overflow-x-auto pb-1">
            {shownCategories.map((category) => (
              <button
                key={category.id}
                onClick={() => setActiveCategory(category.id)}
                className="shrink-0 px-4 py-2.5 rounded-xl text-sm font-semibold transition"
                style={
                  activeTabId === category.id
                    ? { background: "#f59e0b", color: "#fff", boxShadow: "0 4px 12px rgba(245,158,11,0.35)" }
                    : { background: "#ece8e1", color: "#6b7280" }
                }
              >
                {category.name}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Menu */}
      <main className="px-4">
        <div className="grid grid-cols-2 gap-4 max-w-2xl mx-auto">
          {visibleItems.map((item) => {
            const quantity = quantityFor(item.id);
            const soldOut = !item.available;
            return (
              <div
                key={item.id}
                className={`bg-white rounded-3xl overflow-hidden shadow-sm flex flex-col h-full ${soldOut ? "opacity-60" : ""}`}
              >
                <div className="w-full aspect-[4/3] relative" style={{ background: "#ede9e3" }}>
                  {item.imageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={item.imageUrl}
                      alt={item.name}
                      className="w-full h-full object-cover"
                      loading="lazy"
                    />
                  ) : (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={DISH_PLACEHOLDER} alt="" className="w-full h-full object-contain p-4" />
                  )}
                  {quantity > 0 && (
                    <span className="absolute top-2 right-2 min-w-7 h-7 px-1.5 rounded-full bg-amber-500 text-white text-xs font-bold flex items-center justify-center">
                      {quantity}
                    </span>
                  )}
                  {soldOut && (
                    <span className="absolute inset-x-0 bottom-0 bg-gray-900/80 text-white text-[11px] font-bold text-center py-1">
                      Sold out
                    </span>
                  )}
                </div>
                <div className="p-3 flex flex-col flex-1">
                  <p className="font-bold text-base leading-tight text-gray-900 line-clamp-2 min-h-[2.5rem]">
                    {item.name}
                  </p>
                  <button
                    onClick={() => addToCart(item)}
                    disabled={!orderingEnabled || soldOut}
                    className="mt-auto pt-0 w-full h-9 rounded-xl bg-amber-500 hover:bg-amber-600 disabled:bg-gray-200 disabled:text-gray-400 text-white text-xs font-bold transition"
                    style={{ marginTop: "auto" }}
                  >
                    {soldOut ? "Unavailable" : quantity > 0 ? "Add another" : "Add"}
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

      {/* Shared table bill */}
      {ticket && ticket.items.length > 0 && (
        <section className="px-4 mt-10 max-w-2xl mx-auto">
          <div className="flex items-baseline justify-between mb-3">
            <h2 className="text-sm font-bold text-gray-500 uppercase tracking-wide">
              Your bill · #{ticket.id}
            </h2>
            <span className="text-[11px] font-bold text-amber-700 bg-white px-2.5 py-1 rounded-full shadow-sm">
              {STATUS_LABEL[ticket.status]}
            </span>
          </div>
          <div className="bg-white rounded-2xl p-4 shadow-sm">
            <ul className="space-y-1">
              {ticket.items.map((item) => (
                <li key={item.id} className="flex justify-between items-baseline gap-2 text-sm">
                  <span className={item.servedAt ? "text-gray-400" : "text-gray-700"}>
                    {item.quantity} × {item.name}
                    {item.optionName && (
                      <span className="ml-1.5 rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-amber-700">
                        {item.optionName}
                      </span>
                    )}
                    {item.note && <span className="text-gray-400"> · {item.note}</span>}
                  </span>
                  {item.servedAt && (
                    <span className="shrink-0 text-[10px] font-bold text-emerald-600">✓ served</span>
                  )}
                </li>
              ))}
            </ul>
            <p className="text-[11px] text-gray-400 mt-1">
              Everything ordered at this table is on one bill. Ask staff to charge it when you are done.
            </p>
          </div>
        </section>
      )}

      <RestaurantFooter info={restaurant} />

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
            <span className="text-sm font-bold text-amber-300">Review →</span>
          </button>
        </div>
      )}

      {toast && (
        <div className="fixed bottom-24 left-0 right-0 flex justify-center px-4">
          <p className="bg-emerald-600 text-white text-sm font-semibold px-4 py-2.5 rounded-full shadow-lg">{toast}</p>
        </div>
      )}

      {/* Cart sheet */}
      {cartOpen && renderCartSheet()}

    </div>
  );
}
