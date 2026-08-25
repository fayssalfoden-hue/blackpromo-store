-- Orders are placed through one validated function instead of a direct insert.
--
-- Two reasons:
--
-- 1. A direct anonymous INSERT with Prefer: return=representation becomes
--    INSERT ... RETURNING, which needs SELECT rights on bp_orders. Anonymous
--    visitors must never be able to read the order book, so that combination
--    can never work. This returns just the new order number.
--
-- 2. The old client sent delivery_fee and total in the request body, so a
--    customer could edit them before submitting. Prices now come from the
--    database: the unit price from the product, the fee from bp_wilayas.
--    The client cannot state a price at all.

create or replace function bp_place_order(
  p_product_id    uuid,
  p_name          text,
  p_last          text,
  p_phone         text,
  p_wilaya        smallint,
  p_commune       text,
  p_delivery_type text,
  p_color         text default null,
  p_size          text default null,
  p_qty           integer default 1
) returns bigint
language plpgsql
security definer
set search_path = public
as $$
declare
  v_price numeric(10,2);
  v_name  text;
  v_fee   integer;
  v_no    bigint;
begin
  if p_delivery_type not in ('home','stopdesk') then
    raise exception 'طريقة توصيل غير صحيحة';
  end if;
  if coalesce(btrim(p_name),'') = '' then raise exception 'الاسم مطلوب'; end if;
  if coalesce(btrim(p_phone),'') = '' then raise exception 'رقم الهاتف مطلوب'; end if;
  if coalesce(p_qty,0) < 1 then raise exception 'الكمية غير صحيحة'; end if;

  -- Price is whatever the catalogue says right now, never what the client sent.
  select case when sale_price is not null and sale_price < price
              then sale_price else price end,
         name
    into v_price, v_name
  from bp_products
  where id = p_product_id and is_active;

  if v_price is null then
    raise exception 'المنتج غير متوفر';
  end if;

  -- Fee comes from the wilaya table. NULL means the price was never supplied,
  -- so the order is refused rather than completed at an invented price.
  select case when p_delivery_type = 'home' then home_fee else stopdesk_fee end
    into v_fee
  from bp_wilayas
  where code = p_wilaya;

  if v_fee is null then
    raise exception 'التوصيل غير متوفر لهذه الولاية بهذه الطريقة';
  end if;

  insert into bp_orders (
    product_id, product_name, unit_price, color, size, qty,
    customer_name, customer_last, phone, wilaya_code, commune,
    delivery_type, delivery_fee, total, status
  ) values (
    p_product_id, v_name, v_price, p_color, p_size, p_qty,
    btrim(p_name), coalesce(btrim(p_last),''), btrim(p_phone), p_wilaya,
    coalesce(btrim(p_commune),''), p_delivery_type, v_fee,
    (v_price * p_qty) + v_fee, 'new'
  )
  returning order_no into v_no;

  return v_no;
end $$;

revoke all on function bp_place_order(uuid,text,text,text,smallint,text,text,text,text,integer) from public;
grant execute on function bp_place_order(uuid,text,text,text,smallint,text,text,text,text,integer)
  to anon, authenticated;

-- Direct inserts are no longer allowed: every order must go through the
-- function that validates it and sets the prices.
drop policy if exists bp_orders_insert on bp_orders;

-- Prove it: the function places an order, and the client cannot forge a price
-- or order into a wilaya with no fee for the chosen method.
do $$
declare pid uuid; no1 bigint; got numeric; fee integer; fired boolean;
begin
  select id into pid from bp_products where sale_price is not null limit 1;

  -- 9 Blida: stopdesk 470
  no1 := bp_place_order(pid, '__t', '__t', '0550000000', 9::smallint,
                        '__t', 'stopdesk', '#000000', 'M', 1);
  select total, delivery_fee into got, fee from bp_orders where order_no = no1;
  if fee <> 470 then
    raise exception 'fee came from the wrong place: expected 470, got %', fee;
  end if;

  -- 54 In Guezzam has NO stopdesk price: must be refused, not charged 0.
  fired := false;
  begin
    perform bp_place_order(pid, '__t', '__t', '0550000000', 54::smallint,
                           '__t', 'stopdesk', null, 'M', 1);
  exception when others then fired := true;
  end;
  if not fired then
    raise exception 'GUARD MISSING: stopdesk accepted for a wilaya with no stopdesk price';
  end if;

  -- 16 Alger has no price at all: both methods must be refused.
  fired := false;
  begin
    perform bp_place_order(pid, '__t', '__t', '0550000000', 16::smallint,
                           '__t', 'home', null, 'M', 1);
  exception when others then fired := true;
  end;
  if not fired then
    raise exception 'GUARD MISSING: home delivery accepted for an unpriced wilaya';
  end if;

  delete from bp_orders where customer_name = '__t';
  raise notice 'bp_place_order verified';
end $$;
