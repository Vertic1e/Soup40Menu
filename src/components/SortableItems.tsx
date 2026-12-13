"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { MenuItem } from "@/types/menu";
import { DISH_PLACEHOLDER } from "@/lib/brand";

interface Props {
  items: MenuItem[];
  deletingId: number | null;
  onReorder: (ids: number[]) => void;
  onEdit: (item: MenuItem) => void;
  onDelete: (id: number) => void;
  onDuplicate: (item: MenuItem) => void;
}

/**
 * One category's dishes, reorderable by dragging the grip on the left.
 * Uses pointer events (not HTML5 drag-and-drop, which does nothing on phones),
 * so it works with a finger and with a mouse.
 */
export default function SortableItems({
  items,
  deletingId,
  onReorder,
  onEdit,
  onDelete,
  onDuplicate,
}: Props) {
  const [order, setOrder] = useState(items);
  const [draggingId, setDraggingId] = useState<number | null>(null);
  const rows = useRef(new Map<number, HTMLDivElement>());
  const drag = useRef<{ id: number } | null>(null);
  const orderRef = useRef(order);
  const initialIds = useRef(items.map((item) => item.id));

  orderRef.current = order;

  // Re-sync when dishes are added/removed, but never while dragging.
  const idsKey = useMemo(
    () => items.map((item) => item.id).sort((a, b) => a - b).join(","),
    [items],
  );
  useEffect(() => {
    setOrder(items);
    initialIds.current = items.map((item) => item.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idsKey]);

  useEffect(() => {
    if (draggingId === null) return;

    function onMove(event: PointerEvent) {
      const current = drag.current;
      if (!current) return;
      const y = event.clientY;

      setOrder((previous) => {
        const from = previous.findIndex((item) => item.id === current.id);
        if (from < 0) return previous;

        for (let index = 0; index < previous.length; index += 1) {
          if (index === from) continue;
          const node = rows.current.get(previous[index].id);
          if (!node) continue;
          const box = node.getBoundingClientRect();
          const middle = box.top + box.height / 2;
          const shouldMove = index > from ? y > middle : y < middle;
          if (shouldMove) {
            const next = [...previous];
            const [moved] = next.splice(from, 1);
            next.splice(index, 0, moved);
            return next;
          }
        }
        return previous;
      });
    }

    function onEnd() {
      drag.current = null;
      setDraggingId(null);
      const ids = orderRef.current.map((item) => item.id);
      const changed =
        ids.length !== initialIds.current.length ||
        ids.some((id, index) => id !== initialIds.current[index]);
      if (changed) {
        initialIds.current = ids;
        onReorder(ids);
      }
    }

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onEnd);
    window.addEventListener("pointercancel", onEnd);
    document.body.style.userSelect = "none";
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onEnd);
      window.removeEventListener("pointercancel", onEnd);
      document.body.style.userSelect = "";
    };
  }, [draggingId, onReorder]);

  return (
    <div className="space-y-2">
      {order.map((item) => {
        const isDragging = draggingId === item.id;
        return (
          <div
            key={item.id}
            ref={(node) => {
              if (node) rows.current.set(item.id, node);
              else rows.current.delete(item.id);
            }}
            className={`flex items-center gap-2 bg-white border rounded-2xl pl-1.5 pr-3 py-3 ${
              isDragging
                ? "border-amber-300 ring-2 ring-amber-200 shadow-lg relative z-10"
                : "border-gray-100"
            }`}
          >
            <button
              onPointerDown={(event) => {
                event.preventDefault();
                drag.current = { id: item.id };
                setDraggingId(item.id);
              }}
              aria-label={`Drag ${item.name} to reorder`}
              className="touch-none cursor-grab active:cursor-grabbing p-2 rounded-lg text-gray-300 hover:text-gray-500 flex-shrink-0"
            >
              <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24">
                <circle cx="9" cy="6" r="1.6" />
                <circle cx="15" cy="6" r="1.6" />
                <circle cx="9" cy="12" r="1.6" />
                <circle cx="15" cy="12" r="1.6" />
                <circle cx="9" cy="18" r="1.6" />
                <circle cx="15" cy="18" r="1.6" />
              </svg>
            </button>

            {item.imageUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={item.imageUrl} alt={item.name} className="w-10 h-10 rounded-xl object-cover flex-shrink-0" />
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={DISH_PLACEHOLDER}
                alt=""
                className="w-10 h-10 rounded-xl bg-gray-100 object-contain p-1 flex-shrink-0"
              />
            )}

            <div className="flex-1 min-w-0">
              <p
                className="font-semibold text-gray-800 text-sm truncate"
                style={{ fontFamily: "'Noto Sans Khmer', sans-serif" }}
              >
                {item.name}
              </p>
              {item.price && <p className="text-amber-600 text-xs font-bold">{item.price}</p>}
              <div className="flex items-center gap-2">
                {item.hidden && (
                  <span className="text-[10px] font-bold uppercase tracking-wide text-gray-400 border border-gray-200 rounded px-1">
                    staff only
                  </span>
                )}
                {!item.available && <span className="text-xs text-red-400">Unavailable</span>}
              </div>
            </div>

            <button
              onClick={() => onEdit(item)}
              className="p-1.5 rounded-lg hover:bg-amber-50 text-amber-600 transition-all flex-shrink-0"
              aria-label={`Edit ${item.name}`}
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"
                />
              </svg>
            </button>
            <button
              onClick={() => onDuplicate(item)}
              className="p-1.5 rounded-lg hover:bg-amber-50 text-gray-400 hover:text-amber-600 transition-all flex-shrink-0"
              aria-label={`Copy ${item.name} to another category`}
              title="Copy to another category"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M8 7V5a2 2 0 012-2h9a2 2 0 012 2v9a2 2 0 01-2 2h-2M5 9h9a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2v-9a2 2 0 012-2z"
                />
              </svg>
            </button>
            <button
              onClick={() => onDelete(item.id)}
              disabled={deletingId === item.id}
              className="p-1.5 rounded-lg hover:bg-red-50 text-red-400 transition-all disabled:opacity-50 flex-shrink-0"
              aria-label={`Delete ${item.name}`}
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
                />
              </svg>
            </button>
          </div>
        );
      })}
    </div>
  );
}
