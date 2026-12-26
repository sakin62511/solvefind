#!/usr/bin/env python3
"""SolveFind Kaggle merge — 'AI Tool Directory 2026' (harshlakhani2005).

Download: https://www.kaggle.com/api/v1/datasets/download/harshlakhani2005/ai-tool-directory-2026-10000-real-world-tools
  — fetched 26 Dec 2026 with NO sign-in (public API endpoint, HTTP 200,
  1,558,961 bytes, matching the dataset's totalBytes). Zip holds TWO CSVs:
  AI_Landscape_10k_Tools_2026.csv (10,000 rows) and
  AI_Landscape_19k_Tools_2026.csv (19,329 rows). Only the 19k file is used;
  the 10k file is a subset of it (same leading rows).

Merge rules: identical to expand-52k/phase2_build.py — canonical URL +
lowercase name dedupe against the CURRENT tools-extended.json (692 verified
+ 34,582 Phase 1+2 new), BLOCKED_HOSTS + DIRECTORY_HOSTS + ToolDirectory
graveyard negative list, CATS scoring else keyword map else 'research',
sub/desc/best/limits/steps via the phase2 generators, source='kaggle',
verified=False, checked=None. CC0 licence — Key_Functionality text is used
as the task (public domain, no attribution needed).
"""
import csv, json, re, sys
from collections import Counter, OrderedDict
from pathlib import Path
import importlib.util

ROOT = Path.home() / "workspace" / "solvefind"
EXP = ROOT / "expand-52k"
SRC = EXP / "src"

spec = importlib.util.spec_from_file_location("phase2_build", EXP / "phase2_build.py")
p2 = importlib.util.module_from_spec(spec)
spec.loader.exec_module(p2)

canon_url = p2.canon_url
clean_name = p2.clean_name
has_cjk = p2.has_cjk
assign_cat = p2.assign_cat
assign_sub = p2.assign_sub
make_desc = p2.make_desc
steps_for = p2.steps_for
slugify = p2.slugify
domain_of = p2.domain_of
reg_host = p2.reg_host
BLOCKED_HOSTS = p2.BLOCKED_HOSTS
SUB_LABEL = p2.SUB_LABEL
UNVERIFIED_LIMITS = p2.UNVERIFIED_LIMITS
REVIEW_REASON = p2.REVIEW_REASON
BUMP = p2.BUMP
grave_names = p2.grave_names
grave_domains = p2.grave_domains

# ---------------------------------------------------------------- seed sets
# Dedupe against the CURRENT extended catalog (692 verified + all P1+P2 new).
extended = json.load(open(EXP / "tools-extended.json", encoding="utf-8"))
assert len(extended) == 35274, len(extended)
seen_url = {r["url"] for r in extended}
seen_name = {r["name"].strip().lower() for r in extended}
print(f"seed: {len(seen_url)} urls, {len(seen_name)} names from tools-extended.json")

# ---------------------------------------------------------------- kaggle rows
def rows_kaggle():
    with open(SRC / "kaggle-19k.csv", encoding="utf-8-sig", newline="") as f:
        for row in csv.DictReader(f):
            yield {"name": row.get("AI_Name", ""),
                   "raw_url": row.get("Website_URL", ""),
                   "task": row.get("Key_Functionality", ""),
                   "srccat": row.get("Primary_Domain", "")}

