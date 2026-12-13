import type { MetadataRoute } from "next";

/**
 * Installable app: add to the home screen and it opens full screen (no browser
 * bars) on Android and iOS, straight on the staff board.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Soup 40 — Menu, Orders & Kitchen",
    short_name: "Soup 40",
    description: "Table ordering, kitchen display and receipts.",
    id: "/admin",
    start_url: "/admin",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#f5f0eb",
    theme_color: "#f59e0b",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Bills", short_name: "Bills", url: "/admin" },
      { name: "Kitchen", short_name: "Kitchen", url: "/kitchen" },
      { name: "Menu editor", short_name: "Menu", url: "/admin/menu" },
      { name: "Tables & QR", short_name: "Tables", url: "/admin/tables" },
    ],
  };
}
