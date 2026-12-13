"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { isAudioUnlocked, playChime, unlockAudio } from "@/lib/chime";
import ConfirmDialog from "@/components/ConfirmDialog";

type Line = {
  id: number;
  name: string;
  quantity: number;
  note: string | null;
  /** dining option the guest picked ("Dine in", "Takeaway"…) */
  optionName?: string | null;
  source?: string;
  servedAt?: string | null;
};

type Order = {
  id: number;
  tableNumber: string;
  status: string;
  createdAt: string | null;
  items: Line[];
};

function hhmm(iso: string | null): string {
  if (!iso) return "";
  return new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
}

/** "just now", "4 min", "1 h 12" — how long a dish has been waiting. */
function waitedFor(iso: string | null, now: number): string {
  if (!iso) return "";
  const minutes = Math.max(0, Math.round((now - new Date(iso).getTime()) / 60000));
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  return `${hours} h ${String(minutes % 60).padStart(2, "0")}`;
}

/**
 * The cook's screen. It shows every bill that is still open and lets the cook
 * tick dishes off one by one (or the whole bill at once). The manager board
 * updates with it, because both read the same served flags.
 *
 * There is deliberately nothing here that can change a dish, its quantity, its
 * note or the bill itself — those controls only exist behind the manager PIN,
 * and the kitchen API rejects anything except a served flag.
 */
