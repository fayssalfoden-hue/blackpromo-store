-- Delivery pricing, DA. Source: owner's table (53 priced rows).
--
-- Rows for the 5 wilayas with no data (16, 33, 37, 50, 56) EXIST but carry
-- NULL fees, so the storefront can say "price not set yet" instead of
-- silently omitting a whole wilaya or inventing a number for it.
--
-- 54 In Guezzam and 57 El Meghaier were supplied with stopdesk = 0. Per the
-- owner: missing data, same as the other five. NULL, not 0 — a 0 would render
-- as free office pickup and nobody could tell it from a real price.

insert into bp_wilayas (code, name_ar, name_fr, home_fee, stopdesk_fee) values
  ( 1, 'أدرار',           'Adrar',              1400,  970),
  ( 2, 'الشلف',           'Chlef',               850,  520),
  ( 3, 'الأغواط',         'Laghouat',            950,  620),
  ( 4, 'أم البواقي',      'Oum El Bouaghi',      850,  520),
  ( 5, 'باتنة',           'Batna',               900,  520),
  ( 6, 'بجاية',           'Bejaia',              800,  520),
  ( 7, 'بسكرة',           'Biskra',              950,  620),
  ( 8, 'بشار',            'Bechar',             1200,  970),
  ( 9, 'البليدة',         'Blida',               600,  470),
  (10, 'البويرة',         'Bouira',              700,  520),
  (11, 'تمنراست',         'Tamanrasset',        1600, 1120),
  (12, 'تبسة',            'Tebessa',             900,  570),
  (13, 'تلمسان',          'Tlemcen',             900,  570),
  (14, 'تيارت',           'Tiaret',              850,  520),
  (15, 'تيزي وزو',        'Tizi Ouzou',          750,  520),
  (16, 'الجزائر',         'Alger',               null, null),
  (17, 'الجلفة',          'Djelfa',              950,  570),
  (18, 'جيجل',            'Jijel',               900,  520),
  (19, 'سطيف',            'Setif',               800,  520),
  (20, 'سعيدة',           'Saida',               900,  570),
  (21, 'سكيكدة',          'Skikda',              900,  520),
  (22, 'سيدي بلعباس',     'Sidi Bel Abbes',      900,  520),
  (23, 'عنابة',           'Annaba',              850,  520),
  (24, 'قالمة',           'Guelma',              900,  520),
  (25, 'قسنطينة',         'Constantine',         800,  520),
  (26, 'المدية',          'Medea',               800,  520),
  (27, 'مستغانم',         'Mostaganem',          900,  520),
  (28, 'المسيلة',         'MSila',               850,  570),
  (29, 'معسكر',           'Mascara',             900,  520),
  (30, 'ورقلة',           'Ouargla',             950,  670),
  (31, 'وهران',           'Oran',                800,  520),
  (32, 'البيض',           'El Bayadh',          1100,  670),
  (33, 'إليزي',           'Illizi',              null, null),
  (34, 'برج بوعريريج',    'Bordj Bou Arreridj',  800,  520),
  (35, 'بومرداس',         'Boumerdes',           700,  520),
  (36, 'الطارف',          'El Tarf',             850,  520),
  (37, 'تندوف',           'Tindouf',             null, null),
  (38, 'تيسمسيلت',        'Tissemsilt',          900,  520),
  (39, 'الوادي',          'El Oued',             950,  670),
  (40, 'خنشلة',           'Khenchela',           900,  450),
  (41, 'سوق أهراس',       'Souk Ahras',          900,  520),
  (42, 'تيبازة',          'Tipaza',              700,  520),
  (43, 'ميلة',            'Mila',                900,  520),
  (44, 'عين الدفلى',      'Ain Defla',           900,  520),
  (45, 'النعامة',         'Naama',              1100,  670),
  (46, 'عين تموشنت',      'Ain Temouchent',      900,  520),
  (47, 'غرداية',          'Ghardaia',            950,  620),
  (48, 'غليزان',          'Relizane',            900,  520),
  (49, 'تيميمون',         'Timimoun',           1400,  970),
  (50, 'برج باجي مختار',  'Bordj Badji Mokhtar', null, null),
  (51, 'أولاد جلال',      'Ouled Djellal',       950,  620),
  (52, 'بني عباس',        'Beni Abbes',         1200,  970),
  (53, 'عين صالح',        'In Salah',           1600, 1120),
  (54, 'عين قزام',        'In Guezzam',         1600, null),
  (55, 'تقرت',            'Touggourt',           950,  670),
  (56, 'جانت',            'Djanet',              null, null),
  (57, 'المغير',          'El Meghaier',         950, null),
  (58, 'المنيعة',         'El Menia',           1000,  670)
on conflict (code) do update
  set name_ar      = excluded.name_ar,
      name_fr      = excluded.name_fr,
      home_fee     = excluded.home_fee,
      stopdesk_fee = excluded.stopdesk_fee;

-- Assert the seed matches what was supplied, so a silent typo in the list
-- above cannot pass as a successful seed.
do $$
declare n_total int; n_home int; n_stop int; n_zero int;
begin
  select count(*),
         count(home_fee),
         count(stopdesk_fee),
         count(*) filter (where home_fee = 0 or stopdesk_fee = 0)
    into n_total, n_home, n_stop, n_zero
  from bp_wilayas;

  if n_total <> 58 then
    raise exception 'SEED WRONG: expected 58 wilaya rows, got %', n_total;
  end if;
  -- 53 supplied home prices (58 minus the 5 with no data at all)
  if n_home <> 53 then
    raise exception 'SEED WRONG: expected 53 home prices, got %', n_home;
  end if;
  -- 51 stopdesk prices (53 minus In Guezzam and El Meghaier)
  if n_stop <> 51 then
    raise exception 'SEED WRONG: expected 51 stopdesk prices, got %', n_stop;
  end if;
  if n_zero <> 0 then
    raise exception 'SEED WRONG: % row(s) carry a 0 fee', n_zero;
  end if;
  raise notice 'wilaya seed verified: 58 rows, 53 home, 51 stopdesk, 0 zeroes';
end $$;
