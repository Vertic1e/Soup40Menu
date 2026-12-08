export interface RestaurantInfo {
  id: number;
  name: string;
  subtitle: string | null;
  phone: string | null;
  telegramUrl: string | null;
  locationUrl: string | null;
  wifiPassword: string | null;
  logoUrl: string | null;
  footerNote: string | null;
  updatedAt: string | null;
}

export interface Category {
  id: number;
  name: string;
  icon: string;
  sortOrder: number;
  createdAt: string | null;
}

export interface MenuItem {
  id: number;
  categoryId: number;
  name: string;
  description: string | null;
  price: string | null;
  imageUrl: string | null;
  available: boolean;
  /** hidden from customers, staff can still put it on a bill */
  hidden: boolean;
  sortOrder: number;
  createdAt: string | null;
}
