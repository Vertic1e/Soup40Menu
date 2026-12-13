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

**3. Open `https://your-site.vercel.app/admin` on the phone → enter the PIN.**

The first time, the panel offers **“Create tables & load menu”** — one tap
creates the schema and copies the current dishes in. After that **Menu** on the
admin board is the normal editor:

- **Info** — restaurant name, subtitle, phone, Telegram, map link, WiFi password
- **Categories** — add / rename / delete tabs, set which options they belong to
- **Items** — name, price, description, availability, and photos straight from
  the phone camera (auto-compressed, max 900 px)

Changes save to Postgres and appear on every phone instantly.

**4. Decide how the panel is protected**

- With `ADMIN_PASSWORD` set: `/admin` asks for the PIN.
  Keep it — you can edit the menu any time from your phone, customers cannot.
- Without `ADMIN_PASSWORD`: anyone opening `/admin` can edit it. Only do this
  while setting things up, then add the PIN.
- To close the admin area completely: set `ADMIN_ENABLED=false` and redeploy.
  Then every `/admin` page shows “Admin is turned off” and every write endpoint
  returns `403`.

Session lengths, per device:

| Who | How long | What it covers |
| --- | --- | --- |
| **Customer** | **4 hours** | the phone's link to its table (the `menu_guest` cookie) and the unsent cart it keeps in the browser |
| **Manager / kitchen** | **1 hour** | the PIN entry for `/admin`, `/admin/menu`, `/admin/tables`, `/kitchen` |

After that the PIN is asked again, so a phone left on a table or a cook's tablet
is not a permanent way into the panel; a guest's abandoned cart vanishes with its
four hours instead of lingering. **Log out** in the top-right of any admin page
(or `DELETE /api/admin/login`) ends a staff session sooner.

### Adding a whole menu at once

Typing 50 dishes one by one on a phone takes an evening. In **Admin → Menu →
Items** press **Add a whole list at once**:

```
Tiger = 5000
ឈុតសាច់អាំង = 40000
បាយស(ធំ) = 4000
```

- One item per line, `name = price`. Tab, `|` and two spaces work as the
  separator too; prices can be riel (`6500`) or dollars (`$1.63`).
- Pick the category the batch lands in — you can move dishes afterwards.
- Names already on the menu are **skipped**, so pressing the button twice never
  doubles the list. The result line tells you what was added and what was
  skipped.
- **Load my POS list** fills the box with `src/data/pos-import.ts`, the item list
  taken from the Loyverse POS screens (55 dishes and drinks, prices in riel,
  duplicates and `Variable` items already removed). Handy for a fresh database.

### Order of categories on the customer page

**Admin → Menu → Categories**: each row has **↑ ↓** arrows. Whatever order the
list is in is the order the tabs appear on the customer menu, and it saves
immediately (no Save button). Categories added later go to the bottom — move
them up when you are ready.

Behind it: `POST /api/categories/reorder` with `{ "order": [4, 1, 3, 2] }`
(category ids, first = shown first). It rewrites every `sort_order` to
`0..n-1`, so it also fixes rows that ended up sharing the same number.

### Order of dishes inside a category

**Admin → Menu → Items**: grab the **⠿** grip on the left of a dish and drag it
up or down. It works with a finger as well as a mouse — the row lifts, the list
reflows live, and the new order is saved when you let go. Each category is its
own list, so dragging never moves a dish into another category: change the
category with the pencil button instead.

Behind it: `POST /api/menu-items/reorder` with `{ "order": [31, 14, 22] }`
(menu item ids in display order, for one category).

### Copying a dish into another category

The **⧉** button on a dish row in **Admin → Menu → Items** copies it: pick the
category from the grid that opens and the copy lands at the end of that list.
Name, price, description, photo and the staff-only flag come along; the original
stays where it was. Handy for a dish sold in two sections (a drink that belongs
under *Drinks* and *Takeaway*).

Behind it: `POST /api/menu-items/<id>/duplicate` with `{ "categoryId": 3 }` →
`{ "item": { … } }` (admin cookie required).

