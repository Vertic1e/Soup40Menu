"use client";

import { useState } from "react";

interface Props {
  onClose: () => void;
  onSuccess: () => Promise<void> | void;
}

/** PIN screen shown before the admin panel when ADMIN_PASSWORD is configured. */
export default function AdminLogin({ onClose, onSuccess }: Props) {
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!password || busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/login", {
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
      await onSuccess();
    } catch {
      setError("Network error — try again");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center px-5" style={{ background: "rgba(0,0,0,0.55)" }}>
      <form
        onSubmit={submit}
        className="w-full max-w-xs bg-white rounded-3xl shadow-2xl px-6 py-7 text-center"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="text-3xl mb-3">🔒</div>
        <h2 className="text-lg font-bold text-gray-900">Manager PIN</h2>
        <p className="text-gray-500 text-xs mt-1 mb-5">Enter the PIN to edit the menu.</p>

        <input
          autoFocus
          type="password"
          inputMode="numeric"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="••••"
          className="w-full text-center tracking-[0.4em] text-xl border border-gray-200 rounded-2xl px-4 py-3 focus:outline-none focus:ring-2 focus:ring-amber-300"
        />

        {error && <p className="text-red-500 text-xs mt-3">{error}</p>}

        <button
          type="submit"
          disabled={busy || !password}
          className="w-full mt-4 py-3 rounded-2xl bg-amber-500 hover:bg-amber-600 text-white font-semibold text-sm transition disabled:opacity-50"
        >
          {busy ? "Checking…" : "Unlock"}
        </button>
        <button type="button" onClick={onClose} className="w-full mt-2 py-2 text-gray-400 text-xs hover:text-gray-600">
          Cancel
        </button>
      </form>
    </div>
  );
}
