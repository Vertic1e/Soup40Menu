/**
 * Money helpers. Every amount is stored as an integer number of USD cents;
 * riel is derived with a configurable rate (default 4000 KHR = 1 USD).
 */

export const DEFAULT_KHR_PER_USD = 4000;

export function khrPerUsd(): number {
  const raw = Number(process.env.KHR_PER_USD);
  return Number.isFinite(raw) && raw > 100 ? Math.round(raw) : DEFAULT_KHR_PER_USD;
}

/**
 * Turns a menu price string ("$3.50", "3.50", "15,000៛", "4000") into USD cents.
 * Values without a dollar sign that are 1000+ are treated as riel, which is how
 * most Cambodian menus are printed.
 */
export function parsePriceToCents(price: string | null | undefined, rate = khrPerUsd()): number {
  if (!price) return 0;
  const text = String(price).trim();
  if (!text) return 0;

  const looksRiel = /៛|khr|riel|riels/i.test(text);
  const cleaned = text.replace(/[^0-9.]/g, "");
  if (!cleaned) return 0;

  const value = Number.parseFloat(cleaned);
  if (!Number.isFinite(value) || value <= 0) return 0;

  const asRiel = looksRiel || (!text.includes("$") && value >= 1000);
  const usd = asRiel ? value / rate : value;
  return Math.round(usd * 100);
}

export function formatUsd(cents: number): string {
  const sign = cents < 0 ? "-" : "";
  const abs = Math.abs(cents);
  return `${sign}$${Math.floor(abs / 100).toLocaleString("en-US")}.${String(abs % 100).padStart(2, "0")}`;
}

export function usdCentsToKhr(cents: number, rate = khrPerUsd()): number {
  return Math.round((cents / 100) * rate);
}

/** Riel are usually rounded to the nearest 100 for cash. */
export function formatKhr(cents: number, rate = khrPerUsd()): string {
  const sign = cents < 0 ? "-" : "";
  const riel = Math.round(Math.abs(usdCentsToKhr(cents, rate)) / 100) * 100;
  return `${sign}${riel.toLocaleString("en-US")}៛`;
}

export function khrToUsdCents(riel: number, rate = khrPerUsd()): number {
  return Math.round((riel / rate) * 100);
}

export type Payment = {
  currency: "USD" | "KHR";
  /** cash handed over, in the chosen currency's unit (dollars or riel) */
  tendered: number;
};

/** Change owed, in USD cents, from a cash tender. */
export function changeCents(totalCents: number, payment: Payment, rate = khrPerUsd()): number {
  const tenderedCents =
    payment.currency === "USD" ? Math.round(payment.tendered * 100) : khrToUsdCents(payment.tendered, rate);
  return tenderedCents - totalCents;
}
