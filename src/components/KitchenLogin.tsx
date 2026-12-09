"use client";

import { useState } from "react";

/** PIN screen for the kitchen screen. Big targets, dark, nothing else to tap. */
export default function KitchenLogin() {
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!password || busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/kitchen/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError(data.error ?? "Wrong PIN");
        setPassword("");
        return;
      }
      window.location.reload();
    } catch {
      setError("Network error — try again");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="min-h-screen flex items-center justify-center px-5" style={{ background: "#0b0f14" }}>
      <form onSubmit={submit} className="w-full max-w-xs text-center">
        <div className="text-4xl mb-3">👨‍🍳</div>
        <h1 className="text-2xl font-black text-white">Kitchen</h1>
        <p className="text-neutral-400 text-xs mt-1 mb-6">Enter the kitchen PIN to see incoming orders.</p>

        <input
          autoFocus
          type="password"
          inputMode="numeric"
          autoComplete="current-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          placeholder="••••"
          className="w-full text-center tracking-[0.4em] text-2xl rounded-2xl px-4 py-4 bg-neutral-900 text-white border border-neutral-700 focus:outline-none focus:ring-2 focus:ring-amber-400"
        />

        {error && <p className="text-red-400 text-xs mt-3">{error}</p>}

        <button
          type="submit"
          disabled={busy || !password}
          className="w-full mt-4 py-4 rounded-2xl bg-amber-500 hover:bg-amber-400 text-black font-black text-base transition disabled:opacity-50"
        >
          {busy ? "Checking…" : "Open kitchen"}
        </button>

        <a href="/admin" className="block mt-4 text-neutral-500 text-[11px] font-semibold">
          Manager?
        </a>
      </form>
    </main>
  );
}
