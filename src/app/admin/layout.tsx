import type { ReactNode } from "react";

import OrderAlertSound from "@/components/OrderAlertSound";

/** Every /admin page rings when a customer orders (see OrderAlertSound). */
export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <>
      {children}
      <OrderAlertSound />
    </>
  );
}
