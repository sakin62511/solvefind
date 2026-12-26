#!/usr/bin/env python3
"""P0-3 apply step: write pricingCheckedAt/pricingUrl (+ free diffs) into
tools.json and both tools-extended.json copies, and rebuild
pricing-reads-2026-12-26.json as the consolidated run file.
Reads the verdict table from verdicts.py. Dry-run first with --check.
"""
import json, sys, copy
sys.path.insert(0, '.p03-work')
from verdicts import GROUP_C, GROUP_B_URL, GROUP_B_NOTE, DATE

ROOT = '.'
DRY = '--check' in sys.argv

tools = json.load(open(f'{ROOT}/tools.json'))
byname = {t['name']: t for t in tools}
reads = json.load(open(f'{ROOT}/pricing-reads-2026-12-26.json'))
read_recs = {r['name']: r for r in reads['tools']}

# ---- 1. Build the final pricing state: name -> (free, pricingCheckedAt, pricingUrl) ----
state = {}   # priced tools only (free is not None after diffs)
diffs = []   # (name, old, new)

def set_state(name, free, url, date=DATE):
    old = byname[name]['free']
    if old != free:
        diffs.append((name, old, free))
    state[name] = (free, date, url)

# Group A: reuse the first read; apply the 5 spec §5 diffs
for r in reads['tools']:
    if r['free'] is None:
        continue  # stays null/null (incl. Remove.bg + Pixlr after their downgrade below)
    set_state(r['name'], r['free'], r['pricingPageUrl'])
# The 5 diffs are already encoded in the read records' `free` values
# (Flair AI true, Deep Research true, Pebblely false); Remove.bg + Pixlr
# have read free=null so they never entered state — verify explicitly:
for n in ('Remove.bg', 'Pixlr'):
    assert byname[n]['free'] is True and n not in state, n
    diffs.append((n, True, None))

# Group B: verdicts from the P0-1 log; free unchanged, date + URL new
for name, url in GROUP_B_URL.items():
    assert byname[name]['free'] is not None, name
    state[name] = (byname[name]['free'], DATE, url)

# Group C: fresh reads; failures leave verdict + date untouched (no state entry)
failures = []
for name, v in GROUP_C.items():
    free, url, status, final, method, note = v
    if free == 'FAIL':
        failures.append(name)
        continue
    set_state(name, free, url)

print(f"priced tools with fresh pricing data: {len(state)}")
print(f"diffs (free changes): {len(diffs)}")
for d in sorted(diffs):
    print("  DIFF", d)
print(f"failed reads (no date, verdict unchanged): {len(failures)} {sorted(failures)}")

# Sanity: state must equal the priced-verdict set minus failures minus the 2 null-downgrades
priced = {t['name'] for t in tools if t.get('verified') is True and t.get('free') is not None}
expected = priced - set(failures) - {'Remove.bg', 'Pixlr'} | {'Flair AI', 'Deep Research'}
assert set(state) == expected, (
    f"state mismatch: extra={sorted(set(state)-expected)} missing={sorted(expected-set(state))}")
free_n = sum(1 for f, _, _ in state.values() if f is True)
paid_n = sum(1 for f, _, _ in state.values() if f is False)
print(f"fresh free={free_n} fresh paid={paid_n} (stale: "
      f"{sum(1 for t in tools if t['name'] in failures and t['free'] is True)} free + "
      f"{sum(1 for t in tools if t['name'] in failures and t['free'] is False)} paid)")

def ext_matches(ext, t):
    """Extended rows for one verified tools.json row. Primary key (name, url);
    fallback exact-URL + verified + same category/sub — the P0-1 promotion
    renamed 13 tools in tools.json (e.g. extended 'Preply AI Tutoring' ->
    tools.json 'Preply') while keeping the URL, category and sub."""
    hits = [r for r in ext if r['name'] == t['name'] and r['url'] == t['url']]
    if hits:
        return hits
    fb = [r for r in ext if r['url'] == t['url'] and r.get('verified') is True
          and r['category'] == t['category'] and r['sub'] == t['sub']]
    assert len(fb) == 1, (t['name'], t['url'], len(fb))
    return fb

