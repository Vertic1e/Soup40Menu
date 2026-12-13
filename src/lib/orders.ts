import { randomBytes } from "node:crypto";
import { and, asc, desc, eq, inArray, isNull, ne, sql } from "drizzle-orm";

import { getDb } from "@/db";
import {
  menuItems as menuItemsTable,
  menuOptions as menuOptionsTable,
  optionRequiredItems as optionRequiredItemsTable,
  orderItems as orderItemsTable,
  orders as ordersTable,
  restaurantTables as tablesTable,
} from "@/db/schema";
import { khrPerUsd, parsePriceToCents } from "@/lib/money";
import { ensureSchemaReady } from "@/lib/schema-ready";

export type OrderStatus = "open" | "served" | "paid" | "cancelled";

export type OrderItemView = {
  id: number;
  menuItemId: number | null;
  name: string;
  unitPriceCents: number;
  quantity: number;
  note: string | null;
  /** the dining option this line was ordered under ("Dine in", "Takeaway"…)*/
  optionName: string | null;
  /** "customer" for QR orders, "staff" for dishes added from the board */
  source: string;
  /** null until the kitchen marks this line served */
  servedAt: string | null;
};

export type OrderView = {
  id: number;
  tableId: number;
  tableNumber: string;
  status: OrderStatus;
  note: string | null;
  totalCents: number;
  exchangeRate: number;
  createdAt: string | null;
  updatedAt: string | null;
  servedAt: string | null;
  paidAt: string | null;
  paidCurrency: string | null;
  paidAmountCents: number | null;
  /** discount taken at charge time, in percent (0 when none) */
  discountPercent: number;
  /** the money that discount took off the bill, in USD cents */
  discountCents: number;
  items: OrderItemView[];
};

export type TableView = { id: number; number: string; token: string; sortOrder: number };

export function makeToken(length = 8): string {
  const alphabet = "abcdefghjkmnpqrstuvwxyz23456789";
  const bytes = randomBytes(length);
  let out = "";
  for (let i = 0; i < length; i += 1) out += alphabet[bytes[i] % alphabet.length];
  return out;
}

/* ------------------------------------------------------------------ tables */

export async function listTables(): Promise<TableView[]> {
  await ensureSchemaReady();
  return getDb()
    .select({
      id: tablesTable.id,
      number: tablesTable.number,
      token: tablesTable.token,
      sortOrder: tablesTable.sortOrder,
    })
    .from(tablesTable)
    .orderBy(asc(tablesTable.sortOrder), asc(tablesTable.id));
}

export async function getTableByToken(token: string): Promise<TableView | null> {
  await ensureSchemaReady();
  const [row] = await getDb()
    .select({
      id: tablesTable.id,
      number: tablesTable.number,
      token: tablesTable.token,
      sortOrder: tablesTable.sortOrder,
    })
    .from(tablesTable)
    .where(eq(tablesTable.token, token))
    .limit(1);
  return row ?? null;
}

/** Creates tables 1…count when the restaurant has none yet. */
export async function ensureTables(count = 10): Promise<number> {
  await ensureSchemaReady();
  const db = getDb();
  const [{ count: existing }] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(tablesTable);
  if (existing > 0) return 0;

  await db.insert(tablesTable).values(
    Array.from({ length: count }, (_, index) => ({
      number: String(index + 1),
      token: makeToken(),
      sortOrder: index,
    })),
  );
  return count;
}

export async function createTable(number: string): Promise<TableView> {
  await ensureSchemaReady();
  const db = getDb();
  const [{ max }] = await db
    .select({ max: sql<number>`coalesce(max(sort_order), -1)` })
    .from(tablesTable);
  const [row] = await db
    .insert(tablesTable)
    .values({ number, token: makeToken(), sortOrder: Number(max) + 1 })
    .returning({
      id: tablesTable.id,
      number: tablesTable.number,
      token: tablesTable.token,
      sortOrder: tablesTable.sortOrder,
    });
  return row;
}

/**
 * Renames a table. The token (and therefore every printed QR code) is kept, so a
 * sheet printed earlier still opens the right table — only the label changes.
 */
export async function updateTableNumber(id: number, number: string): Promise<TableView | null> {
  await ensureSchemaReady();
  const [row] = await getDb()
    .update(tablesTable)
    .set({ number })
    .where(eq(tablesTable.id, id))
    .returning({
      id: tablesTable.id,
      number: tablesTable.number,
      token: tablesTable.token,
      sortOrder: tablesTable.sortOrder,
    });
  return row ?? null;
}

