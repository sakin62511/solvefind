#!/usr/bin/env python3
"""P2-17 — build the guides layer (repo side).

Reads guides.json (hand-written text only) + the LIVE Verified-5 for each
guide's query (via beat-taaft/live_search_probe.js — the live artifact's own
search, not the stale repo search.js). Writes:
  - guides.json: generated fields only (verified_five_fingerprint,
    verified_five_checked, last_updated, text_hash). Hand-written text is
    never edited by this script.
  - site/guides/<slug>/index.html: static guide page (title, short answer,
    FAQ, last updated, JSON-LD HowTo, full static Verified-5 for crawlers,
    plus <div id="guideAnswer"> with data-query/data-fingerprint so a
    JS-enhanced host can re-render live + show the staleness banner).
  - site/guides/index.html: guides index (shipped guides + last-updated).

Staleness rule (impl §4): last_updated = date the guide text was last edited
OR its Verified-5 last changed, whichever is later. Detected via text_hash
(hand text) and the fingerprint (live five).

Usage:
  python3 build_guides.py [--check]   # --check: report drift, write nothing
  Exit 1 on drift in --check mode, or on any honesty failure (unverified
  tool, price amount leaked, word count outside 400-700).
"""
import hashlib
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent / 'beat-taaft'))
from build_common import (ROOT, SITE, TODAY, badge_text, check_no_price_amounts,
                          esc, fingerprint, fmt_date, free_fresh, newest_checked,
                          page_shell, probe, strip_price_amounts, tool_rows_html,
                          assert_verified, load_tools)

GUIDES_JSON = ROOT / 'guides.json'
OUT = SITE / 'guides'
CAT_LABEL = {'excel': 'Excel & spreadsheets', 'website': 'Website development',
             'video': 'Video editing', 'design': 'Graphic design', 'research': 'Research',
             'travel': 'Travel & trip planning', 'language': 'Language learning',
             'business': 'Business tools', 'email': 'Email automation',
             'audio': 'Audio tools'}
SUB_LABEL = {'formula': 'Excel formulas', 'photo': 'Photo editing', 'resume': 'CV / resume',
             'pdf': 'PDF tools', 'trip-planning': 'Trip planning', 'learn': 'Language learning',
             'crm': 'CRM', 'automation': 'Email automation',
             'translate': 'Document translation', 'record': 'Screen recording',
             'noise': 'Noise removal'}

# Per-page override for the free-crm guide ONLY (B8 fix-round record
# beat-taaft/b8-fix-round-completion-2026-12-27.md §4.6, coordinator decision
# option 1, 27 Dec 2026): the fresh-free CRM pool is exactly 4 — Attio,
# EngageBay, Streak, HubSpot (HubSpot's free tier verified on its own
# pricing page, hubspot.com/pricing/crm, 27 Dec 2026). No 5th verified
# fresh-free CRM exists, and padding the answer with a paid tool is
# forbidden by the free-pool rule — so this slug alone ships a genuine 4.
# The override FAILS unless the live probe returns exactly this set: if a
# tool drops out (3) or a new one appears (5), the guide is held.
FREE_CRM_FOUR = frozenset({
    'https://attio.com', 'https://engagebay.com', 'https://streak.com/ai',
    'https://hubspot.com',
})


def text_hash(g):
    blob = json.dumps({'t': g['title'], 's': g['short_answer'], 'f': g['faq']},
                      sort_keys=True, ensure_ascii=False)
    return hashlib.sha256(blob.encode()).hexdigest()[:16]


def word_count(g):
    return len((g['short_answer'] + ' ' + ' '.join(f['q'] + ' ' + f['a'] for f in g['faq'])).split())


def howto_ld(g, tools):
    first = tools[0]
    steps = []
    for s in (first.get('steps') or []):
        name = s if len(s) <= 60 else s[:57].rsplit(' ', 1)[0] + '…'
        steps.append({'@type': 'HowToStep', 'name': name, 'text': s})
    tool_entries = []
    for t in tools:
        e = {'@type': 'SoftwareApplication', 'name': t['name'], 'url': t['url'],
             'applicationCategory': SUB_LABEL.get(t.get('sub'), t.get('category', ''))}
        if free_fresh(t):
            e['offers'] = {'@type': 'Offer', 'price': '0', 'priceCurrency': 'USD'}
        tool_entries.append(e)
    first_sent = g['short_answer'].split('. ')[0].rstrip('.') + '.'
    return {'@context': 'https://schema.org', '@type': 'HowTo',
            'name': g['title'], 'description': first_sent,
            'datePublished': g['date_published'], 'dateModified': g['last_updated'],
            'step': steps, 'tool': tool_entries}


