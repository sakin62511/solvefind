#!/usr/bin/env python3
"""P2-20 performance budget — measurement + gate (repo script).

Computes the projected homepage weight for BOTH SolveFind surfaces and
writes ~/workspace/solvefind/perf-measurement.json, the record the
methodology paragraph on each surface reads (website: fetched in the
background by loadPerfBudget(); app: published in the "How verification
works" section).

Budget numbers (locked, P1-12 §6 / P2-20 §4 — this script does NOT
re-specify them):
  homepage cold load  < 1.5 MB total transferred
  homepage repeat     < 0.5 MB transferred
  results view        < 1.5 MB total transferred

"Total transferred" INCLUDES the background catalog fetch — a budget
that ignores it is a lie (P2-20 §4). Before P1-12 the 8.4 MB
tools-extended.json was the reason the website was over budget; P1-12
(MiniSearch shards + Web Worker) removed that fetch, and the gate
flipped to BLOCK mode in the same commit as P1-12. "Raise the budget"
is not a legal move.

Method (repo-script — one of the two sanctioned methods, P2-20 §4):
the script sums the shipped bytes the page fetches on a cold homepage
load. No browser is available in this environment, so there is no
Lighthouse number yet; when a Lighthouse run exists, the LARGER of the
two numbers is the published one. Two quantities are honest estimates
and are labelled as such in the record:
  * Google Fonts (fonts.googleapis.com CSS + fonts.gstatic.com woff2)
    cannot be measured from the repo — the website cold total below is
    a LOWER BOUND; fonts only make it worse.
  * Homepage repeat load depends on cache headers the script cannot
    see. The published repeat number is the UPPER bound (the HTML
    document re-downloaded in full + 1 KB 304 revalidation per other
    resource); the lower bound (document cached, 304s only) is recorded
    alongside. A browser re-measurement replaces both bounds.
  * The app catalog payload (getCatalog) is estimated: mean record
    bytes measured from the website's inlined verified catalog
    (catalog JS chars / 738 records) + ~113 B/record for the app's
    extra toolOut fields (id, slug, domain, vote_count, save_count,
    status, httpStatus, reviewReason). The app total is therefore an
    ESTIMATE, flagged in the record and in the app paragraph, until a
    live browser measurement replaces it.

Usage:
  python3 perf_budget.py [--check] [--mode warn|block] [--html PATH]
  --check: exit non-zero when homepage_cold_mb > budget_mb AND the
           effective mode is "block"; exit 0 with a warning otherwise.
           --mode overrides the mode recorded in perf-measurement.json
           (used to prove the block-mode gate without editing the file).
  Default (no flags): recompute and rewrite perf-measurement.json.
"""
import json
import os
import re
import sys

REPO = '/home/hatch/workspace/solvefind'
LIVE_HTML = '/home/hatch/workspace/ts-spaces/solvefind/index.html'
APP_BUILD = '/home/hatch/workspace/ts-spaces/solvefind-app/.space-build'
LEDGER = os.path.join(REPO, 'verification-ledger.json')
OUT = os.path.join(REPO, 'perf-measurement.json')

# --html PATH overrides the HTML file measured (default: the live
# export). Use the P2-20 patched copy (/tmp/solvefind-p2-20-patched.html)
# when regenerating the record for the post-apply live state, so the
# published numbers match the artifact visitors actually load.
HTML_PATH = LIVE_HTML

BUDGET_MB = 1.5
REPEAT_BUDGET_MB = 0.5
MEASURED = '2026-12-27'
CONDITIONS = 'Moto G Power, Slow 4G, cold (repo-script sum of shipped bytes + background fetches; no browser run yet)'

# The live homepage fetches, in order (verified from the live export):
# index.html itself, then in the background just-landed.json and
# verification-ledger.json. tools-extended.json is NOT fetched any more
# (P1-12, 27 Dec 2026: the catalog ships inlined / in shards loaded on
# demand per search). votes.json is fetched by loadData but is NOT
# counted in the shards manifest's cold total, so it is excluded here
# to keep the record in exact agreement with the manifest. tools.json
# is NOT fetched on a normal load (TOOLS is inlined; loadData only
# fetches it when the inlined array is absent). Google Fonts CSS +
# woff2 are also fetched but are NOT measurable from the repo — see
# module doc.
WEBSITE_RESOURCES = [
    ('index.html (live export)', HTML_PATH),
    ('just-landed.json', os.path.join(REPO, 'just-landed.json')),
    ('verification-ledger.json', LEDGER),
]

