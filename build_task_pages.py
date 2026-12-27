#!/usr/bin/env python3
"""P2-19 — build the static task pages (repo side).

Reads task-pages.json (slug, query/category, title, one-sentence meta
description) + guides.json (FAQ reuse) + the LIVE Verified-5 for each page's
query (via beat-taaft/live_search_probe.js — the live artifact's own search,
not the stale repo search.js). Writes:
  - site/tasks/<slug>/index.html: static task/category page (full static
    Verified-5 for crawlers + <div id="taskAnswer"> with data-query/
    data-fingerprint so a JS-enhanced host can re-render live + banner,
    related-tasks links, JSON-LD CollectionPage+ItemList (+FAQPage when a
    guide exists, reusing the guide's FAQ verbatim)).
  - site/sitemap.xml (homepage, /guides/, every task page, lastmod =
    generation date) and site/robots.txt (allows /tasks/ + /guides/,
    disallows ?q= answer URLs).
  - site/tasks/<slug>/index.html carries its fingerprint + generation date;
    a page whose live five differ is stale until this script re-runs.

Rules enforced: a task page ships only with a genuine Verified-5 (5/5
genuine); category pages ship when the category has >= 5 verified tools;
no unverified tool, no price amount, no unmarked filled slot.
One exception: the free-crm task page ships a genuine Verified-4
(FREE_CRM_FOUR below) — the fresh-free CRM pool is exactly 4, per the B8
fix-round record §4.6 (27 Dec 2026); any other genuine set holds the page.

Usage:
  python3 build_task_pages.py [--check]   # --check: report drift, write nothing
  Exit 1 on drift in --check mode, or on any honesty failure.
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent / 'beat-taaft'))
from build_common import (ROOT, SITE, TODAY, badge_text, check_no_price_amounts,
                          esc, fingerprint, fmt_date, newest_checked, page_shell,
                          probe, strip_price_amounts, tool_rows_html,
                          assert_verified, load_tools)

MANIFEST = ROOT / 'task-pages.json'
GUIDES_JSON = ROOT / 'guides.json'
OUT = SITE / 'tasks'
BASE_URL = 'https://solvefind.ai'  # see task-pages.json base_url_note
CAT_LABEL = {'excel': 'Excel & spreadsheets', 'website': 'Website development',
             'video': 'Video editing', 'design': 'Graphic design', 'research': 'Research',
             'travel': 'Travel & trip planning', 'language': 'Language learning',
             'business': 'Business tools', 'email': 'Email automation',
             'audio': 'Audio tools'}

# Per-page override for the free-crm task page ONLY (B8 fix-round record
# beat-taaft/b8-fix-round-completion-2026-12-27.md §4.6, coordinator decision
# option 1, 27 Dec 2026): the fresh-free CRM pool is exactly 4 — Attio,
# EngageBay, Streak, HubSpot (HubSpot's free tier verified on its own
# pricing page, hubspot.com/pricing/crm, 27 Dec 2026). No 5th verified
# fresh-free CRM exists, and padding the answer with a paid tool is
# forbidden by the free-pool rule — so this slug alone ships a genuine 4.
# The override FAILS unless the live probe returns exactly this set: if a
# tool drops out (3) or a new one appears (5), the page is held.
FREE_CRM_FOUR = frozenset({
    'https://attio.com', 'https://engagebay.com', 'https://streak.com/ai',
    'https://hubspot.com',
})


def related_links(page, pages):
    """Same category first, then the other wave-1 task pages, in manifest order."""
    tasks = [p for p in pages if p['kind'] == 'task']
    same = [p for p in tasks if p['slug'] != page['slug'] and p['category'] == page['category']]
    rest = [p for p in tasks if p['slug'] != page['slug'] and p['category'] != page['category']]
    return same + rest


def faq_ld(faq):
    return {'@context': 'https://schema.org', '@type': 'FAQPage', 'mainEntity': [
        {'@type': 'Question', 'name': f['q'],
         'acceptedAnswer': {'@type': 'Answer', 'text': f['a']}} for f in faq]}


def collection_ld(page, tools, number_of_items=None):
    ld = {'@context': 'https://schema.org', '@type': 'CollectionPage',
          'name': page['title'].replace(' | SolveFind', ''),
          'description': page['description'],
          'datePublished': page['date_published'], 'dateModified': TODAY.isoformat(),
          'mainEntity': {'@type': 'ItemList', 'itemListElement': [
              {'@type': 'ListItem', 'position': i + 1, 'url': t['url'], 'name': t['name']}
              for i, t in enumerate(tools)]}}
    if number_of_items is not None:
        ld['mainEntity']['numberOfItems'] = number_of_items
    return ld


def task_body(page, tools, fp, rel, guide=None):
    rows = tool_rows_html(tools, open_steps=0)
    checked = fmt_date(newest_checked({'results': tools})) or '26 Dec 2026'
    n = len(tools)
    # Honesty line (B8 §4.6 option 1): the free-crm page ships a genuine 4 —
    # fewer than five tools genuinely do this (free, verified) — so the
    # "5 tools" copy must not appear on a 4-tool page. 5-tool pages unchanged.
    if n == 4:
        why = ('<div class="whybox"><h3>Why these 4?</h3><p>Ranked by genuine match to '
               f'&ldquo;{esc(page["query"])}&rdquo;. Fewer than five tools genuinely do this — free and verified — '
               'so this page lists the four that do. All four are exact matches. Each card shows the date '
               'and method of its own last alive-check. No tool paid to be here — there is no paid slot to buy. '
               'Votes re-order, never select.</p><p class="nopay"><b>No paid placements — ever.</b></p></div>')
    else:
        why = ('<div class="whybox"><h3>Why these 5?</h3><p>Ranked by genuine match to '
               f'&ldquo;{esc(page["query"])}&rdquo;. All five are exact matches. Each card shows the date '
               'and method of its own last alive-check. No tool paid to be here — there is no paid slot to buy. '
               'Votes re-order, never select.</p><p class="nopay"><b>No paid placements — ever.</b></p></div>')
    rel_html = ('<nav class="related"><b>Related tasks</b><br>' +
                ''.join(f'<a href="/tasks/{p["slug"]}/">{esc(p["title"].replace(" | SolveFind", ""))}</a>' for p in rel) + '</nav>')
    faq_html = ''
    if guide:
        faq_html = '<h2>Questions</h2>' + ''.join(
            f'<h3>{esc(f["q"])}</h3><p>{esc(f["a"])}</p>' for f in guide['faq'])
    guide_link = ''
    if guide:
        guide_link = f'<p><a href="/guides/{guide["slug"]}/">Read the guide →</a></p>'
    return (f'<p class="mono"><a href="/tasks/">Tasks</a> / {esc(page["slug"])}</p>'
            f'<h1>{esc(page["title"].replace(" | SolveFind", ""))}</h1>'
            f'<p class="lede">{esc(page["description"])}</p>'
            f'<div id="taskAnswer" data-query="{esc(page["query"])}" data-fingerprint="{esc(fp)}" data-generated="{TODAY.isoformat()}">\n{rows}\n</div>'
            f'{why}{faq_html}'
            f'<p class="mono">Answer last checked {esc(checked)} · <a href="/?q={esc(page["query"])}">See the live answer →</a></p>'
            f'{guide_link}{rel_html}')


def category_body(page, tools, extra, count, fp, rel_tasks, rel_cats):
    rows = tool_rows_html(tools, open_steps=0)
    checked = fmt_date(newest_checked({'results': tools})) or '26 Dec 2026'
    extra_html = ''
    if extra:
        extra_html = ('<h2>More verified tools in this category</h2><ul>' +
                      ''.join(f'<li><a href="{esc(t["url"])}" target="_blank" rel="noopener">{esc(t["name"])}</a> — {esc(t.get("desc") or "")} '
                              f'<span class="badge {"free" if t.get("free") is True else "paid" if t.get("free") is False else "unverified"}">{esc(badge_text(t))}</span></li>'
                              for t in extra) + '</ul>')
    rel_html = ('<nav class="related"><b>Tasks in this category</b><br>' +
                ''.join(f'<a href="/tasks/{p["slug"]}/">{esc(p["title"].replace(" | SolveFind", ""))}</a>' for p in rel_tasks) +
                '<br><b>Other categories</b><br>' +
                ''.join(f'<a href="/tasks/{p["slug"]}/">{esc(p["title"].replace(" | SolveFind", ""))}</a>' for p in rel_cats) + '</nav>')
    return (f'<p class="mono"><a href="/tasks/">Tasks</a> / {esc(page["slug"])}</p>'
            f'<h1>{esc(page["title"].replace(" | SolveFind", ""))}</h1>'
            f'<p class="lede">{esc(page["description"])}</p>'
            f'<p><b>{count} verified tools</b> in {esc(CAT_LABEL.get(page["category"], page["category"]))} — the five below are the best match for the most-asked problem in this category (&ldquo;{esc(page["query"])}&rdquo;).</p>'
            f'<div id="taskAnswer" data-query="{esc(page["query"])}" data-fingerprint="{esc(fp)}" data-generated="{TODAY.isoformat()}">\n{rows}\n</div>'
            f'{extra_html}'
            f'<p class="mono">Answer last checked {esc(checked)} · <a href="/?q={esc(page["query"])}">See the live answer →</a></p>'
            f'{rel_html}')


def main(check_only=False):
    manifest = json.load(open(MANIFEST))
    pages = manifest['pages']
    guides = {g['slug']: g for g in json.load(open(GUIDES_JSON))['guides']}
    tools, by_url = load_tools()
    from collections import Counter
    cat_counts = Counter(t['category'] for t in tools if t.get('verified'))
    queries = sorted({p['query'] for p in pages})
    results = probe(queries)
    assert_verified(results, by_url)
    drift = []
    for p in pages:
        r = results[p['query']]
        if p['kind'] == 'task':
            if p['slug'] == 'free-crm':
                # FREE_CRM_FOUR override (see above): exactly 4 genuine,
                # exactly this set — anything else holds the page.
                live_urls = {t['url'] for t in r['results']}
                if r['count'] != 4 or r['genuineCount'] != 4 or live_urls != FREE_CRM_FOUR:
                    raise SystemExit(f'free-crm: live Verified-4 must be exactly Attio/EngageBay/Streak/HubSpot, got {r["count"]} tools / {r["genuineCount"]} genuine — page held, not generated')
            elif r['count'] != 5 or r['genuineCount'] != 5:
                raise SystemExit(f'{p["slug"]}: live Verified-5 is {r["count"]} tools / {r["genuineCount"]} genuine — page held, not generated')
        else:
            if cat_counts.get(p['category'], 0) < 5:
                raise SystemExit(f'{p["slug"]}: category {p["category"]} has {cat_counts.get(p["category"], 0)} verified tools — page held')
        fp = fingerprint(r)
        p['_fingerprint'] = fp
        p['_checked'] = newest_checked(r)
        # Drift = fingerprint differs from the generated file on disk, or
        # from the fingerprint stored in the manifest (the live view's check).
        existing = OUT / p['slug'] / 'index.html'
        if existing.exists() and f'data-fingerprint="{fp}"' not in existing.read_text():
            drift.append(p['slug'])
        elif not existing.exists():
            drift.append(p['slug'] + ' (new)')
        if p.get('verified_five_fingerprint') not in (None, fp):
            drift.append(p['slug'] + ' (manifest fingerprint stale)')
    if check_only:
        print(('DRIFT: ' + ', '.join(drift)) if drift else 'OK: all task pages match the live five')
        return 1 if drift else 0
    # Write generated fields back into the manifest (hand-written fields untouched):
    # the live artifact reads these for its client-side staleness banner.
    manifest['generated'] = TODAY.isoformat() + 'T00:00:00+06:00'
    for p in pages:
        p['verified_five_fingerprint'] = p.pop('_fingerprint')
        p.pop('_checked', None)
    json.dump(manifest, open(MANIFEST, 'w'), indent=1, ensure_ascii=False)
    OUT.mkdir(parents=True, exist_ok=True)
    for p in pages:
        r = results[p['query']]
        tools5 = r['results']
        fp = p['verified_five_fingerprint']
        d = OUT / p['slug']
        d.mkdir(parents=True, exist_ok=True)
        if p['kind'] == 'task':
            guide = guides.get(p['slug'])
            body = task_body(p, tools5, fp, related_links(p, pages), guide)
            ld = collection_ld(p, tools5)
            if guide:
                ld = [ld, faq_ld(guide['faq'])]
            html = page_shell(p['title'], p['description'], f'{BASE_URL}/tasks/{p["slug"]}/', body, ld, n_tools=len(tools5))
        else:
            count = cat_counts[p['category']]
            top_urls = {t['url'] for t in tools5}
            rest = sorted((t for t in tools if t.get('verified') and t['category'] == p['category'] and t['url'] not in top_urls),
                          key=lambda t: t['name'].lower())[:15]
            rel_tasks = [q for q in pages if q['kind'] == 'task' and q['category'] == p['category']]
            rel_cats = [q for q in pages if q['kind'] == 'category' and q['slug'] != p['slug']]
            body = category_body(p, tools5, rest, count, fp, rel_tasks, rel_cats)
            ld = collection_ld(p, tools5, number_of_items=count)
            html = page_shell(p['title'], p['description'], f'{BASE_URL}/tasks/{p["slug"]}/', body, ld, n_tools=len(tools5))
        (d / 'index.html').write_text(html)
        check_no_price_amounts(d / 'index.html')
    # Sitemap + robots.
    urls = [(f'{BASE_URL}/', TODAY.isoformat()), (f'{BASE_URL}/guides/', TODAY.isoformat())]
    for g in guides.values():
        urls.append((f'{BASE_URL}/guides/{g["slug"]}/', g['last_updated']))
    for p in pages:
        urls.append((f'{BASE_URL}/tasks/{p["slug"]}/', TODAY.isoformat()))
    sitemap = ('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
               + ''.join(f'  <url><loc>{u}</loc><lastmod>{lm}</lastmod></url>\n' for u, lm in urls)
               + '</urlset>\n')
    (SITE / 'sitemap.xml').write_text(sitemap)
    (SITE / 'robots.txt').write_text(
        'User-agent: *\nAllow: /tasks/\nAllow: /guides/\nDisallow: /*?q=\n')
    check_no_price_amounts(SITE / 'sitemap.xml')
    print(f'task pages: {len(pages)} written to {OUT}/. category counts (recomputed): '
          + ', '.join(f'{c}={cat_counts[c]}' for c in ['excel', 'website', 'video', 'design', 'research']))
    return 0


if __name__ == '__main__':
    sys.exit(main(check_only='--check' in sys.argv))
