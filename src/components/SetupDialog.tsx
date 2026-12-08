"use client";

import { useState } from "react";

interface Props {
  onClose: () => void;
  onDone: () => Promise<void> | void;
}

/**
 * Shown when a database is connected but has no tables yet.
 * Creates the schema and loads `src/data/menu.json` — one tap, no laptop needed.
 */
export default function SetupDialog({ onClose, onDone }: Props) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<string | null>(null);

  async function provision() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/setup", { method: "POST" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) {
        setError(data.error ?? "Setup failed. Check DATABASE_URL in Vercel.");
        return;
      }
      setResult(
        data.seeded
          ? `Loaded ${data.categories} categories, ${data.items} items and 10 table QR codes.`
          : "Database tables are ready — your menu was already there.",
      );
      await onDone();
    } catch {
      setError("Network error — try again");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center px-5" style={{ background: "rgba(0,0,0,0.55)" }}>
      <div className="w-full max-w-sm bg-white rounded-3xl shadow-2xl px-6 py-7" onClick={(e) => e.stopPropagation()}>
        <div className="text-3xl mb-3 text-center">{result ? "✅" : "🗄️"}</div>
        <h2 className="text-lg font-bold text-gray-900 text-center">
          {result ? "Database ready" : "Set up the database"}
        </h2>
        <p className="text-gray-500 text-xs mt-2 mb-5 text-center leading-relaxed">
          {result ??
            "The database is connected but empty. Tap below to create the tables, load your current menu and generate QR codes for 10 tables — nothing is deleted."}
        </p>

        {error && <p className="text-red-500 text-xs mb-3 text-center">{error}</p>}

        {result ? (
          <button onClick={onClose} className="w-full py-3 rounded-2xl bg-gray-900 text-white font-semibold text-sm">
            Start editing
          </button>
        ) : (
          <button
            onClick={provision}
            disabled={busy}
            className="w-full py-3 rounded-2xl bg-amber-500 hover:bg-amber-600 text-white font-semibold text-sm transition disabled:opacity-50"
          >
            {busy ? "Setting up…" : "Create tables & load menu"}
          </button>
        )}

        {!result && (
          <button onClick={onClose} className="w-full mt-2 py-2 text-gray-400 text-xs hover:text-gray-600">
            Cancel
          </button>
        )}
      </div>
    </div>
  );
}