Dish photos fill their card: the picture box on the customer pages is **4:3** and
the photo is cropped to cover it, so there are no empty bands above and below.

### Staff-only dishes (hidden items)

Some things are sold but should not be printed on the customer menu — staff
meals, a bottle the kitchen keeps behind the bar, an off-menu special.

- In **Admin → Menu → Items**, tick **“Staff only — hidden from customers”** when
  adding or editing a dish. It stays in its category, marked `staff only` in the
  editor list.
- Customers never see it: `/api/menu-items` leaves hidden dishes out unless the
  request carries the admin cookie, so it is absent from the menu page and the
  ordering page. (Sold-out dishes are different — those still show, struck
  through.)
- Staff still get it on a bill: on the board, **Add dish** shows an
  **🙈 Staff only** chip beside the categories with every hidden dish, and the
  *Add a dish* dropdown in **Modify** tags them `· staff only`. It works the same
  before or after charging, so a hidden dish can go on the bill right before you
  press **Charge**.
- Hiding is just a flag: untick it and the dish is back on the customer menu in
  the same position.

### Staff-only sections (hidden categories)

For a whole group of staff dishes — staff meals, a stock list, a bottle the
kitchen keeps aside — make the **section** hidden instead of every dish:

- **Admin → Menu → Categories**: tick **“🙈 Staff only — hide this section”** when
  adding or editing a category. The list marks it `staff only`.
- Customers never receive that category **or any dish inside it**:
  `/api/categories` and `/api/menu-items` always answer with the public list —
  including on the manager's own phone, which carries the admin cookie and used
  to get the hidden section back on the customer page. The staff screens ask for
  the full list explicitly (`?all=1`, admin cookie checked), so hiding a section
  now really does hide it from every customer view, on every device.
- Staff still get everything: on the board, **Add dish** keeps the section's
  dishes in the **🙈 Staff only** chip (the section's own chip is not shown,
  because nobody can sell it to a guest), and **Modify → Add a dish** tags them
  `· staff only`.
- Untick the box and the section — with all its dishes — is back on the customer
  menu in its old position. Dishes can also be hidden one by one (previous
  section); both flags work together.

### Menu options — the step after scanning

Some places want the guest to choose before browsing: **Dine in / Takeaway**,
**Food / Drinks**, lunch vs. dinner. That is what options are.

- **Admin → Menu → Options**: add an option (name, optional **photo**), rename
  it, move it up or down, delete it. The list order is the order the cards appear
  after the scan.
- **Photos**: upload from the phone (downscaled to 700px and stored in the
  database as base64, like dish photos) or paste an image URL. Without one the
  card shows the restaurant logo on a soft background — no emoji.
- **Start with one of these (optional)** — in the option form, tick the dishes a
  guest must add before the rest of the menu opens for that option (a takeaway
  box, a drink, the set item). The customer who picks that option sees **“Start
  with one of these”** with just those dishes; adding **any one** of them opens
  the menu. A dish already on the table's bill counts too, so a second round
  never asks again, and a sold-out starter never locks the menu.
  The server enforces it as well: an order that skips the starter is refused
  with *“Add one of the required starting dishes for this option first”*, and
  because the check also looks at the open bill it stays correct across phones.
- **Customer cards are a grid** — two per row on a phone, three on a tablet,
  each a square-ish photo with the option name and how many sections it holds.
- **Admin → Menu → Categories**: each category has a **Shown after choosing**
  row of toggle chips. Tap **one** option, **several** at once (e.g. *Drinks*
  under both *Dine in* and *Takeaway*), or none so the category appears
  whichever card the guest taps. The category list shows every assignment as a
  small badge, and the Options tab tells you which categories each option holds.
- **Customer, after scanning a table QR**: a screen with one big card per option
  and how many sections each has. Tapping one shows only that option's
  categories, with a **‹icon› name · change** chip next to the table number to go
  back. The pick is remembered for the session.
- **No options at all → no extra step.** The guest lands on the menu exactly as
  before, which is why existing deployments are unaffected.
- Deleting an option never deletes categories: they fall back to *All options*.

