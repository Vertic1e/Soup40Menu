import type { Metadata } from "next";

import KitchenDisplay from "@/components/KitchenDisplay";
import KitchenLogin from "@/components/KitchenLogin";
import { adminEnabled, isKitchenSession } from "@/lib/admin";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Kitchen · Orders",
  robots: { index: false, follow: false },
};

/**
 * Cook's display. Same database as the manager board, but its own PIN and its
 * own API: the kitchen can only tick dishes as served — never add, edit, remove
 * or charge anything.
 */
export default async function KitchenPage() {
  if (!adminEnabled()) {
    return (
      <main className="min-h-screen flex items-center justify-center px-6 text-center" style={{ background: "#0b0f14" }}>
        <div>
          <p className="text-3xl mb-3">🔌</p>
          <p className="text-white font-bold">Ordering is not set up yet</p>
          <p className="text-neutral-500 text-xs mt-2">Connect a database and set ADMIN_ENABLED=true.</p>
        </div>
      </main>
    );
  }

  if (!(await isKitchenSession())) return <KitchenLogin />;
  return <KitchenDisplay />;
}
