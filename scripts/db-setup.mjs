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
  updated_at timestamp default now()
);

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
`;

try {
  await client.connect();
  await client.query(schema);
  console.log("✓ tables ready");

  if (reset) {
    await client.query("truncate menu_items, categories, restaurant_info restart identity cascade");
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
} catch (error) {
  console.error("✗ setup failed:", error.message);
  process.exitCode = 1;
} finally {
  await client.end().catch(() => {});
}