export default function KitchenDisplay() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [soundOn, setSoundOn] = useState(true);
  const [audioReady, setAudioReady] = useState(true);
  const [now, setNow] = useState(() => Date.now());
  // Un-serving asks first: a miss-tap here would put a finished plate back in
  // the queue on both this screen and the manager board.
  const [confirm, setConfirm] = useState<{ title: string; body: string; run: () => void } | null>(null);

  const seenItemIds = useRef<Set<number> | null>(null);

  /* ------------------------------------------------------------- loading */
  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/kitchen/orders", { cache: "no-store" });
      if (res.status === 401 || res.status === 403) {
        window.location.reload();
        return;
      }
      const data = (await res.json()) as { orders?: Order[] };
      const next = (data.orders ?? []).map((order) => ({
        ...order,
        // oldest first inside a bill so the cook reads top to bottom
        items: [...order.items].sort((a, b) => a.id - b.id),
      }));
      // oldest bill first: the queue the cook should work through
      next.sort((a, b) => {
        const at = a.createdAt ? new Date(a.createdAt).getTime() : 0;
        const bt = b.createdAt ? new Date(b.createdAt).getTime() : 0;
        return at - bt;
      });
      setOrders(next);
      setError(null);

      const lines = next.flatMap((order) => order.items);
      const previous = seenItemIds.current;
      const fresh = previous ? lines.filter((line) => !previous.has(line.id)) : [];
      seenItemIds.current = new Set(lines.map((line) => line.id));
      const muted = localStorage.getItem("menu_sound") === "off";
      setSoundOn(!muted);
      if (fresh.length > 0 && !muted) playChime();
    } catch {
      setError("Connection lost — retrying…");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    const timer = window.setInterval(load, 5000);
    return () => window.clearInterval(timer);
  }, [load]);

  // Tick the "waiting 4 min" labels without refetching.
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30000);
    return () => window.clearInterval(timer);
  }, []);
  void now;

  /* -------------------------------------------------------------- sound */
  useEffect(() => {
    const unlock = () => {
      unlockAudio();
      window.setTimeout(() => setAudioReady(isAudioUnlocked()), 150);
    };
    window.addEventListener("pointerdown", unlock);
    window.addEventListener("keydown", unlock);
    setAudioReady(isAudioUnlocked());
    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
    };
  }, []);

  /* ------------------------------------------------------------ actions */
  async function patchItem(order: Order, line: Line, served: boolean) {
    if (busy) return;
    setBusy(`item-${line.id}`);
    setError(null);
    // optimistic: the cook sees the tick immediately
    setOrders((current) =>
      current.map((row) =>
        row.id === order.id
          ? {
              ...row,
              items: row.items.map((item) =>
                item.id === line.id ? { ...item, servedAt: served ? new Date().toISOString() : null } : item,
              ),
            }
          : row,
      ),
    );
    try {
      const res = await fetch(`/api/kitchen/orders/${order.id}/items/${line.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ served }),
      });
      if (!res.ok) setError("Could not update that dish");
    } catch {
      setError("Could not update that dish");
    } finally {
      setBusy(null);
      load();
    }
  }

  async function patchBill(order: Order, served: boolean) {
    if (busy) return;
    setBusy(`bill-${order.id}`);
    setError(null);
    try {
      const res = await fetch(`/api/kitchen/orders/${order.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ served }),
      });
      if (!res.ok) setError("Could not update that bill");
    } catch {
      setError("Could not update that bill");
    } finally {
      setBusy(null);
      load();
    }
  }

  /* --------------------------------------------------------------- view */
  const waiting = orders.reduce(
    (total, order) => total + order.items.filter((item) => !item.servedAt).length,
    0,
  );

  return (
    <div className="min-h-screen pb-24" style={{ background: "#0b0f14" }}>
      <header className="sticky top-0 z-20 border-b border-white/10 backdrop-blur" style={{ background: "rgba(11,15,20,0.92)" }}>
        <div className="max-w-4xl mx-auto px-4 py-3">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h1 className="text-lg font-black text-white leading-none">Kitchen</h1>
              <p className="text-[11px] text-neutral-400 mt-1">
                {waiting === 0 ? "Nothing waiting" : `${waiting} dish${waiting === 1 ? "" : "es"} to serve`}
                {orders.length > 0 && ` · ${orders.length} open bill${orders.length === 1 ? "" : "s"}`}
              </p>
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
                aria-label={soundOn ? "Alert sound on" : "Alert sound off"}
                className="px-3 py-2 rounded-xl bg-white/10 text-sm text-white"
              >
                {soundOn ? "🔔" : "🔕"}
              </button>
            </div>
          </div>
          {error && <p className="text-[11px] text-red-400 mt-2">{error}</p>}
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-4 pt-4">
        {loading ? (
          <div className="flex justify-center py-24">
            <div className="w-9 h-9 border-4 border-amber-400 border-t-transparent rounded-full animate-spin" />
          </div>
        ) : orders.length === 0 ? (
          <div className="text-center py-24">
            <p className="text-4xl mb-3">🍳</p>
            <p className="text-white font-bold">No open bills</p>
            <p className="text-neutral-500 text-xs mt-1">
              Orders from the tables appear here within a few seconds.
            </p>
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {orders.map((order) => {
              const pending = order.items.filter((item) => !item.servedAt);
              const allServed = pending.length === 0;
              return (
                <section
                  key={order.id}
                  className={`rounded-3xl overflow-hidden border ${
                    allServed ? "border-emerald-800/60 bg-emerald-950/30" : "border-white/10 bg-neutral-900"
                  }`}
                >
                  <header className="flex items-center justify-between px-4 py-3 border-b border-white/5">
                    <div className="flex items-baseline gap-2">
                      <span className="text-[10px] uppercase tracking-[0.2em] text-amber-500 font-black">Table</span>
                      <span className="text-2xl font-black text-white leading-none">{order.tableNumber}</span>
                    </div>
                    <div className="text-right">
                      <p className="text-[10px] uppercase tracking-wide text-neutral-500 font-bold">
                        {pending.length === 0 ? "all served" : `${pending.length} waiting`}
                      </p>
                      <p className="text-[11px] font-semibold text-neutral-400">
                        {allServed ? "✓" : `waiting ${waitedFor(order.createdAt, now)}`}
                      </p>
                    </div>
                  </header>

                  <ul className="divide-y divide-white/5">
                    {order.items.map((line) => {
                      const served = Boolean(line.servedAt);
                      return (
                        <li key={line.id}>
                          <button
                            onClick={() => {
                              if (served) {
                                setConfirm({
                                  title: `Mark ${line.quantity}× ${line.name} as not served?`,
                                  body: `It shows as waiting again on table ${order.tableNumber}.`,
                                  run: () => patchItem(order, line, false),
                                });
                                return;
                              }
                              patchItem(order, line, true);
                            }}
                            disabled={busy === `item-${line.id}`}
                            className={`w-full flex items-center gap-3 px-4 py-3 text-left transition ${
                              served ? "bg-emerald-900/20" : "bg-neutral-800/60 active:bg-neutral-700"
                            }`}
                          >
                            <span
                              className={`shrink-0 w-8 text-center text-lg font-black ${
                                served ? "text-emerald-400" : "text-amber-400"
                              }`}
                            >
                              {line.quantity}×
                            </span>
                            <span className="min-w-0 flex-1">
                              <span
                                className={`block font-bold leading-tight ${
                                  served ? "text-neutral-500 line-through" : "text-white"
                                }`}
                              >
                                {line.name}
                              </span>
                              {line.optionName && (
                                <span className="mt-1 inline-block rounded bg-sky-500/15 px-1.5 py-0.5 text-[10px] font-black uppercase tracking-wide text-sky-300">
                                  {line.optionName}
                                </span>
                              )}
                              {line.note && (
                                <span className="block text-[11px] text-amber-300/80 mt-0.5">📝 {line.note}</span>
                              )}
                              <span className="block text-[10px] text-neutral-500 mt-0.5">
                                {served ? `served ${hhmm(line.servedAt ?? null)}` : `ordered ${hhmm(order.createdAt)}`}
                              </span>
                            </span>
                            <span
                              className={`shrink-0 rounded-xl px-3 py-2 text-[11px] font-black uppercase tracking-wide ${
                                served
                                  ? "bg-emerald-500/15 text-emerald-300"
                                  : "bg-amber-500 text-black"
                              }`}
                            >
                              {served ? "✓ Served" : "Serve"}
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>

                  <footer className="px-4 py-3">
                    <button
                      onClick={() => {
                        if (allServed) {
                          setConfirm({
                            title: `Reopen table ${order.tableNumber}?`,
                            body: "Every dish on this bill goes back to waiting.",
                            run: () => patchBill(order, false),
                          });
                          return;
                        }
                        patchBill(order, true);
                      }}
                      disabled={busy === `bill-${order.id}`}
                      className={`w-full py-3 rounded-2xl text-xs font-black uppercase tracking-wide transition ${
                        allServed
                          ? "bg-white/5 text-neutral-400"
                          : "bg-white text-black active:bg-neutral-200"
                      }`}
                    >
                      {allServed ? "All served — reopen" : `Serve all ${pending.length} dish${pending.length === 1 ? "" : "es"}`}
                    </button>
                  </footer>
                </section>
              );
            })}
          </div>
        )}
      </main>

      {confirm && (
        <ConfirmDialog
          title={confirm.title}
          body={confirm.body}
          confirmLabel="Un-serve"
          cancelLabel="Keep served"
          tone="warn"
          onCancel={() => setConfirm(null)}
          onConfirm={() => {
            const action = confirm;
            setConfirm(null);
            action.run();
          }}
        />
      )}

      {!audioReady && (
        <button
          onClick={() => {
            unlockAudio();
            playChime();
            window.setTimeout(() => setAudioReady(isAudioUnlocked()), 200);
          }}
          className="fixed bottom-4 left-1/2 -translate-x-1/2 z-30 rounded-full bg-amber-500 text-black text-xs font-black px-4 py-3 shadow-xl"
        >
          🔔 Tap once for sound
        </button>
      )}
    </div>
  );
}
