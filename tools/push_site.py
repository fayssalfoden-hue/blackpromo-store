#!/usr/bin/env python3
"""Publish the BLACK PROMO site to GitHub and enable Pages.

`git push` cannot authenticate here (the credential is injected only at
api.github.com), so commits are built through the Git Data API:
blobs -> tree -> commit -> ref.

The file list is explicit rather than a filesystem walk, so a stray local
artifact cannot reach the remote.
"""
import base64
import json
import os
import pathlib
import sys
import urllib.error
import urllib.request

OWNER = "fayssalfoden-hue"
REPO = "blackpromo-store"
BRANCH = "main"
ROOT = pathlib.Path("/agent/workspace/blackpromo")

TOKEN = os.environ.get("GITHUB_TOKEN")
if not TOKEN:
    sys.exit("GITHUB_TOKEN missing — run under RunWithCredentials")

API = "https://api.github.com"


def call(method, path, body=None, raw=False):
    url = path if path.startswith("http") else API + path
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(url, data=data, method=method, headers={
        "Authorization": "Bearer " + TOKEN,
        "Accept": "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
        "Content-Type": "application/json",
        "User-Agent": "blackpromo-publisher",
    })
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            b = r.read()
            return r.status, (json.loads(b) if b and not raw else b)
    except urllib.error.HTTPError as e:
        b = e.read()
        try:
            return e.code, json.loads(b)
        except Exception:
            return e.code, b.decode(errors="replace")


# ---------------------------------------------------------------- files
def collect():
    files = {}
    for p in sorted((ROOT / "site").rglob("*")):
        if p.is_file():
            files[str(p.relative_to(ROOT / "site"))] = p
    for p in sorted((ROOT / "sql").glob("*.sql")):
        files["sql/" + p.name] = p
    for name in ("build.py", "apply_sql.py", "create_owner.py", "push_site.py"):
        p = ROOT / "tools" / name
        if p.exists():
            files["tools/" + name] = p
    readme = ROOT / "README.md"
    if readme.exists():
        files["README.md"] = readme
    # config.local.json is deliberately excluded.
    return files


def main():
    st, repo = call("GET", f"/repos/{OWNER}/{REPO}")
    if st == 404:
        st, repo = call("POST", "/user/repos", {
            "name": REPO,
            "description": "BLACK PROMO — Algerian apparel storefront (Supabase + static HTML)",
            "private": False,
            "auto_init": True,
        })
        if st >= 300:
            sys.exit(f"create repo failed: {st} {repo}")
        print("repo created")
    else:
        print("repo exists")

    # Base commit (auto_init guarantees one exists)
    st, ref = call("GET", f"/repos/{OWNER}/{REPO}/git/ref/heads/{BRANCH}")
    if st >= 300:
        sys.exit(f"no {BRANCH} ref: {st} {ref}")
    base_sha = ref["object"]["sha"]

    files = collect()
    print(f"publishing {len(files)} files")

    tree = []
    for path, local in files.items():
        content = local.read_bytes()
        st, blob = call("POST", f"/repos/{OWNER}/{REPO}/git/blobs", {
            "content": base64.b64encode(content).decode(),
            "encoding": "base64",
        })
        if st >= 300:
            sys.exit(f"blob failed for {path}: {st} {blob}")
        tree.append({"path": path, "mode": "100644", "type": "blob", "sha": blob["sha"]})

    st, newtree = call("POST", f"/repos/{OWNER}/{REPO}/git/trees", {
        "base_tree": base_sha, "tree": tree})
    if st >= 300:
        sys.exit(f"tree failed: {st} {newtree}")

    msg = sys.argv[1] if len(sys.argv) > 1 else "Build BLACK PROMO storefront"
    st, commit = call("POST", f"/repos/{OWNER}/{REPO}/git/commits", {
        "message": msg, "tree": newtree["sha"], "parents": [base_sha]})
    if st >= 300:
        sys.exit(f"commit failed: {st} {commit}")

    st, upd = call("PATCH", f"/repos/{OWNER}/{REPO}/git/refs/heads/{BRANCH}",
                   {"sha": commit["sha"], "force": False})
    if st >= 300:
        sys.exit(f"ref update failed: {st} {upd}")
    print("commit", commit["sha"][:8])

    # GitHub Pages from the branch root
    st, pages = call("GET", f"/repos/{OWNER}/{REPO}/pages")
    if st == 404:
        st, pages = call("POST", f"/repos/{OWNER}/{REPO}/pages",
                         {"source": {"branch": BRANCH, "path": "/"}})
        print("pages create ->", st)
    else:
        print("pages already enabled ->", st)
    if isinstance(pages, dict) and pages.get("html_url"):
        print("URL:", pages["html_url"])
    else:
        print("URL:", f"https://{OWNER}.github.io/{REPO}/")

    # Verify the remote tree matches what we intended to publish.
    st, remote = call("GET",
        f"/repos/{OWNER}/{REPO}/git/trees/{commit['sha']}?recursive=1")
    if st < 300:
        got = {e["path"] for e in remote.get("tree", []) if e["type"] == "blob"}
        missing = set(files) - got
        if missing:
            print("WARNING missing from remote:", sorted(missing))
        else:
            print(f"remote tree verified: {len(got)} blobs")


if __name__ == "__main__":
    main()
