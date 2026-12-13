"use client";

import { useState, useEffect, useCallback } from "react";
import type { RestaurantInfo, Category, MenuItem } from "@/types/menu";
import ItemLightbox from "@/components/ItemLightbox";
import { DISH_PLACEHOLDER } from "@/lib/brand";
import RestaurantFooter from "@/components/RestaurantFooter";

export default function MenuPage() {
  const [info, setInfo] = useState<RestaurantInfo | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [activeCategory, setActiveCategory] = useState<number | null>(null);
  const [selectedItem, setSelectedItem] = useState<MenuItem | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchAll = useCallback(async () => {
    try {
      const [infoRes, catsRes, itemsRes] = await Promise.all([
        fetch("/api/restaurant"),
        fetch("/api/categories", { cache: "no-store" }),
        fetch("/api/menu-items", { cache: "no-store" }),
      ]);
      const infoData = await infoRes.json();
      const catsData: Category[] = await catsRes.json();
      const itemsData: MenuItem[] = await itemsRes.json();
      setInfo(infoData);
      setCategories(catsData);
      setMenuItems(itemsData.filter((item) => !item.hidden));
      // Keep the open tab if it is still on the menu; if staff just hid it (or
      // it was deleted), fall back to the first section instead of a blank page.
      setActiveCategory((current) =>
        current !== null && catsData.some((category) => category.id === current)
          ? current
          : (catsData[0]?.id ?? null),
      );
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, [activeCategory]);

  useEffect(() => {
    fetchAll();
  }, []);// eslint-disable-line react-hooks/exhaustive-deps

  const filteredItems = menuItems.filter(
    (item) => item.categoryId === activeCategory && item.available
  );

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ background: "#f5f0eb" }}>
        <div className="text-center">
          <div className="inline-block w-10 h-10 border-4 border-amber-400 border-t-transparent rounded-full animate-spin mb-4"></div>
          <p className="text-gray-500 font-medium">Loading menu…</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen" style={{ background: "#f5f0eb" }}>
      {/* Header */}
      <header className="pt-10 pb-6 px-6 text-center relative">
        {/* Restaurant name */}
        <h1
          className="text-3xl font-black leading-tight mb-2 max-w-2xl mx-auto"
          style={{ fontFamily: "'Noto Sans Khmer', sans-serif", fontWeight: 900, color: "#1a1a1a" }}
        >
          {info?.name ?? "Restaurant Menu"}
        </h1>
        {info?.subtitle && (
          <p className="text-gray-500 text-sm mt-1 mb-0.5" style={{ fontFamily: "'Noto Sans Khmer', sans-serif" }}>
            {info.subtitle}
          </p>
        )}
        {info?.phone && (
          <p className="text-gray-600 text-sm font-medium">{info.phone}</p>
        )}

        {/* Social icons */}
        <div className="flex items-center justify-center gap-3 mt-5">
          {info?.telegramUrl && (
            <a
              href={info.telegramUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="w-12 h-12 rounded-full flex items-center justify-center shadow-md transition-transform hover:scale-110"
              style={{ background: "#0088cc" }}
            >
              <svg className="w-6 h-6 text-white fill-white" viewBox="0 0 24 24">
                <path d="M11.944 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0a12 12 0 0 0-.056 0zm4.962 7.224c.1-.002.321.023.465.14a.506.506 0 0 1 .171.325c.016.093.036.306.02.472-.18 1.898-.962 6.502-1.36 8.627-.168.9-.499 1.201-.82 1.23-.696.065-1.225-.46-1.9-.902-1.056-.693-1.653-1.124-2.678-1.8-1.185-.78-.417-1.21.258-1.91.177-.184 3.247-2.977 3.307-3.23.007-.032.014-.15-.056-.212s-.174-.041-.249-.024c-.106.024-1.793 1.14-5.061 3.345-.48.33-.913.49-1.302.48-.428-.008-1.252-.241-1.865-.44-.752-.245-1.349-.374-1.297-.789.027-.216.325-.437.893-.663 3.498-1.524 5.83-2.529 6.998-3.014 3.332-1.386 4.025-1.627 4.476-1.635z"/>
              </svg>
            </a>
          )}
          {info?.locationUrl && (
            <a
              href={info.locationUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="w-12 h-12 rounded-full flex items-center justify-center shadow-md transition-transform hover:scale-110"
              style={{ background: "#fff" }}
            >
              <svg className="w-6 h-6" viewBox="0 0 24 24" fill="none">
                <path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7z" fill="#e53e3e" />
                <circle cx="12" cy="9" r="2.5" fill="white" />
              </svg>
            </a>
          )}
          {info?.wifiPassword && (
            <div
              className="w-12 h-12 rounded-full flex items-center justify-center shadow-md cursor-default"
              style={{ background: "#fff" }}
              title={`WiFi: ${info.wifiPassword}`}
            >
              <svg className="w-6 h-6 text-gray-700" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8.111 16.404a5.5 5.5 0 017.778 0M12 20h.01m-7.08-7.071c3.904-3.905 10.236-3.905 14.14 0M1.394 9.393c5.857-5.857 15.355-5.857 21.213 0" />
              </svg>
            </div>
          )}
        </div>
      </header>

      {/* Category Tabs */}
      <div className="px-6 mb-6">
        <div
          className="flex max-w-md mx-auto rounded-2xl p-1.5 gap-1"
          style={{ background: "#ece8e1" }}
        >
          {categories.map((cat) => (
            <button
              key={cat.id}
              onClick={() => setActiveCategory(cat.id)}
              className="flex-1 flex items-center justify-center py-3 px-4 rounded-xl text-sm font-semibold transition-all"
              style={
                activeCategory === cat.id
                  ? { background: "#f59e0b", color: "#fff", boxShadow: "0 4px 12px rgba(245,158,11,0.35)" }
                  : { background: "transparent", color: "#6b7280" }
              }
            >
              {cat.name}
            </button>
          ))}
        </div>
      </div>

      {/* Menu Grid */}
      <main className="px-4 pb-16">
        {filteredItems.length === 0 ? (
          <div className="text-center py-20">
            <p className="text-gray-400 text-lg">No items in this category yet.</p>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-x-4 gap-y-12 max-w-2xl mx-auto">
            {filteredItems.map((item) => (
              <button
                key={item.id}
                onClick={() => setSelectedItem(item)}
                className="flex flex-col items-center text-center group"
              >
                <div
                  className="w-full aspect-[4/3] rounded-3xl overflow-hidden mb-3 relative"
                  style={{ background: "#ede9e3" }}
                >
                  {item.imageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={item.imageUrl}
                      alt={item.name}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                  ) : (
                    // No photo of its own: the restaurant logo instead of an emoji.
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={DISH_PLACEHOLDER}
                      alt=""
                      className="w-full h-full object-contain p-4"
                    />
                  )}
                </div>
                <p
                  className="font-bold text-base leading-tight"
                  style={{ fontFamily: "'Noto Sans Khmer', sans-serif", color: "#1a1a1a" }}
                >
                  {item.name}
                </p>
              </button>
            ))}
          </div>
        )}
      </main>

      <RestaurantFooter info={info} />

      {/* Item Lightbox */}
      {selectedItem && (
        <ItemLightbox
          item={selectedItem}
          category={categories.find((c) => c.id === selectedItem.categoryId) ?? null}
          onClose={() => setSelectedItem(null)}
        />
      )}

    </div>
  );
}
