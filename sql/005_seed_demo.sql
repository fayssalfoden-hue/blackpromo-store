-- DEMO CATALOGUE — sample rows so the owner can see the store working.
-- These carry NO images: the sandbox cannot upload to Storage, and pointing
-- them at the Stitch placeholder URLs would look fine now and silently break
-- when those temporary URLs expire. The owner adds real photos from the
-- dashboard. Delete these rows once real products are in.
--
-- Two products are discounted and two are not, so both display paths are
-- visible immediately.

insert into bp_products (name, description, price, sale_price, gender, category, stock, colors, sizes)
values
  ('تيشيرت قطن فاخر',
   'تيشيرت قطن 100% بقصة مريحة، مناسب للاستعمال اليومي.',
   4500, 3400, 'men', 'casual', 25,
   '["#0a192f","#000000","#c19a6b"]'::jsonb, '["S","M","L","XL"]'::jsonb),

  ('قميص عصري بأزرار',
   'قميص بقصة حديثة من قماش يتنفس، يصلح للعمل والمناسبات.',
   8500, null, 'men', 'formal', 12,
   '["#ffffff","#0a192f"]'::jsonb, '["M","L","XL","XXL"]'::jsonb),

  ('سترة رياضية بسحاب',
   'سترة تدريب خفيفة بسحاب كامل، مقاومة للرياح.',
   9800, 7900, 'men', 'sport', 8,
   '["#000000","#c41e3a"]'::jsonb, '["S","M","L","XL","XXL"]'::jsonb),

  ('بلوزة حريرية ناعمة',
   'بلوزة بملمس حريري وانسدال أنيق.',
   6200, null, 'women', 'casual', 18,
   '["#f4c2c2","#ffffff","#000000"]'::jsonb, '["XS","S","M","L"]'::jsonb),

  ('بنطال رياضي نسائي',
   'بنطال ضاغط مرن مناسب للتمارين والمشي.',
   5600, 4200, 'women', 'sport', 30,
   '["#000000","#44474d"]'::jsonb, '["XS","S","M","L","XL"]'::jsonb),

  ('فستان صيفي خفيف',
   'فستان صيفي بقماش خفيف وتصميم بسيط.',
   11000, null, 'women', 'casual', 6,
   '["#f4c2c2","#add8e6"]'::jsonb, '["S","M","L"]'::jsonb)
on conflict do nothing;

-- Bands. One product deliberately appears in two bands, to exercise the
-- "same product in several carousels without duplicating it" requirement.
insert into bp_bands (title, page, position, product_limit) values
  ('الأكثر مبيعاً - رجال', 'home',  0, null),
  ('الأكثر مبيعاً - نساء', 'home',  1, null),
  ('عروض وتخفيضات',        'home',  2, 4),
  ('ملابس رياضية',          'men',   0, null),
  ('ملابس كاجوال',          'men',   1, null),
  ('ملابس كاجوال',          'women', 0, null),
  ('ملابس رياضية',          'women', 1, null)
on conflict do nothing;

-- Link products to bands by matching on the fields, so this file is rerunnable.
insert into bp_band_products (band_id, product_id, position)
select b.id, p.id,
       row_number() over (partition by b.id order by p.created_at)
from bp_bands b
join bp_products p on (
     (b.title = 'الأكثر مبيعاً - رجال' and b.page = 'home'  and p.gender = 'men')
  or (b.title = 'الأكثر مبيعاً - نساء' and b.page = 'home'  and p.gender = 'women')
  or (b.title = 'عروض وتخفيضات'        and b.page = 'home'  and p.sale_price is not null)
  or (b.title = 'ملابس رياضية'          and b.page = 'men'   and p.gender = 'men'   and p.category = 'sport')
  or (b.title = 'ملابس كاجوال'          and b.page = 'men'   and p.gender = 'men'   and p.category in ('casual','formal'))
  or (b.title = 'ملابس كاجوال'          and b.page = 'women' and p.gender = 'women' and p.category = 'casual')
  or (b.title = 'ملابس رياضية'          and b.page = 'women' and p.gender = 'women' and p.category = 'sport')
)
on conflict (band_id, product_id) do nothing;

-- Verify the seed produced what it claims.
do $$
declare n_prod int; n_disc int; n_band int; n_link int; multi int;
begin
  select count(*) into n_prod from bp_products;
  select count(*) into n_disc from bp_products where discount_pct is not null;
  select count(*) into n_band from bp_bands;
  select count(*) into n_link from bp_band_products;
  -- how many products sit in more than one band
  select count(*) into multi from (
    select product_id from bp_band_products group by product_id having count(*) > 1
  ) x;

  if n_prod < 6 then raise exception 'SEED: expected >=6 products, got %', n_prod; end if;
  if n_disc <> 3 then raise exception 'SEED: expected 3 discounted products, got %', n_disc; end if;
  if n_band < 7 then raise exception 'SEED: expected >=7 bands, got %', n_band; end if;
  if n_link = 0 then raise exception 'SEED: no products linked to bands'; end if;
  if multi = 0 then
    raise exception 'SEED: no product appears in more than one band — the '
                    'multi-band requirement is not actually exercised';
  end if;
  raise notice 'seed ok: % products (% discounted), % bands, % links, % multi-band',
               n_prod, n_disc, n_band, n_link, multi;
end $$;