Endpoints (admin cookie required for writes): `GET/POST /api/options`,
`PUT/DELETE /api/options/<id>`, `POST /api/options/reorder`
`{ "order": [2, 1] }`. Categories carry **`optionIds`** (an array; `[]` = every
option) backed by the `category_options` join table. Databases that used the old
single `categories.option_id` column are migrated automatically on first
request: the values are copied into the join table and the column is dropped.

The endpoint behind it is `POST /api/menu-items/bulk` (admin cookie required):
`{ "categoryId": 4, "items": [{ "name": "Tiger", "price": "5000" }] }` →
`{ "created": 55, "skipped": [{ "name": "Tiger", "reason": "duplicate" }] }`.

## Self-ordering (one bill per table)

Each table has its own QR code. Everything ordered at that table — by the
customer, by several phones, or added by staff — lands on **one open bill**
(the "order ticket"). When the guests ask for the bill, staff press **Charge**
once: the whole bill prints and the table is cleared for the next customer.

### Customer view (`/t/<table-token>`)

- **Logo, name and subtitle** at the top (logo uploads are in the admin panel).
- Category tabs with the current section in **orange**, matching the rest of the
  theme. No emoji anywhere: sections and options are plain names, and a dish
  without a photo shows the **restaurant logo** on its card instead of an emoji.
- Dish cards; a dish switched off by staff shows **Sold out** and cannot be
  ordered.
- Tapping dishes builds a cart; **Add to bill** appends to the table's open bill.
- **No prices on the customer page.** Dishes, the cart and **Your bill** show
  what was ordered and whether it has been served — never an amount. Guests see
  the money on the paper bill only, so nothing on the phone can be mistaken for
  the price of the whole table (or argued over). Staff screens, the charge
  screen and the printed receipt still show every amount.
- **Your bill** lists everything ordered at the table so far and asks staff to
  charge it when they are done.
- **Footer** shows the WiFi password, phone, directions, Telegram and any free
  text (opening hours, address, thank-you note).

### Staff board (`/admin`)

- One card per open bill: table number, bill number, every line, total, and the
  kitchen note.
- **Discount** — the charge screen always asks, starting on **No discount**
  with four one-tap choices: **No discount**, **7 %**, **15 %**, **20 %** (or
  type another number / step it with − and +). The discount is stored on the
  bill, so the paid list marks `−7 %` and sales reports already count the money
  you actually took.
- **Charge** — opens on the discount first: the sheet shows **Subtotal**, the
  **discount** in money and the final **total due** in `$` and `៛`; only then
  does **Charge** print the bill and free the table.
- **+ Add dish** — staff can order for a table (a customer who prefers to point,
  or a walk-in). Tables with no open bill are listed as **Free tables** so a bill
  can be started from the counter.
- **Modify** — change quantities, remove lines (with confirmation).
- **Served** — marks the food as delivered without closing the bill.
- **Cancel** — clears the table without payment (with confirmation).
- **Kitchen** — opens the cook's screen (`/kitchen`) from the board.
- **Receipt paper** — 80 mm or 58 mm, chosen in Admin → Menu → Info; it sets the
  width the receipt prints at (see *Receipts*).
- **Sold out** — a switch list of every dish; turning one off hides it from
  ordering instantly, in both the menu and the ordering page.
- **Tables** — QR codes, add/rename/delete tables, printable table cards. Tap a
  table number (or its ✏️) to rename it: the link inside the QR code never
  changes, so cards already stuck on the tables keep working — just reprint the
  sheet so the printed number matches. Renaming to a number that already exists
  is refused. Under each QR code the card prints the **WiFi password** from
  Admin → Menu → Info (instead of the internal `/t/…` link), so the table tent
  answers the question guests ask most. **Print** produces a 3 × 3 grid per A4
  sheet with dashed cut lines; the QR codes are drawn as vector graphics on the
  server, so a code can never come out blank on paper.

### Kitchen display (`/kitchen`)

A second screen for the cooks — the same live data as the staff board, but a
much smaller toolbox.

- **What it shows**: every open bill, oldest first, with the table number, how
  long it has been waiting, each dish with its quantity and kitchen note. New
  orders appear within about five seconds and ring a chime (tap anywhere once if
  the browser blocks sound).
