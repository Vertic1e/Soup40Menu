"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";

import { isAudioUnlocked, playChime, unlockAudio } from "@/lib/chime";

type Line = { id: number; source?: string };
type Order = { id: number; status: string; items: Line[] };

/**
 * Rings anywhere in the admin area when a guest sends an order from their
 * phone. Lives in the admin layout, so the sound works on the bills board, the
 * menu editor, sales and tables — not just one page.
 *
 * Dishes the staff add themselves are stored with source = "staff" and stay
 * silent. The mute switch is the 🔔 button on the board (localStorage).
 */
export default function OrderAlertSound() {
  const pathname = usePathname() ?? "";
  // The printed receipt is a page you open for two seconds — never ring there.
  const active = pathname.startsWith("/admin") && !pathname.startsWith("/admin/receipt");

  const seenItemIds = useRef<Set<number> | null>(null);
  const [audioReady, setAudioReady] = useState(true);
  const [muted, setMuted] = useState(false);

  // Phones only make noise after a tap: unlock on the first one anywhere.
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

  useEffect(() => {
    if (!active) return;
    let stopped = false;

    async function poll() {
      try {
        const res = await fetch("/api/orders?status=active", { cache: "no-store" });
        if (!res.ok) return;
        const data = (await res.json()) as { orders?: Order[] };
        const lines = (data.orders ?? [])
          .filter((order) => order.status === "open" || order.status === "served")
          .flatMap((order) => order.items);

        const previous = seenItemIds.current;
        const fresh = previous
          ? lines.filter((line) => !previous.has(line.id) && (line.source ?? "customer") !== "staff")
          : [];
        seenItemIds.current = new Set(lines.map((line) => line.id));

        const isMuted = localStorage.getItem("menu_sound") === "off";
        setMuted(isMuted);
        if (!stopped && fresh.length > 0 && !isMuted) playChime();
        if (!stopped) setAudioReady(isAudioUnlocked());
      } catch {
        /* offline — the next poll will catch up */
      }
    }

    poll();
    const timer = window.setInterval(poll, 5000);
    return () => {
      stopped = true;
      window.clearInterval(timer);
    };
  }, [active]);

  const enable = useCallback(() => {
    unlockAudio();
    playChime();
    window.setTimeout(() => setAudioReady(isAudioUnlocked()), 200);
  }, []);

  if (!active || audioReady || muted) return null;

  return (
    <button
      onClick={enable}
      className="fixed bottom-3 left-3 z-[80] flex items-center gap-2 rounded-full bg-gray-900 text-white text-[11px] font-bold px-3 py-2 shadow-xl"
    >
      🔔 Tap for sound
    </button>
  );
}