export async function deleteTable(id: number): Promise<void> {
  await ensureSchemaReady();
  await getDb().delete(tablesTable).where(eq(tablesTable.id, id));
}

/* ------------------------------------------------------------------ orders */

async function recomputeTotal(orderId: number): Promise<void> {
  await getDb().execute(sql`
    update orders
       set total_cents = coalesce(
             (select sum(unit_price_cents * quantity)::int from order_items where order_id = ${orderId}), 0),
           updated_at = now()
     where id = ${orderId}
  `);
}

function toIso(value: unknown): string | null {
  if (!value) return null;
  return value instanceof Date ? value.toISOString() : String(value);
}

type OrderRow = {
  id: number;
  tableId: number;
  tableNumber: string;
  status: string;
  note: string | null;
  totalCents: number;
  exchangeRate: number;
  createdAt: Date | string | null;
  updatedAt: Date | string | null;
  servedAt: Date | string | null;
  paidAt: Date | string | null;
  paidCurrency: string | null;
  paidAmountCents: number | null;
  discountPercent: number;
  discountCents: number;
};

async function hydrate(rows: OrderRow[]): Promise<OrderView[]> {
  if (rows.length === 0) return [];
  const items = await getDb()
    .select()
    .from(orderItemsTable)
    .where(inArray(orderItemsTable.orderId, rows.map((row) => row.id)))
    .orderBy(asc(orderItemsTable.id));

  const byOrder = new Map<number, OrderItemView[]>();
  for (const item of items) {
    const list = byOrder.get(item.orderId) ?? [];
    list.push({
      id: item.id,
      menuItemId: item.menuItemId,
      name: item.name,
      unitPriceCents: item.unitPriceCents,
      quantity: item.quantity,
      note: item.note,
      optionName: item.optionName ?? null,
      source: item.source ?? "customer",
      servedAt: toIso(item.servedAt),
    });
    byOrder.set(item.orderId, list);
  }

  return rows.map((row) => ({
    id: row.id,
    tableId: row.tableId,
    tableNumber: row.tableNumber,
    status: row.status as OrderStatus,
    note: row.note,
    totalCents: row.totalCents,
    exchangeRate: row.exchangeRate,
    createdAt: toIso(row.createdAt),
    updatedAt: toIso(row.updatedAt),
    servedAt: toIso(row.servedAt),
    paidAt: toIso(row.paidAt),
    paidCurrency: row.paidCurrency,
    paidAmountCents: row.paidAmountCents,
    discountPercent: row.discountPercent ?? 0,
    discountCents: row.discountCents ?? 0,
    items: byOrder.get(row.id) ?? [],
  }));
}

const orderSelect = {
  id: ordersTable.id,
  tableId: ordersTable.tableId,
  tableNumber: tablesTable.number,
  status: ordersTable.status,
  note: ordersTable.note,
  totalCents: ordersTable.totalCents,
  exchangeRate: ordersTable.exchangeRate,
  createdAt: ordersTable.createdAt,
  updatedAt: ordersTable.updatedAt,
  servedAt: ordersTable.servedAt,
  paidAt: ordersTable.paidAt,
  paidCurrency: ordersTable.paidCurrency,
  paidAmountCents: ordersTable.paidAmountCents,
  discountPercent: ordersTable.discountPercent,
  discountCents: ordersTable.discountCents,
};

export async function listOrders(options: {
  status?: OrderStatus | "active";
  tableId?: number;
  customerToken?: string;
  limit?: number;
} = {}): Promise<OrderView[]> {
  await ensureSchemaReady();
  const conditions = [];
  if (options.status === "active") conditions.push(inArray(ordersTable.status, ["open", "served"]));
  else if (options.status) conditions.push(eq(ordersTable.status, options.status));
  if (options.tableId) conditions.push(eq(ordersTable.tableId, options.tableId));
  if (options.customerToken) conditions.push(eq(ordersTable.customerToken, options.customerToken));

  const rows = await getDb()
    .select(orderSelect)
    .from(ordersTable)
    .innerJoin(tablesTable, eq(tablesTable.id, ordersTable.tableId))
    .where(conditions.length ? and(...conditions) : undefined)
    .orderBy(desc(ordersTable.id))
    .limit(options.limit ?? 200);

  return hydrate(rows);
}

export async function getOrder(id: number): Promise<OrderView | null> {
  await ensureSchemaReady();
  const rows = await getDb()
    .select(orderSelect)
    .from(ordersTable)
    .innerJoin(tablesTable, eq(tablesTable.id, ordersTable.tableId))
    .where(eq(ordersTable.id, id))
    .limit(1);
  const [order] = await hydrate(rows);
  return order ?? null;
}