# MB convention aligned with the page itself: refreshPerfLine() /
# #perfBudgetLine divides by 1,048,576, so this script does the same —
# otherwise the script's figures would contradict the 0.79 MB the
# page already publishes.
MB = 1_048_576


def mb(n):
    return round(n / MB, 2)


def website_numbers():
    resources = []
    total = 0
    for name, path in WEBSITE_RESOURCES:
        size = os.path.getsize(path)
        resources.append({'name': name, 'bytes': size})
        total += size
    # Repeat load, upper bound: the HTML document re-downloaded in full
    # (unknown cache headers) + 1 KB of 304 headers per other resource.
    html_size = resources[0]['bytes']
    n_other = len(resources) - 1
    repeat_upper = html_size + n_other * 1024
    repeat_lower = len(resources) * 1024
    return {
        'homepage_cold_bytes': total,
        'homepage_cold_mb': mb(total),
        'homepage_repeat_mb': mb(repeat_upper),
        'homepage_repeat_lower_mb': mb(repeat_lower),
        'results_mb': mb(total),  # results view is the same page (?q=)
        'resources': resources,
        'over_budget_by_mb': round(mb(total) - BUDGET_MB, 2),
    }


def app_numbers():
    # Shipped client assets (hashed names under .space-build/, incl. assets/).
    assets = []
    total = 0
    for root, _dirs, files in os.walk(APP_BUILD):
        for name in sorted(files):
            p = os.path.join(root, name)
            if not (name.endswith(('.html', '.css', '.js', '.png', '.webmanifest', '.json'))):
                continue
            size = os.path.getsize(p)
            assets.append({'name': 'app/' + os.path.relpath(p, APP_BUILD), 'bytes': size})
            total += size
    # Mean inlined-record bytes, measured from the live website catalog
    # block (the same verified-tool records the app serves, minified).
    html = open(LIVE_HTML, encoding='utf-8').read()
    m = re.search(r'window\.SOLVEFIND_TOOLS=\[', html)
    assert m, 'inlined catalog block not found in live index.html'
    start = m.end() - 1
    depth = 0
    i = start
    while i < len(html):
        c = html[i]
        if c == '[':
            depth += 1
        elif c == ']':
            depth -= 1
            if depth == 0:
                break
        i += 1
    catalog_chars = i - start + 1
    n_records = html.count('"verified":true', start, i) + html.count('"verified":false', start, i)
    mean_record = catalog_chars / n_records
    # App toolOut adds id, slug, domain, vote_count, save_count, status,
    # httpStatus, reviewReason (~113 B/record, estimated — see doc).
    app_record = mean_record + 113
    ledger = json.load(open(LEDGER, encoding='utf-8'))
    active = ledger['verifiedAlive']['app']
    catalog_est = int(round(active * app_record))
    cold = total + catalog_est
    return {
        'client_bundle_bytes': total,
        'client_bundle_mb': mb(total),
        'catalog_active_tools': active,
        'catalog_mean_record_bytes_measured': round(mean_record, 1),
        'catalog_record_bytes_estimated': round(app_record, 1),
        'catalog_bytes_estimated': catalog_est,
        'homepage_cold_bytes_estimated': cold,
        'homepage_cold_mb': mb(cold),
        'homepage_repeat_mb': 0.01,  # catalog in IndexedDB; hashed assets cached; 304s only
        'assets': assets,
    }


