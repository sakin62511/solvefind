#!/usr/bin/env python3
"""P2-17 + P2-19 verification — independent of the generators.

For every shipped guide and task page, re-runs the LIVE probe and compares
the static HTML in site/ against the live answer:
  1. same 5 tools, same order, same URLs (static HTML vs live search)
  2. every tool verified-alive in tools.json; no unverified tool named anywhere
  3. no price amount ($<digit>) in any generated file
  4. badges carry dates; "Last updated" present; JSON-LD dateModified ==
     last_updated (guides) / generation date (task pages); HowTo steps ==
     the #1 tool's catalog steps verbatim; JSON-LD offers only on fresh-free
  5. related-tasks links all point at shipped pages; sitemap lists every
     shipped page with a lastmod; robots disallows ?q=
  6. guide hand-written text 400-700 words; FAQ re-used verbatim on the
     matching task page
  7. staleness test: re-run build_guides.py --check / build_task_pages.py
     --check (done by the caller, or pass --with-check to run them here)

Usage: python3 verify_p2_17_19.py [--with-check]
Exit 0 = all pass. Prints one PASS/FAIL line per check.
"""
import json
import re
import subprocess
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from build_common import ROOT, SITE, probe, load_tools, strip_price_amounts

BEAT = ROOT / 'beat-taaft'
fails = []
passes = []


def check(name, ok, detail=''):
    (passes if ok else fails).append(name)
    print(('PASS ' if ok else 'FAIL ') + name + (f' — {detail}' if detail else ''))


def tool_names_in_html(html_text):
    # <li class="row"> ... <h3><a href="URL">Name</a></h3>
    return re.findall(r'<li class="row">.*?<h3><a href="([^"]+)".*?>([^<]+)</a></h3>', html_text, re.S)


