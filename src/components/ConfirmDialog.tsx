"use client";

import { useEffect } from "react";

type Props = {
  title: string;
  body?: string;
  /** Text on the button that carries the action through. */
  confirmLabel?: string;
  /** Text on the button that walks away — never the destructive one. */
  cancelLabel?: string;
  tone?: "danger" | "warn";
  onConfirm: () => void;
  onCancel: () => void;
};

/**
 * One question, two buttons.
 *
 * Used before a dish that is already on the table is ticked back to "waiting",
 * so a stray tap during service cannot un-serve a plate the cook has finished.
 */
export default function ConfirmDialog({
  title,
  body,
  confirmLabel = "Confirm",
  cancelLabel = "Keep",
  tone = "danger",
  onConfirm,
  onCancel,
}: Props) {
  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if (event.key === "Escape") onCancel();
    };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, [onCancel]);

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center px-5"
      style={{ background: "rgba(0,0,0,0.55)" }}
      onClick={onCancel}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="w-full max-w-xs rounded-3xl bg-white p-6 shadow-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <h3 className="text-base font-bold text-gray-900 leading-snug">{title}</h3>
        {body && <p className="mt-2 text-sm text-gray-500 leading-snug">{body}</p>}
        <div className="mt-5 flex gap-2">
          <button
            onClick={onCancel}
            className="flex-1 rounded-xl bg-gray-100 py-3 text-sm font-semibold text-gray-700"
          >
            {cancelLabel}
          </button>
          <button
            onClick={onConfirm}
            className={`flex-1 rounded-xl py-3 text-sm font-semibold text-white ${
              tone === "warn" ? "bg-amber-500" : "bg-red-600"
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