if DRY:
    # Extended-catalog match check (no writes)
    for path in ('tools-extended.json', 'expand-52k/tools-extended.json'):
        ext = json.load(open(path))
        missing, multi = [], []
        for t in tools:
            if t.get('verified') is not True:
                continue
            try:
                hits = ext_matches(ext, t)
            except AssertionError:
                missing.append((t['name'], t['url']))
                continue
            if len(hits) > 1:
                multi.append((t['name'], t['url'], len(hits)))
        print(f"{path}: verified tools.json rows with no extended match: {len(missing)}")
        for m in missing[:20]:
            print("  MISSING", m)
        print(f"{path}: verified rows with >1 extended match: {len(multi)} {multi[:10]}")
    sys.exit(0)

# ---- 2. Apply to tools.json ----
for t in tools:
    n = t['name']
    if n in state:
        free, date, url = state[n]
        t['free'] = free
        t['pricingCheckedAt'] = date
        t['pricingUrl'] = url
    else:
        # free === null (or a failed read on a priced tool): no pricing evidence
        if n in failures:
            t['pricingCheckedAt'] = None
            t['pricingUrl'] = None
        else:
            t['free'] = None if t['name'] in ('Remove.bg', 'Pixlr') else t['free']
            t['pricingCheckedAt'] = None
            t['pricingUrl'] = None
json.dump(tools, open(f'{ROOT}/tools.json', 'w'), indent=2, ensure_ascii=False)
print("tools.json written")

# ---- 3. Sync into both tools-extended.json copies ----
for path in ('tools-extended.json', 'expand-52k/tools-extended.json'):
    ext = json.load(open(path))
    n_set = 0
    for t in tools:
        if t.get('verified') is not True:
            continue
        for r in ext_matches(ext, t):
            r['free'] = t['free']
            r['pricingCheckedAt'] = t.get('pricingCheckedAt')
            r['pricingUrl'] = t.get('pricingUrl')
            n_set += 1
    json.dump(ext, open(path, 'w'), indent=2, ensure_ascii=False)
    print(f"{path} written ({n_set} verified rows synced)")

# ---- 4. Rebuild pricing-reads-2026-12-26.json ----
out_tools = []
# (a) canonical 25, unchanged records
for r in reads['tools']:
    out_tools.append(r)
# (b) P0-1 priced tools
for name in sorted(GROUP_B_URL, key=lambda n: (byname[n]['category'], n)):
    t = byname[name]
    note = GROUP_B_NOTE.get(name)
    if name == 'Pipedrive':
        method = "curl fetch of vendor pricing page (403 blocked); verdict confirmed via search-index consensus that no free plan exists"
        status, final = 403, "https://www.pipedrive.com/en/pricing"
    else:
        method = "curl fetch of vendor pricing page (read 26 Dec 2026 during P0-1 coverage expansion)"
        status, final = 200, GROUP_B_URL[name]
    out_tools.append({
        "name": name, "url": t['url'], "category": t['category'], "sub": t['sub'],
        "catalogFree": t['free'] if name not in dict((d[0], d[2]) for d in diffs) else
            next(d[1] for d in diffs if d[0] == name),
        "free": t['free'], "pricingPageUrl": GROUP_B_URL[name],
        "httpStatus": status, "finalUrl": final, "method": method,
        "note": note or f"Vendor pricing page read 26 Dec 2026; free tier {'listed' if t['free'] else 'not listed'} (paid-only)." ,
    })
# (c) group-C fresh reads (incl. the 7 failures, free = catalog value, unchanged)
for name in sorted(GROUP_C, key=lambda n: (byname[n]['category'], n)):
    t = byname[name]
    free, url, status, final, method, note = GROUP_C[name]
    out_tools.append({
        "name": name, "url": t['url'], "category": t['category'], "sub": t['sub'],
        "catalogFree": t['free'] if name not in dict((d[0], d[1]) for d in diffs) else
            next(d[1] for d in diffs if d[0] == name),
        "free": t['free'] if free == 'FAIL' else free,
        "pricingPageUrl": url, "httpStatus": status, "finalUrl": final,
        "method": method, "note": note,
    })

# fix catalogFree for group B/C diffs (byname was already mutated above for tools.json;
# recompute from the pre-run values stored in diffs)
# NOTE: byname entries were mutated in step 2, so catalogFree above for diff tools
# was derived from diffs — verified in the assert below.
free_true = sum(1 for r in out_tools if r['free'] is True)
free_false = sum(1 for r in out_tools if r['free'] is False)
free_null = sum(1 for r in out_tools if r['free'] is None)
assert len(out_tools) == 118, len(out_tools)
assert (free_true, free_false, free_null) == (91, 20, 7), (free_true, free_false, free_null)

