-- BLACK PROMO — schema
-- Conventions follow the OLEVS watch store: bp_ table prefix, prices in DA.

-- ---------------------------------------------------------------
-- Arabic search normalisation.
-- Without this, a search for تيشيرت misses تى شيرت / التيشيرت / تيشيرت
-- with tashkeel. Strips diacritics + tatweel, folds alef/ya/ta-marbuta
-- variants, removes all whitespace so spaced compounds still match.
-- IMMUTABLE so it can back a generated column.
-- ---------------------------------------------------------------
create or replace function bp_norm_ar(t text)
returns text
language sql
immutable
as $$
  select regexp_replace(
           translate(
             regexp_replace(coalesce(lower(t), ''),
                            '[ً-ْٰـ]', '', 'g'),
             'أإآٱىة',
             'اااايه'
           ),
           '\s+', '', 'g'
         );
$$;

-- ---------------------------------------------------------------
-- Wilayas / delivery pricing.
-- home_fee and stopdesk_fee are NULLABLE ON PURPOSE. NULL means
-- "nobody has told us this price". It must never be coerced to 0,
-- because 0 renders as free delivery and is indistinguishable from
-- a real price. Five wilayas have no data at all; two more have no
-- stopdesk figure. Those stay NULL and the option is hidden.
-- ---------------------------------------------------------------
create table if not exists bp_wilayas (
  code          smallint primary key check (code between 1 and 58),
  name_ar       text     not null,
  name_fr       text     not null,
  home_fee      integer  check (home_fee > 0),
  stopdesk_fee  integer  check (stopdesk_fee > 0),
  -- Home delivery must always cost more than office pickup. Enforced
  -- here, not only in the UI (same rule as the watch store).
  constraint bp_home_costs_more
    check (home_fee is null or stopdesk_fee is null or home_fee > stopdesk_fee)
);

comment on column bp_wilayas.home_fee is
  'DA. NULL = price not supplied by the owner. Never 0.';
comment on column bp_wilayas.stopdesk_fee is
  'DA. NULL = no Yalidine office / price not supplied. Never 0.';

-- ---------------------------------------------------------------
-- Products
-- ---------------------------------------------------------------
create table if not exists bp_products (
  id           uuid primary key default gen_random_uuid(),
  name         text    not null check (length(btrim(name)) > 0),
  description  text    not null default '',
  price        numeric(10,2) not null check (price > 0),

  -- The ORIGINAL price is never touched. The owner only ever sets
  -- sale_price. NULL = no discount => no badge, no strikethrough.
  sale_price   numeric(10,2) check (sale_price > 0),

  gender       text    not null default 'unisex'
                 check (gender in ('men','women','unisex')),
  category     text    not null default 'casual'
                 check (category in ('casual','sport','formal')),
  stock        integer not null default 0 check (stock >= 0),

  -- Owner-managed option lists, per product.
  colors       jsonb   not null default '[]'::jsonb,
  sizes        jsonb   not null default '[]'::jsonb,

  is_active    boolean not null default true,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),

  -- A "discount" that is not a discount is a data-entry error, not a
  -- product state. Refuse it at write time.
  constraint bp_sale_below_price
    check (sale_price is null or sale_price < price),

  constraint bp_colors_is_array check (jsonb_typeof(colors) = 'array'),
  constraint bp_sizes_is_array  check (jsonb_typeof(sizes)  = 'array')
);

-- Discount percentage is DERIVED, never stored independently, so it
-- can never disagree with the two prices it comes from.
alter table bp_products drop column if exists discount_pct;
alter table bp_products
  add column discount_pct integer
  generated always as (
    case
      when sale_price is not null and price > 0 and sale_price < price
      then round(((price - sale_price) / price) * 100)::integer
      else null
    end
  ) stored;

comment on column bp_products.discount_pct is
  'Derived. NULL when there is no discount — the UI keys the badge off NULL.';

-- Normalised haystack for Arabic search: name + description.
alter table bp_products drop column if exists search_norm;
alter table bp_products
  add column search_norm text
  generated always as (bp_norm_ar(name || ' ' || description)) stored;

create index if not exists bp_products_search_idx  on bp_products (search_norm);
create index if not exists bp_products_active_idx  on bp_products (is_active);
create index if not exists bp_products_gender_idx  on bp_products (gender, category);

-- ---------------------------------------------------------------
-- Multiple images per product. position 0 is the primary image.
-- ---------------------------------------------------------------
create table if not exists bp_product_images (
  id         uuid primary key default gen_random_uuid(),
  product_id uuid not null references bp_products(id) on delete cascade,
  url        text not null,
  position   integer not null default 0,
  created_at timestamptz not null default now(),
  unique (product_id, position)
);
create index if not exists bp_product_images_product_idx
  on bp_product_images (product_id, position);

