import { asc } from "drizzle-orm";

import { getDb, hasDatabase } from "@/db";
import { ensureSchemaReady } from "@/lib/schema-ready";
import {
  categories as categoriesTable,
  categoryOptions as categoryOptionsTable,
  menuItems as menuItemsTable,
  menuOptions as menuOptionsTable,
  restaurantInfo as restaurantTable,
} from "@/db/schema";
import {
  staticCategories,
  staticMenuItems,
  staticRestaurantInfo,
} from "@/lib/menu-data";
import type { Category, MenuItem, MenuOption, RestaurantInfo } from "@/types/menu";

/**
 * Read side of the menu. Uses Postgres when a database is configured and falls
 * back to the static JSON file if it is missing, unreachable, or not yet
 * initialised — the public page never shows an error to a customer.
 */

export async function getRestaurant(): Promise<RestaurantInfo | null> {
  if (!hasDatabase()) return staticRestaurantInfo();
  await ensureSchemaReady().catch(() => {});
  try {
    const rows = await getDb().select().from(restaurantTable).limit(1);
    return (rows[0] as RestaurantInfo | undefined) ?? null;
  } catch (error) {
    console.error("restaurant query failed, serving static menu:", error);
    return staticRestaurantInfo();
  }
}

/** The cards a customer picks between right after scanning a table QR. */
export async function getOptions(): Promise<MenuOption[]> {
  if (!hasDatabase()) return [];
  await ensureSchemaReady().catch(() => {});
  try {
    return (await getDb()
      .select()
      .from(menuOptionsTable)
      .orderBy(asc(menuOptionsTable.sortOrder), asc(menuOptionsTable.id))) as MenuOption[];
  } catch (error) {
    console.error("options query failed:", error);
    return [];
  }
}

export async function getCategories(): Promise<Category[]> {
  if (!hasDatabase()) return staticCategories();
  await ensureSchemaReady().catch(() => {});
  try {
    const rows = (await getDb()
      .select()
      .from(categoriesTable)
      .orderBy(asc(categoriesTable.sortOrder), asc(categoriesTable.id))) as Omit<Category, "optionIds">[];

    const links = await getDb().select().from(categoryOptionsTable);
    const byCategory = new Map<number, number[]>();
    for (const link of links) {
      const list = byCategory.get(link.categoryId) ?? [];
      list.push(link.optionId);
      byCategory.set(link.categoryId, list);
    }

    return rows.map((row) => ({ ...row, optionIds: byCategory.get(row.id) ?? [] })) as Category[];
  } catch (error) {
    console.error("categories query failed, serving static menu:", error);
    return staticCategories();
  }
}

export async function getMenuItems(): Promise<MenuItem[]> {
  if (!hasDatabase()) return staticMenuItems();
  await ensureSchemaReady().catch(() => {});
  try {
    return (await getDb()
      .select()
      .from(menuItemsTable)
      .orderBy(asc(menuItemsTable.sortOrder))) as MenuItem[];
  } catch (error) {
    console.error("menu items query failed, serving static menu:", error);
    return staticMenuItems();
  }
}