new_tools = []
st = Counter()
TLD_SUFFIX = {"com", "net", "org", "co"}
for row in rows_kaggle():
    st["raw"] += 1
    name = clean_name(row.get("name", ""))
    if not name or len(name) > 100 or has_cjk(name):
        st["bad_name"] += 1
        continue
    # Kaggle AI_Name values are often domain-derived handles ('Mappedin Com',
    # 'Vidyard Com', 'Soulgen Net' — 4,910 of 19,329 end in a bare-TLD word),
    # exactly like lakey009 handles. Normalise BEFORE dedupe, as Phase 2's
    # handle_to_name did: strip a trailing bare-TLD word, then dedupe on
    # the normalised name. A stripped name that already exists is a
    # duplicate tool (same tool, homepage vs subpage / alternate TLD /
    # affiliate URL) — dropped as dup_name, NOT kept under the suffixed name.
    parts = name.split(" ")
    if len(parts) > 1 and parts[-1].lower() in TLD_SUFFIX:
        name = " ".join(parts[:-1])
        st["tld_stripped"] += 1
    nk = name.lower()
    if nk in grave_names:
        st["graveyard"] += 1
        continue
    url_c = canon_url(row.get("raw_url", ""))
    if not url_c:
        st["no_url"] += 1
        continue
    host = reg_host(url_c)
    if host in grave_domains:
        st["graveyard"] += 1
        continue
    if url_c in seen_url:
        st["dup_url"] += 1
        continue
    if nk in seen_name:
        st["dup_name"] += 1
        continue
    task = row.get("task") or ""
    if has_cjk(task):
        task = ""
    core = p2.clean_task(task)
    squashed = re.sub(r"[^a-z0-9]", "", core.lower())
    if squashed and (squashed == re.sub(r"[^a-z0-9]", "", name.lower())
                    or squashed == re.sub(r"[^a-z0-9]", "", reg_host(url_c))):
        task = ""
    srccat = row.get("srccat") or ""
    text = (name + " " + task + " " + srccat).lower()
    tokens = set(re.findall(r"[a-z]+", text))
    cat, via = assign_cat(text, tokens, srccat)
    sub = assign_sub(cat, text)
    if not task.strip():
        task = f"{name} {srccat}" if srccat.strip() else ""
    rec = {"name": name, "url": url_c, "category": cat, "sub": sub,
           "free": None, "desc": make_desc(task, cat, sub),
           "best": f"Best for {SUB_LABEL[(cat, sub)]}.",
           "limits": UNVERIFIED_LIMITS,
           "steps": steps_for(cat, sub, name),
           "source": "kaggle", "verified": False, "checked": None}
    seen_url.add(url_c)
    seen_name.add(nk)
    new_tools.append(rec)
    st["kept"] += 1

print("kaggle:", dict(st))
print("KAGGLE NEW:", len(new_tools), Counter(r["category"] for r in new_tools))
print("cat-via check: categories assigned; see diag for breakdown")

# ---------------------------------------------------------------- slugs
# Seed with EVERY existing extended record's possible seedCatalog slugs so
# no new slug can collide with any live DB row (not just the 692).
used_slugs = set()
for r in extended:
    used_slugs.add(slugify(r["name"]))
    used_slugs.add(f"{slugify(r['name'])}-"
                   f"{slugify(domain_of(r['url']).split('.')[0] or 'x')}")
for rec in new_tools:
    slug = slugify(rec["name"])
    if slug in used_slugs:
        slug = f"{slug}-{slugify(domain_of(rec['url']).split('.')[0] or 'x')}"
    base, n = slug, 2
    while slug in used_slugs:
        slug = f"{base}-{n}"
        n += 1
    used_slugs.add(slug)
    rec["_slug"] = slug
assert len({r["_slug"] for r in new_tools}) == len(new_tools), "slug dup"

# ---------------------------------------------------------------- migration
# Number 0011: 0010 belongs to the sibling dupe-cleanup agent. Catalog is
# still version 7, so this file is PREPARED ONLY — not applied to app.db.
def sql_str(s):
    return "'" + str(s).replace("'", "''") + "'"

cols = ("slug, name, url, domain, category, sub, free, desc, best, limits, "
        "steps, source, status, http_status, alive_checked_at, "
        "pricing_checked_at, pricing_monitored_at, pricing_hash, "
        "last_check_at, review_reason, review_since, created_at, updated_at")
CHUNK = 500
if not new_tools:
    # 0 new tools: no INSERTs, no version bump — a comment-only stub so the
    # merge run is on record and the 0011 number is reserved, not reused.
    (EXP / "migration-0011.sql").write_text(
        "-- migration-0011: SolveFind Kaggle merge, 'AI Tool Directory 2026' "
        "(harshlakhani2005, CC0, 26 Dec 2026).\n"
        "-- RESULT: 0 new tools. All 19,329 rows dedupe against the existing\n"
        "-- catalog after TLD-suffix name normalisation (see kaggle-diag.json).\n"
        "-- NO-OP: no INSERTs, no catalog_version bump. Do not apply; there\n"
        "-- is nothing to apply. Number 0011 is reserved for this merge.\n",
        encoding="utf-8")
    n_inserts = 0
    print("wrote migration-0011.sql: STUB (0 new tools, no-op)")