-- ---------------------------------------------------------------
-- Owner-managed bands / carousels.
-- A band belongs to a page and has a position on that page. Products
-- are LINKED, so one product can sit in many bands with no duplication.
-- ---------------------------------------------------------------
create table if not exists bp_bands (
  id            uuid primary key default gen_random_uuid(),
  title         text not null check (length(btrim(title)) > 0),
  page          text not null default 'home'
                  check (page in ('home','men','women')),
  position      integer not null default 0,
  -- NULL = show every linked product. No hardcoded maximum.
  product_limit integer check (product_limit is null or product_limit > 0),
  is_active     boolean not null default true,
  created_at    timestamptz not null default now()
);
create index if not exists bp_bands_page_idx on bp_bands (page, position);

create table if not exists bp_band_products (
  band_id    uuid not null references bp_bands(id)    on delete cascade,
  product_id uuid not null references bp_products(id) on delete cascade,
  position   integer not null default 0,
  primary key (band_id, product_id)
);
create index if not exists bp_band_products_band_idx
  on bp_band_products (band_id, position);

-- ---------------------------------------------------------------
-- Orders. Status set matches the watch store: new / confirmed / shipped.
-- ---------------------------------------------------------------
create table if not exists bp_orders (
  id             uuid primary key default gen_random_uuid(),
  order_no       bigint generated always as identity,
  product_id     uuid references bp_products(id) on delete set null,

  -- Snapshot of what was actually sold, so a later price or name edit
  -- cannot rewrite the history of an order already placed.
  product_name   text    not null,
  unit_price     numeric(10,2) not null check (unit_price > 0),
  color          text,
  size           text,
  qty            integer not null default 1 check (qty > 0),

  customer_name  text not null check (length(btrim(customer_name)) > 0),
  customer_last  text not null default '',
  phone          text not null check (length(btrim(phone)) > 0),
  wilaya_code    smallint not null references bp_wilayas(code),
  commune        text not null default '',

  delivery_type  text not null check (delivery_type in ('home','stopdesk')),
  delivery_fee   integer not null check (delivery_fee > 0),
  total          numeric(10,2) not null check (total > 0),

  status         text not null default 'new'
                   check (status in ('new','confirmed','shipped')),
  created_at     timestamptz not null default now()
);
create index if not exists bp_orders_status_idx on bp_orders (status, created_at desc);

-- ---------------------------------------------------------------
-- Broad search, then the customer narrows with the sidebar.
-- Matches name OR description, ignores category entirely.
-- ---------------------------------------------------------------
create or replace function bp_search_products(q text)
returns setof bp_products
language sql
stable
as $$
  select *
  from bp_products
  where is_active
    and (
      coalesce(btrim(q), '') = ''
      or search_norm like '%' || bp_norm_ar(q) || '%'
    )
  order by created_at desc;
$$;

-- ---------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------
alter table bp_products       enable row level security;
alter table bp_product_images enable row level security;
alter table bp_bands          enable row level security;
alter table bp_band_products  enable row level security;
alter table bp_wilayas        enable row level security;
alter table bp_orders         enable row level security;

-- Public read of the catalogue.
drop policy if exists bp_products_read on bp_products;
create policy bp_products_read on bp_products
  for select to anon, authenticated using (true);

drop policy if exists bp_images_read on bp_product_images;
create policy bp_images_read on bp_product_images
  for select to anon, authenticated using (true);

drop policy if exists bp_bands_read on bp_bands;
create policy bp_bands_read on bp_bands
  for select to anon, authenticated using (true);

drop policy if exists bp_band_products_read on bp_band_products;
create policy bp_band_products_read on bp_band_products
  for select to anon, authenticated using (true);

drop policy if exists bp_wilayas_read on bp_wilayas;
create policy bp_wilayas_read on bp_wilayas
  for select to anon, authenticated using (true);

-- A customer may place an order but must never read the order book.
drop policy if exists bp_orders_insert on bp_orders;
create policy bp_orders_insert on bp_orders
  for insert to anon, authenticated with check (true);

drop policy if exists bp_orders_owner_read on bp_orders;
create policy bp_orders_owner_read on bp_orders
  for select to authenticated using (true);

drop policy if exists bp_orders_owner_update on bp_orders;
create policy bp_orders_owner_update on bp_orders
  for update to authenticated using (true) with check (true);

drop policy if exists bp_orders_owner_delete on bp_orders;
create policy bp_orders_owner_delete on bp_orders
  for delete to authenticated using (true);

-- Owner (signed-in) writes to the catalogue.
do $$
declare t text;
begin
  foreach t in array array['bp_products','bp_product_images','bp_bands',
                           'bp_band_products','bp_wilayas']
  loop
    execute format('drop policy if exists %I on %I', 'bp_' || t || '_write', t);
    execute format(
      'create policy %I on %I for all to authenticated using (true) with check (true)',
      'bp_' || t || '_write', t);
  end loop;
end $$;