- **Serving**: tap a dish to mark it **Served** (tap again to undo), or use
  **Serve all** for the whole bill. Fully served bills turn green and drop to the
  bottom of the queue. The staff board updates at the same moment — same
  `served` flags — so the manager sees `2/5 served` and the bill's status without
  anyone telling them.
- **What it cannot do**: there are no buttons to add, edit or remove a dish, no
  Charge, no menu or table settings. This is enforced twice: the screen has no
  such controls, and the kitchen API only accepts a served flag — a kitchen
  session is refused by every manager endpoint (401).
- **Its own PIN**: `KITCHEN_PASSWORD`. If you do not set it, the kitchen screen
  accepts `ADMIN_PASSWORD`, but the cookie it hands out is still kitchen-scoped,
  so a cook who has the kitchen screen open cannot reach the manager panel with
  it. A manager session can open `/kitchen` too, without logging in again.

### Receipts

`/admin/receipt/<bill>`: thermal layout showing the whole bill and the total in
USD **and** KHR with the rate used. When a discount was given it prints
**Subtotal**, **Discount X %** (the money saved) and then the final **TOTAL**; a
bill charged at 0 % only shows the total, exactly as before.

- **It prints where you are.** Charging no longer opens a new tab: the receipt is
  laid out inside the board, hidden on screen, and the print dialog opens by
  itself a moment after the bill is paid. The board is still there when you
  close the dialog — no tab to find and close on a phone — and a small
  **🧾 Table 3 · printed** bar stays at the bottom with **Print again** and
  **Done** in case the dialog was cancelled or a second copy is wanted.
- **Paper size** comes from **Admin → Menu → Info → Receipt paper**: *80 mm*
  (standard roll) or *58 mm* (small roll). Thermal printers cannot print edge to
  edge, so the sheet is laid out at the **printable** width — 72 mm on an 80 mm
  roll, 48 mm on a 58 mm roll — with matching `@page` margins. That is why a
  narrow roll no longer loses the right-hand column, and the 58 mm layout uses
  bigger type (13 px items, 20 px total) because the paper is small. Changing the
  setting affects the next receipt, not the ones already printed.
- **Silent printing**: browsers always show the system print dialog once, and a
  web page cannot bypass that. On an Android POS device the dialog goes to the
  built-in printer after you pick it once; on a PC/mini-PC driving a USB or
  Bluetooth thermal printer, run Chrome with `--kiosk-printing` and the dialog is
  confirmed automatically, so a tap on **Charge** is all it takes.

### Install it as an app

The site is a **PWA**: open it once in the phone's browser and choose
**Add to Home screen** (Chrome: menu ⋮ → *Install app* / *Add to Home screen*;
iPhone: Share → *Add to Home Screen*). What you get:

- its own icon on the home screen (a bowl of noodles, amber background) and its
  own window — **no address bar, no browser buttons**, i.e. full screen;
- it opens straight on the **bills board** (`/admin`), with long-press shortcuts
  for **Kitchen**, **Menu** and **Tables & QR**;
- the PIN is remembered for an hour inside the app, then asked again;
- one app for the whole floor: the same install can open the kitchen screen or a
  table's QR link, because the app scope covers the whole site.

`/manifest.webmanifest` describes the app, `/sw.js` is a deliberately
cache-free service worker (a live order board must never show stale bills) and
the icons live in `public/icons/`. iOS needs the page opened in **Safari** to
offer *Add to Home Screen*; Android works from Chrome.

### Where everything lives

| URL | Who | What |
| --- | --- | --- |
| `/t/<code>` | customers | order / see the bill (open by scanning the table QR) |
| `/` | customers | the menu, read-only — **no admin buttons at all** |
| `/admin` | staff (PIN) | bills board, sold out, navigation |
| `/admin/menu` | staff (PIN) | restaurant info, categories, items |
| `/admin/analytics` | staff (PIN) | day-by-day and month-by-month sales |
| `/admin/tables` | staff (PIN) | table QR codes, rename tables, print sheet |
| `/kitchen` | cooks (kitchen PIN) | incoming dishes, mark served — nothing else |

