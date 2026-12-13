import {
  pgTable,
  primaryKey,
  serial,
  text,
  integer,
  timestamp,
  boolean,
} from "drizzle-orm/pg-core";

export const restaurantInfo = pgTable("restaurant_info", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  subtitle: text("subtitle"),
  phone: text("phone"),
  telegramUrl: text("telegram_url"),
  locationUrl: text("location_url"),
  wifiPassword: text("wifi_password"),
  /** logo shown at the top of the customer view (URL or base64 data URL) */
  logoUrl: text("logo_url"),
  /** free text at the bottom of the customer view: hours, address, thanks… */
  footerNote: text("footer_note"),
  /** pre-filled discount offered on the charge screen, in percent (0–100) */
  discountPercent: integer("discount_percent").notNull().default(7),
  /** receipt paper width in millimetres: 58 (small roll) or 80 (standard) */
  receiptWidth: integer("receipt_width").notNull().default(80),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const menuOptions = pgTable("menu_options", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  icon: text("icon").notNull().default("🍽️"),
  imageUrl: text("image_url"),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: timestamp("created_at").defaultNow(),
});

export const categories = pgTable("categories", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  icon: text("icon").notNull().default("🍽️"),
  /** staff-only section: hidden from customers, shown in the admin panel */
  hidden: boolean("hidden").notNull().default(false),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: timestamp("created_at").defaultNow(),
});

/**
 * Dishes a guest must add before the menu opens for that option: "Takeaway
 * needs a box", "Dine in starts with a drink". Any one of them is enough.
 */
export const optionRequiredItems = pgTable(
  "option_required_items",
  {
    optionId: integer("option_id")
      .notNull()
      .references(() => menuOptions.id, { onDelete: "cascade" }),
    menuItemId: integer("menu_item_id")
      .notNull()
      .references(() => menuItems.id, { onDelete: "cascade" }),
  },
  (table) => [primaryKey({ columns: [table.optionId, table.menuItemId] })],
);

/** A section can sit under several options; no rows = shown under all of them. */
export const categoryOptions = pgTable(
  "category_options",
  {
    categoryId: integer("category_id")
      .notNull()
      .references(() => categories.id, { onDelete: "cascade" }),
    optionId: integer("option_id")
      .notNull()
      .references(() => menuOptions.id, { onDelete: "cascade" }),
  },
  (table) => [
    primaryKey({ columns: [table.categoryId, table.optionId] }),
  ],
);

export const menuItems = pgTable("menu_items", {
  id: serial("id").primaryKey(),
  categoryId: integer("category_id")
    .notNull()
    .references(() => categories.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  description: text("description"),
  price: text("price"),
  imageUrl: text("image_url"),
  available: boolean("available").notNull().default(true),
  /** staff-only dish: never shown on the customer menu, only inside /admin */
  hidden: boolean("hidden").notNull().default(false),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: timestamp("created_at").defaultNow(),
});

/* -------------------------------------------------------------------------
 * Self-ordering: tables, orders, order items
 * ---------------------------------------------------------------------- */

export const restaurantTables = pgTable("restaurant_tables", {
  id: serial("id").primaryKey(),
  number: text("number").notNull().unique(),
  token: text("token").notNull().unique(),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: timestamp("created_at").defaultNow(),
});

export const orders = pgTable("orders", {
  id: serial("id").primaryKey(),
  tableId: integer("table_id")
    .notNull()
    .references(() => restaurantTables.id, { onDelete: "cascade" }),
  /** open → served → paid, or cancelled */
  status: text("status").notNull().default("open"),
  /** anonymous cookie of the phone that placed the order */
  customerToken: text("customer_token"),
  note: text("note"),
  totalCents: integer("total_cents").notNull().default(0),
  exchangeRate: integer("exchange_rate").notNull().default(4000),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
  servedAt: timestamp("served_at"),
  paidAt: timestamp("paid_at"),
  paidCurrency: text("paid_currency"),
  paidAmountCents: integer("paid_amount_cents"),
  /** discount taken at charge time: percent used and the money it took off */
  discountPercent: integer("discount_percent").notNull().default(0),
  discountCents: integer("discount_cents").notNull().default(0),
});

export const orderItems = pgTable("order_items", {
  id: serial("id").primaryKey(),
  orderId: integer("order_id")
    .notNull()
    .references(() => orders.id, { onDelete: "cascade" }),
  menuItemId: integer("menu_item_id"),
  /** snapshot so receipts stay correct after the menu changes */
  name: text("name").notNull(),
  unitPriceCents: integer("unit_price_cents").notNull().default(0),
  quantity: integer("quantity").notNull().default(1),
  note: text("note"),
  /** who put the line on the bill: "customer" (QR order) or "staff" */
  source: text("source").notNull().default("customer"),
  /** the dining option picked for this line ("Dine in", "Takeaway"…) */
  optionId: integer("option_id"),
  optionName: text("option_name"),
  /** when the kitchen marked this line as served (null = still pending) */
  servedAt: timestamp("served_at"),
  createdAt: timestamp("created_at").defaultNow(),
});
