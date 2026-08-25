#!/usr/bin/env python3
"""Apply a .sql file to the Supabase project as a migration.

Reads the SQL from a file rather than the command line so quoting and
size are never a factor.

    python3 tools/apply_sql.py sql/001_schema.sql
"""
import os
import sys

sys.path.insert(0, os.path.expanduser("~/workspace/skills/supabase-api"))
from supabase_client import mgmt_request, out, SupabaseError  # noqa: E402

ref = os.environ.get("SUPABASE_PROJECT_REF")
if not ref:
    sys.exit("SUPABASE_PROJECT_REF not set — run under RunWithCredentials")

path = sys.argv[1]
with open(path, encoding="utf-8") as fh:
    sql = fh.read()

print(f"applying {path} ({len(sql)} chars) to {ref}", file=sys.stderr)
try:
    out(mgmt_request("POST", f"projects/{ref}/database/migrations",
                     body={"query": sql}))
except SupabaseError as exc:
    sys.exit(f"FAILED: {exc}")
