"use client";

import type { RestaurantInfo } from "@/types/menu";

function FooterRow({
  icon,
  label,
  href,
  external,
  children,
}: {
  icon: React.ReactNode;
  label: string;
  href?: string;
  external?: boolean;
  children: React.ReactNode;
}) {
  const content = (
    <>
      <span className="w-5 h-5 text-amber-600 shrink-0 flex items-center justify-center">{icon}</span>
      <div className="min-w-0">
        <p className="text-[10px] uppercase tracking-wide text-gray-400 font-bold">{label}</p>
        <p className="text-sm font-bold text-gray-800 truncate">{children}</p>
      </div>
    </>
  );

  const className = "rounded-xl bg-gray-50 px-4 py-3 flex items-center gap-3";

  if (!href) return <div className={className}>{content}</div>;

  return (
    <a
      href={href}
      {...(external ? { target: "_blank", rel: "noreferrer" } : {})}
      className={`${className} hover:bg-gray-100 transition`}
    >
      {content}
    </a>
  );
}

/** Bottom of the customer view: contact info, WiFi password and free text. */
export default function RestaurantFooter({ info }: { info: RestaurantInfo | null }) {
  if (!info) return null;
  const hasContent =
    info.wifiPassword || info.phone || info.locationUrl || info.telegramUrl || info.footerNote;
  if (!hasContent) return null;

  return (
    <footer className="px-4 mt-10 max-w-2xl mx-auto">
      <div className="bg-white rounded-2xl p-5 shadow-sm">
        <div className="space-y-2">
          {info.wifiPassword && (
            <FooterRow
              label="WiFi password"
              icon={
                <svg className="w-full h-full" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8.111 16.404a5.5 5.5 0 017.778 0M12 20h.01m-7.08-7.071c3.904-3.905 10.236-3.905 14.14 0M1.394 9.393c5.857-5.857 15.355-5.857 21.213 0" />
                </svg>
              }
            >
              <span className="font-mono">{info.wifiPassword}</span>
            </FooterRow>
          )}

          {info.phone && (
            <FooterRow
              label="Phone"
              href={`tel:${info.phone.replace(/\s+/g, "")}`}
              icon={
                <svg className="w-full h-full" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 5a2 2 0 012-2h2.28a1 1 0 01.95.68l1.1 3.29a1 1 0 01-.45 1.18l-1.5.9a12.05 12.05 0 005.66 5.66l.9-1.5a1 1 0 011.18-.45l3.29 1.1a1 1 0 01.68.95V19a2 2 0 01-2 2h-1C9.72 21 3 14.28 3 6V5z" />
                </svg>
              }
            >
              {info.phone}
            </FooterRow>
          )}

          {info.locationUrl && (
            <FooterRow
              label="Location"
              href={info.locationUrl}
              external
              icon={
                <svg className="w-full h-full" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 16.657L13.414 20.9a2 2 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
                </svg>
              }
            >
              Open directions
            </FooterRow>
          )}

          {info.telegramUrl && (
            <FooterRow
              label="Telegram"
              href={info.telegramUrl}
              external
              icon={
                <svg className="w-full h-full" fill="currentColor" viewBox="0 0 24 24">
                  <path d="M11.944 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0a12 12 0 0 0-.056 0zm4.962 7.224c.1-.002.321.023.465.14a.506.506 0 0 1 .171.325c.016.093.036.306.02.472-.18 1.898-.962 6.502-1.36 8.627-.168.9-.499 1.201-.82 1.23-.696.065-1.225-.46-1.9-.902-1.056-.693-1.653-1.124-2.678-1.8-1.185-.78-.417-1.21.258-1.91.177-.184 3.247-2.977 3.307-3.23.007-.032.014-.15-.056-.212s-.174-.041-.249-.024c-.106.024-1.793 1.14-5.061 3.345-.48.33-.913.49-1.302.48-.428-.008-1.252-.241-1.865-.44-.752-.245-1.349-.374-1.297-.789.027-.216.325-.437.893-.663 3.498-1.524 5.83-2.529 6.998-3.014 3.332-1.386 4.025-1.627 4.476-1.635z" />
                </svg>
              }
            >
              {info.telegramUrl.replace(/^https?:\/\/(t\.me|telegram\.me)\//i, "@").replace(/\/$/, "")}
            </FooterRow>
          )}
        </div>

        {info.footerNote && (
          <p className="mt-4 text-center text-[11px] text-gray-400 leading-relaxed whitespace-pre-line">
            {info.footerNote}
          </p>
        )}
      </div>
    </footer>
  );
}
