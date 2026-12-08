"use client";

import type { RestaurantInfo } from "@/types/menu";

/** Bottom of the customer view: contact info, WiFi password and free text. */
export default function RestaurantFooter({ info }: { info: RestaurantInfo | null }) {
  if (!info) return null;
  const hasContent =
    info.logoUrl || info.subtitle || info.wifiPassword || info.phone || info.locationUrl || info.telegramUrl || info.footerNote;
  if (!hasContent) return null;

  return (
    <footer className="px-4 mt-10 max-w-2xl mx-auto">
      <div className="bg-white rounded-2xl p-5 shadow-sm">
        {info.logoUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={info.logoUrl} alt="" className="mx-auto mb-3 max-h-14 w-auto object-contain opacity-80" />
        )}
        {info.name && <h2 className="text-center font-bold text-gray-800 text-sm">{info.name}</h2>}
        {info.subtitle && <p className="text-center text-gray-500 text-xs mt-1">{info.subtitle}</p>}

        {info.wifiPassword && (
          <div className="mt-4 rounded-xl bg-gray-50 px-4 py-3 flex items-center gap-3">
            <svg className="w-5 h-5 text-amber-600 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8.111 16.404a5.5 5.5 0 017.778 0M12 20h.01m-7.08-7.071c3.904-3.905 10.236-3.905 14.14 0M1.394 9.393c5.857-5.857 15.355-5.857 21.213 0" />
            </svg>
            <div>
              <p className="text-[10px] uppercase tracking-wide text-gray-400 font-bold">WiFi password</p>
              <p className="font-mono text-sm font-bold text-gray-800">{info.wifiPassword}</p>
            </div>
          </div>
        )}

        {(info.phone || info.locationUrl || info.telegramUrl) && (
          <div className="mt-3 flex flex-wrap gap-2 justify-center">
            {info.phone && (
              <a href={`tel:${info.phone}`} className="px-3 py-2 rounded-xl bg-gray-50 text-xs font-semibold text-gray-700">
                📞 {info.phone}
              </a>
            )}
            {info.locationUrl && (
              <a
                href={info.locationUrl}
                target="_blank"
                rel="noreferrer"
                className="px-3 py-2 rounded-xl bg-gray-50 text-xs font-semibold text-gray-700"
              >
                📍 Directions
              </a>
            )}
            {info.telegramUrl && (
              <a
                href={info.telegramUrl}
                target="_blank"
                rel="noreferrer"
                className="px-3 py-2 rounded-xl bg-gray-50 text-xs font-semibold text-gray-700"
              >
                ✈️ Telegram
              </a>
            )}
          </div>
        )}

        {info.footerNote && (
          <p className="mt-4 text-center text-[11px] text-gray-400 leading-relaxed whitespace-pre-line">
            {info.footerNote}
          </p>
        )}
      </div>
    </footer>
  );
}
