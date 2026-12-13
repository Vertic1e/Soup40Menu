/**
 * The paper receipt — one component used by /admin/receipt/<id> and by the bills
 * board, which prints it in place after charging (no extra tab).
 *
 * The paper width comes from Admin → Menu → Info (58 mm for small thermal
 * printers, 80 mm for the standard ones) and drives both the `@page` rule and
 * the width of the sheet, so the text sits inside the printable area instead of
 * running off the edge of a narrow roll.
 */
export type ReceiptLine = {
  id: number;
  name: string;
  quantity: number;
  unitPriceCents: number;
};

export type ReceiptOrder = {
  id: number;
  tableNumber: string;
  totalCents: number;
  exchangeRate: number;
  createdAt: string | null;
  paidAt: string | null;
  discountPercent: number;
  discountCents: number;
  items: ReceiptLine[];
};

export type ReceiptRestaurant = {
  name: string;
  subtitle: string | null;
  phone: string | null;
  receiptWidth?: number;
} | null;

function usd(cents: number): string {
  return `$${(cents / 100).toFixed(2)}`;
}

function khr(cents: number, rate: number): string {
  const value = Math.round((cents / 100) * rate);
  return `${value.toLocaleString("en-US")}៛`;
}

export default function ReceiptPaper({
  order,
  restaurant,
  rate,
}: {
  order: ReceiptOrder;
  restaurant: ReceiptRestaurant;
  rate: number;
}) {
  const narrow = restaurant?.receiptWidth === 58;
  const paper = narrow ? 58 : 80;
  // Thermal printers cannot print edge to edge: a 58 mm roll prints about
  // 48 mm, an 80 mm roll about 72 mm. The sheet is exactly that wide and the
  // page margin matches, so nothing is ever clipped on the right.
  const margin = narrow ? 5 : 4;
  const content = narrow ? 48 : 72;

  // A narrow roll needs bigger type to stay legible.
  const font = {
    title: narrow ? 16 : 16,
    sub: narrow ? 11 : 10,
    meta: narrow ? 11.5 : 10.5,
    small: narrow ? 10 : 9,
    item: narrow ? 13 : 11,
    itemPrice: narrow ? 11.5 : 10,
    line: narrow ? 12.5 : 11.5,
    total: narrow ? 20 : 16,
    thanks: narrow ? 11.5 : 10.5,
  };

  const when = new Date(order.paidAt ?? order.createdAt ?? Date.now());

  return (
    <article
      className="receipt bg-white text-gray-900"
      style={{
        width: `${content}mm`,
        maxWidth: "100%",
        margin: "0 auto",
        padding: narrow ? "4mm 0" : "5mm 0",
        // long dish names wrap instead of pushing the price off the paper
        overflowWrap: "anywhere",
      }}
    >
      <header style={{ textAlign: "center" }}>
        <h1 style={{ fontSize: font.title, fontWeight: 900, lineHeight: 1.15, margin: 0 }}>
          {restaurant?.name ?? "Restaurant"}
        </h1>
        {restaurant?.subtitle && (
          <p style={{ fontSize: font.sub, color: "#6b7280", margin: "1mm 0 0" }}>{restaurant.subtitle}</p>
        )}
        {restaurant?.phone && (
          <p style={{ fontSize: font.sub, color: "#6b7280", margin: 0 }}>{restaurant.phone}</p>
        )}
      </header>

      <div className="border-t border-dashed border-gray-300" style={{ margin: "2mm 0" }} />

      <div style={{ display: "flex", justifyContent: "space-between", fontSize: font.meta }}>
        <span style={{ fontWeight: 700 }}>Table {order.tableNumber}</span>
        <span>Bill #{order.id}</span>
      </div>
      <p style={{ fontSize: font.small, color: "#6b7280", margin: 0 }}>
        {when.toLocaleString("en-GB", {
          day: "2-digit",
          month: "short",
          year: "numeric",
          hour: "2-digit",
          minute: "2-digit",
        })}
      </p>

      <div className="border-t border-dashed border-gray-300" style={{ margin: "2mm 0" }} />

      <div>
        {order.items.map((item) => (
          <div key={item.id} style={{ display: "flex", gap: "2mm", marginBottom: "2mm" }}>
            <span style={{ fontSize: font.item, fontWeight: 800, flexShrink: 0, minWidth: "5mm" }}>
              {item.quantity}×
            </span>
            <div style={{ flex: 1, minWidth: 0 }}>
              <p style={{ fontSize: font.item, fontWeight: 600, lineHeight: 1.2, margin: 0 }}>{item.name}</p>
              <p style={{ fontSize: font.itemPrice, color: "#6b7280", margin: 0 }}>
                {usd(item.unitPriceCents)} · {khr(item.unitPriceCents, rate)}
              </p>
            </div>
            <span style={{ fontSize: font.item, flexShrink: 0, whiteSpace: "nowrap" }}>
              {usd(item.unitPriceCents * item.quantity)}
            </span>
          </div>
        ))}
      </div>

      <div className="border-t border-dashed border-gray-300" style={{ margin: "2mm 0" }} />

      {order.discountCents > 0 && (
        <>
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: font.line, color: "#4b5563" }}>
            <span>Subtotal</span>
            <span>{usd(order.totalCents + order.discountCents)}</span>
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: font.line, color: "#4b5563" }}>
            <span>Discount {order.discountPercent}%</span>
            <span>−{usd(order.discountCents)}</span>
          </div>
          <div className="border-t border-dashed border-gray-300" style={{ margin: "2mm 0" }} />
        </>
      )}

      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
        <span style={{ fontSize: font.total - 4, fontWeight: 900, letterSpacing: "0.02em" }}>TOTAL</span>
        <span style={{ fontSize: font.total, fontWeight: 900 }}>{usd(order.totalCents)}</span>
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", fontSize: font.line, color: "#4b5563" }}>
        <span>In riel</span>
        <span>{khr(order.totalCents, rate)}</span>
      </div>
      <p style={{ fontSize: font.small, color: "#9ca3af", margin: "1mm 0 0" }}>
        Rate 1 USD = {rate.toLocaleString("en-US")} ៛
      </p>

      <div className="border-t border-dashed border-gray-300" style={{ margin: "2mm 0" }} />
      <p style={{ textAlign: "center", fontSize: font.thanks, fontWeight: 600, margin: 0 }}>
        Thank you — please come again!
      </p>

      <style>{`
        @page { size: ${paper}mm auto; margin: ${margin}mm; }
        @media print {
          html, body {
            background: #fff !important;
            margin: 0 !important;
            padding: 0 !important; /* keeps safe-area padding out of the job */
          }
          .receipt {
            width: ${content}mm !important;
            max-width: none !important;
            padding: 0 !important;
            margin: 0 !important;
            box-shadow: none !important;
          }
        }
      `}</style>
    </article>
  );
}
