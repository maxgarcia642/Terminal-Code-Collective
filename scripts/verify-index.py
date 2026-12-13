#!/usr/bin/env python3
"""Re-verify every GitHub repository linked from REPO-INDEX.md (PROJECT-PLAN milestone M0).

    python3 scripts/verify-index.py REPO-INDEX.md [--out repo-index-check.json]

Needs the GitHub CLI (`gh`) signed in. Uses only the search API, so it also works where per-repository
REST calls are blocked. For each repository it records stars, the licence GitHub detects (SPDX), the
archived flag, the last push and the main language, then prints what needs a human look: archived
repositories, no push for a year, licences GitHub cannot classify, and links that no longer resolve.

How it stays inside GitHub's limits:
- Up to 20 `repo:` qualifiers per query, separated by spaces. Several qualifiers act as OR. The
  explicit OR operator is rejected for qualifiers (HTTP 422, "logical operators only apply to text").
- About 26 queries a minute; the search limit is 30.
- A query that names a repository that does not exist fails with HTTP 422 for the whole batch, so a
  failing batch is split in half until the bad name is isolated.
- Forks are left out of search results unless asked for, so anything not returned by name is retried
  once with `fork:true`.
- Progress is saved after every batch.
"""
import argparse, datetime, json, re, subprocess, sys, time

PACE = 2.3
BATCH = 20
SKIP_OWNERS = {"orgs", "topics", "search", "features", "sponsors", "settings", "about", "marketplace", "collections", "apps"}


def search(query, per_page=100):
    for attempt in range(5):
        p = subprocess.run(["gh", "api", "-X", "GET", "search/repositories", "-f", f"q={query}", "-f", f"per_page={per_page}"],
                           capture_output=True, text=True)
        time.sleep(PACE)
        if p.returncode == 0:
            return "ok", json.loads(p.stdout).get("items", [])
        err = (p.stdout + p.stderr).lower()
        if "422" in err or "cannot be searched" in err or "validation failed" in err:
            return "missing", []
        if "rate limit" in err or "secondary" in err or "abuse" in err:
            print(f"  rate limited; waiting {20 * (attempt + 1)} s", file=sys.stderr, flush=True)
            time.sleep(20 * (attempt + 1))
            continue
        print(f"  error ({p.returncode}): {err.strip()[:160]}", file=sys.stderr, flush=True)
        time.sleep(3)
    return "error", []


def keep(found, item):
    found[item["full_name"].lower()] = {
        "full_name": item["full_name"], "stars": item["stargazers_count"],
        "license": (item.get("license") or {}).get("spdx_id"), "archived": item["archived"],
        "pushed_at": item["pushed_at"], "language": item.get("language"), "fork": item["fork"]}


def check(slugs, found, missing, errors):
    status, items = search(" ".join(f"repo:{s}" for s in slugs))
    for it in items:
        keep(found, it)
    if status == "ok":
        return
    if len(slugs) == 1:
        (missing if status == "missing" else errors).append(slugs[0])
        return
    mid = len(slugs) // 2
    check(slugs[:mid], found, missing, errors)
    check(slugs[mid:], found, missing, errors)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("index")
    ap.add_argument("--out", default="repo-index-check.json")
    args = ap.parse_args()

    text = open(args.index, encoding="utf-8").read()
    slugs, seen = [], set()
    for owner, repo in re.findall(r"https://github\.com/([A-Za-z0-9_.-]+)/([A-Za-z0-9_.-]+)", text):
        slug = f"{owner}/{repo}".rstrip(".")
        slug = slug[:-4] if slug.endswith(".git") else slug
        if owner.lower() in SKIP_OWNERS or slug.lower() in seen:
            continue
        seen.add(slug.lower())
        slugs.append(slug)

    found, missing, errors = {}, [], []
    for i in range(0, len(slugs), BATCH):
        check(slugs[i:i + BATCH], found, missing, errors)
        json.dump({"checked_on": datetime.date.today().isoformat(), "repos": found}, open(args.out, "w"), indent=1)
        print(f"{min(i + BATCH, len(slugs))}/{len(slugs)}", file=sys.stderr, flush=True)

    # Not returned by name: a fork (excluded by default) or a rename. Retry once with fork:true.
    for s in [s for s in slugs if s.lower() not in found and s not in missing and s not in errors]:
        _, its = search(f"repo:{s} fork:true", per_page=5)
        for it in its:
            keep(found, it)
        if s.lower() not in found:
            missing.append(s)

    today = datetime.date.today()
    report = {"checked_on": today.isoformat(), "repos": found, "missing": missing, "errors": errors}
    json.dump(report, open(args.out, "w"), indent=1)

    archived = sorted(m["full_name"] for m in found.values() if m["archived"])
    stale = sorted(m["full_name"] for m in found.values() if not m["archived"] and
                   (today - datetime.date.fromisoformat(m["pushed_at"][:10])).days > 365)
    unclear = sorted(m["full_name"] for m in found.values() if m["license"] in (None, "NOASSERTION"))
    print(f"{len(found)} of {len(slugs)} repositories found · report: {args.out}")
    for title, rows in (("Archived", archived), ("No push for over a year", stale),
                        ("Licence needs a human read", unclear), ("Not found", missing), ("Errors", errors)):
        if rows:
            print(f"\n{title} ({len(rows)}):\n  " + "\n  ".join(rows))
    return 1 if (missing or errors) else 0


if __name__ == "__main__":
    sys.exit(main())
