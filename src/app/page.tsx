import type { Metadata } from "next";

import MenuPage from "@/components/MenuPage";
import { getRestaurant } from "@/lib/store";

// The shell must never depend on the database at build time: on a fresh
// deployment the tables may not exist yet (they are created from the admin
// panel on first run). Rendering on demand keeps `next build` independent of
// Postgres.
export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const info = await getRestaurant().catch(() => null);
  const name = info?.name ?? "Restaurant Menu";
  const description = info?.subtitle ?? `The current menu at ${name}.`;
  return {
    title: `${name} — Menu`,
    description,
    openGraph: { title: `${name} — Menu`, description, type: "website" },
  };
}

export default function Home() {
  return <MenuPage />;
}
