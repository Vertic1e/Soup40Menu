import { NextResponse } from "next/server";
import { sql } from "drizzle-orm";

import { adminDenied } from "@/lib/admin";
import { getDb } from "@/db";

export const dynamic = "force-dynamic";

type Row = { bucket: string; revenue: number; bills: number };

/** Local calendar day/month in Cambodia, regardless of server timezone. */
const LOCAL = sql`(paid_at at time zone 'UTC' at time zone 'Asia/Phnom_Penh')`;
const TODAY = sql`(now() at time zone 'UTC' at time zone 'Asia/Phnom_Penh')::date`;

function fillDays(rows: Row[], count: number) {
  const byDate = new Map(rows.map((row) => [row.bucket, row]));
  const out: { date: string; revenueCents: number; bills: number }[] = [];
  const today = new Date();
  for (let offset = count - 1; offset >= 0; offset -= 1) {
    const day = new Date(today.getTime() - offset * 86_400_000);
    // Anchor on the Phnom Penh date string to match the SQL buckets.
    const iso = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Phnom_Penh" }).format(day);
    const row = byDate.get(iso);
    out.push({ date: iso, revenueCents: Number(row?.revenue ?? 0), bills: Number(row?.bills ?? 0) });
  }
  return out;
}

function fillMonths(rows: Row[], count: number) {
  const byMonth = new Map(rows.map((row) => [row.bucket, row]));
  const out: { month: string; revenueCents: number; bills: number }[] = [];
  const now = new Date();
  for (let offset = count - 1; offset >= 0; offset -= 1) {
    const date = new Date(now.getFullYear(), now.getMonth() - offset, 1);
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
    const row = byMonth.get(key);
    out.push({ month: key, revenueCents: Number(row?.revenue ?? 0), bills: Number(row?.bills ?? 0) });
  }
  return out;
}

/** Admin: day-by-day and month-by-month sales. */
export async function GET(req: Request) {
  const denied = adminDenied(req);
  if (denied) return denied;

  const url = new URL(req.url);
  const days = Math.min(90, Math.max(7, Number(url.searchParams.get("days")) || 14));
  const months = Math.min(24, Math.max(3, Number(url.searchParams.get("months")) || 6));

  try {
    const db = getDb();

    const daily = await db.execute<Row>(sql`
      select to_char(${LOCAL}, 'YYYY-MM-DD') as bucket,
             coalesce(sum(total_cents), 0)::int as revenue,
             count(*)::int as bills
        from orders
       where status = 'paid' and paid_at is not null
         and ${LOCAL}::date > ${TODAY} - ${days}::int
       group by 1
       order by 1
    `);

    const monthly = await db.execute<Row>(sql`
      select to_char(date_trunc('month', ${LOCAL}), 'YYYY-MM') as bucket,
             coalesce(sum(total_cents), 0)::int as revenue,
             count(*)::int as bills
        from orders
       where status = 'paid' and paid_at is not null
         and date_trunc('month', ${LOCAL}) >= date_trunc('month', ${TODAY}) - make_interval(months => ${months - 1}::int)
       group by 1
       order by 1
    `);

    const top = await db.execute<{ name: string; quantity: number; revenue: number }>(sql`
      select oi.name,
             sum(oi.quantity)::int as quantity,
             sum(oi.quantity * oi.unit_price_cents)::int as revenue
        from order_items oi
        join orders o on o.id = oi.order_id
       where o.status = 'paid' and o.paid_at is not null
         and ${sql`(o.paid_at at time zone 'UTC' at time zone 'Asia/Phnom_Penh')`}::date > ${TODAY} - 30
       group by 1
       order by revenue desc
       limit 8
    `);

    const allTime = await db.execute<{ revenue: number; bills: number }>(sql`
      select coalesce(sum(total_cents), 0)::int as revenue, count(*)::int as bills
        from orders
       where status = 'paid'
    `);

    const openNow = await db.execute<{ bills: number }>(sql`
      select count(*)::int as bills from orders where status in ('open', 'served')
    `);

    const daysFilled = fillDays(daily.rows as Row[], days);
    const monthsFilled = fillMonths(monthly.rows as Row[], months);
    const todayKey = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Phnom_Penh" }).format(new Date());
    const monthKey = todayKey.slice(0, 7);

    const today = daysFilled.find((row) => row.date === todayKey) ?? { revenueCents: 0, bills: 0 };
    const thisMonth = monthsFilled.find((row) => row.month === monthKey) ?? { revenueCents: 0, bills: 0 };

    return NextResponse.json({
      days: daysFilled,
      months: monthsFilled,
      today,
      thisMonth,
      allTime: { revenueCents: Number(allTime.rows[0]?.revenue ?? 0), bills: Number(allTime.rows[0]?.bills ?? 0) },
      openBills: Number(openNow.rows[0]?.bills ?? 0),
      topItems: (top.rows as { name: string; quantity: number; revenue: number }[]).map((row) => ({
        name: row.name,
        quantity: Number(row.quantity),
        revenueCents: Number(row.revenue),
      })),
    });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "Could not load sales" }, { status: 500 });
  }
}
