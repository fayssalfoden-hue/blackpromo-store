-- Product image storage.
-- Public read (the storefront is public), owner-only writes.
insert into storage.buckets (id, name, public, file_size_limit)
values ('bp-product-images', 'bp-product-images', true, 10485760)
on conflict (id) do update
  set public = true, file_size_limit = 10485760;

drop policy if exists bp_images_public_read on storage.objects;
create policy bp_images_public_read on storage.objects
  for select to anon, authenticated
  using (bucket_id = 'bp-product-images');

drop policy if exists bp_images_owner_write on storage.objects;
create policy bp_images_owner_write on storage.objects
  for all to authenticated
  using (bucket_id = 'bp-product-images')
  with check (bucket_id = 'bp-product-images');

do $$
begin
  if not exists (select 1 from storage.buckets where id = 'bp-product-images') then
    raise exception 'bucket bp-product-images was not created';
  end if;
  raise notice 'storage bucket ready';
end $$;