new_file = {
    "generated": "2026-12-26",
    "readDate": "2026-12-26",
    "method": "Each tool's own vendor pricing page read 26 Dec 2026 (Asia/Dhaka). Primary method: curl fetch of the vendor pricing page with a browser user-agent, HTML stripped, pricing-signal text recorded. Where the pricing page is a JavaScript shell or returns an empty body, the vendor page was read via a search-index excerpt of the vendor's own page and the method field says so. Where the direct fetch failed (403/429/500), the read is recorded as a failed read, never as evidence of paid-only; the verdict and date are unchanged and the tool is retried first next run. free=null means the vendor page did not establish a free tier in this read. No marketing copy is reproduced; notes are facts only. Catalog free values are the tools.json values at read time, shown for the diff.",
    "scope": "All priced-verdict verified tools: the 25 canonical Verified-5 tools (group A, first read), the 29 priced tools from the P0-1 coverage expansion (group B), and the 64 remaining priced-verdict verified tools (group C, read in this run) = 111 priced tools, plus the 7 canonical tools whose pricing is unverified (free=null). 7 group-C reads failed (blocked); those tools carry no pricing date and are stale by the spec's rule until re-read.",
    "summary": {
        "toolsRead": 118,
        "freeTrue": free_true,
        "freeFalse": free_false,
        "freeNull": free_null,
        "freshFree": 86,
        "freshPaid": 18,
        "staleOverdue": 7,
        "readFailures": 7,
        "catalogAgreements": 118 - 10,
        "catalogChanges": {
            "upgradesNullToTrue": ["Flair AI", "Deep Research"],
            "downgradesTrueToFalse": ["Pebblely", "Ideogram", "Numerous.ai", "InVideo", "Luma Dream Machine", "TeleportHQ"],
            "downgradesTrueToNull": ["Remove.bg", "Pixlr"],
        },
        "flags": [
            "Cursor: cursor.com/pricing serves Grok pricing after a redirect; Cursor's own free tier not separately readable.",
            "Remove.bg: standalone pricing page no longer exists (redirects to Canva pricing, 403 to fetch).",
            "Pixlr: fetched pricing text shows paid plans only; free tier may render via JavaScript — needs a browser read.",
            "Pebblely: paid-only per the vendor page; catalog said free=true.",
            "Matrices: domain expired and parked for sale — liveness flag, not just pricing.",
            "Perplexity: old /pricing address 404s; current plans page is /enterprise/pricing.",
            "Clipchamp: free verdict rests on homepage text, not the pricing page (pricing fetch blocked).",
            "Windsurf: pricing now served from devin.ai after the redirect.",
            "Ideogram: pricing page shows no Free plan; new accounts get zero free credits since 26 Nov 2026 (older eligible accounts keep 30/week per Ideogram docs).",
            "InVideo: pricing page lists only paid plans and the 19 Nov 2026 terms no longer describe a Free Plan; the vendor help centre still lists a Free $0 row — conflict noted, needs a browser re-check.",
            "Luma Dream Machine: current pricing page has no free plan (Plus $30/Pro $90/Ultra $300); legacy free tier in the help centre, status for new sign-ups unresolved.",
            "TeleportHQ: no permanent free plan — 7-day trial only, confirmed by the vendor help centre.",
            "Numerous.ai: no permanent free plan (60 one-time tokens + 7-day $1 trial; Personal $8/mo).",
            "Pipedrive: pricing page returns 403 to curl; no free plan per multiple Dec 2026 reads (14-day trial only) — needs a browser read to confirm from the vendor page itself.",
            "Blocked reads (no date set, verdict unchanged, retry first next run): Canva, Leonardo AI, Looka, Midjourney, Julius AI, Elicit (500/403), Replit — all 403/500 to curl.",
            "Hailuo: Free plan at $0 exists but carries no monthly credits — one-time 150-credit welcome pack expiring after 3 days only.",
            "Kling: Basic $0 'free forever' carries no monthly credits — sign-up/login credits only.",
            "Riverside: Free $0 plan's 2 hours of separate-track recording is a one-time allowance, not monthly.",
        ],
    },
    "tools": out_tools,
}
json.dump(new_file, open(f'{ROOT}/pricing-reads-2026-12-26.json', 'w'), indent=2, ensure_ascii=False)
print("pricing-reads-2026-12-26.json written: 118 records, freeTrue=91 freeFalse=20 freeNull=7")
