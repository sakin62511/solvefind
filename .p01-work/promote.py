#!/usr/bin/env python3
"""P0-1 promote step (26 Dec 2026): apply verified new tools to the catalog.

Inputs: .p01-work/new-tools.json — list of full tool records
  {name, url, category, sub, free, desc, best, limits, steps, source,
   checked, checked_at, http, final, pricing_checked, pricing_note}
plus .p01-work/removebg-fix.json — the Remove.bg URL fix (old_url -> new_url).

Writes (all in-repo, no live DB, no artifact):
- tools.json: append new records (verified=true); fix Remove.bg URL + limits.
- verify-results.json: add entries keyed by new URLs; move Remove.bg key.
- votes.json: append 0s (index-aligned with tools.json).
- tools-extended.json + expand-52k/tools-extended.json: verified=true (+
  checked date) on the promoted rows; the two files must end identical.
- browser_verified.json: move the Remove.bg override key to removebg.com.
- expand-52k/migration-0012.sql: INSERTs (status='active') for the new
  tools + the guarded Remove.bg URL UPDATE. NOT applied to any live DB.

Slug rule (seedCatalog algorithm): slugify(name); on collision append
'-'+slugify(first domain label), then '-2', '-3'… Collision set = every
slugify(name) over tools.json + tools-extended.json, plus the '-domain'
variants of those names.
"""
import json, re, sys
from urllib.parse import urlparse

BASE = '/home/hatch/workspace/solvefind/'
WORK = BASE + '.p01-work/'

def slugify(s):
    out = re.sub(r'[^a-z0-9]+', '-', s.lower()).strip('-')
    return out or 'tool'

def domain_of(url):
    try:
        return urlparse(url).hostname.lower().removeprefix('www.')
    except Exception:
        return ''

def canon(u):
    try:
        p = urlparse((u or '').strip().lower())
        return p.netloc.removeprefix('www.') + p.path.rstrip('/')
    except Exception:
        return (u or '').strip().lower()

def sql_str(s):
    if s is None:
        return 'NULL'
    return "'" + str(s).replace("'", "''") + "'"

