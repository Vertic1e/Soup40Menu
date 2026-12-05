# Restaurant Menu

Digital menu (Next.js + PostgreSQL/Drizzle). Public menu page with an optional
admin panel for editing content.

## Editing the menu locally

```bash
npm run dev
```

Make sure `.env` contains:

```
ADMIN_ENABLED=true
```

The ⚙️ button (top-right) opens the admin panel where you can edit the
restaurant info, categories, and menu items. Images can be uploaded directly —
they are downscaled (max 900 px) and stored as base64 JPEG data URLs in the
database, so no external hosting or file storage is needed and the menu loads
fast.

## Deploying to Vercel (admin panel hidden)

1. Set **`DATABASE_URL`** in Vercel → Project → Settings → Environment Variables.
2. Do **NOT** add `ADMIN_ENABLED` (or set it to `false`).

That's it. When `ADMIN_ENABLED` is not `"true"`:

- The ⚙️ admin button and the "Add items" button are not rendered.
- `/api/admin/status` reports `enabled: false`.
- Every mutating API route (`POST` / `PUT` / `DELETE`) returns `403 Forbidden`,
  so the menu can't be edited even if someone crafts requests manually.

The public menu page keeps working normally.

### To re-enable editing later

Set `ADMIN_ENABLED=true` in Vercel env vars, redeploy, edit, then set it back
to `false` and redeploy (or remove it).

## Base64 images

In the admin panel → Items tab → "Upload photo (saved as base64)". The browser
compresses the photo to a JPEG (max 900 px, quality 0.85, white background) and
stores it inline in the `menu_items.image_url` column. No image files are
written to disk, so it works on Vercel's read-only filesystem.

You can still paste an external image URL instead — both are supported.
