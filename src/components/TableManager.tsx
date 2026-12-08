"use client";

import { useRouter } from "next/navigation";
import LogoutButton from "@/components/LogoutButton";
import { useState } from "react";

type Table = { id: number; number: string; token: string; sortOrder: number };

export default function TableManager({ tables, siteUrl }: { tables: Table[]; siteUrl: string }) {
  const router = useRouter();
  const [newNumber, setNewNumber] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function addTable() {
    if (!newNumber.trim() || busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/tables", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ number: newNumber.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error ?? "Could not add the table");
        return;
      }
      setNewNumber("");
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  async function removeTable(table: Table) {
    if (!window.confirm(`Delete table ${table.number}? Its QR code stops working.`)) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/tables/${table.id}`, { method: "DELETE" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) setError(data.error ?? "Could not delete the table");
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  const qrSrc = (token: string) =>
    `/api/qr?format=svg&url=${encodeURIComponent(`${siteUrl}/t/${token}`)}`;

  return (
    <div className="min-h-screen pb-16" style={{ background: "#f5f0eb" }}>
      <header className="max-w-3xl mx-auto px-4 pt-6 print:hidden">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-black text-gray-900">Tables & QR codes</h1>
            <p className="text-[11px] text-gray-500">Each table has its own link and QR code.</p>
          </div>
          <div className="flex items-center gap-1.5">
            <a href="/admin" className="px-3 py-2 rounded-xl bg-white text-xs font-semibold text-gray-700 shadow-sm">
              Bills
            </a>
            <LogoutButton />
          </div>
        </div>

        <div className="flex gap-2 mt-4">
          <input
            value={newNumber}
            onChange={(event) => setNewNumber(event.target.value)}
            placeholder="New table number, e.g. 11"
            className="flex-1 border border-gray-200 rounded-xl px-4 py-2.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-amber-300"
          />
          <button
            onClick={addTable}
            disabled={busy || !newNumber.trim()}
            className="px-5 rounded-xl bg-amber-500 text-white text-sm font-bold disabled:opacity-40"
          >
            Add
          </button>
          <button
            onClick={() => window.print()}
            className="px-5 rounded-xl bg-gray-900 text-white text-sm font-bold"
          >
            Print
          </button>
        </div>

        {error && <p className="text-xs text-red-600 mt-2">{error}</p>}
      </header>

      <main className="max-w-3xl mx-auto px-4 mt-6">
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
          {tables.map((table) => (
            <div key={table.id} className="bg-white rounded-2xl p-4 shadow-sm text-center">
              <p className="text-[10px] uppercase tracking-[0.2em] text-amber-700 font-black">TABLE</p>
              <p className="text-3xl font-black text-gray-900 leading-none mb-2">{table.number}</p>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={qrSrc(table.token)} alt={`QR code for table ${table.number}`} className="w-full aspect-square" />
              <p className="text-[9px] text-gray-400 break-all mt-1">/t/{table.token}</p>
              <div className="flex items-center justify-center gap-3 mt-2 print:hidden">
                <a
                  href={`/t/${table.token}`}
                  target="_blank"
                  rel="noreferrer"
                  className="text-[11px] font-bold text-amber-700"
                >
                  Open
                </a>
                <button
                  onClick={() => removeTable(table)}
                  disabled={busy}
                  className="text-[11px] font-bold text-red-500 disabled:opacity-40"
                >
                  Delete
                </button>
              </div>
            </div>
          ))}
        </div>

        <p className="text-center text-gray-400 text-xs mt-8 print:hidden">
          Print this page, cut out the cards and put one on each table. Codes never change.
        </p>
      </main>

      <style>{`
        @media print {
          @page { size: A4; margin: 8mm; }
          body { background: #fff !important; }
          .grid { gap: 6mm !important; }
        }
      `}</style>
    </div>
  );
}
