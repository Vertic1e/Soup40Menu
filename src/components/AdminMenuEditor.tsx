"use client";

import { useCallback, useEffect, useState } from "react";
import type { Category, MenuItem, MenuOption, RestaurantInfo } from "@/types/menu";

import AdminPanel from "@/components/AdminPanel";
import SetupDialog from "@/components/SetupDialog";

/** Full-page menu editor used by /admin/menu (the customer pages stay clean). */
export default function AdminMenuEditor() {
  const [info, setInfo] = useState<RestaurantInfo | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [options, setOptions] = useState<MenuOption[]>([]);
  const [setupRequired, setSetupRequired] = useState(false);
  const [ready, setReady] = useState(false);

  const load = useCallback(async () => {
    const [infoRes, catsRes, itemsRes, optionsRes] = await Promise.all([
      fetch("/api/restaurant", { cache: "no-store" }),
      fetch("/api/categories?all=1", { cache: "no-store" }),
      fetch("/api/menu-items?all=1", { cache: "no-store" }),
      fetch("/api/options", { cache: "no-store" }),
    ]);
    setInfo(await infoRes.json().catch(() => null));
    setCategories(await catsRes.json().catch(() => []));
    setMenuItems(await itemsRes.json().catch(() => []));
    setOptions(await optionsRes.json().catch(() => []));
    setReady(true);
  }, []);

  const loadStatus = useCallback(async () => {
    const res = await fetch("/api/admin/status", { cache: "no-store" });
    const data = await res.json().catch(() => null);
    if (res.status === 401 || res.status === 403 || data?.authenticated === false) {
      window.location.reload();
      return;
    }
    setSetupRequired(Boolean(data?.setupRequired));
  }, []);

  useEffect(() => {
    load();
    loadStatus();
    // Sessions last an hour: keep an eye on it so the editor drops back to the
    // PIN screen instead of failing every save once the cookie has expired.
    const timer = window.setInterval(loadStatus, 90_000);
    return () => window.clearInterval(timer);
  }, [load, loadStatus]);

  if (!ready) {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ background: "#f5f0eb" }}>
        <div className="w-10 h-10 border-4 border-amber-400 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (setupRequired) {
    return (
      <SetupDialog
        onClose={() => window.location.assign("/admin")}
        onDone={async () => {
          await Promise.all([load(), loadStatus()]);
        }}
      />
    );
  }

  return (
    <AdminPanel
      variant="page"
      info={info}
      categories={categories}
      menuItems={menuItems}
      options={options}
      onClose={() => window.location.assign("/admin")}
      onRefresh={load}
    />
  );
}
