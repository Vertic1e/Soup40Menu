import QRCode from "qrcode";
import { headers } from "next/headers";
import type { Metadata } from "next";

import PrintButton from "@/components/PrintButton";
import { getRestaurant } from "@/lib/store";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Menu QR code",
  robots: { index: false, follow: false },
};

async function resolveSiteUrl(): Promise<string> {
  const configured = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (configured) return configured.replace(/\/+$/, "");
  const headerList = await headers();
  const host =
    headerList.get("x-forwarded-host") ?? headerList.get("host") ?? "localhost:3000";
  const proto = headerList.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

/** Printable QR poster: open /qr on the deployed site and hit print. */
export default async function QrPage() {
  const [restaurant, siteUrl] = await Promise.all([getRestaurant(), resolveSiteUrl()]);
  const svg = await QRCode.toString(siteUrl, {
    type: "svg",
    margin: 1,
    width: 480,
    color: { dark: "#1a1a1a", light: "#00000000" },
  });

  return (
    <main className="min-h-screen flex flex-col items-center justify-center gap-8 px-6 py-12" style={{ background: "#f5f0eb" }}>
      <div className="bg-white rounded-[2rem] shadow-xl px-10 py-12 max-w-sm w-full text-center">
        <p className="text-xs uppercase tracking-[0.25em] text-amber-700 font-bold mb-2">Scan me</p>
        <h1 className="text-2xl font-black text-gray-900 mb-1">{restaurant?.name ?? "Our menu"}</h1>
        <p className="text-gray-500 text-sm mb-6">{restaurant?.subtitle ?? "Digital menu · updates in real time"}</p>

        <div className="mx-auto w-full max-w-[280px]">
          {/* eslint-disable-next-line react/no-danger */}
          <div dangerouslySetInnerHTML={{ __html: svg }} />
        </div>

        <p className="mt-6 text-gray-700 text-sm font-semibold">Point your phone camera here</p>
        <p className="text-gray-400 text-xs mt-1 break-all">{siteUrl}</p>
      </div>

      <div className="flex items-center gap-3 print:hidden">
        <PrintButton />
        <a
          href="/api/qr?format=png"
          className="px-6 py-3 rounded-full bg-white text-gray-800 text-sm font-semibold shadow-md hover:shadow-lg transition"
        >
          Download PNG
        </a>
      </div>
      <p className="text-gray-400 text-xs max-w-sm text-center print:hidden">
        Tip: print on A5 or A4, laminate it, and place it on each table. The QR stays valid forever — the menu updates behind it.
      </p>
    </main>
  );
}