def guide_body(g, tools, fp, task_slug=None):
    checked = fmt_date(newest_checked({'results': tools})) or '26 Dec 2026'
    rows = tool_rows_html(tools, open_steps=2)
    watch = ''.join(
        f'<li><b>{esc(t["name"])}:</b> {esc(strip_price_amounts(t.get("limits") or "No limits noted.")[0])}</li>'
        for t in tools)
    costs = ''.join(f'<li><b>{esc(t["name"])}:</b> {esc(badge_text(t))}</li>' for t in tools)
    faq = ''.join(f'<h3>{esc(f["q"])}</h3><p>{esc(f["a"])}</p>' for f in g['faq'])
    task_link = (f'<p><a href="/tasks/{task_slug}/">See the permanent task page →</a> · '
                 f'<a href="/?q={esc(g["query"])}">See the live answer →</a></p>') if task_slug else ''
    n = len(tools)
    # Honesty line (B8 §4.6 option 1): the free-crm page ships a genuine 4 —
    # fewer than five tools genuinely do this (free, verified) — so the
    # "5 tools" copy must not appear on a 4-tool page. 5-tool pages unchanged.
    tools_heading = f'The {n} verified tools' if n == 4 else 'The 5 verified tools'
    honesty = (f'Only four tools genuinely do this — free and verified — so this guide lists four, not five. '
               f'These {n} tools were checked alive on {esc(checked)}') if n == 4 else f'These 5 tools were checked alive on {esc(checked)}'
    return (f'<p class="mono"><a href="/guides/">Guides</a> / {esc(g["slug"])}</p>'
            f'<h1>{esc(g["title"])}</h1>'
            f'<p class="updated">Last updated {esc(fmt_date(g["last_updated"]))}</p>'
            f'<p class="lede">{esc(g["short_answer"])}</p>'
            f'<h2>{tools_heading}</h2>'
            f'<div id="guideAnswer" data-query="{esc(g["query"])}" data-fingerprint="{esc(fp)}" data-last-updated="{esc(g["last_updated"])}">\n{rows}\n</div>'
            f'<h2>Watch out</h2><ul>{watch}</ul>'
            f'<h2>What it costs</h2><ul class="costs">{costs}</ul>'
            f'<h2>Questions</h2>{faq}'
            f'<p class="mono">How we checked: {honesty} by a real link check (curl, one retry, + browser fetch for bot-blocked sites). '
            f'We earn nothing from any listing — 0 paid placements. <a href="/#methodology">Methodology →</a></p>'
            f'{task_link}')


def main(check_only=False):
    data = json.load(open(GUIDES_JSON))
    guides = data['guides']
    _, by_url = load_tools()
    # No unverified tool named in hand text.
    unverified_names = {t['name'].lower() for t in by_url.values() if not t.get('verified')}
    for g in guides:
        wc = word_count(g)
        if not 400 <= wc <= 700:
            raise SystemExit(f'{g["slug"]}: hand-written text {wc} words, outside the 400–700 rule')
        blob = (g['short_answer'] + ' ' + ' '.join(f['q'] + ' ' + f['a'] for f in g['faq'])).lower()
        named = [n for n in unverified_names if n in blob]
        if named:
            raise SystemExit(f'{g["slug"]}: hand text names unverified tool(s): {named}')
    results = probe([g['query'] for g in guides])
    assert_verified(results, by_url)
    drift = []
    for g in guides:
        r = results[g['query']]
        if g['slug'] == 'free-crm':
            # FREE_CRM_FOUR override (see above): exactly 4 genuine, exactly
            # this set — anything else holds the guide.
            live_urls = {t['url'] for t in r['results']}
            if r['count'] != 4 or r['genuineCount'] != 4 or live_urls != FREE_CRM_FOUR:
                raise SystemExit(f'free-crm: live Verified-4 must be exactly Attio/EngageBay/Streak/HubSpot, got {r["count"]} tools / {r["genuineCount"]} genuine — guide held, not generated')
        elif r['count'] != 5 or r['genuineCount'] != 5:
            raise SystemExit(f'{g["slug"]}: live Verified-5 is {r["count"]} tools / {r["genuineCount"]} genuine — guide held, not generated')
        fp = fingerprint(r)
        th = text_hash(g)
        if fp != g.get('verified_five_fingerprint') or th != g.get('text_hash'):
            drift.append(g['slug'])
            g['verified_five_fingerprint'] = fp
            g['verified_five_checked'] = newest_checked(r)
            g['text_hash'] = th
            g['last_updated'] = TODAY.isoformat()
    if check_only:
        print(('DRIFT: ' + ', '.join(drift)) if drift else 'OK: all guide fingerprints + text hashes match')
        return 1 if drift else 0
    # Write generated fields back (hand text untouched).
    data['generated'] = TODAY.isoformat() + 'T00:00:00+06:00'
    json.dump(data, open(GUIDES_JSON, 'w'), indent=1, ensure_ascii=False)
    OUT.mkdir(parents=True, exist_ok=True)
    task_slugs = {g['slug']: g['slug'] for g in guides}
    for g in guides:
        tools = results[g['query']]['results']
        fp = g['verified_five_fingerprint']
        body = guide_body(g, tools, fp, task_slug=task_slugs.get(g['slug']))
        canonical = f'https://solvefind.ai/guides/{g["slug"]}/'
        html = page_shell(g['title'] + ' | SolveFind',
                          g['short_answer'].split('. ')[0].rstrip('.') + '.',
                          canonical, body, howto_ld(g, tools), n_tools=len(tools))
        d = OUT / g['slug']
        d.mkdir(parents=True, exist_ok=True)
        (d / 'index.html').write_text(html)
        check_no_price_amounts(d / 'index.html')
    index_body = ('<h1>Guides</h1><p class="lede">Short guides to the problems people ask about most. '
                 'Each guide is the verified answer in reading order — the same five tools the live search returns, with their steps and limits.</p><ul>'
                 + ''.join(f'<li><a href="/guides/{g["slug"]}/">{esc(g["title"])}</a> <span class="mono">· Last updated {esc(fmt_date(g["last_updated"]))}</span></li>' for g in guides)
                 + '</ul>')
    (OUT / 'index.html').write_text(page_shell(
        'Guides | SolveFind', 'Short guides to the problems people ask about most — the verified answer in reading order.',
        'https://solvefind.ai/guides/', index_body, None))
    check_no_price_amounts(OUT / 'index.html')
    print(f'guides: {len(guides)} written to {OUT}/ (+ index). drift this run: {drift or "none"}')
    return 0


if __name__ == '__main__':
    sys.exit(main(check_only='--check' in sys.argv))
