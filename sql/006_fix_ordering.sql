-- Remove the image rows my verification run attached to the wrong product.
-- (Non-deterministic row ordering put the second upload on قميص عصري بأزرار,
-- whose photos would have been a black t-shirt.)
delete from bp_product_images
where product_id in (select id from bp_products where name = 'قميص عصري بأزرار');

-- Make created_at distinct so ordering is stable even without a tiebreaker.
with ordered as (
  select id, row_number() over (order by name) as n from bp_products
)
update bp_products p
   set created_at = now() - (o.n || ' seconds')::interval
  from ordered o
 where o.id = p.id;

do $$
declare bad int; dupes int;
begin
  select count(*) into bad from bp_product_images i
    join bp_products p on p.id = i.product_id
   where p.name = 'قميص عصري بأزرار';
  if bad <> 0 then raise exception 'cleanup failed: % stray rows', bad; end if;

  select count(*) into dupes from (
    select created_at from bp_products group by created_at having count(*) > 1
  ) x;
  if dupes <> 0 then
    raise exception 'still % duplicated created_at values', dupes;
  end if;
  raise notice 'images cleaned, created_at now distinct';
end $$;
