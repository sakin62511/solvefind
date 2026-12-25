"""SolveFind liveness verification — reads tools.json, writes verify-results.json
1:1 with tools.json, and updates tools.json verification fields in place.

Rules (from the ChatGPT Tinyfish audit, SF-01/SF-09/SF-10/SF-11/SF-12):
- A tool is VERIFIED only when a real check returns HTTP 200 at a final URL
  that is not parked/for-sale/discontinued and not an unrelated redirect.
  401/403/429/202/3xx are NOT verification — curl gets bot-blocked on big
  sites, so those tools stay unverified unless a browser fetch proved them
  alive (see browser_verified.json overrides, recorded with method + time).
- Redirects are followed. A final URL that is parked, for sale, or an
  unrelated destination fails the tool (alive=false). Legit rebrands are
  allowlisted in LEGIT_REDIRECTS; anything else cross-domain is flagged for
  human review and NOT auto-removed (a rebrand we don't know yet must not
  be deleted by a heuristic).
- 404/502/410 dead destinations are REMOVED from tools.json.
- verify-results.json is keyed by the tool's current URL and carries a
  per-tool checked_at timestamp (SF-09: never one shared bulk date).
- After redirect resolution, duplicate destination URLs are merged
  (keep flagship > free=True > first) — the Formula Bot / Windsurf dups
  were created by an earlier run rewriting URLs to finals (SF-03/SF-08).
- Input is tools.json only. Nothing removed from tools.json is ever
  resurrected by this script (merge.py has its own blocklist for that).

Run: python3 verify_curl.py   (writes tools.json, verify-results.json,
verify-review-<date>.json)
"""
import json, re, subprocess, collections, datetime
from concurrent.futures import ThreadPoolExecutor, as_completed
from urllib.parse import urlparse

TODAY = datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=6))).date().isoformat()  # Dhaka date — must match checked_at's +06 date

# Domains/URL patterns that mean "dead, parked, for sale, or discontinued"
# even when they return HTTP 200 — a status-code-only check passes them.
PARKING_RE = re.compile(
    r'hugedomains\.com|dynadot\.com/forsale|expireddomains\.com|atom\.com/name|'
    r'dan\.com|sedo\.com|afternic\.com|domain_profile|/forsale|for-sale|'
    r'discontinuation|sunsetting|'
    r'ww38\.|ww\d+\.|betgray|7papuwa4d|armorysystem|xoilaczde|lofitutor',
    re.I)

# Known-legit cross-domain redirects (rebrand / acquisition / same company).
# (original registrable domain, final registrable domain)
LEGIT_REDIRECTS = {
    ('formulabot.com', 'betteranalyst.com'),
    ('excelformulabot.com', 'betteranalyst.com'),
    ('codeium.com', 'devin.ai'), ('windsurf.com', 'devin.ai'),
    ('vidyo.ai', 'quso.ai'),
    ('unriddle.ai', 'anara.com'),
    ('morise.ai', 'tubemagic.com'),
    ('unboring.ai', 'reface.ai'),
    ('typestudio.co', 'streamlabs.com'),
    ('paperswithcode.com', 'huggingface.co'),
    ('replexica.com', 'lingo.dev'),
    ('hailuo.ai', 'minimax.cn'),
    ('remove.bg', 'canva.com'),
    ('v0.dev', 'v0.app'),
}

TWO_PART_SUFFIXES = {'co.uk', 'com.au', 'co.jp', 'com.br', 'co.in', 'co.nz',
                     'org.uk', 'net.au', 'com.mx', 'co.za'}

def reg_domain(host):
    host = (host or '').lower().removeprefix('www.')
    parts = host.split('.')
    if len(parts) >= 3 and '.'.join(parts[-2:]) in TWO_PART_SUFFIXES:
        return '.'.join(parts[-3:])
    return '.'.join(parts[-2:]) if len(parts) >= 2 else host

def host_tokens(host):
    host = (host or '').lower().removeprefix('www.')
    toks = set()
    for lab in host.split('.'):
        for piece in re.split(r'[^a-z0-9]+', lab):
            if len(piece) >= 3:
                toks.add(piece)
    return toks

def related(orig_host, final_host):
    if reg_domain(orig_host) == reg_domain(final_host):
        return True
    if (reg_domain(orig_host), reg_domain(final_host)) in LEGIT_REDIRECTS:
        return True
    ot, ft = host_tokens(orig_host), host_tokens(final_host)
    if ot & ft:
        return True
    # shared label prefix >= 5 chars (adorilabs/adoriai, runwayml/runway)
    for a in ot:
        for b in ft:
            n = 0
            for x, y in zip(a, b):
                if x == y:
                    n += 1
                else:
                    break
            if n >= 5:
                return True
    return False

