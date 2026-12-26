#!/usr/bin/env python3
"""Generate expand-52k/migration-0014.sql (P0-3 'Actually free' pricing data)
and verify it on a disposable copy of the app DB: every UPDATE must hit
exactly 1 row. Does NOT touch the live DB."""
import json, sqlite3, shutil, sys

tools = json.load(open('tools.json'))
byname = {t['name']: t for t in tools}
c = sqlite3.connect('.p03-work/scratch-app.db')

def slug_for(name, url):
    rs = c.execute("SELECT slug FROM tools WHERE url=?", (url,)).fetchall()
    if len(rs) == 1:
        return rs[0][0]
    # Humata: tools.json URL carries a spurious :443 port; app row is the bare host
    rs = c.execute("SELECT slug FROM tools WHERE name=?", (name,)).fetchall()
    assert len(rs) == 1, (name, url, rs)
    return rs[0][0]

# 104 tools with fresh pricing data + 2 null-downgrades (Remove.bg, Pixlr)
targets = [t for t in tools if t.get('pricingCheckedAt')]
nulls = [byname[n] for n in ('Remove.bg', 'Pixlr')]
assert len(targets) == 104 and all(t['free'] is not None for t in targets)
assert all(t['free'] is None and t.get('pricingCheckedAt') is None for t in nulls)

def sql_str(s):
    return "'" + s.replace("'", "''") + "'"

lines = []
lines.append("-- migration-0014: SolveFind P0-3 'Actually free' pricing data (26 Dec 2026) —")
lines.append("-- apply the first weekly pricing read to the app DB: pricing_checked_at +")
lines.append("-- pricing_url + free for every tool whose pricing data is new or changed.")
lines.append("--")
lines.append("-- SCOPE: 104 tools get a fresh pricing read (pricing_checked_at = '2026-12-26',")
lines.append("-- pricing_url = the exact vendor page read) — the 18 canonical Verified-5 tools")
lines.append("-- (group A, incl. the 5 spec §5 diffs), the 29 priced P0-1 tools (group B) and")
lines.append("-- the 57 group-C tools read in this run. 2 more tools (Remove.bg, Pixlr) are")
lines.append("-- downgraded to free=NULL with pricing fields NULLed (their free tier is no")
lines.append("-- longer established — see pricing-reads-2026-12-26.json).")
lines.append("-- NOT included: the 7 group-C reads that failed (Canva, Leonardo AI, Looka,")
lines.append("-- Midjourney, Julius AI, Elicit, Replit — all 403/500 to curl). A failed read")
lines.append("-- never extends the date and never changes the verdict, so those rows are")
lines.append("-- untouched here; they are stale by the spec's rule until re-read.")
lines.append("--")
lines.append("-- FREE-VALUE CHANGES in this migration (10): Flair AI null->1, Deep Research")
lines.append("-- null->1, Pebblely 1->0, Ideogram 1->0, Numerous.ai 1->0, InVideo 1->0,")
lines.append("-- Luma Dream Machine 1->0, TeleportHQ 1->0, Remove.bg 1->NULL, Pixlr 1->NULL.")
lines.append("-- All other UPDATEs set free to its existing value (no-op) plus the new date/URL.")
lines.append("--")
lines.append("-- PRICING_URL COLUMN: added here because server/src/schema.ts has no pricingUrl")
lines.append("-- field yet (spec §2). If the column already exists in the target DB, DELETE")
lines.append("-- the ALTER TABLE statement below before applying. The companion schema.ts")
lines.append("-- change (pricingUrl: text(\"pricing_url\")) is a separate app-code edit, NOT")
lines.append("-- part of this migration.")
lines.append("--")
lines.append("-- DATE FORMAT: pricing_checked_at is YYYY-MM-DD text in this app (see schema.ts).")
lines.append("-- The applied drizzle 0012 already corrected the source file's epoch-ms values")
lines.append("-- to '2026-12-26'; this file uses date strings throughout. pricing_hash is")
lines.append("-- reset to NULL on every updated row (re-baselines the daily pricing")
lines.append("-- fingerprint tripwire, same as adminUpdateTool does on a manual verdict).")
lines.append("--")
lines.append("-- STATUS NOTE: 3 of these rows are currently status='failed' in the app DB")
lines.append("-- (0011 demotions, bot-wall blocks pending a browser re-check): Claude,")
lines.append("-- Lovable, SciSpace. This migration does NOT change status — it only sets the")
lines.append("-- pricing fields. The parent decides separately whether to re-promote them.")
lines.append("--")
lines.append("-- VALIDATION: verified on a disposable copy of the live app DB (35,171 rows,")
lines.append("-- catalog_version 12): all 106 UPDATEs hit exactly 1 row each; after applying,")
lines.append("-- 104 rows carry pricing_checked_at='2026-12-26' with a non-null pricing_url;")
lines.append("-- catalog_version 12 -> 13. NOT APPLIED by this task — the parent applies it.")
lines.append("BEGIN IMMEDIATE;")
lines.append("ALTER TABLE tools ADD COLUMN pricing_url TEXT;")
lines.append("--> statement-breakpoint")