export type NewOrderItem = {
  menuItemId: number;
  quantity: number;
  note?: string | null;
  /** dining option the guest picked on the scan-in card */
  optionId?: number | null;
};

/**
 * The open ticket ("order ticket") of a table: every order from that table is
 * added to the same bill until staff charge it.
 */
export async function getActiveTicket(tableId: number): Promise<OrderView | null> {
  await ensureSchemaReady();
  const rows = await getDb()
    .select(orderSelect)
    .from(ordersTable)
    .innerJoin(tablesTable, eq(tablesTable.id, ordersTable.tableId))
    .where(and(eq(ordersTable.tableId, tableId), inArray(ordersTable.status, ["open", "served"])))
    .orderBy(desc(ordersTable.id))
    .limit(1);
  const [ticket] = await hydrate(rows);
  return ticket ?? null;
}

/**
 * Adds items to the table's open ticket, opening a new one when the table has
 * none (i.e. after the previous customer paid).
 */
export async function createOrder(input: {
  tableId: number;
  customerToken: string;
  note?: string | null;
  items: NewOrderItem[];
}): Promise<{ order: OrderView; appended: boolean }> {
  await ensureSchemaReady();
  const db = getDb();
  const ids = [...new Set(input.items.map((item) => item.menuItemId))];
  if (ids.length === 0) throw new Error("No items in order");

  const menu = await db
    .select({ id: menuItemsTable.id, name: menuItemsTable.name, price: menuItemsTable.price, available: menuItemsTable.available })
    .from(menuItemsTable)
    .where(inArray(menuItemsTable.id, ids));

  const byId = new Map(menu.map((item) => [item.id, item]));
  const rate = khrPerUsd();

  // The dining option picked on the scan-in card is copied onto each line, so
  // the kitchen and the board can see "Dine in" / "Takeaway" per dish.
  const optionIds = [
    ...new Set(
      input.items
        .map((item) => Number(item.optionId))
        .filter((id) => Number.isInteger(id) && id > 0),
    ),
  ];
  const optionRows = optionIds.length
    ? await db
        .select({ id: menuOptionsTable.id, name: menuOptionsTable.name })
        .from(menuOptionsTable)
        .where(inArray(menuOptionsTable.id, optionIds))
    : [];
  const optionNameById = new Map(optionRows.map((option) => [option.id, option.name]));

  const values = input.items.flatMap((item) => {
    const menuItem = byId.get(item.menuItemId);
    if (!menuItem || !menuItem.available) return [];
    const quantity = Math.max(1, Math.min(99, Math.trunc(item.quantity)));
    const note = (item.note ?? input.note ?? "").trim();
    const optionId = Number(item.optionId);
    const optionName = optionNameById.get(optionId) ?? null;
    return [{
      menuItemId: menuItem.id,
      name: menuItem.name,
      unitPriceCents: parsePriceToCents(menuItem.price, rate),
      quantity,
      note: note ? note.slice(0, 200) : null,
      optionId: optionName ? optionId : null,
      optionName,
    }];
  });

  if (values.length === 0) throw new Error("None of those items are available");

  const active = await getActiveTicket(input.tableId);

  // A dining option can insist on a starter ("Takeaway needs a box", "Dine in
  // starts with a drink"). At least one of those dishes has to be in this order
  // or already on the table's open bill, otherwise the order is refused.
  const requiredOptionIds = [...new Set(values.map((value) => value.optionId).filter((id): id is number => Boolean(id)))];
  if (input.customerToken !== "staff" && requiredOptionIds.length > 0) {
    const required = await db
      .select({ menuItemId: optionRequiredItemsTable.menuItemId })
      .from(optionRequiredItemsTable)
      .where(inArray(optionRequiredItemsTable.optionId, requiredOptionIds));
    if (required.length > 0) {
      const starters = new Set(required.map((row) => row.menuItemId));
      const ordered = values.some((value) => starters.has(value.menuItemId));
      const alreadyOnBill = (active?.items ?? []).some(
        (item) => item.menuItemId !== null && starters.has(item.menuItemId),
      );
      if (!ordered && !alreadyOnBill) {
        throw new Error("Add one of the required starting dishes for this option first");
      }
    }
  }

  const appended = Boolean(active);

  let orderId = active?.id;
  if (!orderId) {
    const [created] = await db
      .insert(ordersTable)
      .values({
        tableId: input.tableId,
        customerToken: input.customerToken,
        note: input.note?.slice(0, 300) ?? null,
        exchangeRate: rate,
        totalCents: 0,
        status: "open",
      })
      .returning({ id: ordersTable.id });
    orderId = created.id;
  } else {
    await db.update(ordersTable).set({ updatedAt: new Date() }).where(eq(ordersTable.id, orderId));
  }

  const source = input.customerToken === "staff" ? "staff" : "customer";
  await db.insert(orderItemsTable).values(values.map((value) => ({ ...value, orderId, source })));
  await recomputeTotal(orderId);
  await syncServedStatus(orderId);

  return { order: (await getOrder(orderId)) as OrderView, appended };
}

