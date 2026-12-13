import { asc, eq, inArray } from "drizzle-orm";

import { getDb, hasDatabase } from "@/db";
import { ensureSchemaReady } from "@/lib/schema-ready";
import {
  categories as categoriesTable,
  categoryOptions as categoryOptionsTable,
  menuItems as menuItemsTable,
  menuOptions as menuOptionsTable,
  optionRequiredItems as optionRequiredItemsTable,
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
    const rows = (await getDb()
      .select()
      .from(menuOptionsTable)
      .orderBy(asc(menuOptionsTable.sortOrder), asc(menuOptionsTable.id))) as Omit<MenuOption, "requiredItemIds">[];

    const links = await getDb().select().from(optionRequiredItemsTable);
    const byOption = new Map<number, number[]>();
    for (const link of links) {
      const list = byOption.get(link.optionId) ?? [];
      list.push(link.menuItemId);
      byOption.set(link.optionId, list);
    }

    return rows.map((row) => ({ ...row, requiredItemIds: byOption.get(row.id) ?? [] })) as MenuOption[];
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

/**
 * Replaces the "start with these" dishes of one dining option. Only real dish
 * ids are kept, so a deleted dish cannot leave a dangling requirement behind.
 */
export async function replaceOptionRequiredItems(optionId: number, value: unknown): Promise<number[]> {
  const db = getDb();
  const requested = [...new Set(
    (Array.isArray(value) ? value : [])
      .map((id) => Number(id))
      .filter((id) => Number.isInteger(id) && id > 0),
  )];

  let ids = requested;
  if (requested.length > 0) {
    const existing = await db
      .select({ id: menuItemsTable.id })
      .from(menuItemsTable)
      .where(inArray(menuItemsTable.id, requested));
    const allowed = new Set(existing.map((row) => row.id));
    ids = requested.filter((id) => allowed.has(id));
  }

  await db.delete(optionRequiredItemsTable).where(eq(optionRequiredItemsTable.optionId, optionId));
  if (ids.length > 0) {
    await db
      .insert(optionRequiredItemsTable)
      .values(ids.map((menuItemId) => ({ optionId, menuItemId })))
      .onConflictDoNothing();
  }
  return ids;
}