**Log out** sits in the top-right of every admin page; it clears the session cookie
and returns to the PIN screen, so handing the phone to a waiter does not expose
the admin area.

### Sales analytics (`/admin/analytics`)

- **Today**, **this month** and **all time** revenue with bill counts and the
  average bill.
- **Day by day** bars for the last 7, 14 or 30 days, with the exact figure per
  day listed underneath.
- **Month by month** bars for the last 6 months.
- **Top dishes** by revenue over the last 30 days.
- Days are bucketed in Phnom Penh time, so late-night sales land on the right
  day regardless of the server's timezone.

### Order alerts

The board refreshes every 5 seconds and rings when a **customer** sends an order
from their phone: a two-tone chime played twice, a short buzz on phones, and a
"New order · Table 3" (or "New items · Table 3") banner naming the table.

- It rings for customer orders only. Dishes the staff add from the board are
  stored with `source = "staff"` and stay silent — otherwise every "Add dish"
  would set off the alarm.
- Tap **🔔** to mute; the choice is remembered on that device
  (`localStorage.menu_sound`). The button shows 🔕 when muted.
- Phones block sound until the page has been touched once. The first tap
  anywhere on the board unlocks audio — and a small *tap to enable sound* hint
  sits next to the bell until it is unlocked, so a freshly opened board never
  sits there silently.
- The chime is generated with the Web Audio API, so there is no sound file to
  host and nothing to load over the network.
- It rings from the admin **layout**, so it works on every admin page — bills,
  menu editor, sales, tables — not only the board. The receipt page stays quiet.
- A small **🔔 Tap for sound** button sits in the bottom-left corner while the
  browser is still blocking audio. If it never goes away on your phone, the
  browser (or an in-app preview frame) refuses to play; open the site directly
  in Safari/Chrome and tap once.
- If a message is missed, every new line is still visible: pending dishes show
  in bold with an empty circle, served ones with a green tick (see below).

### Serving dishes one by one

A bill no longer has a single "served" switch — each line does.

- On the board, every dish on a bill has a circle: **tap it** to mark that dish
  served (green tick, struck through). The bill header shows `2/5 served`, so
  you can see at a glance which dishes are still in the kitchen.
- **Un-serving asks first.** Tapping a dish that is already served opens a
  question — *"Mark 2 × Tom Yum Soup as not served?"* — with **Keep served** or
  **Un-serve**. Same on the kitchen screen, for a single dish and for
  **All served → reopen**. Serving stays one tap; only undoing needs confirming,
  so a thumb landing on the wrong line during service cannot quietly send a
  finished plate back to the kitchen.
- **✓ All served** marks every line at once. The bill's own status follows the
  lines automatically: all served → `served`, anything pending → back to `open`.
  Charging still settles the whole bill.
- Guests see it too: their bill on `/t/<table-token>` marks each dish
  `✓ served` as it comes out, so they know what is still coming.
- **The dining option travels with every dish.** Whatever the guest picked on
  the scan-in card (`Dine in`, `Takeaway`, …) is copied onto each line when the
  order is placed (`order_items.option_name`) and shown as a small chip on the
  **kitchen screen** (blue), the **staff board** (amber) and the guest's own
  bill — so a takeaway bowl is never plated by mistake. Dishes a staff member
  adds from the board carry no chip, because staff pick for the table, not the
  guest.

Behind it: `order_items.served_at`, toggled with
`PATCH /api/orders/<id>/items/<itemId>` and `{ "served": true }` (admin cookie
required). New lines — from the customer or from staff — arrive unserved and put
a fully-served bill back to `open`.

### Text size

The app is built on `rem`, and the root size is set once in
`src/app/globals.css`:

```
html { font-size: 17px; }   /* browser default is 16 px */
```

Everything — customer menu, cart, staff board, kitchen screen, admin forms —
scales from that one number, so a step up in readable type is a one-line change.
The paper receipt deliberately uses millimetres and pixels and keeps its own
sizes (see **Receipts**).

