-- Prove each guard REFUSES what it is supposed to refuse, and that the
-- derived columns compute what they claim. Raises if any guard is absent,
-- so a silently-missing constraint cannot pass as a pass.
do $$
declare
  fired boolean;
  pct   integer;
  norm  text;
  pid   uuid;
begin
  ---------------------------------------------------------------
  -- 1. sale_price >= price must be refused
  ---------------------------------------------------------------
  fired := false;
  begin
    insert into bp_products (name, price, sale_price)
    values ('__guardtest_a', 1000, 1000);
  exception when check_violation then fired := true;
  end;
  if not fired then
    raise exception 'GUARD MISSING: sale_price = price was accepted';
  end if;

  fired := false;
  begin
    insert into bp_products (name, price, sale_price)
    values ('__guardtest_b', 1000, 1200);
  exception when check_violation then fired := true;
  end;
  if not fired then
    raise exception 'GUARD MISSING: sale_price > price was accepted';
  end if;

  ---------------------------------------------------------------
  -- 2. sale_price = 0 must be refused (0 is not a discount)
  ---------------------------------------------------------------
  fired := false;
  begin
    insert into bp_products (name, price, sale_price)
    values ('__guardtest_c', 1000, 0);
  exception when check_violation then fired := true;
  end;
  if not fired then
    raise exception 'GUARD MISSING: sale_price = 0 was accepted';
  end if;

  ---------------------------------------------------------------
  -- 3. discount_pct must be NULL with no sale price, and correct with one
  ---------------------------------------------------------------
  insert into bp_products (name, price)
  values ('__guardtest_nodisc', 1000) returning id into pid;
  select discount_pct into pct from bp_products where id = pid;
  if pct is not null then
    raise exception 'DERIVED WRONG: no sale price should give NULL pct, got %', pct;
  end if;
  delete from bp_products where id = pid;

  -- 12500 -> 9800 is 21.6% => 22% rounded
  insert into bp_products (name, price, sale_price)
  values ('__guardtest_disc', 12500, 9800) returning id into pid;
  select discount_pct into pct from bp_products where id = pid;
  if pct <> 22 then
    raise exception 'DERIVED WRONG: expected 22, got %', pct;
  end if;

  -- clearing the sale price must clear the badge
  update bp_products set sale_price = null where id = pid;
  select discount_pct into pct from bp_products where id = pid;
  if pct is not null then
    raise exception 'DERIVED WRONG: clearing sale_price left pct = %', pct;
  end if;
  delete from bp_products where id = pid;

  ---------------------------------------------------------------
  -- 4. Arabic normalisation folds the variants we rely on
  ---------------------------------------------------------------
  -- spaced compound must normalise onto the joined form
  if bp_norm_ar('تي شيرت') <> bp_norm_ar('تيشيرت') then
    raise exception 'NORM WRONG: spaced form did not fold';
  end if;
  -- alef variants must fold
  if bp_norm_ar('أحمر') <> bp_norm_ar('احمر') then
    raise exception 'NORM WRONG: alef hamza did not fold';
  end if;
  -- ta marbuta must fold
  if bp_norm_ar('سترة') <> bp_norm_ar('ستره') then
    raise exception 'NORM WRONG: ta marbuta did not fold';
  end if;

  ---------------------------------------------------------------
  -- 5. Delivery fees: 0 must be refused, and home must exceed stopdesk
  ---------------------------------------------------------------
  fired := false;
  begin
    insert into bp_wilayas (code, name_ar, name_fr, home_fee, stopdesk_fee)
    values (58, '__t', '__t', 1000, 0);
  exception when check_violation then fired := true;
  end;
  if not fired then
    raise exception 'GUARD MISSING: stopdesk_fee = 0 was accepted';
  end if;

  fired := false;
  begin
    insert into bp_wilayas (code, name_ar, name_fr, home_fee, stopdesk_fee)
    values (58, '__t', '__t', 400, 900);
  exception when check_violation then fired := true;
  end;
  if not fired then
    raise exception 'GUARD MISSING: home cheaper than stopdesk was accepted';
  end if;

  -- but NULL fees must be ALLOWED — that is how an unknown price is stored
  insert into bp_wilayas (code, name_ar, name_fr, home_fee, stopdesk_fee)
  values (58, '__guardtest', '__guardtest', null, null);
  delete from bp_wilayas where code = 58;

  ---------------------------------------------------------------
  -- 6. Order status vocabulary is closed
  ---------------------------------------------------------------
  fired := false;
  begin
    insert into bp_wilayas (code, name_ar, name_fr, home_fee, stopdesk_fee)
      values (57, '__o', '__o', 900, 500);
    insert into bp_orders (product_name, unit_price, customer_name, phone,
                           wilaya_code, delivery_type, delivery_fee, total, status)
    values ('x', 100, 'n', '05', 57, 'home', 900, 1000, 'cancelled');
  exception when check_violation then fired := true;
  end;
  delete from bp_wilayas where code = 57;
  if not fired then
    raise exception 'GUARD MISSING: unknown order status was accepted';
  end if;

  raise notice 'ALL GUARDS VERIFIED';
end $$;

-- Nothing may survive this file.
delete from bp_products where name like '__guardtest%';
delete from bp_wilayas  where name_ar like '__%';
