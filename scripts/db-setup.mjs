/**
 * One-command database setup.
 *
 *   DATABASE_URL="postgresql://..." npm run db:setup
 *
 * Creates the tables (if missing) and loads the menu from src/data/menu.json.
 * Safe to re-run: it only seeds when the database is empty, unless you pass
 * --reset, which wipes the menu tables first.
 */
import "dotenv/config";
import { readFile } from "node:fs/promises";
import { randomBytes } from "node:crypto";
import pg from "pg";

const reset = process.argv.includes("--reset");
const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  console.error("DATABASE_URL is not set. Copy .env.example to .env and paste your Postgres URL.");
  process.exit(1);
}

const menu = JSON.parse(await readFile(new URL("../src/data/menu.json", import.meta.url), "utf8"));
const client = new pg.Client({ connectionString });

const schema = `
create table if not exists restaurant_info (
  id serial primary key,
  name text not null,
  subtitle text,
  phone text,
  telegram_url text,
  location_url text,
  wifi_password text,
  logo_url text,
  footer_note text,
  updated_at timestamp default now()
);

alter table restaurant_info add column if not exists logo_url text;
alter table restaurant_info add column if not exists footer_note text;

create table if not exists categories (
  id serial primary key,
  name text not null,
  icon text not null default '🍽️',
  sort_order integer not null default 0,
  created_at timestamp default now()
);

create table if not exists menu_items (
  id serial primary key,
  category_id integer not null references categories(id) on delete cascade,
  name text not null,
  description text,
  price text,
  image_url text,
  available boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamp default now()
);

create table if not exists restaurant_tables (
  id serial primary key,
  number text not null unique,
  token text not null unique,
  sort_order integer not null default 0,
  created_at timestamp default now()
);

create table if not exists orders (
  id serial primary key,
  table_id integer not null references restaurant_tables(id) on delete cascade,
  status text not null default 'open',
  customer_token text,
  note text,
  total_cents integer not null default 0,
  exchange_rate integer not null default 4000,
  created_at timestamp default now(),
  updated_at timestamp default now(),
  served_at timestamp,
  paid_at timestamp,
  paid_currency text,
  paid_amount_cents integer
);

create table if not exists order_items (
  id serial primary key,
  order_id integer not null references orders(id) on delete cascade,
  menu_item_id integer,
  name text not null,
  unit_price_cents integer not null default 0,
  quantity integer not null default 1,
  note text,
  created_at timestamp default now()
);

create index if not exists orders_status_idx on orders (status);
create index if not exists orders_table_idx on orders (table_id);
create index if not exists order_items_order_idx on order_items (order_id);
`;

const TOKEN_ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789";

function makeToken(length = 8) {
  const bytes = randomBytes(length);
  let out = "";
  for (let i = 0; i < length; i += 1) out += TOKEN_ALPHABET[bytes[i] % TOKEN_ALPHABET.length];
  return out;
}

try {
  await client.connect();
  await client.query(schema);
  console.log("✓ tables ready");

  if (reset) {
    await client.query(
      "truncate order_items, orders, restaurant_tables, menu_items, categories, restaurant_info restart identity cascade",
    );
    console.log("✓ menu cleared (--reset)");
  }

  const existing = await client.query("select count(*)::int as count from categories");
  if (existing.rows[0].count > 0 && !reset) {
    console.log("• database already has categories — nothing seeded (use --reset to reload the sample menu)");
  } else {
    const restaurant = menu.restaurant ?? {};
    await client.query(
      `insert into restaurant_info (name, subtitle, phone, telegram_url, location_url, wifi_password)
       values ($1, $2, $3, $4, $5, $6)`,
      [
        restaurant.name ?? "Restaurant",
        restaurant.subtitle ?? null,
        restaurant.phone ?? null,
        restaurant.telegramUrl ?? null,
        restaurant.locationUrl ?? null,
        restaurant.wifiPassword ?? null,
      ],
    );

    const idMap = new Map();
    for (const [index, category] of (menu.categories ?? []).entries()) {
      const { rows } = await client.query(
        "insert into categories (name, icon, sort_order) values ($1, $2, $3) returning id",
        [category.name, category.icon ?? "🍽️", category.sortOrder ?? index],
      );
      idMap.set(category.id ?? index + 1, rows[0].id);
    }

    let itemCount = 0;
    for (const [index, item] of (menu.items ?? []).entries()) {
      const categoryId = idMap.get(item.categoryId);
      if (!categoryId) continue;
      await client.query(
        `insert into menu_items (category_id, name, description, price, image_url, available, sort_order)
         values ($1, $2, $3, $4, $5, $6, $7)`,
        [
          categoryId,
          item.name,
          item.description ?? null,
          item.price ?? null,
          item.imageUrl ?? null,
          item.available ?? true,
          item.sortOrder ?? index,
        ],
      );
      itemCount += 1;
    }
    console.log(`✓ seeded ${idMap.size} categories and ${itemCount} items`);
  }

  const tables = await client.query("select count(*)::int as count from restaurant_tables");
  if (tables.rows[0].count === 0) {
    const values = [];
    const params = [];
    for (let index = 0; index < 10; index += 1) {
      params.push(String(index + 1), makeToken(), index);
      const base = index * 3;
      values.push(`($${base + 1}, $${base + 2}, $${base + 3})`);
    }
    await client.query(
      `insert into restaurant_tables (number, token, sort_order) values ${values.join(", ")}`,
      params,
    );
    console.log("✓ created 10 tables (1-10) with QR tokens");
  }
} catch (error) {
  console.error("✗ setup failed:", error.message);
  process.exitCode = 1;
} finally {
  await client.end().catch(() => {});
}