def main(with_check=False):
    guides = json.load(open(ROOT / 'guides.json'))['guides']
    manifest = json.load(open(ROOT / 'task-pages.json'))
    pages = manifest['pages']
    tools, by_url = load_tools()
    verified_urls = {t['url'] for t in tools if t.get('verified')}
    unverified_names = {t['name'] for t in tools if not t.get('verified')}
    queries = sorted({g['query'] for g in guides} | {p['query'] for p in pages})
    live = probe(queries)

    # --- 1+2. per-guide static answer == live answer; verified only
    for g in guides:
        path = SITE / 'guides' / g['slug'] / 'index.html'
        html_text = path.read_text()
        rows = tool_names_in_html(html_text)
        want = [(t['url'], t['name']) for t in live[g['query']]['results']]
        check(f'guide {g["slug"]}: static five == live five, same order',
              rows == want, f'static={[n for _, n in rows]} live={[n for _, n in want]}')
        check(f'guide {g["slug"]}: all five verified-alive',
              all(u in verified_urls for u, _ in rows))
        check(f'guide {g["slug"]}: Last updated shown',
              'Last updated ' in html_text and g['last_updated'] in html_text)
        ld = json.loads(re.search(r'<script type="application/ld\+json">\n(.*?)\n</script>', html_text, re.S).group(1))
        check(f'guide {g["slug"]}: JSON-LD HowTo, dateModified == last_updated',
              ld.get('@type') == 'HowTo' and ld.get('dateModified') == g['last_updated'] and ld.get('datePublished') == g['date_published'])
        first = live[g['query']]['results'][0]
        check(f'guide {g["slug"]}: JSON-LD steps == #1 tool catalog steps verbatim',
              [s['text'] for s in ld.get('step', [])] == (first.get('steps') or []),
              f'#1={first["name"]} steps={len(ld.get("step", []))}')
        offers = [t['name'] for t in ld.get('tool', []) if 'offers' in t]
        fresh_free = [t['name'] for t in live[g['query']]['results']
                      if t.get('free') is True and t.get('pricingCheckedAt')]
        check(f'guide {g["slug"]}: JSON-LD offers only on fresh-free tools',
              offers == fresh_free, f'offers={offers} fresh-free={fresh_free}')
        check(f'guide {g["slug"]}: fingerprint in file == live fingerprint',
              f'data-fingerprint="{"|".join(u for u, _ in want)}"' in html_text)
        wc = len((g['short_answer'] + ' ' + ' '.join(f['q'] + ' ' + f['a'] for f in g['faq'])).split())
        check(f'guide {g["slug"]}: hand text {wc} words in 400-700', 400 <= wc <= 700)
        check(f'guide {g["slug"]}: no unverified tool named in hand text',
              not any(n in (g['short_answer'] + ' '.join(f['a'] for f in g['faq'])) for n in unverified_names))

    # --- 1+2. per-task-page static answer == live answer
    for p in pages:
        path = SITE / 'tasks' / p['slug'] / 'index.html'
        html_text = path.read_text()
        rows = tool_names_in_html(html_text)
        want = [(t['url'], t['name']) for t in live[p['query']]['results']]
        check(f'task {p["slug"]}: static top-5 == live top-5, same order',
              rows == want, f'static={[n for _, n in rows]} live={[n for _, n in want]}')
        check(f'task {p["slug"]}: all five verified-alive',
              all(u in verified_urls for u, _ in rows))
        check(f'task {p["slug"]}: Answer last checked shown',
              'Answer last checked' in html_text)
        check(f'task {p["slug"]}: fingerprint in file == live fingerprint',
              f'data-fingerprint="{"|".join(u for u, _ in want)}"' in html_text)
        check(f'task {p["slug"]}: canonical is own /tasks/ URL',
              f'<link rel="canonical" href="https://solvefind.ai/tasks/{p["slug"]}/">' in html_text)
        if p['kind'] == 'task':
            guide = next((g for g in guides if g['slug'] == p['slug']), None)
            if guide:
                check(f'task {p["slug"]}: FAQPage reuses guide FAQ verbatim',
                      all(esc_q in html_text for esc_q in
                          [json.dumps(f["q"])[1:-1] for f in guide['faq']]) and 'FAQPage' in html_text)
        else:
            count = sum(1 for t in tools if t.get('verified') and t['category'] == p['category'])
            check(f'task {p["slug"]}: category count shown is recomputed ({count})',
                  f'<b>{count} verified tools</b>' in html_text)

    # --- 3. no price amounts anywhere in generated output
    price_re = re.compile(r'\$\s?\d')
    for f in sorted((SITE / 'guides').rglob('*.html')) + sorted((SITE / 'tasks').rglob('*.html')):
        check(f'no price amount in {f.relative_to(SITE)}', not price_re.search(f.read_text()))
    check('no price amount in sitemap.xml', not price_re.search((SITE / 'sitemap.xml').read_text()))

    # --- 5. related links + sitemap + robots
    shipped = {f'/tasks/{p["slug"]}/' for p in pages}
    for p in pages:
        html_text = (SITE / 'tasks' / p['slug'] / 'index.html').read_text()
        links = set(re.findall(r'href="(/tasks/[^"]+/)"', html_text))
        check(f'task {p["slug"]}: related links all shipped', links <= shipped, f'links={sorted(links)}')
    sitemap = (SITE / 'sitemap.xml').read_text()
    want_urls = [f'https://solvefind.ai/', f'https://solvefind.ai/guides/'] + \
        [f'https://solvefind.ai/guides/{g["slug"]}/' for g in guides] + \
        [f'https://solvefind.ai/tasks/{p["slug"]}/' for p in pages]
    check('sitemap lists every shipped page with lastmod',
          all(f'<loc>{u}</loc><lastmod>' in sitemap for u in want_urls) and sitemap.count('<url>') == len(want_urls),
          f'{sitemap.count("<url>")} urls, want {len(want_urls)}')
    robots = (SITE / 'robots.txt').read_text()
    check('robots allows /tasks/ + /guides/, disallows ?q=',
          'Allow: /tasks/' in robots and 'Allow: /guides/' in robots and 'Disallow: /*?q=' in robots)

    # --- guides index
    index = (SITE / 'guides' / 'index.html').read_text()
    from build_common import fmt_date
    check('guides index lists all 8 with last-updated dates',
          all(f'/guides/{g["slug"]}/' in index and fmt_date(g['last_updated']) in index for g in guides))

    if with_check:
        for script in ('build_guides.py', 'build_task_pages.py'):
            r = subprocess.run(['python3', str(ROOT / script), '--check'], capture_output=True, text=True)
            check(f'{script} --check clean', r.returncode == 0, r.stdout.strip())

    print(f'\n{len(passes)} passed, {len(fails)} failed')
    if fails:
        print('FAILED:', *fails, sep='\n  ')
    return 1 if fails else 0


if __name__ == '__main__':
    sys.exit(main(with_check='--with-check' in sys.argv))
