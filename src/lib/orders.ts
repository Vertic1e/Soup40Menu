import { randomBytes } from "node:crypto";
import { and, asc, desc, eq, inArray, ne, sql } from "drizzle-orm";

import { getDb } from "@/db";
import {
  menuItems as menuItemsTable,
  orderItems as orderItemsTable,
  orders as ordersTable,
  restaurantTables as tablesTable,
} from "@/db/schema";
import { khrPerUsd, parsePriceToCents } from "@/lib/money";
import { ORDER_SCHEMA_SQL } from "@/lib/schema-sql";

export type OrderStatus = "open" | "served" | "paid" | "cancelled";

export type OrderItemView = {
  id: number;
  menuItemId: number | null;
  name: string;
  unitPriceCents: number;
  quantity: number;
  note: string | null;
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
  items: OrderItemView[];
};

export type TableView = { id: number; number: string; token: string; sortOrder: number };

/**
 * Creates any missing tables once per server process. Deployments that were set
 * up before ordering existed pick up the new tables automatically — nobody has
 * to remember a migration.
 */
let schemaReady: Promise<void> | null = null;

async function ready(): Promise<void> {
  if (!schemaReady) {
    schemaReady = getDb()
      .execute(sql.raw(ORDER_SCHEMA_SQL))
      .then(() => undefined)
      .catch((error) => {
        schemaReady = null;
        throw error;
      });
  }
  return schemaReady;
}

export function makeToken(length = 8): string {
  const alphabet = "abcdefghjkmnpqrstuvwxyz23456789";
  const bytes = randomBytes(length);
  let out = "";
  for (let i = 0; i < length; i += 1) out += alphabet[bytes[i] % alphabet.length];
  return out;
}

/* ------------------------------------------------------------------ tables */

export async function listTables(): Promise<TableView[]> {
  await ready();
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
  await ready();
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
  await ready();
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
  await ready();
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

export async function deleteTable(id: number): Promise<void> {
  await ready();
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
};

export async function listOrders(options: {
  status?: OrderStatus | "active";
  tableId?: number;
  customerToken?: string;
  limit?: number;
} = {}): Promise<OrderView[]> {
  await ready();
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
  await ready();
  const rows = await getDb()
    .select(orderSelect)
    .from(ordersTable)
    .innerJoin(tablesTable, eq(tablesTable.id, ordersTable.tableId))
    .where(eq(ordersTable.id, id))
    .limit(1);
  const [order] = await hydrate(rows);
  return order ?? null;
}

export type NewOrderItem = { menuItemId: number; quantity: number; note?: string | null };

export async function createOrder(input: {
  tableId: number;
  customerToken: string;
  note?: string | null;
  items: NewOrderItem[];
}): Promise<OrderView> {
  await ready();
  const db = getDb();
  const ids = [...new Set(input.items.map((item) => item.menuItemId))];
  if (ids.length === 0) throw new Error("No items in order");

  const menu = await db
    .select({ id: menuItemsTable.id, name: menuItemsTable.name, price: menuItemsTable.price, available: menuItemsTable.available })
    .from(menuItemsTable)
    .where(inArray(menuItemsTable.id, ids));

  const byId = new Map(menu.map((item) => [item.id, item]));
  const rate = khrPerUsd();

  const [order] = await db
    .insert(ordersTable)
    .values({
      tableId: input.tableId,
      customerToken: input.customerToken,
      note: input.note ?? null,
      exchangeRate: rate,
      totalCents: 0,
      status: "open",
    })
    .returning({ id: ordersTable.id });

  const values = input.items.flatMap((item) => {
    const menuItem = byId.get(item.menuItemId);
    if (!menuItem || !menuItem.available) return [];
    const quantity = Math.max(1, Math.min(99, Math.trunc(item.quantity)));
    return [{
      orderId: order.id,
      menuItemId: menuItem.id,
      name: menuItem.name,
      unitPriceCents: parsePriceToCents(menuItem.price, rate),
      quantity,
      note: item.note?.trim() ? item.note.trim() : null,
    }];
  });

  if (values.length === 0) {
    await db.delete(ordersTable).where(eq(ordersTable.id, order.id));
    throw new Error("None of those items are available");
  }

  await db.insert(orderItemsTable).values(values);
  await recomputeTotal(order.id);

  const created = await getOrder(order.id);
  return created as OrderView;
}

export async function addOrderItem(
  orderId: number,
  item: { menuItemId: number; quantity: number; note?: string | null },
): Promise<void> {
  await ready();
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
  });
  await recomputeTotal(orderId);
}

export async function updateOrderItem(
  orderId: number,
  itemId: number,
  changes: { quantity?: number; note?: string | null },
): Promise<void> {
  await ready();
  const db = getDb();
  const patch: { quantity?: number; note?: string | null } = {};
  if (typeof changes.quantity === "number") {
    patch.quantity = Math.max(1, Math.min(99, Math.trunc(changes.quantity)));
  }
  if (changes.note !== undefined) patch.note = changes.note?.trim() || null;
  if (Object.keys(patch).length === 0) return;
  await db
    .update(orderItemsTable)
    .set(patch)
    .where(and(eq(orderItemsTable.id, itemId), eq(orderItemsTable.orderId, orderId)));
  await recomputeTotal(orderId);
}

export async function removeOrderItem(orderId: number, itemId: number): Promise<void> {
  await ready();
  await getDb()
    .delete(orderItemsTable)
    .where(and(eq(orderItemsTable.id, itemId), eq(orderItemsTable.orderId, orderId)));
  await recomputeTotal(orderId);
}

export async function countOrderItems(orderId: number): Promise<number> {
  await ready();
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
  await ready();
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
  }

  await db.update(ordersTable).set(patch).where(eq(ordersTable.id, id));
  return getOrder(id);
}

/** Today's takings, for the admin dashboard header. */
export async function salesSummary(): Promise<{ paidToday: number; open: number; activeTables: number }> {
  await ready();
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
  await ready();
  const [row] = await getDb()
    .select({ count: sql<number>`count(*)::int` })
    .from(ordersTable)
    .where(and(eq(ordersTable.tableId, tableId), ne(ordersTable.status, "paid"), ne(ordersTable.status, "cancelled")))
    .limit(1);
  return Number(row?.count ?? 0) > 0;
}
