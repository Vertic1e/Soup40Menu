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

### Option B — edit from your phone (Postgres + admin panel)

1. **Create a free Postgres database** — [Neon](https://neon.tech) is the quickest
   (free tier, works with Vercel). Copy its connection string
   (`postgresql://user:pass@host/db?sslmode=require`).
2. **Create the tables and load the menu** — on your computer, in this folder:

   ```bash
   cp .env.example .env          # paste DATABASE_URL into .env
   npm install
   npm run db:setup              # creates tables + imports src/data/menu.json
   ```

   Run it again with `npm run db:setup -- --reset` to reload the sample menu.
3. **Tell Vercel about the database** — Project → Settings → Environment
   Variables:

   | Name | Value |
   | --- | --- |
   | `DATABASE_URL` | your Postgres connection string |
   | `ADMIN_ENABLED` | `true` (while you edit) |

   Redeploy.
4. Open the site on your phone, tap **⚙️**, edit the restaurant info, categories
   and dishes, upload photos. Changes are saved to Postgres and appear instantly
   for everyone.
5. When you are done, set `ADMIN_ENABLED` to `false` (or delete it) and redeploy
   — the ⚙️ button and every write endpoint disappear (403 for crafted requests).

When `ADMIN_ENABLED` is not `"true"` (or no database is configured):

- The ⚙️ admin button and the "Add items" button are not rendered.
- `/api/admin/status` reports `enabled: false`.
- Every mutating API route (`POST` / `PUT` / `DELETE`) returns `403 Forbidden`.

## Local development

```bash
npm install
npm run dev        # http://localhost:3000  (static JSON mode)
```

Optional `.env` for database mode:

```
DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:5432/app_db
ADMIN_ENABLED=true
NEXT_PUBLIC_SITE_URL=https://your-site.vercel.app   # only for /qr links
```

## Photos

Photos can be uploaded in the admin panel: the browser compresses the image to
JPEG (max 900 px, quality 0.85) and stores it inline as a base64 data URL in
`menu_items.image_url`, so no file storage is needed. An external image URL works
too. Without a photo, the item shows its category emoji.
