import json, urllib.request, urllib.error, ssl, socket
from concurrent.futures import ThreadPoolExecutor, as_completed
from urllib.parse import urlparse, urlunparse

UA = {'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36',
      'Accept': 'text/html,application/xhtml+xml,*/*;q=0.8'}
ctx = ssl.create_default_context()
ctx.check_hostname = True

def clean_final(u):
    try:
        p = urlparse(u)
        if p.scheme not in ('http','https') or not p.netloc: return None
        return urlunparse(('https', p.netloc.lower(), p.path.rstrip('/') or '', '', '', ''))
    except Exception:
        return None

def check(url):
    # Try HEAD, fall back to GET
    for method in ('HEAD', 'GET'):
        try:
            req = urllib.request.Request(url, headers=UA, method=method)
            with urllib.request.urlopen(req, timeout=12, context=ctx) as r:
                code = r.getcode()
                final = clean_final(r.geturl()) or url
                if 200 <= code < 400 or code in (401, 403, 429):
                    return {'alive': True, 'code': code, 'final': final}
                return {'alive': False, 'code': code, 'final': final}
        except urllib.error.HTTPError as e:
            code = e.code
            if code in (401, 403, 429):
                return {'alive': True, 'code': code, 'final': url}
            if code in (404, 410):
                return {'alive': False, 'code': code, 'final': url}
            if method == 'HEAD':
                continue
            return {'alive': False, 'code': code, 'final': url}
        except (urllib.error.URLError, ssl.SSLError, socket.timeout, TimeoutError, ConnectionError, ValueError) as e:
            if method == 'HEAD':
                continue
            return {'alive': False, 'code': 0, 'final': url, 'err': str(e)[:80]}
        except Exception as e:
            if method == 'HEAD':
                continue
            return {'alive': False, 'code': 0, 'final': url, 'err': str(e)[:80]}
    return {'alive': False, 'code': 0, 'final': url}

tools = json.load(open('merged.json'))
print('checking', len(tools), 'urls ...')
results = {}
with ThreadPoolExecutor(max_workers=25) as ex:
    futs = {ex.submit(check, t['url']): t for t in tools}
    done = 0
    for f in as_completed(futs):
        t = futs[f]
        try: results[t['url']] = f.result()
        except Exception as e: results[t['url']] = {'alive': False, 'code': 0, 'final': t['url'], 'err': str(e)[:80]}
        done += 1
        if done % 200 == 0: print('...', done, 'done')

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
import collections
print(collections.Counter(x['category'] for x in out))
print('free=True alive:', sum(1 for x in out if x['free'] is True))
json.dump(out, open('tools.json','w'), indent=1, ensure_ascii=False)
json.dump(results, open('verify-results.json','w'), indent=1, ensure_ascii=False)
# dead flagship check
dead_flags = [t['name'] for t in tools if t['source']=='flagship' and not results[t['url']]['alive']]
print('dead flagships:', dead_flags)