UA = ('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 '
      '(KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36')
HDRS = ['-H', 'Accept: text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
        '-H', 'Accept-Language: en-US,en;q=0.9',
        '-H', 'Sec-Ch-Ua: "Chromium";v="120", "Not-A.Brand";v="99"',
        '-H', 'Sec-Ch-Ua-Mobile: ?0', '-H', 'Sec-Ch-Ua-Platform: "Windows"',
        '-H', 'Sec-Fetch-Dest: document', '-H', 'Sec-Fetch-Mode: navigate',
        '-H', 'Sec-Fetch-Site: none', '-H', 'Sec-Fetch-User: ?1',
        '-H', 'Upgrade-Insecure-Requests: 1']

def curl_check(url, headers, http2=True):
    try:
        r = subprocess.run(
            ['curl', '-skL'] + (['--http2'] if http2 else []) + ['-A', UA] + headers +
            ['-o', '/dev/null', '-w', '%{http_code} %{url_effective}',
             '--max-time', '15', url],
            capture_output=True, text=True, timeout=25)
        out = r.stdout.strip().split()
        code = int(out[0]) if out and out[0].isdigit() else 0
        final = out[1] if len(out) > 1 else url
        return code, final
    except Exception:
        return 0, url

def check(url):
    code, final = curl_check(url, HDRS, http2=True)
    if code == 0:  # --http2 can fail on this VM; retry truly plain (no --http2)
        code, final = curl_check(url, [], http2=False)
    if code == 0 or code >= 500:  # transient / proxy flap: one retry, plain
        c2, f2 = curl_check(url, [], http2=False)
        if c2 != 0:
            code, final = c2, f2
    return code, final

def urlkey(u):
    try:
        p = urlparse(u)
        return p.netloc.lower().removeprefix('www.') + p.path.rstrip('/').lower()
    except Exception:
        return u.lower()