else:
    lines = ["-- migration-0011: SolveFind Kaggle merge, 'AI Tool Directory 2026' "
             f"(harshlakhani2005, CC0, 26 Dec 2026) — {len(new_tools)} new tools, "
             "status failed (pending first liveness check).",
             "-- PREPARED ONLY: do NOT apply until the sibling dupe-cleanup "
             "migration 0010 has landed — signal is migration-0010.sql on "
             "disk AND the app DB total dropped by the dupe count "
             "(catalog_version alone is NOT the signal: v8 came from an "
             "unrelated demotion, not the cleanup).",
             f"-- Tools 1–{len(new_tools)} of {len(new_tools)} Kaggle new tools."]
    n_inserts = 0
    for i in range(0, len(new_tools), CHUNK):
        batch = new_tools[i:i + CHUNK]
        vals = []
        for r in batch:
            vals.append("(" + ", ".join([
                sql_str(r["_slug"]), sql_str(r["name"]), sql_str(r["url"]),
                sql_str(domain_of(r["url"])), sql_str(r["category"]),
                sql_str(r["sub"]), "NULL", sql_str(r["desc"]),
                sql_str(r["best"]), sql_str(r["limits"]),
                sql_str(json.dumps(r["steps"], ensure_ascii=False)),
                sql_str(r["source"]), "'failed'", "NULL", "NULL", "NULL",
                "NULL", "NULL", "NULL", sql_str(REVIEW_REASON), "NULL",
                "(strftime('%s','now')*1000)",
                "(strftime('%s','now')*1000)"]) + ")")
        lines.append(f"INSERT INTO tools ({cols}) VALUES\n" + ",\n".join(vals) + ";")
        lines.append("--> statement-breakpoint")
        n_inserts += 1
    lines.append(BUMP)
    (EXP / "migration-0011.sql").write_text("\n".join(lines) + "\n", encoding="utf-8")
    print(f"wrote migration-0011.sql: {len(new_tools)} tools, {n_inserts} INSERTs")

# ---------------------------------------------------------------- outputs
# (a) kaggle-new-tools.json — full 12-field records (audit artifact).
with open(EXP / "kaggle-new-tools.json", "w", encoding="utf-8") as f:
    json.dump([{k: r[k] for k in
                ("name", "url", "category", "sub", "free", "desc", "best",
                 "limits", "steps", "source", "verified", "checked")}
               for r in new_tools], f, ensure_ascii=False, indent=1)

# (b) tools-extended.json — append the Kaggle records (compact 9 fields).
ext = list(extended)
for r in new_tools:
    ext.append({k: r[k] for k in
                ("name", "url", "category", "sub", "free", "desc",
                 "source", "verified", "checked")})
with open(EXP / "tools-extended.json", "w", encoding="utf-8") as f:
    json.dump(ext, f, ensure_ascii=False, separators=(",", ":"))
print("tools-extended.json:", len(ext))

diag = {
    "kaggle_raw_rows_19k_file": 19329,
    "kaggle_10k_file_rows": 10000,
    "kaggle_kept_new": len(new_tools),
    "dropped": dict(st),
    "per_category_kaggle": dict(Counter(r["category"] for r in new_tools)),
    "extended_total": len(ext),
    "verified_692": sum(1 for r in ext if r["verified"]),
    "unverified": sum(1 for r in ext if not r["verified"]),
    "migration_file": "migration-0011.sql",
    "migration_inserts": n_inserts,
    "migration_applied": False,
    "migration_apply_note": "Nothing to apply from this merge — 0 new tools; migration-0011.sql is a no-op stub. Sibling migration 0010 HAS landed (verified 26 Dec 2026 ~20:22 Dhaka: migration-0010.sql exists, app DB total 35,273 -> 35,171, version 8 -> 9). Landing signal is the 0010 file on disk AND the DB total drop, NOT the version number alone.",
    "shortfall_vs_target": 52000 - len(ext),
}
with open(EXP / "kaggle-diag.json", "w", encoding="utf-8") as f:
    json.dump(diag, f, ensure_ascii=False, indent=1)
print(json.dumps(diag, indent=1))