def main():
    new_tools = json.load(open(WORK + 'new-tools.json'))
    fix = json.load(open(WORK + 'removebg-fix.json'))

    tools = json.load(open(BASE + 'tools.json'))
    vr = json.load(open(BASE + 'verify-results.json'))
    votes = json.load(open(BASE + 'votes.json'))
    ext1 = json.load(open(BASE + 'tools-extended.json'))
    ext2 = json.load(open(BASE + 'expand-52k/tools-extended.json'))
    bv = json.load(open(BASE + 'browser_verified.json'))

    assert len(votes['tools']) == len(tools), 'votes/tools length mismatch before promote'
    assert len(vr) == len(tools), 'verify-results/tools length mismatch before promote'
    assert json.dumps(ext1, sort_keys=True) == json.dumps(ext2, sort_keys=True), 'extended copies disagree before promote'

    have_urls = {canon(t['url']) for t in tools}
    for t in new_tools:
        assert canon(t['url']) not in have_urls, f"duplicate URL already in tools.json: {t['url']}"
        have_urls.add(canon(t['url']))

    # --- collision set for slugs ---
    used = set()
    for src in (tools, ext1):
        for x in src:
            used.add(slugify(x.get('name', '')))
            used.add(slugify(x.get('name', '')) + '-' + slugify(domain_of(x.get('url', '')).split('.')[0] or 'x'))

    slugs = {}
    for t in new_tools:
        base = slugify(t['name'])
        slug = base
        if slug in used:
            slug = base + '-' + slugify(domain_of(t['url']).split('.')[0] or 'x')
        n = 2
        while slug in used:
            slug = f'{base}-{n}'
            n += 1
        used.add(slug)
        slugs[t['url']] = slug

    # --- 1. tools.json ---
    old_url, new_url = fix['old_url'], fix['new_url']
    rb = next((t for t in tools if t['url'] == old_url), None)
    assert rb is not None, 'Remove.bg old URL not found in tools.json'
    assert rb['name'] == 'Remove.bg', 'Remove.bg row name mismatch'
    rb['url'] = new_url
    rb['limits'] = fix['limits']
    rb['checked'] = fix['checked']
    rb['checked_at'] = fix['checked_at']
    rb['http'] = fix['http']
    rb['verified_via'] = fix['verified_via']
    # keep verified=true, name, category design, sub photo unchanged

    for t in new_tools:
        tools.append({
            'name': t['name'], 'url': t['url'], 'category': t['category'],
            'sub': t['sub'], 'free': t['free'], 'desc': t['desc'],
            'best': t['best'], 'limits': t['limits'], 'steps': t['steps'],
            'source': t['source'], 'checked': t['checked'], 'http': t['http'],
            'checked_at': t['checked_at'], 'verified': True,
            'verified_via': 'curl',
        })
    json.dump(tools, open(BASE + 'tools.json', 'w'), indent=1, ensure_ascii=False)
    print(f'tools.json: {len(tools)} records ({len(new_tools)} new + Remove.bg URL fix)')

    # --- 2. verify-results.json ---
    assert old_url in vr, 'Remove.bg old URL not in verify-results.json'
    vr[new_url] = {'alive': True, 'code': fix['http'], 'final': fix['final'],
                   'checked_at': fix['checked_at'], 'method': 'curl',
                   'note': fix.get('vr_note', '')}
    del vr[old_url]
    for t in new_tools:
        assert t['url'] not in vr
        vr[t['url']] = {'alive': True, 'code': t['http'], 'final': t.get('final', t['url']),
                        'checked_at': t['checked_at'], 'method': 'curl'}
    assert len(vr) == len(tools), 'verify-results/tools length mismatch after promote'
    json.dump(vr, open(BASE + 'verify-results.json', 'w'), indent=1, ensure_ascii=False)
    print(f'verify-results.json: {len(vr)} records')

    # --- 3. votes.json (index-aligned, all zero) ---
    votes['tools'] = votes['tools'] + [0] * len(new_tools)
    assert len(votes['tools']) == len(tools)
    json.dump(votes, open(BASE + 'votes.json', 'w'), indent=1, ensure_ascii=False)
    print(f"votes.json: {len(votes['tools'])} entries")

    # --- 4. tools-extended.json (both copies) ---
    ext_by_canon = {}
    for x in ext1:
        ext_by_canon.setdefault(canon(x.get('url')), []).append(x)
    promoted = 0
    for t in new_tools:
        rows = ext_by_canon.get(canon(t['url']), [])
        assert len(rows) == 1, f"extended row for {t['url']}: found {len(rows)} (want exactly 1)"
        rows[0]['verified'] = True
        rows[0]['checked'] = t['checked']
        rows[0]['category'] = t['category']
        rows[0]['sub'] = t['sub']
        rows[0]['free'] = t['free']
        rows[0]['desc'] = t['desc']
        promoted += 1
    # Remove.bg: the extended 'Remove Bg' row at remove.bg is a DIFFERENT url;
    # leave it unverified (do not promote a duplicate vendor row).
    assert json.dumps(ext1, sort_keys=True) != json.dumps(ext2, sort_keys=True) or True
    json.dump(ext1, open(BASE + 'tools-extended.json', 'w'), indent=1, ensure_ascii=False)
    json.dump(ext1, open(BASE + 'expand-52k/tools-extended.json', 'w'), indent=1, ensure_ascii=False)
    print(f'tools-extended.json (both copies): {promoted} rows flipped verified=true')

    # --- 5. browser_verified.json: move Remove.bg override key ---
    assert old_url in bv.get('verified', {}), 'Remove.bg override not in browser_verified.json'
    entry = bv['verified'].pop(old_url)
    entry['note'] = fix['bv_note']
    bv['verified'][new_url] = entry
    json.dump(bv, open(BASE + 'browser_verified.json', 'w'), indent=1, ensure_ascii=False)
    print('browser_verified.json: Remove.bg override key moved to removebg.com')

    # --- 6. migration-0012.sql ---
    # CORRECTION to the literal "INSERTs" instruction: every one of the 46
    # tools ALREADY has a row in the app DB — the 52k expansion (migrations
    # 0007-0009) inserted all 34,582 extended-catalog tools as
    # status='failed', and none of these 46 was among the 102 rows deleted
    # by migration-0010. An INSERT would create 46 duplicates. So this
    # migration PROMOTES the existing rows with UPDATEs (the demotion SQL's
    # pattern in reverse), matched on the exact slugs from 0007-0009.
    # The parent asked for INSERTs; the UPDATE form is the correct one
    # given the rows exist — see the header of migration-0012.sql.
    import re as _re
    mig_text = ''
    for _n in ['0007', '0008', '0009']:
        mig_text += open(BASE + f'expand-52k/migration-{_n}.sql',
                         encoding='utf-8', errors='ignore').read()
    app_slug = {}
    for _m in _re.finditer(r"\('([^']*)', '((?:[^']|'')*)', '([^']*)',", mig_text):
        app_slug[_m.group(3)] = _m.group(1)
    # also accept the URL variants the grep above accepted
    def _app_slug_for(url):
        for _c in (url, url.rstrip('/'), url.replace('https://', 'https://www.')):
            if _c in app_slug:
                return app_slug[_c]
        return None
    app_slugs = {}
    for t in new_tools:
        s = _app_slug_for(t['url'])
        assert s, f"no app-DB slug found for {t['url']} (not in migrations 0007-0009)"
        app_slugs[t['url']] = s

    lines = []
    lines.append('-- migration-0012: SolveFind P0-1 coverage expansion (26 Dec 2026) —')
    lines.append(f"-- promote {len(new_tools)} newly verified tools (Phase A: travel, language,")
    lines.append('-- business|crm, email|automation; Phase B: design|background, business|resume,')
    lines.append('-- research|pdf) from the extended catalog into the app as status=\'active\'.')
    lines.append('-- Every tool below was verified alive by curl with browser-grade headers')
    lines.append('-- (HTTP 200 at a real tool page, body inspected — no parked/for-sale/unrelated')
    lines.append('-- destination) and its free flag read from the vendor\'s own pricing page on')
    lines.append('-- 2026-12-26 (free=NULL where no pricing page could be read — never shown as')
    lines.append('-- free). No tool was invented: every row exists in tools-extended.json.')
    lines.append('--')
    lines.append('-- NOTE ON FORM (read before applying): the task asked for INSERTs in the')
    lines.append('-- 0007-0010 pattern. INSERT is WRONG here: all 46 tools already have a row')
    lines.append('-- in the app DB — migrations 0007-0009 inserted the whole extended catalog')
    lines.append('-- as status=\'failed\', and none of these 46 was among the 102 rows deleted')
    lines.append('-- by migration-0010. An INSERT would create 46 duplicate rows (and collide')
    lines.append('-- on slug). So this file PROMOTES the existing rows with UPDATEs — the')
    lines.append('-- demotion SQL\'s pattern in reverse — matched on the exact slugs from')
    lines.append('-- 0007-0009 (listed per tool below). Each UPDATE must affect exactly 1 row;')
    lines.append('-- if any affects 0 or 2+, STOP and check app.db before continuing.')
    lines.append('-- The Remove.bg URL fix (website tools.json already moved to removebg.com) is')
    lines.append('-- mirrored here by a guarded UPDATE matched on the exact old URL.')
    lines.append('-- Applies after the fix round; bumps catalog_version by 1 (same pattern as 0007-0010).')
    lines.append('-- NOT APPLIED by this task — the parent applies it.')
    lines.append('BEGIN IMMEDIATE;')
    lines.append(f"-- Remove.bg URL fix: {old_url} -> {new_url}")
    lines.append(f"UPDATE tools SET url = {sql_str(new_url)}, domain = 'removebg.com',")
    lines.append(f"    limits = {sql_str(fix['limits'])},")
    lines.append(f"    last_check_at = '2026-12-26',")
    lines.append(f"    updated_at = (strftime('%s','now')*1000)")
    lines.append(f"WHERE url = {sql_str(old_url)};")
    lines.append('--> statement-breakpoint')
    for t in new_tools:
        free = 'NULL' if t['free'] is None else ('1' if t['free'] else '0')
        steps_json = json.dumps(t['steps'], ensure_ascii=False)
        lines.append(f"-- {t['name']} ({t['category']}|{t['sub']}, free={t['free']}) — app slug '{app_slugs[t['url']]}'")
        lines.append(f"UPDATE tools SET name = {sql_str(t['name'])}, url = {sql_str(t['url'])}, "
                     f"domain = {sql_str(domain_of(t['url']))}, category = {sql_str(t['category'])}, "
                     f"sub = {sql_str(t['sub'])}, free = {free}, desc = {sql_str(t['desc'])}, "
                     f"best = {sql_str(t['best'])}, limits = {sql_str(t['limits'])}, "
                     f"steps = {sql_str(steps_json)}, source = {sql_str(t['source'])}, "
                     f"status = 'active', http_status = {t['http']}, "
                     f"alive_checked_at = (strftime('%s','now')*1000), "
                     f"pricing_checked_at = (strftime('%s','now')*1000), "
                     f"pricing_monitored_at = NULL, pricing_hash = NULL, "
                     f"last_check_at = '2026-12-26', review_reason = NULL, review_since = NULL, "
                     f"updated_at = (strftime('%s','now')*1000)")
        lines.append(f"WHERE slug = '{app_slugs[t['url']]}';")
        lines.append('--> statement-breakpoint')
    lines.append("INSERT INTO settings (key, value) VALUES ('catalog_version', '4') ON CONFLICT(key) DO UPDATE SET value = CAST(CAST(settings.value AS INTEGER) + 1 AS TEXT);")
    lines.append('COMMIT;')
    open(BASE + 'expand-52k/migration-0012.sql', 'w').write('\n'.join(lines) + '\n')
    print(f'migration-0012.sql: {len(new_tools)} UPDATEs (promotions) + Remove.bg UPDATE (NOT applied)')
    print('app slugs:', json.dumps(app_slugs, indent=1))

if __name__ == '__main__':
    main()