### Branding the customer view

In **Admin → Menu → Info**:

| Field | Where it appears |
| --- | --- |
| **Logo** | top of the customer page (and above the footer) and on the menu |
| **Restaurant Name / Subtitle** | under the logo |
| **WiFi Password** | footer card |
| **Phone / Directions / Telegram** | footer buttons |
| **Footer text** | free text at the very bottom (hours, address, thanks) |

The logo is uploaded as an image, downscaled to 400 px and stored inline, so
there is no file storage to manage.

### Currency

Every amount is stored as USD cents and converted for display, so totals never
drift. The rate lives in one place:

```
KHR_PER_USD=4000
```

Change it in Vercel and redeploy; older receipts keep the rate they were issued
with. Menu prices written as `$3.50`, `3.50`, `15,000៛` or `4000` are all
understood (bare numbers of 1000+ are treated as riel).

### How bills are stored

| Table | What it keeps |
| --- | --- |
| `restaurant_tables` | table number + the secret code in its QR |
| `orders` | one row per **bill**: table, status, total (USD cents), rate, payment |
| `order_items` | name and price **copied at order time**, so editing the menu later never rewrites history |

A bill is open while its status is `open` or `served`; charging it sets `paid`
and the next order at that table opens a fresh bill.

## Troubleshooting

| Symptom | Cause / fix |
| --- | --- |
| Build fails with `relation "restaurant_info" does not exist` | Old deployment. `next build` no longer touches Postgres; redeploy the latest `main`. |
| `/admin` says “Admin is turned off” | `ADMIN_ENABLED` is not `"true"`, or you did not redeploy after adding it. |
| `/admin` asks for a PIN and rejects it | `ADMIN_PASSWORD` value differs from what you typed (it is case-sensitive). |
| “Create tables & load menu” fails | `DATABASE_URL` missing/invalid (check Vercel → Storage → your database). |
| Menu shows the sample dishes after editing | The database is unreachable, so the built-in JSON is being served — check the function logs. |
| Panel edits do nothing | Writes need `DATABASE_URL`; without it the menu is read-only JSON. |
| “Ordering is not set up yet” on a table QR | No `DATABASE_URL` connected — orders need Postgres. |
| Table QR shows 404 | The table was deleted. Re-print it from `/admin/tables`. |
| Order prices look wrong | A menu price like `3.5` means $3.50; write `3,500៛` for riel. |
| A dish disappears from the customer page | It is switched off in **Sold out** or its category was deleted. |
| Guests from two phones share a bill | Correct — one bill per table until it is charged. |
| No sound on a new order | Tap 🔔 once (browsers block audio until the page is touched); check the phone is not on silent. |
| `/kitchen` keeps asking for the PIN | Set `KITCHEN_PASSWORD` (or use `ADMIN_PASSWORD`) in Vercel and redeploy; the PIN is case-sensitive. |
| A 58 mm receipt is cut off on the right / unreadable | Check **Admin → Menu → Info → Receipt paper** is on *58 mm*; it lays the sheet out at 48 mm with 5 mm page margins. Printing a 58 mm receipt with the setting on *80 mm* (or the print dialog forced to A4) will clip it. |
| Panel asks for the PIN again after an hour | On purpose — sessions last 60 minutes. Enter the PIN; everything you saved is untouched. |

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
KITCHEN_PASSWORD=9999      # optional: separate PIN for /kitchen (defaults to ADMIN_PASSWORD)
NEXT_PUBLIC_SITE_URL=https://your-site.vercel.app   # only for /qr links
```

Tables and seed data can be created either from the phone (Admin → Menu → setup)
or from the terminal:

```bash
npm run db:setup              # create tables + load src/data/menu.json
npm run db:setup -- --reset   # wipe and reload the sample menu
```

## Photos

Photos can be uploaded in the admin panel: the browser compresses the image to
JPEG (max 900 px, quality 0.85) and stores it inline as a base64 data URL in
`menu_items.image_url`, so no file storage is needed. An external image URL works
too. Without a photo, the item shows the restaurant logo on its card (the file is
`public/brand/dish-placeholder.png`).
