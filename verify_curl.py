import json, re, subprocess, collections
from concurrent.futures import ThreadPoolExecutor, as_completed

# Domains/URL patterns that mean "dead, parked, for sale, or discontinued" even
# when they return HTTP 200 — a status-code-only liveness check passes them.
PARKING_RE = re.compile(
    r'hugedomains\.com|dynadot\.com/forsale|expireddomains\.com|atom\.com/name|'
    r'dan\.com|sedo\.com|afternic\.com|domain_profile|/forsale|for-sale|'
    r'discontinuation|sunsetting',
    re.I)

UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'

def check_once(url):
    try:
        r = subprocess.run(
            ['curl', '-skL', '-A', UA, '-o', '/dev/null', '-w', '%{http_code} %{url_effective}',
             '--max-time', '15', url],
            capture_output=True, text=True, timeout=25)
        out = r.stdout.strip().split()
        code = int(out[0]) if out and out[0].isdigit() else 0
        final = out[1] if len(out) > 1 else url
        return code, final
    except Exception:
        return 0, url

def check(url):
    code, final = check_once(url)
    if code == 0 or code >= 500:  # transient / proxy flap: one retry
        code, final = check_once(url)
    if PARKING_RE.search(final):
        # Parked / for-sale / discontinued pages return 200 but the tool is gone.
        return {'alive': False, 'code': code, 'final': final, 'reason': 'parking/sale/discontinued'}
    if 200 <= code < 400 or code in (401, 403, 429):
        return {'alive': True, 'code': code, 'final': final}
    return {'alive': False, 'code': code, 'final': final}

tools = json.load(open('merged.json'))
print('checking', len(tools), 'urls with curl (5 workers, UA, 1 retry) ...')
results = {}
with ThreadPoolExecutor(max_workers=5) as ex:
    futs = {ex.submit(check, t['url']): t for t in tools}
    done = 0
    for f in as_completed(futs):
        t = futs[f]
        try: results[t['url']] = f.result()
        except Exception as e: results[t['url']] = {'alive': False, 'code': 0, 'final': t['url'], 'err': str(e)[:80]}
        done += 1
        if done % 100 == 0: print('...', done, 'done')

alive = 0
out = []
for t in tools:
    r = results[t['url']]
    if r['alive']:
        alive += 1
        t = dict(t)
        t['url'] = r['final']
        t['checked'] = '2026-12-26'
        t['http'] = r['code']
        out.append(t)
print('ALIVE:', alive, '/', len(tools))
print(collections.Counter(x['category'] for x in out))
print('free=True alive:', sum(1 for x in out if x['free'] is True))
print('free=False alive:', sum(1 for x in out if x['free'] is False))
json.dump(out, open('tools.json','w'), indent=1, ensure_ascii=False)
json.dump(results, open('verify-results.json','w'), indent=1, ensure_ascii=False)
dead_flags = [t['name'] for t in tools if t['source']=='flagship' and not results[t['url']]['alive']]
print('dead flagships (%d):' % len(dead_flags), dead_flags)
