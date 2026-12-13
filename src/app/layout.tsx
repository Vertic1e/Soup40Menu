import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "./globals.css";

import PwaRegister from "@/components/PwaRegister";

export const viewport: Viewport = {
  themeColor: "#f59e0b",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

/**
 * Static on purpose: the root layout is also used by /_not-found, which is
 * prerendered at build time. Querying the database here made `next build`
 * fail on a fresh deploy where the tables did not exist yet. The real
 * restaurant name is resolved per request in app/page.tsx.
 */
export const metadata: Metadata = {
  title: "Restaurant Menu",
  description: "Digital menu",
  manifest: "/manifest.webmanifest",
  applicationName: "Soup 40",
  appleWebApp: {
    capable: true,
    title: "Soup 40",
    statusBarStyle: "default",
  },
  icons: {
    icon: [
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: "/icons/apple-touch-icon.png",
  },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Noto+Sans+Khmer:wght@400;600;700;900&family=Inter:wght@400;500;600;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="antialiased" style={{ background: "#f5f0eb", fontFamily: "'Inter', 'Noto Sans Khmer', sans-serif" }}>
        {children}
        <PwaRegister />
      </body>
    </html>
  );
}
