import rawMenu from "@/data/menu.json";
import type { Category, MenuItem, RestaurantInfo } from "@/types/menu";

/**
 * Static menu source used when no DATABASE_URL is configured.
 * Edit `src/data/menu.json` to change the dishes.
 */

type RawRestaurant = {
  name?: string;
  subtitle?: string | null;
  phone?: string | null;
  telegramUrl?: string | null;
  locationUrl?: string | null;
  wifiPassword?: string | null;
  logoUrl?: string | null;
  footerNote?: string | null;
};

type RawCategory = {
  id?: number;
  name: string;
  icon?: string;
  sortOrder?: number;
};

type RawItem = {
  id?: number;
  categoryId: number;
  name: string;
  description?: string | null;
  price?: string | null;
  imageUrl?: string | null;
  available?: boolean;
  sortOrder?: number;
};

type RawMenu = {
  restaurant?: RawRestaurant;
  categories?: RawCategory[];
  items?: RawItem[];
};

const menu = rawMenu as unknown as RawMenu;

export function staticRestaurantInfo(): RestaurantInfo | null {
  const restaurant = menu.restaurant;
  if (!restaurant?.name) return null;
  return {
    id: 1,
    name: restaurant.name,
    subtitle: restaurant.subtitle ?? null,
    phone: restaurant.phone ?? null,
    telegramUrl: restaurant.telegramUrl ?? null,
    locationUrl: restaurant.locationUrl ?? null,
    wifiPassword: restaurant.wifiPassword ?? null,
    logoUrl: restaurant.logoUrl ?? null,
    footerNote: restaurant.footerNote ?? null,
    discountPercent: 7,
    receiptWidth: 80,
    updatedAt: null,
  };
}

export function staticCategories(): Category[] {
  return (menu.categories ?? [])
    .map((category, index) => ({
      id: category.id ?? index + 1,
      name: category.name,
      icon: category.icon ?? "🍽️",
      hidden: false,
      optionIds: [],
      sortOrder: category.sortOrder ?? index,
      createdAt: null,
    }))
    .sort((a, b) => a.sortOrder - b.sortOrder);
}

export function staticMenuItems(): MenuItem[] {
  return (menu.items ?? [])
    .map((item, index) => ({
      id: item.id ?? index + 1,
      categoryId: item.categoryId,
      name: item.name,
      description: item.description ?? null,
      price: item.price ?? null,
      imageUrl: item.imageUrl ?? null,
      available: item.available ?? true,
      hidden: false,
      sortOrder: item.sortOrder ?? index,
      createdAt: null,
    }))
    .sort((a, b) => a.sortOrder - b.sortOrder);
}
