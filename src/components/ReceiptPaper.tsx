/**
 * The paper receipt — one component used by /admin/receipt/<id> and by the bills
 * board, which prints it in place after charging (no extra tab).
 *
 * The paper width comes from Admin → Menu → Info (58 mm for small thermal
 * printers, 80 mm for the standard ones) and drives the `@page` rule, so the
 * browser's print dialog is already set up for the right roll.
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
  const width = restaurant?.receiptWidth === 58 ? 58 : 80;
  const when = new Date(order.paidAt ?? order.createdAt ?? Date.now());

  return (
    <article
      className="receipt bg-white px-4 py-5 text-gray-900"
      style={{ width: `${width}mm`, maxWidth: "100%", margin: "0 auto" }}
    >
      <header className="text-center">
        <h1 className="text-base font-black leading-tight">{restaurant?.name ?? "Restaurant"}</h1>
        {restaurant?.subtitle && <p className="text-[10px] text-gray-500">{restaurant.subtitle}</p>}
        {restaurant?.phone && <p className="text-[10px] text-gray-500">{restaurant.phone}</p>}
      </header>

      <div className="border-t border-dashed border-gray-300 my-2" />

      <div className="flex justify-between text-[11px]">
        <span className="font-bold">Table {order.tableNumber}</span>
        <span>Bill #{order.id}</span>
      </div>
      <p className="text-[10px] text-gray-500">
        {when.toLocaleString("en-GB", {
          day: "2-digit",
          month: "short",
          year: "numeric",
          hour: "2-digit",
          minute: "2-digit",
        })}
      </p>

      <div className="border-t border-dashed border-gray-300 my-2" />

      <table className="w-full text-[11px]">
        <tbody>
          {order.items.map((item) => (
            <tr key={item.id} className="align-top">
              <td className="py-0.5 pr-1 w-5 align-top">{item.quantity}×</td>
              <td className="py-0.5">
                {item.name}
                <span className="block text-[9px] text-gray-400">
                  {usd(item.unitPriceCents)} · {khr(item.unitPriceCents, rate)}
                </span>
              </td>
              <td className="py-0.5 text-right whitespace-nowrap align-top">
                {usd(item.unitPriceCents * item.quantity)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="border-t border-dashed border-gray-300 my-2" />

      {order.discountCents > 0 && (
        <>
          <div className="flex justify-between text-[11px] text-gray-600">
            <span>Subtotal</span>
            <span>{usd(order.totalCents + order.discountCents)}</span>
          </div>
          <div className="flex justify-between text-[11px] text-gray-600">
            <span>Discount {order.discountPercent}%</span>
            <span>−{usd(order.discountCents)}</span>
          </div>
          <div className="border-t border-dashed border-gray-300 my-2" />
        </>
      )}

      <div className="flex justify-between text-sm font-black">
        <span>TOTAL</span>
        <span>{usd(order.totalCents)}</span>
      </div>
      <div className="flex justify-between text-[11px] text-gray-600">
        <span>In riel</span>
        <span>{khr(order.totalCents, rate)}</span>
      </div>
      <p className="text-[9px] text-gray-400 mt-1">Rate 1 USD = {rate.toLocaleString("en-US")} ៛</p>

      <div className="border-t border-dashed border-gray-300 my-2" />
      <p className="text-center text-[10px] font-semibold">Thank you — please come again!</p>

      <style>{`
        @page { size: ${width}mm auto; margin: ${width === 58 ? 2 : 3}mm; }
        @media print {
          html, body { background: #fff !important; }
          .receipt {
            width: ${width}mm !important;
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
