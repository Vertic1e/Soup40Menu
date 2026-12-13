"use client";

import { useEffect } from "react";
import type { MenuItem, Category } from "@/types/menu";
import { DISH_PLACEHOLDER, PLACEHOLDER_BG } from "@/lib/brand";

interface Props {
  item: MenuItem;
  category: Category | null;
  onClose: () => void;
}

export default function ItemLightbox({ item, category, onClose }: Props) {
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", handler);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", handler);
      document.body.style.overflow = "";
    };
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col items-center justify-center"
      style={{ background: "rgba(0,0,0,0.65)", backdropFilter: "blur(8px)" }}
      onClick={onClose}
    >
      {/* Close button */}
      <button
        onClick={onClose}
        className="absolute top-6 right-6 w-12 h-12 rounded-full bg-white/80 backdrop-blur flex items-center justify-center text-gray-700 hover:bg-white transition-all shadow-lg z-10"
      >
        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M6 18L18 6M6 6l12 12" />
        </svg>
      </button>

      {/* Image */}
      <div
        className="relative w-72 h-72 sm:w-96 sm:h-96"
        onClick={(e) => e.stopPropagation()}
      >
        {item.imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={item.imageUrl}
            alt={item.name}
            className="w-full h-full object-contain rounded-3xl"
          />
        ) : (
          <div
            className="w-full h-full rounded-3xl flex items-center justify-center p-8"
            style={{ background: PLACEHOLDER_BG }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={DISH_PLACEHOLDER} alt="" className="w-full h-full object-contain" />
          </div>
        )}
      </div>

      {/* Info card */}
      <div
        className="mt-6 mx-6 w-full max-w-sm rounded-2xl px-6 py-5 text-center"
        style={{ background: "rgba(237,233,227,0.92)", backdropFilter: "blur(4px)" }}
        onClick={(e) => e.stopPropagation()}
      >
        {category && (
          <div className="flex justify-center mb-3">
            <span
              className="px-4 py-1 rounded-full text-xs font-bold tracking-wide uppercase"
              style={{ background: "#c9a84c", color: "#fff" }}
            >
              {category.name}
            </span>
          </div>
        )}
        <h2
          className="text-2xl font-black"
          style={{ fontFamily: "'Noto Sans Khmer', sans-serif", color: "#1a1a1a" }}
        >
          {item.name}
        </h2>
        {item.description && (
          <p className="text-gray-500 text-sm mt-2">{item.description}</p>
        )}
      </div>
    </div>
  );
}
