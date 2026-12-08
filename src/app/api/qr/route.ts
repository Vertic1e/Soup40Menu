import QRCode from "qrcode";

export const dynamic = "force-dynamic";

/** Prefer an explicit public URL, otherwise fall back to the request host. */
function siteUrl(req: Request): string {
  const configured = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (configured) return configured.replace(/\/+$/, "");
  const url = new URL(req.url);
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host") ?? url.host;
  const proto = req.headers.get("x-forwarded-proto") ?? url.protocol.replace(":", "");
  return `${proto}://${host}`;
}

/**
 * GET /api/qr            → PNG of the menu URL (1024px, print-ready)
 * GET /api/qr?format=svg → vector version
 * GET /api/qr?url=...    → QR pointing at any URL
 */
export async function GET(req: Request) {
  const params = new URL(req.url).searchParams;
  const target = params.get("url")?.trim() || siteUrl(req);
  const format = params.get("format") === "svg" ? "svg" : "png";

  const options = {
    margin: 2,
    width: 1024,
    color: { dark: "#1a1a1a", light: "#ffffff" },
  };

  if (format === "svg") {
    const svg = await QRCode.toString(target, { ...options, type: "svg" });
    return new Response(svg, {
      headers: {
        "content-type": "image/svg+xml",
        "cache-control": "public, max-age=3600",
      },
    });
  }

  const png = await QRCode.toBuffer(target, { ...options, type: "png" });
  return new Response(new Uint8Array(png), {
    headers: {
      "content-type": "image/png",
      "cache-control": "public, max-age=3600",
      "content-disposition": 'inline; filename="menu-qr.png"',
    },
  });
}
