"use client";

import { useState, useEffect } from "react";
import type { RestaurantInfo, Category, MenuItem, MenuOption } from "@/types/menu";
import LogoutButton from "@/components/LogoutButton";
import BulkItemImport from "@/components/BulkItemImport";
import SortableItems from "@/components/SortableItems";
import { DISH_PLACEHOLDER } from "@/lib/brand";

interface Props {
  info: RestaurantInfo | null;
  categories: Category[];
  menuItems: MenuItem[];
  options?: MenuOption[];
  onClose: () => void;
  onRefresh: () => Promise<void>;
  /** "page" renders the editor inline instead of as a bottom sheet. */
  variant?: "modal" | "page";
}

type Tab = "restaurant" | "options" | "categories" | "items";

export default function AdminPanel({
  info,
  categories,
  menuItems,
  options = [],
  onClose,
  onRefresh,
  variant = "modal",
}: Props) {
  const [tab, setTab] = useState<Tab>("restaurant");
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState<number | null>(null);

  // Restaurant info form
  const [resForm, setResForm] = useState({
    name: info?.name ?? "",
    subtitle: info?.subtitle ?? "",
    phone: info?.phone ?? "",
    telegramUrl: info?.telegramUrl ?? "",
    locationUrl: info?.locationUrl ?? "",
    wifiPassword: info?.wifiPassword ?? "",
    logoUrl: info?.logoUrl ?? "",
    footerNote: info?.footerNote ?? "",
    receiptWidth: String(info?.receiptWidth ?? 80),
  });

  // Category form
  const [catForm, setCatForm] = useState<{
    name: string;
    icon: string;
    optionIds: number[];
    hidden: boolean;
  }>({
    name: "",
    icon: "🍽️",
    optionIds: [],
    hidden: false,
  });
  const [optionForm, setOptionForm] = useState<{
    name: string;
    icon: string;
    imageUrl: string;
    /** dishes the guest must add before the menu opens for this option */
    requiredItemIds: number[];
  }>({
    name: "",
    icon: "🍽️",
    imageUrl: "",
    requiredItemIds: [],
  });
  const [editingOption, setEditingOption] = useState<MenuOption | null>(null);
  const [editingCat, setEditingCat] = useState<Category | null>(null);

  // Menu item form
  // Category ordering (the order customers see on the menu page)
  const [moving, setMoving] = useState(false);

  const [itemForm, setItemForm] = useState({
    categoryId: categories[0]?.id ?? 0,
    name: "",
    description: "",
    price: "",
    imageUrl: "",
    available: true,
    hidden: false,
  });
  const [editingItem, setEditingItem] = useState<MenuItem | null>(null);
  // dish being copied into another category + a short confirmation message
  const [copyItem, setCopyItem] = useState<MenuItem | null>(null);
  const [copyDone, setCopyDone] = useState<string | null>(null);

  // Only the bottom-sheet needs the page frozen behind it; the full-page editor
  // must keep scrolling or the last category can't be reached on a phone.
  const isPage = variant === "page";
  useEffect(() => {
    if (isPage) return;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = ""; };
  }, [isPage]);

  // ---- Restaurant Info ----
  async function saveRestaurantInfo() {
    setSaving(true);
    try {
      await fetch("/api/restaurant", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(resForm),
      });
      await onRefresh();
    } finally {
      setSaving(false);
    }
  }

  // ---- Categories ----
  async function saveCategory() {
    setSaving(true);
    try {
      if (editingCat) {
        await fetch(`/api/categories/${editingCat.id}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: catForm.name,
            icon: catForm.icon,
            optionIds: catForm.optionIds,
            hidden: catForm.hidden,
            sortOrder: editingCat.sortOrder,
          }),
        });
        setEditingCat(null);
      } else {
        await fetch("/api/categories", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: catForm.name,
            icon: catForm.icon,
            optionIds: catForm.optionIds,
            hidden: catForm.hidden,
            sortOrder: categories.length,
          }),
        });
      }
      setCatForm({ name: "", icon: "🍽️", optionIds: [], hidden: false });
      await onRefresh();
    } finally {
      setSaving(false);
    }
  }

  async function deleteCategory(id: number) {
    if (!confirm("Delete this category and all its items?")) return;
    setDeleting(id);
    try {
      await fetch(`/api/categories/${id}`, { method: "DELETE" });
      await onRefresh();
    } finally {
      setDeleting(null);
    }
  }

  /** Swaps a category with its neighbour and saves the full order. */
  async function moveCategory(index: number, direction: -1 | 1) {
    const target = index + direction;
    if (target < 0 || target >= categories.length) return;
    const order = categories.map((cat) => cat.id);
    [order[index], order[target]] = [order[target], order[index]];
    setMoving(true);
    try {
      await fetch("/api/categories/reorder", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ order }),
      });
      await onRefresh();
    } finally {
      setMoving(false);
    }
  }

  // ---- Options (the cards a guest picks after scanning) ----
  async function saveOption() {
    setSaving(true);
    try {
      if (editingOption) {
        await fetch(`/api/options/${editingOption.id}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: optionForm.name,
            icon: optionForm.icon,
            imageUrl: optionForm.imageUrl || null,
            requiredItemIds: optionForm.requiredItemIds,
            sortOrder: editingOption.sortOrder,
          }),
        });
        setEditingOption(null);
      } else {
        await fetch("/api/options", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: optionForm.name,
            icon: optionForm.icon,
            imageUrl: optionForm.imageUrl || null,
            requiredItemIds: optionForm.requiredItemIds,
          }),
        });
      }
      setOptionForm({ name: "", icon: "🍽️", imageUrl: "", requiredItemIds: [] });
      await onRefresh();
    } finally {
      setSaving(false);
    }
  }

  async function deleteOption(option: MenuOption) {
    if (!confirm(`Delete "${option.name}"? Its categories stay, but every customer will see them.`)) return;
    setDeleting(option.id);
    try {
      await fetch(`/api/options/${option.id}`, { method: "DELETE" });
      await onRefresh();
    } finally {
      setDeleting(null);
    }
  }

  async function moveOption(index: number, direction: -1 | 1) {
    const target = index + direction;
    if (target < 0 || target >= options.length) return;
    const order = options.map((option) => option.id);
    [order[index], order[target]] = [order[target], order[index]];
    setMoving(true);
    try {
      await fetch("/api/options/reorder", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ order }),
      });
      await onRefresh();
    } finally {
      setMoving(false);
    }
  }

  function startEditCat(cat: Category) {
    setEditingCat(cat);
    setCatForm({ name: cat.name, icon: cat.icon, optionIds: cat.optionIds ?? [], hidden: cat.hidden ?? false });
  }

  // ---- Menu Items ----
  async function saveItem() {
    setSaving(true);
    try {
      if (editingItem) {
        await fetch(`/api/menu-items/${editingItem.id}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            categoryId: Number(itemForm.categoryId),
            name: itemForm.name,
            description: itemForm.description || null,
            price: itemForm.price || null,
            imageUrl: itemForm.imageUrl || null,
            available: itemForm.available,
            hidden: itemForm.hidden,
            sortOrder: editingItem.sortOrder,
          }),
        });
        setEditingItem(null);
      } else {
        await fetch("/api/menu-items", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            categoryId: Number(itemForm.categoryId),
            name: itemForm.name,
            description: itemForm.description || null,
            price: itemForm.price || null,
            imageUrl: itemForm.imageUrl || null,
            available: itemForm.available,
            hidden: itemForm.hidden,
            sortOrder: menuItems.length,
          }),
        });
      }
      setItemForm({
        categoryId: categories[0]?.id ?? 0,
        name: "",
        description: "",
        price: "",
        imageUrl: "",
        available: true,
        hidden: false,
      });
      await onRefresh();
    } finally {
      setSaving(false);
    }
  }

  /** Persists the drag order for one category. */
  async function reorderItems(ids: number[]) {
    setSaving(true);
    try {
      await fetch("/api/menu-items/reorder", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ order: ids }),
      });
      await onRefresh();
    } finally {
      setSaving(false);
    }
  }

  /** Copy a dish into another category (photo, price and flags included). */
  async function duplicateItem(item: MenuItem, categoryId: number) {
    setSaving(true);
    try {
      const res = await fetch(`/api/menu-items/${item.id}/duplicate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ categoryId }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setCopyDone(data.error ?? "Could not copy the dish");
        return;
      }
      const category = categories.find((cat) => cat.id === categoryId);
      setCopyItem(null);
      setCopyDone(`Copied “${item.name}” to ${category?.name ?? "the category"}`);
      await onRefresh();
      window.setTimeout(() => setCopyDone(null), 3000);
    } finally {
      setSaving(false);
    }
  }

  async function deleteItem(id: number) {
    if (!confirm("Delete this menu item?")) return;
    setDeleting(id);
    try {
      await fetch(`/api/menu-items/${id}`, { method: "DELETE" });
      await onRefresh();
    } finally {
      setDeleting(null);
    }
  }

  /**
   * Reads the uploaded photo, downscales it (max 900px) and re-encodes as
   * JPEG base64 so it can be stored directly in the database and loads
   * instantly on the menu page.
   */
  function handleImageUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const MAX = 900;
        const scale = Math.min(1, MAX / Math.max(img.width, img.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext("2d");
        if (!ctx) return;
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        setItemForm((f) => ({ ...f, imageUrl: canvas.toDataURL("image/jpeg", 0.85) }));
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
  }

  /** Option card photo: downscale to 700px and store as base64, like items. */
  function handleOptionImageUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const MAX = 700;
        const scale = Math.min(1, MAX / Math.max(img.width, img.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext("2d");
        if (!ctx) return;
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        setOptionForm((form) => ({ ...form, imageUrl: canvas.toDataURL("image/jpeg", 0.85) }));
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
  }

  /** Logo: downscale to max 400px, keep PNG transparency when possible. */
  function handleLogoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const MAX = 400;
        const scale = Math.min(1, MAX / Math.max(img.width, img.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext("2d");
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const isPng = file.type === "image/png";
        setResForm((f) => ({ ...f, logoUrl: canvas.toDataURL(isPng ? "image/png" : "image/jpeg", 0.9) }));
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
  }

  function startEditItem(item: MenuItem) {
    setEditingItem(item);
    setItemForm({
      categoryId: item.categoryId,
      name: item.name,
      description: item.description ?? "",
      price: item.price ?? "",
      imageUrl: item.imageUrl ?? "",
      available: item.available,
      hidden: item.hidden ?? false,
    });
  }

  const inputClass = "w-full border border-gray-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-amber-300 bg-white";
  const labelClass = "block text-xs font-semibold text-gray-500 mb-1";
  const btnPrimary = "px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-semibold text-sm transition-all disabled:opacity-50";
  const btnSecondary = "px-4 py-2 rounded-xl border border-gray-200 text-gray-600 hover:bg-gray-50 text-sm transition-all";

  return (
    <div
      className={
        isPage
          ? "min-h-[100dvh] flex justify-center items-start px-3 py-4"
          : "fixed inset-0 z-50 flex items-end sm:items-center justify-center"
      }
      style={isPage ? { background: "#f5f0eb" } : { background: "rgba(0,0,0,0.5)" }}
    >
      <div
        className={
          isPage
            ? "w-full max-w-xl bg-white rounded-3xl shadow-sm flex flex-col"
            : "w-full sm:max-w-xl bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl flex flex-col"
        }
        style={isPage ? undefined : { maxHeight: "90vh" }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 pt-5 pb-4 border-b border-gray-100">
          <h2 className="text-lg font-bold text-gray-900">Manage Menu</h2>
          <div className="flex items-center gap-2">
            {isPage && <LogoutButton />}
            <button onClick={onClose} className="w-9 h-9 rounded-full bg-gray-100 hover:bg-gray-200 flex items-center justify-center transition-all">
            <svg className="w-4 h-4 text-gray-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M6 18L18 6M6 6l12 12" />
            </svg>
            </button>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-gray-100">
          {(["restaurant", "options", "categories", "items"] as Tab[]).map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className="flex-1 py-3 text-sm font-semibold capitalize transition-all"
              style={tab === t ? { color: "#b45309", borderBottom: "2px solid #b45309" } : { color: "#9ca3af" }}
            >
              {t === "restaurant"
                ? "Info"
                : t === "options"
                  ? "Options"
                  : t === "categories"
                    ? "Categories"
                    : "Items"}
            </button>
          ))}
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">

          {/* ---- Restaurant Info Tab ---- */}
          {tab === "restaurant" && (
            <div className="space-y-4">
              <div>
                <label className={labelClass}>Restaurant Name</label>
                <input className={inputClass} value={resForm.name} onChange={(e) => setResForm({ ...resForm, name: e.target.value })} placeholder="Restaurant name" />
              </div>
              <div>
                <label className={labelClass}>Subtitle / Description</label>
                <input className={inputClass} value={resForm.subtitle} onChange={(e) => setResForm({ ...resForm, subtitle: e.target.value })} placeholder="Location or tagline" />
              </div>
              <div>
                <label className={labelClass}>Phone</label>
                <input className={inputClass} value={resForm.phone} onChange={(e) => setResForm({ ...resForm, phone: e.target.value })} placeholder="085 911 129" />
              </div>
              <div>
                <label className={labelClass}>Telegram URL</label>
                <input className={inputClass} value={resForm.telegramUrl} onChange={(e) => setResForm({ ...resForm, telegramUrl: e.target.value })} placeholder="https://t.me/username" />
              </div>
              <div>
                <label className={labelClass}>Location URL (Google Maps)</label>
                <input className={inputClass} value={resForm.locationUrl} onChange={(e) => setResForm({ ...resForm, locationUrl: e.target.value })} placeholder="https://maps.google.com/..." />
              </div>
              <div>
                <label className={labelClass}>Receipt paper</label>
                <select
                  className={inputClass}
                  value={resForm.receiptWidth}
                  onChange={(e) => setResForm({ ...resForm, receiptWidth: e.target.value })}
                >
                  <option value="80">80 mm — standard thermal roll</option>
                  <option value="58">58 mm — small thermal roll</option>
                </select>
                <p className="text-[11px] text-gray-400 mt-1">
                  Sets the page size the receipt prints at, on the board and on /admin/receipt.
                </p>
              </div>

              <div>
                <label className={labelClass}>WiFi Password</label>
                <input className={inputClass} value={resForm.wifiPassword} onChange={(e) => setResForm({ ...resForm, wifiPassword: e.target.value })} placeholder="wifi password" />
              </div>

              <div>
                <label className={labelClass}>Logo (top of the customer page)</label>
                <div className="flex items-center gap-3">
                  <div className="w-16 h-16 rounded-2xl bg-gray-50 border border-gray-200 flex items-center justify-center overflow-hidden">
                    {resForm.logoUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={resForm.logoUrl} alt="Logo" className="w-full h-full object-contain" />
                    ) : (
                      <span className="text-gray-300 text-2xl">🖼️</span>
                    )}
                  </div>
                  <div className="flex flex-col gap-1">
                    <label className="px-3 py-2 rounded-xl bg-gray-100 text-xs font-semibold text-gray-700 cursor-pointer text-center">
                      Upload logo
                      <input type="file" accept="image/*" onChange={handleLogoUpload} className="hidden" />
                    </label>
                    {resForm.logoUrl && (
                      <button
                        type="button"
                        onClick={() => setResForm((f) => ({ ...f, logoUrl: "" }))}
                        className="text-[11px] text-red-500 font-semibold"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <div>
                <label className={labelClass}>Footer text (bottom of the customer page)</label>
                <textarea
                  className={inputClass}
                  rows={3}
                  value={resForm.footerNote}
                  onChange={(e) => setResForm({ ...resForm, footerNote: e.target.value })}
                  placeholder="Open 7am – 9pm · #12 Street 271, Phnom Penh · Thank you!"
                />
              </div>

              <button className={btnPrimary} disabled={saving} onClick={saveRestaurantInfo}>
                {saving ? "Saving…" : "Save Info"}
              </button>
            </div>
          )}

          {/* ---- Options Tab ---- */}
          {tab === "options" && (
            <div className="space-y-5">
              <p className="text-xs text-gray-500 leading-relaxed">
                What the guest picks right after scanning the QR code — for example{" "}
                <b>Dine in</b> and <b>Takeaway</b>, or <b>Food</b> and <b>Drinks</b>. Each option
                shows the categories you attach to it in the Categories tab. With no options the
                customer goes straight to the menu, as before.
              </p>

              <div className="bg-gray-50 rounded-2xl p-4 space-y-3">
                <h3 className="text-sm font-bold text-gray-700">
                  {editingOption ? "Edit Option" : "Add Option"}
                </h3>
                <div>
                  <label className={labelClass}>Name</label>
                  <input
                    className={inputClass}
                    value={optionForm.name}
                    onChange={(e) => setOptionForm({ ...optionForm, name: e.target.value })}
                    placeholder="e.g. Dine in, Takeaway, Drinks"
                  />
                </div>
                <div>
                  <label className={labelClass}>Photo (optional)</label>
                  <label className="flex items-center justify-center gap-2 w-full border border-dashed border-amber-300 bg-amber-50/50 hover:bg-amber-50 text-amber-800 rounded-xl px-4 py-3 text-sm font-semibold cursor-pointer transition-all">
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v2a2 2 0 002 2h12a2 2 0 002-2v-2M12 12V4m0 0L8 8m4-4l4 4" />
                    </svg>
                    Upload a photo
                    <input type="file" accept="image/*" className="hidden" onChange={handleOptionImageUpload} />
                  </label>
                  <input
                    className={`${inputClass} mt-2`}
                    value={optionForm.imageUrl.startsWith("data:") ? "" : optionForm.imageUrl}
                    onChange={(e) => setOptionForm({ ...optionForm, imageUrl: e.target.value })}
                    placeholder="…or paste an image URL https://..."
                  />
                  {optionForm.imageUrl && (
                    <div className="mt-2 flex items-center gap-3">
                      <div className="w-16 h-16 rounded-xl overflow-hidden border border-gray-200 bg-white flex items-center justify-center">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={optionForm.imageUrl} alt="preview" className="w-full h-full object-cover" />
                      </div>
                      <button
                        type="button"
                        onClick={() => setOptionForm({ ...optionForm, imageUrl: "" })}
                        className="text-xs text-red-500 hover:text-red-700 font-semibold"
                      >
                        Remove photo
                      </button>
                      {optionForm.imageUrl.startsWith("data:") && (
                        <span className="text-xs text-green-600 font-medium">
                          Embedded · ~{Math.round(optionForm.imageUrl.length / 1024)} KB
                        </span>
                      )}
                    </div>
                  )}
                  <p className="text-[11px] text-gray-400 mt-1.5">
                    Shown on the card customers tap after scanning. Without one the restaurant logo is
                    used.
                  </p>
                </div>
                <div>
                  <label className={labelClass}>Start with one of these (optional)</label>
                  <p className="text-[11px] text-gray-400 mb-1.5">
                    A guest who picks this option must add <b>one</b> of the dishes below before the
                    rest of the menu opens — a takeaway box, a drink, a set item. Leave empty for no
                    requirement.
                  </p>
                  <div className="max-h-52 overflow-y-auto rounded-xl border border-gray-200 bg-white divide-y divide-gray-50">
                    {menuItems.length === 0 && (
                      <p className="px-3 py-3 text-xs text-gray-400">No dishes yet.</p>
                    )}
                    {categories.map((cat) => {
                      const list = menuItems.filter((item) => item.categoryId === cat.id);
                      if (list.length === 0) return null;
                      return (
                        <div key={cat.id} className="px-3 py-2">
                          <p className="text-[10px] font-black uppercase tracking-widest text-gray-400 mb-1">
                            {cat.name}
                          </p>
                          <div className="flex flex-wrap gap-1.5">
                            {list.map((item) => {
                              const on = optionForm.requiredItemIds.includes(item.id);
                              return (
                                <button
                                  key={item.id}
                                  type="button"
                                  onClick={() =>
                                    setOptionForm({
                                      ...optionForm,
                                      requiredItemIds: on
                                        ? optionForm.requiredItemIds.filter((id) => id !== item.id)
                                        : [...optionForm.requiredItemIds, item.id],
                                    })
                                  }
                                  className="rounded-lg border px-2 py-1 text-[11px] font-bold transition-all"
                                  style={
                                    on
                                      ? { background: "#fef3c7", borderColor: "#f59e0b", color: "#92400e" }
                                      : { background: "#fff", borderColor: "#e5e7eb", color: "#4b5563" }
                                  }
                                >
                                  {item.name}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
                <div className="flex gap-2">
                  <button
                    className={btnPrimary}
                    disabled={saving || !optionForm.name.trim()}
                    onClick={saveOption}
                  >
                    {saving ? "Saving…" : editingOption ? "Update" : "Add Option"}
                  </button>
                  {editingOption && (
                    <button
                      className={btnSecondary}
                      onClick={() => {
                        setEditingOption(null);
                        setOptionForm({ name: "", icon: "🍽️", imageUrl: "", requiredItemIds: [] });
                      }}
                    >
                      Cancel
                    </button>
                  )}
                </div>
              </div>

              {options.length === 0 ? (
                <p className="text-sm text-gray-400 text-center py-6">
                  No options yet — customers see the whole menu.
                </p>
              ) : (
                <>
                  <p className="text-xs text-gray-500">
                    This is the order the cards appear after the scan. Use the arrows to move one.
                  </p>
                  <div className="space-y-2">
                    {options.map((option, index) => {
                      const attached = categories.filter((cat) => cat.optionIds.includes(option.id));
                      return (
                        <div
                          key={option.id}
                          className="flex items-center gap-3 bg-white border border-gray-100 rounded-2xl px-4 py-3"
                        >
                          {option.imageUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={option.imageUrl}
                              alt={option.name}
                              className="w-10 h-10 rounded-xl object-cover flex-shrink-0"
                            />
                          ) : (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={DISH_PLACEHOLDER}
                              alt=""
                              className="w-10 h-10 rounded-xl bg-gray-100 object-contain p-1 flex-shrink-0"
                            />
                          )}
                          <div className="flex-1 min-w-0">
                            <p className="font-semibold text-gray-800 truncate">{option.name}</p>
                            <p className="text-[11px] text-gray-400 truncate">
                              {attached.length === 0
                                ? "no categories yet"
                                : attached.map((cat) => cat.name).join(" · ")}
                            </p>
                            {(option.requiredItemIds ?? []).length > 0 && (
                              <p className="text-[11px] font-semibold text-amber-700 truncate">
                                starts with:{" "}
                                {(option.requiredItemIds ?? [])
                                  .map((id) => menuItems.find((item) => item.id === id)?.name ?? "—")
                                  .join(" / ")}
                              </p>
                            )}
                          </div>
                          <div className="flex flex-col">
                            <button
                              onClick={() => moveOption(index, -1)}
                              disabled={index === 0 || moving}
                              aria-label={`Move ${option.name} up`}
                              className="p-1 rounded-lg text-gray-400 hover:bg-gray-100 transition-all disabled:opacity-25"
                            >
                              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 15l7-7 7 7" />
                              </svg>
                            </button>
                            <button
                              onClick={() => moveOption(index, 1)}
                              disabled={index === options.length - 1 || moving}
                              aria-label={`Move ${option.name} down`}
                              className="p-1 rounded-lg text-gray-400 hover:bg-gray-100 transition-all disabled:opacity-25"
                            >
                              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M19 9l-7 7-7-7" />
                              </svg>
                            </button>
                          </div>
                          <button
                            onClick={() => {
                              setEditingOption(option);
                              setOptionForm({
                                name: option.name,
                                icon: option.icon,
                                imageUrl: option.imageUrl ?? "",
                                requiredItemIds: option.requiredItemIds ?? [],
                              });
                            }}
                            className="p-1.5 rounded-lg hover:bg-amber-50 text-amber-600 transition-all"
                            aria-label={`Edit ${option.name}`}
                          >
                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                            </svg>
                          </button>
                          <button
                            onClick={() => deleteOption(option)}
                            disabled={deleting === option.id}
                            className="p-1.5 rounded-lg hover:bg-red-50 text-red-400 transition-all disabled:opacity-50"
                            aria-label={`Delete ${option.name}`}
                          >
                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                            </svg>
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </div>
          )}

          {/* ---- Categories Tab ---- */}
          {tab === "categories" && (
            <div className="space-y-5">
              {/* Form */}
              <div className="bg-gray-50 rounded-2xl p-4 space-y-3">
                <h3 className="text-sm font-bold text-gray-700">{editingCat ? "Edit Category" : "Add Category"}</h3>
                <div>
                  <label className={labelClass}>Name</label>
                  <input className={inputClass} value={catForm.name} onChange={(e) => setCatForm({ ...catForm, name: e.target.value })} placeholder="e.g. Food, Drink" />
                </div>
                {options.length > 0 && (
                  <div>
                    <label className={labelClass}>Shown after choosing</label>
                    <div className="flex flex-wrap gap-2">
                      {options.map((option) => {
                        const on = catForm.optionIds.includes(option.id);
                        return (
                          <button
                            key={option.id}
                            type="button"
                            onClick={() =>
                              setCatForm({
                                ...catForm,
                                optionIds: on
                                  ? catForm.optionIds.filter((id) => id !== option.id)
                                  : [...catForm.optionIds, option.id],
                              })
                            }
                            className="px-3 py-1.5 rounded-xl text-xs font-bold border transition-all"
                            style={
                              on
                                ? { background: "#fef3c7", borderColor: "#f59e0b", color: "#92400e" }
                                : { background: "#fff", borderColor: "#e5e7eb", color: "#4b5563" }
                            }
                          >
                            {option.name}
                          </button>
                        );
                      })}
                    </div>
                    <p className="text-[11px] text-gray-400 mt-1.5">
                      {catForm.optionIds.length === 0
                        ? "No option picked — this section shows under every option."
                        : "Tap more than one to show this section under several options."}
                    </p>
                  </div>
                )}
                <label className="flex items-start gap-2.5 rounded-2xl border border-gray-200 bg-gray-50 px-3 py-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={catForm.hidden}
                    onChange={(e) => setCatForm({ ...catForm, hidden: e.target.checked })}
                    className="mt-0.5 w-4 h-4 accent-amber-500"
                  />
                  <span>
                    <span className="block text-xs font-bold text-gray-800">
                      🙈 Staff only — hide this section
                    </span>
                    <span className="block text-[11px] text-gray-500">
                      Customers never see this section or its dishes; staff can still put them on a
                      bill from the board.
                    </span>
                  </span>
                </label>

                <div className="flex gap-2">
                  <button className={btnPrimary} disabled={saving || !catForm.name.trim()} onClick={saveCategory}>
                    {saving ? "Saving…" : editingCat ? "Update" : "Add Category"}
                  </button>
                  {editingCat && (
                    <button className={btnSecondary} onClick={() => { setEditingCat(null); setCatForm({ name: "", icon: "🍽️", optionIds: [], hidden: false }); }}>
                      Cancel
                    </button>
                  )}
                </div>
              </div>

              {/* List */}
              <p className="text-xs text-gray-500">
                This is the order customers see. Use the arrows to move a category up or down.
              </p>
              <div className="space-y-2">
                {categories.map((cat, index) => (
                  <div key={cat.id} className="flex items-center gap-3 bg-white border border-gray-100 rounded-2xl px-4 py-3">
                    <span className="flex-1 font-semibold text-gray-800">
                      {cat.name}
                      {cat.hidden && (
                        <span className="ml-2 align-middle text-[10px] font-bold uppercase tracking-wide text-gray-500 bg-gray-100 rounded px-1">
                          staff only
                        </span>
                      )}
                      {options.length > 0 && (
                        <span className="ml-2 align-middle text-[10px] font-bold uppercase tracking-wide text-gray-400 border border-gray-200 rounded px-1">
                          {cat.optionIds.length === 0
                            ? "all options"
                            : cat.optionIds
                                .map(
                                  (id) =>
                                    options.find((option) => option.id === id)?.name ?? "option",
                                )
                                .join(" · ")}
                        </span>
                      )}
                    </span>
                    <span className="text-xs text-gray-400 hidden sm:inline">{menuItems.filter((i) => i.categoryId === cat.id).length} items</span>
                    <div className="flex flex-col">
                      <button
                        onClick={() => moveCategory(index, -1)}
                        disabled={index === 0 || moving}
                        aria-label={`Move ${cat.name} up`}
                        className="p-1 rounded-lg text-gray-400 hover:bg-gray-100 hover:text-gray-700 transition-all disabled:opacity-25 disabled:hover:bg-transparent"
                      >
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 15l7-7 7 7" />
                        </svg>
                      </button>
                      <button
                        onClick={() => moveCategory(index, 1)}
                        disabled={index === categories.length - 1 || moving}
                        aria-label={`Move ${cat.name} down`}
                        className="p-1 rounded-lg text-gray-400 hover:bg-gray-100 hover:text-gray-700 transition-all disabled:opacity-25 disabled:hover:bg-transparent"
                      >
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M19 9l-7 7-7-7" />
                        </svg>
                      </button>
                    </div>
                    <button onClick={() => startEditCat(cat)} className="p-1.5 rounded-lg hover:bg-amber-50 text-amber-600 transition-all">
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                      </svg>
                    </button>
                    <button
                      onClick={() => deleteCategory(cat.id)}
                      disabled={deleting === cat.id}
                      className="p-1.5 rounded-lg hover:bg-red-50 text-red-400 transition-all disabled:opacity-50"
                    >
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                      </svg>
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* ---- Items Tab ---- */}
          {tab === "items" && (
            <div className="space-y-5">
              <BulkItemImport categories={categories} onDone={onRefresh} />

              {/* Form */}
              <div className="bg-gray-50 rounded-2xl p-4 space-y-3">
                <h3 className="text-sm font-bold text-gray-700">{editingItem ? "Edit Item" : "Add Item"}</h3>
                <div>
                  <label className={labelClass}>Category</label>
                  <select
                    className={inputClass}
                    value={itemForm.categoryId}
                    onChange={(e) => setItemForm({ ...itemForm, categoryId: Number(e.target.value) })}
                  >
                    {categories.map((cat) => (
                      <option key={cat.id} value={cat.id}>{cat.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className={labelClass}>Item Name</label>
                  <input
                    className={inputClass}
                    value={itemForm.name}
                    onChange={(e) => setItemForm({ ...itemForm, name: e.target.value })}
                    placeholder="e.g. មឹកបំពងចំហ្យូប"
                  />
                </div>
                <div>
                  <label className={labelClass}>Description (optional)</label>
                  <input
                    className={inputClass}
                    value={itemForm.description}
                    onChange={(e) => setItemForm({ ...itemForm, description: e.target.value })}
                    placeholder="Short description"
                  />
                </div>
                <div>
                  <label className={labelClass}>Price (optional)</label>
                  <input
                    className={inputClass}
                    value={itemForm.price}
                    onChange={(e) => setItemForm({ ...itemForm, price: e.target.value })}
                    placeholder="e.g. $5 or ៥០០០រ"
                  />
                </div>
                <div>
                  <label className={labelClass}>Image (upload or paste URL)</label>
                  <label className="flex items-center justify-center gap-2 w-full border border-dashed border-amber-300 bg-amber-50/50 hover:bg-amber-50 text-amber-800 rounded-xl px-4 py-3 text-sm font-semibold cursor-pointer transition-all">
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v2a2 2 0 002 2h12a2 2 0 002-2v-2M12 12V4m0 0L8 8m4-4l4 4" />
                    </svg>
                    Upload photo (saved as base64)
                    <input type="file" accept="image/*" className="hidden" onChange={handleImageUpload} />
                  </label>
                  <input
                    className={`${inputClass} mt-2`}
                    value={itemForm.imageUrl.startsWith("data:") ? "" : itemForm.imageUrl}
                    onChange={(e) => setItemForm({ ...itemForm, imageUrl: e.target.value })}
                    placeholder="…or paste image URL https://..."
                  />
                  <p className="text-[11px] text-gray-400 mt-1.5">
                    No photo? The restaurant logo is shown on the card instead.
                  </p>
                  {itemForm.imageUrl && (
                    <div className="mt-2 flex items-center gap-3">
                      <div className="w-16 h-16 rounded-xl overflow-hidden border border-gray-200 bg-white flex items-center justify-center">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={itemForm.imageUrl} alt="preview" className="w-full h-full object-contain" />
                      </div>
                      <button type="button" onClick={() => setItemForm({ ...itemForm, imageUrl: "" })} className="text-xs text-red-500 hover:text-red-700 font-semibold">
                        Remove image
                      </button>
                      {itemForm.imageUrl.startsWith("data:") && (
                        <span className="text-xs text-green-600 font-medium">Embedded · ~{Math.round(itemForm.imageUrl.length / 1024)} KB</span>
                      )}
                    </div>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    id="available"
                    checked={itemForm.available}
                    onChange={(e) => setItemForm({ ...itemForm, available: e.target.checked })}
                    className="w-4 h-4 accent-amber-500"
                  />
                  <label htmlFor="available" className="text-sm text-gray-700 font-medium">Available</label>
                </div>
                <div className="flex items-start gap-2">
                  <input
                    type="checkbox"
                    id="hidden-item"
                    checked={itemForm.hidden}
                    onChange={(e) => setItemForm({ ...itemForm, hidden: e.target.checked })}
                    className="w-4 h-4 mt-0.5 accent-amber-500"
                  />
                  <label htmlFor="hidden-item" className="text-sm text-gray-700 font-medium leading-snug">
                    Staff only — hidden from customers
                    <span className="block text-xs text-gray-400 font-normal">
                      Never appears on the menu or ordering page. Staff can still put it on a table&apos;s bill.
                    </span>
                  </label>
                </div>
                <div className="flex gap-2">
                  <button className={btnPrimary} disabled={saving || !itemForm.name.trim()} onClick={saveItem}>
                    {saving ? "Saving…" : editingItem ? "Update Item" : "Add Item"}
                  </button>
                  {editingItem && (
                    <button className={btnSecondary} onClick={() => {
                      setEditingItem(null);
                      setItemForm({ categoryId: categories[0]?.id ?? 0, name: "", description: "", price: "", imageUrl: "", available: true, hidden: false });
                    }}>
                      Cancel
                    </button>
                  )}
                </div>
              </div>

              {/* Items List — drag the grip to set the order */}
              <div className="space-y-2">
                {categories.map((cat) => {
                  const catItems = menuItems.filter((i) => i.categoryId === cat.id);
                  if (catItems.length === 0) return null;
                  return (
                    <div key={cat.id}>
                      <div className="flex items-baseline justify-between mt-3 mb-2">
                        <p className="text-xs font-bold text-gray-400 uppercase tracking-widest">
                          {cat.name}
                          {cat.hidden && (
                            <span className="ml-2 text-[10px] font-bold text-gray-500 bg-gray-100 rounded px-1">
                              staff only
                            </span>
                          )}
                        </p>
                        {catItems.length > 1 && (
                          <span className="text-[11px] text-gray-400">drag ⠿ to reorder</span>
                        )}
                      </div>
                      <SortableItems
                        items={catItems}
                        deletingId={deleting}
                        onReorder={reorderItems}
                        onEdit={startEditItem}
                        onDelete={deleteItem}
                        onDuplicate={(item) => {
                          setCopyDone(null);
                          setCopyItem(item);
                        }}
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Copy a dish into another category */}
      {copyItem && (
        <div
          className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center px-0 sm:px-4"
          style={{ background: "rgba(0,0,0,0.5)" }}
          onClick={() => setCopyItem(null)}
        >
          <div
            className="w-full sm:max-w-sm bg-white rounded-t-3xl sm:rounded-3xl p-5"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h3 className="font-bold text-gray-900">Copy dish</h3>
                <p className="text-[11px] text-gray-400 truncate">
                  {copyItem.name} → pick the category it should also appear in
                </p>
              </div>
              <button
                onClick={() => setCopyItem(null)}
                className="w-8 h-8 shrink-0 rounded-full bg-gray-100 text-gray-500"
              >
                ✕
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2 mt-4">
              {categories.map((category) => {
                const isHome = category.id === copyItem.categoryId;
                return (
                  <button
                    key={category.id}
                    disabled={saving}
                    onClick={() => duplicateItem(copyItem, category.id)}
                    className={`py-3 px-2 rounded-2xl text-xs font-bold border text-center disabled:opacity-50 ${
                      isHome
                        ? "border-gray-200 bg-gray-50 text-gray-500"
                        : "border-amber-200 bg-white text-gray-800"
                    }`}
                  >
                    {category.name}
                    {isHome && <span className="block text-[10px] font-normal text-gray-400">same category</span>}
                  </button>
                );
              })}
            </div>

            <p className="text-[10px] text-gray-400 mt-3 text-center">
              The copy keeps the name, price, photo and staff-only flag and lands at the end of the
              category. The original stays where it is.
            </p>
          </div>
        </div>
      )}

      {copyDone && (
        <div className="fixed bottom-4 left-0 right-0 z-[70] flex justify-center px-4">
          <p className="bg-gray-900 text-white text-xs font-bold px-4 py-2.5 rounded-full shadow-lg">
            {copyDone}
          </p>
        </div>
      )}
    </div>
  );
}
