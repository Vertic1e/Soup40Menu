# Soup 40 — Digital Menu

A mobile-first digital menu (Next.js 16). Customers scan a QR code, the menu
opens instantly on their phone. No app, no printing prices again.

## Deploy to Vercel (2 minutes, no database needed)

The menu works **out of the box with zero configuration**: if no database is
configured, it serves the dishes from [`src/data/menu.json`](src/data/menu.json).

1. Click the deploy button (or go to [vercel.com/new](https://vercel.com/new) and
   import this repository):

   [![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2FVertic1e%2FSoup40Menu&project-name=soup40-menu&repository-name=soup40-menu)

2. Keep the defaults, press **Deploy**. No environment variables required.
   (Add `ADMIN_ENABLED` + `ADMIN_PASSWORD` later only if you want to edit from
   the phone — see Option B.)
3. You get a URL like `https://soup40-menu.vercel.app` — that is your menu.

### QR code for tables

- Open **`https://your-site.vercel.app/qr`** → a printable QR poster.
  Press **Print this page** (A5/A4) or **Download PNG**
  (`/api/qr?format=png`, 1024 px, ready to print or send to a print shop).
- The QR encodes the site URL, so it keeps working forever — only the menu
  behind it changes.

## Editing the menu

### Option A — edit the JSON file (simplest)

Open `src/data/menu.json`, change dishes / prices / categories, commit.
Vercel redeploys automatically in ~30 seconds.

```json
{
  "restaurant": { "name": "Soup 40", "subtitle": "Soup · Noodles · Rice", "phone": "…" },
  "categories": [{ "id": 1, "name": "Soups", "icon": "🍜", "sortOrder": 1 }],
  "items": [
    { "id": 1, "categoryId": 1, "name": "Tom Yum Soup", "description": "…", "price": "$3.50", "sortOrder": 1 }
  ]
}
```

The fields `telegramUrl`, `locationUrl` and `wifiPassword` show as the social
icons in the header when filled in.

### Option B — edit from your phone (recommended)

Nobody needs a laptop for this; it all works from the phone browser.

**1. Add a Postgres database** — in Vercel: **Storage → Create Database →
Neon**. It is free and the `DATABASE_URL` is added to your project
automatically. (Neon, Supabase or any Postgres URL also work — just add it as
`DATABASE_URL` yourself.)

**2. Turn the admin panel on** — **Settings → Environment Variables**:

| Name | Value |
| --- | --- |
| `ADMIN_ENABLED` | `true` |
| `ADMIN_PASSWORD` | your PIN, e.g. `4821` |

Then **Deployments → ⋯ → Redeploy** (env changes only apply to new deployments).

**3. Open your site on the phone → tap ⚙️ → enter the PIN.**

The first time, the panel offers **“Create tables & load menu”** — one tap
creates the schema and copies the current dishes in. After that the ⚙️ panel is
the normal editor:

- **Info** — restaurant name, subtitle, phone, Telegram, map link, WiFi password
- **Categories** — add / rename / delete tabs, pick an emoji
- **Items** — name, price, description, availability, and photos straight from
  the phone camera (auto-compressed, max 900 px)

Changes save to Postgres and appear on every phone instantly.

**4. Decide how the panel is protected**

- With `ADMIN_PASSWORD` set: the ⚙️ button stays visible but asks for the PIN.
  Keep it — you can edit the menu any time from your phone, customers cannot.
- Without `ADMIN_PASSWORD`: anyone opening the site can edit it. Only do this
  while setting things up, then add the PIN.
- To hide the panel completely: set `ADMIN_ENABLED=false` and redeploy. Then the
  ⚙️ button is gone and every write endpoint returns `403`.

Sessions last 180 days per device; log out by clearing site data, or hit
`DELETE /api/admin/login`.

## Troubleshooting

| Symptom | Cause / fix |
| --- | --- |
| Build fails with `relation "restaurant_info" does not exist` | Old deployment. `next build` no longer touches Postgres; redeploy the latest `main`. |
| No ⚙️ button | `ADMIN_ENABLED` is not `"true"`, or you did not redeploy after adding it. |
| ⚙️ asks for a PIN and rejects it | `ADMIN_PASSWORD` value differs from what you typed (it is case-sensitive). |
| “Create tables & load menu” fails | `DATABASE_URL` missing/invalid (check Vercel → Storage → your database). |
| Menu shows the sample dishes after editing | The database is unreachable, so the built-in JSON is being served — check the function logs. |
| Panel edits do nothing | Writes need `DATABASE_URL`; without it the menu is read-only JSON. |

## Local development

```bash
npm install
npm run dev        # http://localhost:3000  (static JSON mode)
```

Optional `.env` for database mode:

```
DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:5432/app_db
ADMIN_ENABLED=true
ADMIN_PASSWORD=4821
NEXT_PUBLIC_SITE_URL=https://your-site.vercel.app   # only for /qr links
```

Tables and seed data can be created either from the phone (⚙️ → setup) or from
the terminal:

```bash
npm run db:setup              # create tables + load src/data/menu.json
npm run db:setup -- --reset   # wipe and reload the sample menu
```

## Photos

Photos can be uploaded in the admin panel: the browser compresses the image to
JPEG (max 900 px, quality 0.85) and stores it inline as a base64 data URL in
`menu_items.image_url`, so no file storage is needed. An external image URL works
too. Without a photo, the item shows its category emoji.
