#!/usr/bin/env python3
"""Create (or reset) the owner's Supabase Auth account.

The password is read from the BP_OWNER_PASSWORD environment variable and is
never written to a file, so it cannot end up in the repository. The stored
value is a bcrypt hash produced by Postgres, not the password itself.

    BP_OWNER_EMAIL=... BP_OWNER_PASSWORD=... python3 tools/create_owner.py
"""
import os
import sys

sys.path.insert(0, os.path.expanduser("~/workspace/skills/supabase-api"))
from supabase_client import mgmt_request, SupabaseError  # noqa: E402

ref = os.environ["SUPABASE_PROJECT_REF"]
email = os.environ.get("BP_OWNER_EMAIL")
password = os.environ.get("BP_OWNER_PASSWORD")
if not email or not password:
    sys.exit("set BP_OWNER_EMAIL and BP_OWNER_PASSWORD")
if "'" in password or "'" in email:
    sys.exit("refusing to interpolate a quote character")

sql = f"""
do $$
declare uid uuid;
begin
  select id into uid from auth.users where email = '{email}';

  if uid is null then
    uid := gen_random_uuid();
    insert into auth.users (
      instance_id, id, aud, role, email, encrypted_password,
      email_confirmed_at, created_at, updated_at,
      raw_app_meta_data, raw_user_meta_data, is_super_admin
    ) values (
      '00000000-0000-0000-0000-000000000000', uid,
      'authenticated', 'authenticated', '{email}',
      extensions.crypt('{password}', extensions.gen_salt('bf')),
      now(), now(), now(),
      '{{"provider":"email","providers":["email"]}}'::jsonb, '{{}}'::jsonb, false
    );
    insert into auth.identities (
      id, user_id, provider_id, identity_data, provider,
      last_sign_in_at, created_at, updated_at
    ) values (
      gen_random_uuid(), uid, uid::text,
      jsonb_build_object('sub', uid::text, 'email', '{email}',
                         'email_verified', true, 'phone_verified', false),
      'email', now(), now(), now()
    );
    raise notice 'owner created';
  else
    update auth.users
       set encrypted_password = extensions.crypt('{password}',
                                                 extensions.gen_salt('bf')),
           email_confirmed_at = coalesce(email_confirmed_at, now()),
           updated_at = now()
     where id = uid;
    raise notice 'owner password reset';
  end if;

  -- Prove the stored hash actually verifies the intended password, so a
  -- silent hashing/extension-path problem cannot pass as success.
  if not exists (
    select 1 from auth.users
     where id = uid
       and encrypted_password = extensions.crypt('{password}', encrypted_password)
  ) then
    raise exception 'password hash does not verify';
  end if;
end $$;
"""

try:
    mgmt_request("POST", f"projects/{ref}/database/migrations", body={"query": sql})
    print("owner account ready and hash verified")
except SupabaseError as exc:
    sys.exit(f"FAILED: {exc}")
