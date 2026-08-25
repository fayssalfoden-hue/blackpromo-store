# BLACK PROMO — storefront

Arabic (RTL) apparel storefront for the Algerian market. Static HTML + Tailwind
(CDN) on GitHub Pages, with Supabase for data, auth and image storage.

Built from the Stitch design exports **without altering the design**: the build
script may only add attributes, add new nodes, and append `<script>` tags. Every
edit asserts its anchor string exists first, and the build then re-checks its own
output, so a design change fails the build instead of half-applying.

## Pages

| File | Purpose |
|---|---|
| `index.html` | Homepage — owner-managed bands |
| `men.html` / `women.html` | Category pages — owner-managed bands |
| `search.html` | Broad search, then sidebar filtering |
| `product.html` | Product detail + order confirmation (`?id=<product>`) |
| `login.html` | Owner login |
| `dashboard.html` | Products, orders, bands |

## Data model (`sql/`)

Run the files in order against the Supabase project.

- `bp_products` — `price` is the original and is never modified. The owner only
  sets `sale_price`. `discount_pct` is a **generated column**, so the badge
  percentage can never disagree with the two prices, and it is `NULL` whenever
  there is no discount — which is exactly what the UI keys the badge off.
  A `CHECK` refuses `sale_price >= price` and `sale_price = 0`.
- `bp_product_images` — many per product; `position 0` is the primary image.
- `bp_bands` + `bp_band_products` — bands belong to a page and carry a position.
  Products are *linked*, so one product can appear in any number of bands with no
  duplication. `product_limit` `NULL` means "show all linked products".
- `bp_orders` — snapshots product name and unit price, so a later price edit
  cannot rewrite an order already placed. Status is `new` / `confirmed` / `shipped`.
- `bp_wilayas` — delivery pricing.

### Delivery pricing: why some fees are NULL

`home_fee` and `stopdesk_fee` are nullable **on purpose**. `NULL` means nobody has
supplied that price. It is never coerced to `0`, because `0` renders as free
delivery and is indistinguishable from a real price.

- No price at all (option hidden, wilaya disabled in the dropdown):
  **16 Alger, 33 Illizi, 37 Tindouf, 50 Bordj Badji Mokhtar, 56 Djanet**
- No stopdesk price (office pickup hidden, home delivery works):
  **54 In Guezzam, 57 El Meghaier**

A database `CHECK` also enforces that home delivery always costs more than office
pickup, so a transposed pair is refused at write time rather than displayed.

### Arabic search

`bp_norm_ar()` strips diacritics and tatweel, folds alef/ya/ta-marbuta variants
and removes whitespace. `bp_products.search_norm` is a generated column over
`name + description`, and `bp_search_products(q)` normalises the query the same
way — so `تي شيرت`, `تيشيرت` and `التيشيرت` all match. Search never pre-filters by
category; the sidebar narrows the results afterwards.

## Build

```bash
python3 tools/build.py        # regenerate the pages from the Stitch exports
python3 tools/push_site.py    # publish + enable Pages (needs GITHUB_TOKEN)
```

`assets/config.js` holds the Supabase URL and the **publishable** key. That key is
public by design and is constrained by Row Level Security: anonymous visitors can
read the catalogue and insert an order, but cannot read the order book or modify
anything.

## Credentials

The owner account lives in Supabase Auth (bcrypt-hashed there). No password is
stored in this repository. `tools/create_owner.py` reads `BP_OWNER_PASSWORD` from
the environment and only ever sends a hash to the database.

**The current owner password is 6 characters and was shared in plaintext during
setup — change it.**

## Demo data

`sql/005_seed_demo.sql` inserts six sample products and seven bands so the store
is visible immediately. They deliberately carry **no images**: the placeholder
image URLs in the Stitch exports are temporary and would break silently later.
Add real photos from the dashboard, then delete the demo rows.

## Communes

`bp_communes` holds 1,541 communes across all 58 wilayas (Arabic + Latin names),
so the order page's commune field is the `<select>` the design specifies and
cascades from the chosen wilaya. Deliberately the 58-wilaya division rather than
the newer 69-wilaya one, because the owner's delivery price table is keyed on the
58-wilaya codes and that table is the authority. Validated before loading: all 58
codes present, no missing names, no duplicate name inside a wilaya, and each
wilaya's declared commune count equal to its actual row count.

## Known gaps

- **Order statuses.** `new` / `confirmed` / `shipped` only, matching the watch
  store. There is no state for a refused or returned COD parcel.
- **Two design systems.** The homepage and category pages use the dark "Electric
  Semiotics" palette; the product, login and dashboard pages use the light "Haute
  Semiotics" palette. Both came that way from Stitch and were left untouched.