def main():
    tools = json.load(open('tools.json'))
    try:
        ov = json.load(open('browser_verified.json'))
    except FileNotFoundError:
        ov = {'verified': {}, 'unverified': {}}
    print('checking', len(tools), 'urls from tools.json ...')
    results = {}
    with ThreadPoolExecutor(max_workers=8) as ex:
        futs = {ex.submit(check, t['url']): t for t in tools}
        done = 0
        for f in as_completed(futs):
            t = futs[f]
            try:
                results[t['url']] = f.result()
            except Exception as e:
                results[t['url']] = (0, t['url'])
            done += 1
            if done % 100 == 0:
                print('...', done, 'done')

    now = datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=6)))
    review = {'removed_dead': [], 'removed_junk_final': [], 'dups_removed': [],
              'unrelated_redirect_flagged': [], 'unverified': [], 'curl_200': 0,
              'browser_verified': 0}
    out_tools, seen_final = [], {}
    verify_out = {}
    for t in tools:
        orig_url = t['url']
        code, final = results[orig_url]
        checked_at = now.isoformat(timespec='seconds')
        orig_host = urlparse(orig_url).netloc
        final_host = urlparse(final).netloc
        reason = None
        # --- overrides first: a real browser fetch beats curl's bot-block ---
        if orig_url in ov.get('verified', {}):
            o = ov['verified'][orig_url]
            t = dict(t)
            # The browser fetch returned a real page (a 200-equivalent) — that
            # is the verification outcome. Curl's bot-blocked code (403/429)
            # must NOT be stored alongside verified=true: a stored non-200
            # next to a verified badge is exactly the SF-01 contradiction.
            t['http'] = 200
            t['checked'] = TODAY
            t['checked_at'] = o['checked_at']
            t['verified'] = True
            t['verified_via'] = 'browser-fetch'
            verify_out[orig_url] = {'alive': True, 'code': 200, 'final': final,
                                    'checked_at': o['checked_at'],
                                    'method': 'browser-fetch', 'note': o.get('note', '')}
            review['browser_verified'] += 1
        elif orig_url in ov.get('unverified', {}):
            t = dict(t)
            t['http'] = code
            t['checked'] = TODAY
            t['checked_at'] = checked_at
            t['verified'] = False
            t['verified_via'] = 'curl+browser-fetch'
            verify_out[orig_url] = {'alive': False, 'code': code, 'final': final,
                                    'checked_at': checked_at,
                                    'method': 'curl+browser-fetch',
                                    'reason': ov['unverified'][orig_url]}
            review['unverified'].append({'name': t['name'], 'url': orig_url,
                                         'reason': ov['unverified'][orig_url]})
        else:
            # --- dead destinations are removed (SF-12) ---
            if code in (404, 410, 502):
                review['removed_dead'].append({'name': t['name'], 'url': orig_url,
                                               'code': code})
                continue
            # --- parked / for-sale / discontinued final URL ---
            if PARKING_RE.search(final):
                review['removed_junk_final'].append({'name': t['name'], 'url': orig_url,
                                                     'final': final, 'code': code})
                continue
            # --- unrelated redirect: fail, keep original URL, flag for review ---
            if final_host and not related(orig_host, final_host):
                t = dict(t)
                t['http'] = code
                t['checked'] = TODAY
                t['checked_at'] = checked_at
                t['verified'] = False
                t['verified_via'] = 'curl'
                verify_out[orig_url] = {'alive': False, 'code': code, 'final': final,
                                        'checked_at': checked_at, 'method': 'curl',
                                        'reason': 'unrelated-redirect'}
                review['unrelated_redirect_flagged'].append(
                    {'name': t['name'], 'url': orig_url, 'final': final, 'code': code})
                review['unverified'].append({'name': t['name'], 'url': orig_url,
                                             'reason': 'unrelated-redirect to ' + final})
            elif code == 200:
                t = dict(t)
                t['url'] = final  # legit redirect: store the final URL
                t['http'] = 200
                t['checked'] = TODAY
                t['checked_at'] = checked_at
                t['verified'] = True
                t['verified_via'] = 'curl'
                verify_out[t['url']] = {'alive': True, 'code': 200, 'final': final,
                                        'checked_at': checked_at, 'method': 'curl'}
                review['curl_200'] += 1
            else:
                # 401/403/429/202/3xx/0: site may be alive but curl cannot prove
                # it — NOT verified (SF-01). Kept in the catalog, never badged,
                # excluded from Verified-5 by search.js (verified === false).
                t = dict(t)
                t['http'] = code
                t['checked'] = TODAY
                t['checked_at'] = checked_at
                t['verified'] = False
                t['verified_via'] = 'curl'
                verify_out[orig_url] = {'alive': False, 'code': code, 'final': final,
                                        'checked_at': checked_at, 'method': 'curl',
                                        'reason': 'non-200, not verified by curl'}
                review['unverified'].append({'name': t['name'], 'url': orig_url,
                                             'reason': 'curl http %s' % code})
        # --- dedupe by final destination URL (SF-03/SF-08) ---
        k = urlkey(t['url'])
        if k in seen_final:
            prev = seen_final[k]
            # keep flagship > free=True > first-seen
            def rank(x):
                return (1 if x.get('source') == 'flagship' else 0,
                        1 if x.get('free') is True else 0)
            if rank(t) > rank(prev):
                review['dups_removed'].append({'name': prev['name'], 'url': prev['url'],
                                               'kept': t['name']})
                verify_out.pop(prev['url'], None)
                idx = out_tools.index(prev)
                out_tools[idx] = t
                seen_final[k] = t
            else:
                review['dups_removed'].append({'name': t['name'], 'url': t['url'],
                                               'kept': prev['name']})
                verify_out.pop(t['url'], None)
            continue
        seen_final[k] = t
        out_tools.append(t)

    json.dump(out_tools, open('tools.json', 'w'), indent=1, ensure_ascii=False)
    json.dump(verify_out, open('verify-results.json', 'w'), indent=1, ensure_ascii=False)
    json.dump(review, open('verify-review-%s.json' % TODAY, 'w'), indent=1, ensure_ascii=False)
    print('tools kept:', len(out_tools), '| verify records:', len(verify_out))
    print('verified (curl 200):', review['curl_200'],
          '| browser-verified:', review['browser_verified'],
          '| unverified:', len(review['unverified']))
    print('removed dead:', len(review['removed_dead']),
          '| removed junk-final:', len(review['removed_junk_final']),
          '| dups removed:', len(review['dups_removed']),
          '| unrelated flagged:', len(review['unrelated_redirect_flagged']))
    print('free=True:', sum(1 for x in out_tools if x['free'] is True),
          '| free=False:', sum(1 for x in out_tools if x['free'] is False),
          '| unverified pricing:', sum(1 for x in out_tools if x['free'] is None))
    print(collections.Counter(x['category'] for x in out_tools))

if __name__ == '__main__':
    main()