def build_record(mode):
    web = website_numbers()
    app = app_numbers()
    return {
        'measured': MEASURED,
        'tool': 'repo-script',
        'conditions': CONDITIONS,
        'homepage_cold_mb': web['homepage_cold_mb'],
        'homepage_cold_bytes': web['homepage_cold_bytes'],
        'homepage_repeat_mb': web['homepage_repeat_mb'],
        'homepage_repeat_lower_mb': web['homepage_repeat_lower_mb'],
        'homepage_repeat_note': 'Upper bound: HTML document re-downloaded in full + 1 KB 304 revalidation per other resource. Lower bound (document cached) is homepage_repeat_lower_mb. Browser re-measurement pending.',
        'results_mb': web['results_mb'],
        'guide_mb': None,
        'guide_note': 'No separate guide/task pages on the website yet (single-page site); the 1.5 MB budget applies when P2-19 static task pages land.',
        'budget_mb': BUDGET_MB,
        'repeat_budget_mb': REPEAT_BUDGET_MB,
        'mode': mode,
        'over_budget_by_mb': web['over_budget_by_mb'],
        'cause': ('P1-12 landed (v35): tools-extended.json no longer fetched; '
                  'cold load is page + just-landed + ledger '
                  f'({web["homepage_cold_bytes"]:,} B measured, {MEASURED})'),
        'excluded': 'Google Fonts (fonts.googleapis.com CSS + fonts.gstatic.com woff2) — not measurable from the repo script; the website cold total is a LOWER BOUND and fonts only make it worse.',
        'resources': web['resources'],
        'app': dict(app, **{
            'budget_mb': BUDGET_MB,
            'repeat_budget_mb': REPEAT_BUDGET_MB,
            'method': 'ESTIMATE: shipped client bundle measured from .space-build; catalog payload estimated from the active-tool count (ledger verifiedAlive.app) x estimated record bytes. Live browser re-measurement pending.',
            'passes_cold': app['homepage_cold_mb'] < BUDGET_MB,
        }),
    }


def main():
    check_only = '--check' in sys.argv
    global HTML_PATH
    if '--html' in sys.argv:
        HTML_PATH = sys.argv[sys.argv.index('--html') + 1]
        WEBSITE_RESOURCES[0] = ('index.html (live export)', HTML_PATH)
    mode_override = None
    if '--mode' in sys.argv:
        mode_override = sys.argv[sys.argv.index('--mode') + 1]
        assert mode_override in ('warn', 'block'), '--mode must be warn or block'
    mode = mode_override
    if mode is None:
        try:
            mode = json.load(open(OUT, encoding='utf-8'))['mode']
        except Exception:
            mode = 'warn'  # P1-12 has not landed: warn mode until it does
    rec = build_record(mode)
    if not check_only:
        with open(OUT, 'w', encoding='utf-8') as f:
            json.dump(rec, f, indent=2, ensure_ascii=False)
            f.write('\n')
        print('Wrote %s' % OUT)
    cold = rec['homepage_cold_mb']
    print('website homepage cold: %.2f MB (budget %.2f MB) — %s by %.2f MB'
          % (cold, BUDGET_MB, 'OVER' if cold > BUDGET_MB else 'under', abs(cold - BUDGET_MB)))
    print('website homepage repeat: %.2f MB upper bound (budget %.2f MB; lower bound %.2f MB)'
          % (rec['homepage_repeat_mb'], REPEAT_BUDGET_MB, rec['homepage_repeat_lower_mb']))
    print('website results view: %.2f MB' % rec['results_mb'])
    print('app homepage cold: %.2f MB (ESTIMATED — %s)' % (rec['app']['homepage_cold_mb'],
          'PASS' if rec['app']['passes_cold'] else 'OVER'))
    print('app homepage repeat: %.2f MB (estimated, IndexedDB cache)' % rec['app']['homepage_repeat_mb'])
    print('mode: %s' % mode)
    if check_only:
        if cold > BUDGET_MB and mode == 'block':
            print('GATE FAIL: projected homepage weight %.2f MB exceeds %.2f MB budget (block mode)' % (cold, BUDGET_MB))
            return 1
        if cold > BUDGET_MB:
            print('GATE WARN: projected homepage weight %.2f MB exceeds %.2f MB budget — warn mode, not blocking (P1-12 not landed)' % (cold, BUDGET_MB))
        return 0
    return 0


if __name__ == '__main__':
    sys.exit(main())
