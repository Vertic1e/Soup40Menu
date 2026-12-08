import { asc } from "drizzle-orm";

import { getDb, hasDatabase } from "@/db";
import {
  categories as categoriesTable,
  menuItems as menuItemsTable,
  restaurantInfo as restaurantTable,
} from "@/db/schema";
import {
  staticCategories,
  staticMenuItems,
  staticRestaurantInfo,
} from "@/lib/menu-data";
import type { Category, MenuItem, RestaurantInfo } from "@/types/menu";

/**
 * Read side of the menu. Uses Postgres when DATABASE_URL is set, otherwise the
 * static JSON file, so the public page always renders.
 */

export async function getRestaurant(): Promise<RestaurantInfo | null> {
  if (!hasDatabase()) return staticRestaurantInfo();
  const rows = await getDb().select().from(restaurantTable).limit(1);
  return (rows[0] as RestaurantInfo | undefined) ?? null;
}

export async function getCategories(): Promise<Category[]> {
  if (!hasDatabase()) return staticCategories();
  return getDb()
    .select()
    .from(categoriesTable)
    .orderBy(asc(categoriesTable.sortOrder)) as Promise<Category[]>;
}

export async function getMenuItems(): Promise<MenuItem[]> {
  if (!hasDatabase()) return staticMenuItems();
  return getDb()
    .select()
    .from(menuItemsTable)
    .orderBy(asc(menuItemsTable.sortOrder)) as Promise<MenuItem[]>;
}
