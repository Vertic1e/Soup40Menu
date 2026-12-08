import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "./globals.css";

import { getRestaurant } from "@/lib/store";

export const viewport: Viewport = { themeColor: "#f5f0eb" };

export async function generateMetadata(): Promise<Metadata> {
  const info = await getRestaurant();
  const name = info?.name ?? "Restaurant Menu";
  return {
    title: `${name} — Menu`,
    description: info?.subtitle ?? `The current menu at ${name}.`,
    openGraph: {
      title: `${name} — Menu`,
      description: info?.subtitle ?? `The current menu at ${name}.`,
      type: "website",
    },
    appleWebApp: { capable: true, statusBarStyle: "default" },
  };
}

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
      </body>
    </html>
  );
}