/** Staff adding dishes to a table, opening a ticket if the table has none. */
export async function addItemsToTable(
  tableId: number,
  items: NewOrderItem[],
  note?: string | null,
): Promise<{ order: OrderView; appended: boolean }> {
  return createOrder({ tableId, customerToken: "staff", note: note ?? null, items });
}

export async function addOrderItem(
  orderId: number,
  item: { menuItemId: number; quantity: number; note?: string | null },
): Promise<void> {
  await ensureSchemaReady();
  const db = getDb();
  const [menuItem] = await db
    .select({ id: menuItemsTable.id, name: menuItemsTable.name, price: menuItemsTable.price })
    .from(menuItemsTable)
    .where(eq(menuItemsTable.id, item.menuItemId))
    .limit(1);
  if (!menuItem) throw new Error("Menu item not found");

  const rate = khrPerUsd();
  await db.insert(orderItemsTable).values({
    orderId,
    menuItemId: menuItem.id,
    name: menuItem.name,
    unitPriceCents: parsePriceToCents(menuItem.price, rate),
    quantity: Math.max(1, Math.min(99, Math.trunc(item.quantity))),
    note: item.note?.trim() || null,
    source: "staff",
  });
  await recomputeTotal(orderId);
  await syncServedStatus(orderId);
}

export async function updateOrderItem(
  orderId: number,
  itemId: number,
  changes: { quantity?: number; note?: string | null; served?: boolean },
): Promise<void> {
  await ensureSchemaReady();
  const db = getDb();
  const patch: { quantity?: number; note?: string | null; servedAt?: Date | null } = {};
  if (typeof changes.quantity === "number") {
    patch.quantity = Math.max(1, Math.min(99, Math.trunc(changes.quantity)));
  }
  if (changes.note !== undefined) patch.note = changes.note?.trim() || null;
  if (typeof changes.served === "boolean") patch.servedAt = changes.served ? new Date() : null;
  if (Object.keys(patch).length === 0) return;
  await db
    .update(orderItemsTable)
    .set(patch)
    .where(and(eq(orderItemsTable.id, itemId), eq(orderItemsTable.orderId, orderId)));
  await recomputeTotal(orderId);
  await syncServedStatus(orderId);
}

/**
 * The bill's status follows its lines: fully served → "served", anything still
 * pending → back to "open". Paid and cancelled bills are left alone.
 */
async function syncServedStatus(orderId: number): Promise<void> {
  const db = getDb();
  const [counts] = await db
    .select({
      total: sql<number>`count(*)::int`,
      pending: sql<number>`count(*) filter (where ${orderItemsTable.servedAt} is null)::int`,
    })
    .from(orderItemsTable)
    .where(eq(orderItemsTable.orderId, orderId));

  const [order] = await db
    .select({ status: ordersTable.status })
    .from(ordersTable)
    .where(eq(ordersTable.id, orderId))
    .limit(1);
  if (!order || (order.status !== "open" && order.status !== "served")) return;

  const allServed = Number(counts?.total ?? 0) > 0 && Number(counts?.pending ?? 0) === 0;
  if (allServed && order.status !== "served") {
    await db
      .update(ordersTable)
      .set({ status: "served", servedAt: new Date(), updatedAt: new Date() })
      .where(eq(ordersTable.id, orderId));
  } else if (!allServed && order.status === "served") {
    await db
      .update(ordersTable)
      .set({ status: "open", servedAt: null, updatedAt: new Date() })
      .where(eq(ordersTable.id, orderId));
  }
}

export async function removeOrderItem(orderId: number, itemId: number): Promise<void> {
  await ensureSchemaReady();
  await getDb()
    .delete(orderItemsTable)
    .where(and(eq(orderItemsTable.id, itemId), eq(orderItemsTable.orderId, orderId)));
  await recomputeTotal(orderId);
}

