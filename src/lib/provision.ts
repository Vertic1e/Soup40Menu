import { sql } from "drizzle-orm";

import { getDb } from "@/db";
import { SCHEMA_SQL } from "@/lib/schema-sql";
import { categories as categoriesTable, menuItems as menuItemsTable, restaurantInfo as restaurantTable } from "@/db/schema";
import { staticCategories, staticMenuItems, staticRestaurantInfo } from "@/lib/menu-data";
import { ensureTables } from "@/lib/orders";

/** Same DDL as `scripts/db-setup.mjs`; safe to run repeatedly. */


/** Has the schema been created yet? Used by the admin panel to offer setup. */
export async function tablesExist(): Promise<boolean> {
  try {
    const result = await getDb().execute<{ ok: boolean }>(
      sql`select exists (
            select 1 from information_schema.tables
            where table_schema = 'public' and table_name = 'menu_items'
          ) as ok`,
    );
    return Boolean(result.rows[0]?.ok);
  } catch {
    return false;
  }
}

export type ProvisionResult = {
  tables: boolean;
  seeded: boolean;
  categories: number;
  items: number;
};

/**
 * Creates the tables and, when they are empty, loads the menu from
 * `src/data/menu.json`. Never deletes anything.
 */
export async function provisionDatabase(): Promise<ProvisionResult> {
  const db = getDb();
  await db.execute(sql.raw(SCHEMA_SQL));

  const existing = await db
    .select({ id: categoriesTable.id })
    .from(categoriesTable)
    .limit(1);

  if (existing.length > 0) {
    await ensureTables();
    return { tables: true, seeded: false, categories: 0, items: 0 };
  }

  const restaurant = staticRestaurantInfo();
  if (restaurant) {
    await db.insert(restaurantTable).values({
      name: restaurant.name,
      subtitle: restaurant.subtitle,
      phone: restaurant.phone,
      telegramUrl: restaurant.telegramUrl,
      locationUrl: restaurant.locationUrl,
      wifiPassword: restaurant.wifiPassword,
    });
  }

  const idMap = new Map<number, number>();
  for (const category of staticCategories()) {
    const [created] = await db
      .insert(categoriesTable)
      .values({ name: category.name, icon: category.icon, sortOrder: category.sortOrder })
      .returning({ id: categoriesTable.id });
    idMap.set(category.id, created.id);
  }

  let itemCount = 0;
  for (const item of staticMenuItems()) {
    const categoryId = idMap.get(item.categoryId);
    if (!categoryId) continue;
    await db.insert(menuItemsTable).values({
      categoryId,
      name: item.name,
      description: item.description,
      price: item.price,
      imageUrl: item.imageUrl,
      available: item.available,
      sortOrder: item.sortOrder,
    });
    itemCount += 1;
  }

  await ensureTables();

  return { tables: true, seeded: true, categories: idMap.size, items: itemCount };
}
