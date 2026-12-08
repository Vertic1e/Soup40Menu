"use client";

import { useState } from "react";

/** Ends the admin session and returns to the PIN screen. */
export default function LogoutButton({ className = "" }: { className?: string }) {
  const [busy, setBusy] = useState(false);

  return (
    <button
      onClick={async () => {
        if (busy) return;
        setBusy(true);
        try {
          await fetch("/api/admin/login", { method: "DELETE" });
        } finally {
          window.location.href = "/admin";
        }
      }}
      disabled={busy}
      className={`px-3 py-2 rounded-xl bg-white text-xs font-semibold text-red-600 shadow-sm disabled:opacity-50 ${className}`}
    >
      {busy ? "…" : "Log out"}
    </button>
  );
}
