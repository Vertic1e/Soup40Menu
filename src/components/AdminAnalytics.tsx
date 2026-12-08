"use client";

import { useCallback, useEffect, useState } from "react";
import { formatKhr, formatUsd } from "@/lib/money";
import LogoutButton from "@/components/LogoutButton";

type DayRow = { date: string; revenueCents: number; bills: number };
type MonthRow = { month: string; revenueCents: number; bills: number };
type TopItem = { name: string; quantity: number; revenueCents: number };
type Data = {
  days: DayRow[];
  months: MonthRow[];
  today: { revenueCents: number; bills: number };
  thisMonth: { revenueCents: number; bills: number };
  allTime: { revenueCents: number; bills: number };
  openBills: number;
  topItems: TopItem[];
};

const RANGES = [7, 14, 30] as const;

function dayLabel(iso: string): string {
  const date = new Date(`${iso}T00:00:00`);
  return date.toLocaleDateString("en-GB", { day: "2-digit", month: "short" });
}

function monthLabel(month: string): string {
  const date = new Date(`${month}-01T00:00:00`);
  return date.toLocaleDateString("en-GB", { month: "short", year: "2-digit" });
}

export default function AdminAnalytics({ rate }: { rate: number }) {
  const [days, setDays] = useState<(typeof RANGES)[number]>(14);
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/analytics?days=${days}`, { cache: "no-store" });
      if (res.status === 401 || res.status === 403) {
        window.location.reload();
        return;
      }
      const json = await res.json();
      if (!res.ok) {
        setError(json.error ?? "Could not load sales");
        return;
      }
      setData(json);
      setError(null);
    } catch {
      setError("Network error — pull to refresh");
    }
  }, [days]);

  useEffect(() => {
    load();
  }, [load]);

  const dailyMax = Math.max(1, ...(data?.days ?? []).map((row) => row.revenueCents));
  const monthlyMax = Math.max(1, ...(data?.months ?? []).map((row) => row.revenueCents));
  const avgBill =
    data && data.allTime.bills > 0 ? Math.round(data.allTime.revenueCents / data.allTime.bills) : 0;

  return (
    <div className="min-h-screen pb-16" style={{ background: "#f5f0eb" }}>
      <header className="sticky top-0 z-20 backdrop-blur bg-[#f5f0eb]/90 border-b border-black/5">
        <div className="max-w-3xl mx-auto px-4 pt-4 pb-3">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-xl font-black text-gray-900">Sales</h1>
              <p className="text-[11px] text-gray-500">
                Paid bills only · 1 USD = {rate.toLocaleString("en-US")} ៛
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <a href="/admin" className="px-3 py-2 rounded-xl bg-white text-xs font-semibold text-gray-700 shadow-sm">
                Bills
              </a>
              <LogoutButton />
            </div>
          </div>

          <div className="flex gap-1 mt-3">
            {RANGES.map((option) => (
              <button
                key={option}
                onClick={() => setDays(option)}
                className={`flex-1 py-2 rounded-xl text-xs font-bold transition ${
                  days === option ? "bg-gray-900 text-white" : "bg-white text-gray-500"
                }`}
              >
                {option} days
              </button>
            ))}
          </div>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-4 pt-4 space-y-5">
        {error && <p className="text-xs text-red-600 bg-red-50 border border-red-100 rounded-xl px-3 py-2">{error}</p>}
        {!data && !error && <p className="text-center text-gray-400 text-sm py-10">Loading sales…</p>}

        {data && (
          <>
            <section className="grid grid-cols-2 gap-3">
              <div className="bg-white rounded-2xl p-4 shadow-sm">
                <p className="text-[10px] uppercase tracking-wide text-gray-400 font-bold">Today</p>
                <p className="text-2xl font-black text-gray-900 leading-tight">{formatUsd(data.today.revenueCents)}</p>
                <p className="text-[11px] text-gray-400">
                  {formatKhr(data.today.revenueCents, rate)} · {data.today.bills} bills
                </p>
              </div>
              <div className="bg-white rounded-2xl p-4 shadow-sm">
                <p className="text-[10px] uppercase tracking-wide text-gray-400 font-bold">This month</p>
                <p className="text-2xl font-black text-gray-900 leading-tight">{formatUsd(data.thisMonth.revenueCents)}</p>
                <p className="text-[11px] text-gray-400">
                  {formatKhr(data.thisMonth.revenueCents, rate)} · {data.thisMonth.bills} bills
                </p>
              </div>
              <div className="bg-white rounded-2xl p-4 shadow-sm">
                <p className="text-[10px] uppercase tracking-wide text-gray-400 font-bold">All time</p>
                <p className="text-2xl font-black text-emerald-700 leading-tight">{formatUsd(data.allTime.revenueCents)}</p>
                <p className="text-[11px] text-gray-400">{data.allTime.bills} bills · avg {formatUsd(avgBill)}</p>
              </div>
              <div className="bg-white rounded-2xl p-4 shadow-sm">
                <p className="text-[10px] uppercase tracking-wide text-gray-400 font-bold">Open bills now</p>
                <p className="text-2xl font-black text-amber-700 leading-tight">{data.openBills}</p>
                <p className="text-[11px] text-gray-400">not charged yet</p>
              </div>
            </section>

            <section className="bg-white rounded-2xl p-4 shadow-sm">
              <h2 className="text-xs font-black uppercase tracking-wider text-gray-500 mb-3">Day by day</h2>
              <div className="flex items-end gap-1.5 h-36">
                {data.days.map((row) => {
                  const height = Math.max(2, Math.round((row.revenueCents / dailyMax) * 100));
                  return (
                    <div key={row.date} className="flex-1 flex flex-col items-center justify-end h-full group relative">
                      <div
                        className={`w-full rounded-t-md ${row.revenueCents > 0 ? "bg-amber-400" : "bg-gray-100"}`}
                        style={{ height: `${row.revenueCents > 0 ? height : 4}%` }}
                      />
                      <span className="absolute -top-6 hidden group-hover:block bg-gray-900 text-white text-[10px] px-1.5 py-0.5 rounded whitespace-nowrap z-10">
                        {formatUsd(row.revenueCents)}
                      </span>
                    </div>
                  );
                })}
              </div>
              <div className="flex justify-between mt-2">
                <span className="text-[10px] text-gray-400">{data.days[0] ? dayLabel(data.days[0].date) : ""}</span>
                <span className="text-[10px] text-gray-400">today</span>
              </div>
              <div className="mt-3 border-t border-gray-100 pt-3 space-y-1 max-h-52 overflow-y-auto">
                {[...data.days].reverse().map((row) => (
                  <div key={row.date} className="flex justify-between text-xs">
                    <span className="text-gray-500">{dayLabel(row.date)}</span>
                    <span className="text-gray-800 font-semibold">
                      {formatUsd(row.revenueCents)}
                      <span className="text-gray-400 font-normal"> · {row.bills} bills</span>
                    </span>
                  </div>
                ))}
              </div>
            </section>

            <section className="bg-white rounded-2xl p-4 shadow-sm">
              <h2 className="text-xs font-black uppercase tracking-wider text-gray-500 mb-3">Month by month</h2>
              <div className="flex items-end gap-3 h-32">
                {data.months.map((row) => {
                  const height = Math.max(2, Math.round((row.revenueCents / monthlyMax) * 100));
                  return (
                    <div key={row.month} className="flex-1 flex flex-col items-center justify-end h-full group relative">
                      <div
                        className={`w-full rounded-t-lg ${row.revenueCents > 0 ? "bg-emerald-500" : "bg-gray-100"}`}
                        style={{ height: `${row.revenueCents > 0 ? height : 4}%` }}
                      />
                      <span className="absolute -top-6 hidden group-hover:block bg-gray-900 text-white text-[10px] px-1.5 py-0.5 rounded whitespace-nowrap z-10">
                        {formatUsd(row.revenueCents)}
                      </span>
                    </div>
                  );
                })}
              </div>
              <div className="flex gap-3 mt-2">
                {data.months.map((row) => (
                  <span key={row.month} className="flex-1 text-center text-[10px] text-gray-400">
                    {monthLabel(row.month)}
                  </span>
                ))}
              </div>
              <div className="mt-3 border-t border-gray-100 pt-3 space-y-1">
                {[...data.months].reverse().map((row) => (
                  <div key={row.month} className="flex justify-between text-xs">
                    <span className="text-gray-500">{monthLabel(row.month)}</span>
                    <span className="text-gray-800 font-semibold">
                      {formatUsd(row.revenueCents)}
                      <span className="text-gray-400 font-normal"> · {row.bills} bills</span>
                    </span>
                  </div>
                ))}
              </div>
            </section>

            {data.topItems.length > 0 && (
              <section className="bg-white rounded-2xl p-4 shadow-sm">
                <h2 className="text-xs font-black uppercase tracking-wider text-gray-500 mb-3">Top dishes · 30 days</h2>
                <div className="space-y-2">
                  {data.topItems.map((item, index) => (
                    <div key={item.name} className="flex items-center gap-3">
                      <span className="w-5 text-[11px] font-black text-gray-300">{index + 1}</span>
                      <span className="flex-1 text-sm text-gray-800">{item.name}</span>
                      <span className="text-[11px] text-gray-400">{item.quantity}×</span>
                      <span className="text-sm font-bold text-gray-900">{formatUsd(item.revenueCents)}</span>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </>
        )}
      </main>
    </div>
  );
}