export async function countOrderItems(orderId: number): Promise<number> {
  await ensureSchemaReady();
  const [row] = await getDb()
    .select({ count: sql<number>`coalesce(sum(quantity), 0)::int` })
    .from(orderItemsTable)
    .where(eq(orderItemsTable.orderId, orderId));
  return Number(row?.count ?? 0);
}

export async function setOrderStatus(
  id: number,
  status: OrderStatus,
  payment?: { currency: "USD" | "KHR"; amountCents: number },
): Promise<OrderView | null> {
  await ensureSchemaReady();
  const db = getDb();
  const patch: Partial<typeof ordersTable.$inferInsert> = { status, updatedAt: new Date() };

  if (status === "served") patch.servedAt = new Date();
  if (status === "paid") {
    patch.paidAt = new Date();
    patch.paidCurrency = payment?.currency ?? "USD";
    patch.paidAmountCents = payment?.amountCents ?? null;
  }
  if (status === "open") {
    patch.servedAt = null;
    patch.paidAt = null;
    patch.paidCurrency = null;
    patch.paidAmountCents = null;
    // a reopened bill is back to menu prices; the discount is chosen again at
    // the next charge rather than silently sticking to the order
    patch.discountPercent = 0;
    patch.discountCents = 0;
  }

  if (status === "served") {
    await db
      .update(orderItemsTable)
      .set({ servedAt: new Date() })
      .where(and(eq(orderItemsTable.orderId, id), isNull(orderItemsTable.servedAt)));
  }
  if (status === "open") {
    await db.update(orderItemsTable).set({ servedAt: null }).where(eq(orderItemsTable.orderId, id));
  }

  await db.update(ordersTable).set(patch).where(eq(ordersTable.id, id));
  if (status === "open") await recomputeTotal(id);
  return getOrder(id);
}

/**
 * Charge a bill, optionally with a discount.
 *
 * The discount is a percentage of the bill, decided on the charge screen
 * (pre-filled with the restaurant's default). `total_cents` becomes what the
 * guest actually pays, so sales reports, the paid list and the receipt all use
 * the discounted amount without further maths.
 */
export async function chargeOrder(
  id: number,
  payment: { currency: "USD" | "KHR"; discountPercent?: number },
): Promise<OrderView | null> {
  await ensureSchemaReady();
  const db = getDb();
  const [current] = await db
    .select({ status: ordersTable.status, subtotal: ordersTable.totalCents })
    .from(ordersTable)
    .where(eq(ordersTable.id, id))
    .limit(1);
  if (!current) return null;
  if (current.status === "paid" || current.status === "cancelled") return getOrder(id);

  const percent = Math.max(0, Math.min(100, Math.round(Number(payment.discountPercent) || 0)));
  const subtotal = Number(current.subtotal ?? 0);
  const discountCents = Math.round((subtotal * percent) / 100);
  const total = Math.max(0, subtotal - discountCents);

  await db
    .update(ordersTable)
    .set({
      status: "paid",
      totalCents: total,
      discountPercent: percent,
      discountCents,
      paidAt: new Date(),
      paidCurrency: payment.currency,
      paidAmountCents: total,
      updatedAt: new Date(),
    })
    .where(eq(ordersTable.id, id));
  return getOrder(id);
}

/** Today's takings, for the admin dashboard header. */
export async function salesSummary(): Promise<{ paidToday: number; open: number; activeTables: number }> {
  await ensureSchemaReady();
  const db = getDb();
  const [paid] = await db
    .select({
      total: sql<number>`coalesce(sum(total_cents), 0)::int`,
      count: sql<number>`count(*)::int`,
    })
    .from(ordersTable)
    .where(and(eq(ordersTable.status, "paid"), sql`paid_at >= current_date`));

  const [open] = await db
    .select({
      count: sql<number>`count(*)::int`,
      tables: sql<number>`count(distinct table_id)::int`,
    })
    .from(ordersTable)
    .where(inArray(ordersTable.status, ["open", "served"]));

  return {
    paidToday: Number(paid?.total ?? 0),
    open: Number(open?.count ?? 0),
    activeTables: Number(open?.tables ?? 0),
  };
}

/** Orders still open on a table (used to warn before clearing a table). */
export async function tableHasOpenOrders(tableId: number): Promise<boolean> {
  await ensureSchemaReady();
  const [row] = await getDb()
    .select({ count: sql<number>`count(*)::int` })
    .from(ordersTable)
    .where(and(eq(ordersTable.tableId, tableId), ne(ordersTable.status, "paid"), ne(ordersTable.status, "cancelled")))
    .limit(1);
  return Number(row?.count ?? 0) > 0;
}
