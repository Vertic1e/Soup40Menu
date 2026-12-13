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
  /** pre-filled discount on the charge screen, in percent */
  discountPercent: number;
  /** receipt paper width in millimetres (58 or 80) */
  receiptWidth: number;
  updatedAt: string | null;
}

/**
 * A menu "option": the card a customer picks right after scanning the QR code
 * ("Dine in", "Takeaway", "Drinks only"…). Categories are attached to one.
 */
export interface MenuOption {
  id: number;
  name: string;
  icon: string;
  /** photo shown on the option card (URL or base64 data URL) */
  imageUrl: string | null;
  sortOrder: number;
  /**
   * Dishes the guest must add before the rest of the menu opens for this
   * option ("Takeaway needs a box"). Adding any one of them is enough.
   */
  requiredItemIds: number[];
  createdAt?: string | null;
}

export interface Category {
  id: number;
  name: string;
  icon: string;
  /** staff-only section — never sent to customers */
  hidden: boolean;
  /** options this section belongs to; empty = shown under every option */
  optionIds: number[];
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
