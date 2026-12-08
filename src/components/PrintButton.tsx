"use client";

export default function PrintButton() {
  return (
    <button
      onClick={() => window.print()}
      className="px-6 py-3 rounded-full bg-gray-900 text-white text-sm font-semibold shadow-md hover:bg-black transition print:hidden"
    >
      Print this page
    </button>
  );
}
