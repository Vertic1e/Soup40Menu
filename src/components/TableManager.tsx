"use client";

import { useRouter } from "next/navigation";
import LogoutButton from "@/components/LogoutButton";
import { useState } from "react";

type Table = { id: number; number: string; token: string; sortOrder: number; qrSvg: string };

/** 3 × 3 cards on one A4 sheet. */
const PER_PAGE = 9;

function chunk<T>(rows: T[], size: number): T[][] {
  const pages: T[][] = [];
  for (let i = 0; i < rows.length; i += size) pages.push(rows.slice(i, i + size));
  return pages;
}

export default function TableManager({
  tables,
  wifiPassword,
}: {
  tables: Table[];
  wifiPassword: string | null;
}) {
  const router = useRouter();
  const [newNumber, setNewNumber] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Inline rename
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editValue, setEditValue] = useState("");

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

  function startRename(table: Table) {
    setEditingId(table.id);
    setEditValue(table.number);
    setError(null);
  }

  function cancelRename() {
    setEditingId(null);
    setEditValue("");
  }

  async function saveRename(table: Table) {
    const number = editValue.trim();
    if (!number || busy) return;
    if (number === table.number) {
      cancelRename();
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/tables/${table.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ number }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error ?? "Could not rename the table");
        return;
      }
      cancelRename();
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

  const pages = chunk(tables, PER_PAGE);

  return (
    <div className="print-root min-h-screen pb-16" style={{ background: "#f5f0eb" }}>
      <header className="max-w-3xl mx-auto px-4 pt-6 print:hidden">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-black text-gray-900">Tables & QR codes</h1>
            <p className="text-[11px] text-gray-500">
              Tap a table number to rename it. Each table has its own link and QR code.
            </p>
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
            disabled={tables.length === 0}
            className="px-5 rounded-xl bg-gray-900 text-white text-sm font-bold disabled:opacity-40"
          >
            Print
          </button>
        </div>

        {error && <p className="text-xs text-red-600 mt-2">{error}</p>}
        <p className="text-[11px] text-gray-400 mt-1">
          Renaming keeps the QR code, so codes already on the tables keep working — reprint the
          sheet if the printed number should match.
        </p>
      </header>

      <main className="max-w-3xl mx-auto px-4 mt-6">
        {pages.map((page, pageIndex) => (
          <section key={pageIndex} className="print-page mb-6 print:mb-0">
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 print:gap-[4mm] print-grid">
              {page.map((table) => (
                <div key={table.id} className="table-card bg-white rounded-2xl p-4 shadow-sm text-center">
                  <p className="text-[10px] uppercase tracking-[0.2em] text-amber-700 font-black">TABLE</p>

                  {editingId === table.id ? (
                    <div className="mt-1">
                      {/* Keep the number on paper even if the sheet is printed mid-edit. */}
                      <p className="hidden print:block text-3xl font-black text-gray-900 leading-none">
                        {table.number}
                      </p>
                      <div className="print:hidden">
                        <input
                          autoFocus
                          value={editValue}
                          onChange={(event) => setEditValue(event.target.value)}
                          onKeyDown={(event) => {
                            if (event.key === "Enter") saveRename(table);
                            if (event.key === "Escape") cancelRename();
                          }}
                          maxLength={12}
                          inputMode="text"
                          className="w-full text-center text-2xl font-black text-gray-900 border border-amber-300 rounded-lg py-1 focus:outline-none focus:ring-2 focus:ring-amber-300"
                        />
                        <div className="flex items-center justify-center gap-2 mt-1.5">
                          <button
                            onClick={() => saveRename(table)}
                            disabled={busy || !editValue.trim()}
                            className="px-3 py-1 rounded-lg bg-amber-500 text-white text-[11px] font-bold disabled:opacity-40"
                          >
                            Save
                          </button>
                          <button
                            onClick={cancelRename}
                            disabled={busy}
                            className="px-3 py-1 rounded-lg bg-gray-100 text-gray-600 text-[11px] font-bold disabled:opacity-40"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center justify-center gap-1">
                      <p className="text-3xl font-black text-gray-900 leading-none">{table.number}</p>
                      <button
                        onClick={() => startRename(table)}
                        title={`Rename table ${table.number}`}
                        aria-label={`Rename table ${table.number}`}
                        className="print:hidden text-gray-300 hover:text-amber-600 text-sm leading-none px-1 -mr-1"
                      >
                        ✏️
                      </button>
                    </div>
                  )}

                  {/* Vector QR built on the server — prints even before any image loads. */}
                  <div
                    className="qr-wrap w-full aspect-square mt-2"
                    dangerouslySetInnerHTML={{ __html: table.qrSvg }}
                  />
                  {/* The table tent doubles as the WiFi card guests ask for. */}
                  {wifiPassword ? (
                    <div className="wifi-line mt-1.5">
                      <p className="text-[8px] uppercase tracking-[0.18em] text-gray-500 font-bold">
                        📶 WiFi password
                      </p>
                      <p className="text-[12px] font-black text-gray-800 font-mono break-all leading-tight">
                        {wifiPassword}
                      </p>
                    </div>
                  ) : (
                    <p className="text-[9px] text-gray-400 break-all mt-1">/t/{table.token}</p>
                  )}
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
          </section>
        ))}

        <p className="text-center text-gray-400 text-xs mt-8 print:hidden">
          Print this page, cut out the cards and put one on each table. Codes never change.
        </p>
      </main>

      <style>{`
        .qr-wrap svg { width: 100%; height: 100%; display: block; }

        @media print {
          @page { size: A4 portrait; margin: 8mm; }
          html, body, .print-root { background: #fff !important; }
          body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }

          /* One section per sheet, nine cards each: nothing splits across pages. */
          .print-page { break-after: page; page-break-after: always; margin: 0 !important; }
          .print-page:last-child { break-after: auto; page-break-after: auto; }
          .print-grid {
            display: grid !important;
            grid-template-columns: repeat(3, 1fr) !important;
            gap: 4mm !important;
            margin: 0 !important;
          }
          .table-card {
            height: 88mm;
            margin: 0 !important;
            padding: 4mm !important;
            border: 0.3mm dashed #c4c4c4 !important;
            border-radius: 3mm !important;
            box-shadow: none !important;
            break-inside: avoid;
            page-break-inside: avoid;
            display: flex;
            flex-direction: column;
            align-items: center;
            justify-content: center;
          }
          .table-card .qr-wrap { width: 52mm !important; height: 52mm !important; margin: 3mm auto 0 !important; }
          .table-card .qr-wrap svg { width: 52mm !important; height: 52mm !important; }
          .table-card p { margin-top: 2mm !important; }
          .table-card .wifi-line p:first-child { font-size: 1.9mm !important; }
          .table-card .wifi-line p:last-child { font-size: 4mm !important; margin-top: 0.5mm !important; }
        }
      `}</style>
    </div>
  );
}
