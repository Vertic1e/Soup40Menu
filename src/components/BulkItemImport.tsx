"use client";

import { useMemo, useState } from "react";
import type { Category } from "@/types/menu";
import { POS_ITEMS_TEXT } from "@/data/pos-import";

interface Props {
  categories: Category[];
  onDone: () => Promise<void>;
}

type Parsed = { name: string; price: string };

/** Accepts "Name = 8000", "Name\t8000", "Name | 8000" and "Name  8000". */
function parseLine(line: string): Parsed | null {
  const text = line.trim();
  if (!text || text.startsWith("#")) return null;

  const split = text.match(/^(.*?)\s*(?:\t|=+|\|+)\s*(.*)$/);
  if (split && split[1].trim()) {
    return { name: split[1].trim(), price: split[2].trim() };
  }

  const tail = text.match(/^(.*\S)\s+((?:KHR|USD|\$)?\s?[\d][\d,.]*\s*(?:khr|៛|riel)?)$/i);
  if (tail && /\d/.test(tail[2])) {
    return { name: tail[1].trim(), price: tail[2].trim() };
  }

  return { name: text, price: "" };
}

/** "KHR 8,000.00" → "8,000" so the price box stays readable. */
function cleanPrice(price: string): string {
  const stripped = price.replace(/khr|៛|riel|usd/gi, "").trim().replace(/\.00$/, "").trim();
  return stripped;
}

export default function BulkItemImport({ categories, onDone }: Props) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [categoryId, setCategoryId] = useState(categories[0]?.id ?? 0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ created: number; skipped: string[] } | null>(null);

  const parsed = useMemo(
    () => text.split("\n").map(parseLine).filter((row): row is Parsed => row !== null),
    [text],
  );

  const inputClass =
    "w-full border border-gray-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-amber-300 bg-white";

  async function submit() {
    if (parsed.length === 0) return;
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      const res = await fetch("/api/menu-items/bulk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          categoryId,
          items: parsed.map((row) => ({ name: row.name, price: cleanPrice(row.price) })),
        }),
      });
      const data = (await res.json()) as {
        created?: number;
        skipped?: { name: string; reason: string }[];
        error?: string;
      };
      if (!res.ok) {
        setError(data.error ?? "Failed to add items");
        return;
      }
      const skipped = (data.skipped ?? [])
        .filter((row) => row.reason === "duplicate")
        .map((row) => row.name);
      setResult({ created: data.created ?? 0, skipped });
      setText("");
      await onDone();
    } catch {
      setError("Network error — try again");
    } finally {
      setBusy(false);
    }
  }

  if (!open) {
    return (
      <button
        onClick={() => setOpen(true)}
        className="w-full flex items-center justify-center gap-2 border border-dashed border-amber-300 bg-amber-50/50 hover:bg-amber-50 text-amber-800 rounded-2xl px-4 py-3 text-sm font-semibold transition-all"
      >
        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
        </svg>
        Add a whole list at once
      </button>
    );
  }

  return (
    <div className="bg-white border border-amber-200 rounded-2xl p-4 space-y-3">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-gray-700">Add a whole list</h3>
          <p className="text-xs text-gray-500 mt-0.5">
            One item per line: <span className="font-mono">name = price</span>. Duplicates are
            skipped, so it is safe to run twice.
          </p>
        </div>
        <button
          onClick={() => {
            setOpen(false);
            setError(null);
          }}
          className="w-8 h-8 rounded-full bg-gray-100 hover:bg-gray-200 flex items-center justify-center flex-shrink-0"
          aria-label="Close"
        >
          <svg className="w-4 h-4 text-gray-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
      </div>

      <div>
        <label className="block text-xs font-semibold text-gray-500 mb-1">Add into category</label>
        <select
          className={inputClass}
          value={categoryId}
          onChange={(e) => setCategoryId(Number(e.target.value))}
        >
          {categories.map((cat) => (
            <option key={cat.id} value={cat.id}>
              {cat.icon} {cat.name}
            </option>
          ))}
        </select>
      </div>

      <div className="flex items-center gap-2 flex-wrap">
        <button
          onClick={() => {
            setText(POS_ITEMS_TEXT);
            setResult(null);
            setError(null);
          }}
          className="px-3 py-2 rounded-xl border border-gray-200 text-gray-600 hover:bg-gray-50 text-xs font-semibold"
        >
          Load my POS list
        </button>
        <button
          onClick={() => setText("")}
          disabled={!text}
          className="px-3 py-2 rounded-xl border border-gray-200 text-gray-600 hover:bg-gray-50 text-xs font-semibold disabled:opacity-40"
        >
          Clear
        </button>
        <span className="text-xs text-gray-500 ml-auto">
          {parsed.length} item{parsed.length === 1 ? "" : "s"}
        </span>
      </div>

      <textarea
        className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-amber-300 bg-white"
        rows={9}
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={"Tiger = 5000\nឈុតសាច់អាំង = 40000\nបាយស(ធំ) = 4000"}
        style={{ fontFamily: "'Noto Sans Khmer', ui-monospace, monospace" }}
      />

      {error && <p className="text-xs text-red-600 font-semibold">{error}</p>}

      {result && (
        <div className="text-xs rounded-xl bg-green-50 text-green-800 px-3 py-2 space-y-1">
          <p className="font-semibold">
            Added {result.created} item{result.created === 1 ? "" : "s"}.
          </p>
          {result.skipped.length > 0 && (
            <p className="text-green-700">
              Skipped {result.skipped.length} already on the menu: {result.skipped.join(", ")}
            </p>
          )}
        </div>
      )}

      <div className="flex items-center gap-2">
        <button
          onClick={submit}
          disabled={busy || parsed.length === 0 || categoryId <= 0}
          className="px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-semibold text-sm transition-all disabled:opacity-50"
        >
          {busy ? "Adding…" : `Add ${parsed.length} item${parsed.length === 1 ? "" : "s"}`}
        </button>
        <span className="text-xs text-gray-400">Prices can be riel (6500) or dollars ($1.63).</span>
      </div>
    </div>
  );
}