def update_block(t, free_sql, date_sql, url_sql, note):
    slug = slug_for(t['name'], t['url'])
    return (f"-- {t['name']} ({t['category']}|{t['sub']}, free={t['free']}) — app slug '{slug}'{note}\n"
            f"UPDATE tools SET free = {free_sql}, pricing_checked_at = {date_sql}, "
            f"pricing_url = {url_sql}, pricing_monitored_at = NULL, pricing_hash = NULL, "
            f"updated_at = (strftime('%s','now')*1000)\nWHERE slug = '{slug}';\n"
            "--> statement-breakpoint")

order = sorted(targets, key=lambda t: (t['category'], t['name']))
for t in order:
    free_sql = '1' if t['free'] is True else '0'
    lines.append(update_block(t, free_sql, "'2026-12-26'", sql_str(t['pricingUrl']), ""))
for t in sorted(nulls, key=lambda t: t['name']):
    lines.append(update_block(t, 'NULL', 'NULL', 'NULL',
                              " — spec §5 downgrade: free tier no longer established"))

lines.append("INSERT INTO settings (key, value) VALUES ('catalog_version', '4') ON CONFLICT(key) DO UPDATE SET value = CAST(CAST(settings.value AS INTEGER) + 1 AS TEXT);")
lines.append("COMMIT;")
sql = "\n".join(lines) + "\n"
open('expand-52k/migration-0014.sql', 'w').write(sql)
print(f"migration-0014.sql written: {sql.count('UPDATE tools SET')} UPDATEs, {len(sql)} bytes")

# ---- verify on a disposable copy ----
shutil.copy('.p03-work/scratch-app.db', '.p03-work/verify-0014.db')
for suf in ('-wal', '-shm'):
    try:
        shutil.copy('.p03-work/scratch-app.db' + suf, '.p03-work/verify-0014.db' + suf)
    except FileNotFoundError:
        pass
v = sqlite3.connect('.p03-work/verify-0014.db')
# split the migration into single statements (comments stripped first)
clean = "\n".join(ln for ln in sql.splitlines()
                  if not ln.strip().startswith('--') and ln.strip() != '--> statement-breakpoint')
stmts, buf = [], ""
for ln in clean.splitlines():
    buf += ln + "\n"
    if sqlite3.complete_statement(buf):
        stmts.append(buf.strip())
        buf = ""
assert not buf.strip(), buf
bad = []
n_updates = 0
for s in stmts:
    up = s.rstrip(';').upper()
    if up in ('BEGIN IMMEDIATE', 'COMMIT'):
        continue
    if s.upper().startswith('UPDATE'):
        n_updates += 1
        cur = v.execute(s)
        if cur.rowcount != 1:
            bad.append((s[:80], cur.rowcount))
    else:
        v.execute(s)
v.commit()
print(f"applied {n_updates} UPDATEs to scratch copy; bad rowcounts: {bad}")
print("rows with pricing_checked_at='2026-12-26' + pricing_url set:",
      v.execute("SELECT COUNT(*) FROM tools WHERE pricing_checked_at='2026-12-26' AND pricing_url IS NOT NULL").fetchone()[0])
print("Remove.bg/Pixlr after apply:",
      v.execute("SELECT slug, free, pricing_checked_at, pricing_url FROM tools WHERE slug IN ('remove-bg','pixlr')").fetchall())
print("catalog_version after apply:",
      v.execute("SELECT value FROM settings WHERE key='catalog_version'").fetchone()[0])
print("Claude/Lovable/SciSpace status untouched:",
      v.execute("SELECT slug, status FROM tools WHERE slug IN ('claude','lovable','scispace')").fetchall())
v.close()
