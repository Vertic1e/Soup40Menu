/**
 * Item list lifted from the Loyverse POS "All items" screens (Dec 2026).
 *
 * - `Variable` items (Foodpanda, Grab, Wownow, ផ្សែងៗ, សាច់ស៊ុបខាន, ស៊ុបខាន) are
 *   left out on purpose: they have no fixed price.
 * - Rows that appeared twice in the screenshots are only listed once.
 * - Prices are riel, exactly as the POS shows them.
 *
 * Edit `POS_ITEMS` freely — the admin "Bulk add" box prefills from it.
 */

export type PosItem = { name: string; price: number };

export const POS_ITEMS: PosItem[] = [
  // ── Beer, coolers, spirits ──────────────────────────────────────────
  { name: "ABC", price: 8000 },
  { name: "ABC Singapore", price: 8000 },
  { name: "ABC Smooth", price: 6500 },
  { name: "Anchor White", price: 4500 },
  { name: "CAMBODIA CAN", price: 4000 },
  { name: "CAMBODIA LITE", price: 5500 },
  { name: "Heineken", price: 6500 },
  { name: "Jinro", price: 16000 },
  { name: "Tiger", price: 5000 },
  { name: "Tiger Crystal", price: 5500 },
  { name: "Tsingtao", price: 6000 },
  { name: "Vigor, Red Bull, CBL", price: 4000 },

  // ── Grills, sets, hotpot ────────────────────────────────────────────
  { name: "ព្រលឹងអាំង", price: 28000 },
  { name: "ខ្នុរខា/100ស្រុកទាប/កន្ធមដោះ", price: 21000 },
  { name: "វ៉ឺយត្រកបី (L)", price: 50000 },
  { name: "វ៉ឺយត្រកបី (S)", price: 25000 },
  { name: "ឈុតសាច់អាំង", price: 40000 },
  { name: "ឈុតសាច់អាំងសម្រាប់ម្នាក់", price: 24000 },
  { name: "ឈុតស៊ុប", price: 56000 },
  { name: "ត្រកូ/ប្រហិតចម្រុះ/ស្នៀតកញ្ចេក/Cheese", price: 4000 },
  { name: "សាច់គោមីញូ", price: 120000 },
  { name: "សាច់ស៊ុបថែម", price: 16000 },
  { name: "សាច់ស្រួយ/សាច់គោមគំរៀប", price: 13000 },
  { name: "សាច់ស្រួយអាំង/សាច់ពីសេន", price: 29000 },
  { name: "សាច់អាំង/បង្គា/មឹក", price: 25000 },
  { name: "សាច់អាំងទឹកព្រូច", price: 29000 },

  // ── Soups ───────────────────────────────────────────────────────────
  { name: "ស៊ុបខ្នុរ/ស៊ុប100ស្រុកទាប", price: 29000 },
  { name: "ស៊ុបខ្នុរខាន", price: 23000 },
  { name: "ស៊ុបគោ/ស៊ុបប្រហិតត្រី", price: 25000 },
  { name: "ទឹកស៊ុបថែម", price: 6000 },

  // ── Noodles, rice, sides ────────────────────────────────────────────
  { name: "បាយដា", price: 22000 },
  { name: "បាយឆាអឹប៊ិល", price: 16000 },
  { name: "បាយស(តូច)", price: 2000 },
  { name: "បាយស(ធំ)", price: 4000 },
  { name: "បន្លែ/ផ្សិត/មី", price: 2500 },
  { name: "បង្ការកោះកុង", price: 28000 },
  { name: "ស្រយកចូល", price: 10000 },
  { name: "ហូនានខ្ញៅ", price: 6500 },
  { name: "ហូនានស", price: 5000 },
  { name: "ប៊ីយ៉ូកចូល", price: 20000 },

  // ── Meatballs ───────────────────────────────────────────────────────
  { name: "ប្រហិត1kg", price: 44000 },
  { name: "ប្រហិតត្រី/សាច់ស្រស់", price: 11000 },
  { name: "ប្រហិតត្រីផ្លូតបំពង/ប្រហិតសាច់គោបំពង", price: 30000 },
  { name: "ប្រហិតបំពងចានធំ", price: 50000 },
  { name: "រសជាតិផ្សែងៗ", price: 5000 },
  { name: "ពោះគោទឹកប្រហុក (L)", price: 50000 },
  { name: "ពោះគោទឹកប្រហុក (S)", price: 28000 },
  { name: "ពងមាន់", price: 1000 },
  { name: "ពពះសម្លណាក់", price: 4000 },

  // ── Drinks ──────────────────────────────────────────────────────────
  { name: "ទឹកក្រូច/ទឹកផ្លែឈើ", price: 3000 },
  { name: "ទឹកកៅហូ", price: 10000 },
  { name: "ទឹកក្រិកកោះកុង", price: 10000 },
  { name: "ទឹកពងមាន់", price: 2000 },
  { name: "ទឹកកស្នូ(ធំ)", price: 4500 },
  { name: "ទឹកស្វែង", price: 8000 },
];

/** Same list as paste-ready text for the admin bulk box: "name = price". */
export const POS_ITEMS_TEXT = POS_ITEMS.map((i) => `${i.name} = ${i.price}`).join("\n");
