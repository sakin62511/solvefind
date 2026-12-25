#!/usr/bin/env python3
"""Second recheck pass — sequential, for the tools still at http==0.

The first recheck flipped 123/269 zeros to 200 but left 142 at 0, and
spot checks with plain curl right after returned 200 for those same
URLs: the VM's network fails intermittently under parallel batch load.
This pass is SEQUENTIAL (1 worker, plain curl via the fixed check())
to avoid the load-related flakiness, and re-probes only the remaining
http==0 tools. Same disposition rules as reverify_unverified.py.

Usage: python3 reverify_unverified2.py
Writes: tools.json, verify-results.json, votes.json (only if the tool
count changes), verify-recheck2-2026-12-26.json.
"""
import json, sys, datetime, collections
from urllib.parse import urlparse

sys.path.insert(0, '.')
from verify_curl import check, PARKING_RE, related, urlkey

DHAKA = datetime.timezone(datetime.timedelta(hours=6))
TODAY = datetime.datetime.now(DHAKA).date().isoformat()
NOW = datetime.datetime.now(DHAKA).isoformat(timespec='seconds')

tools = json.load(open('tools.json'))
verify_out = json.load(open('verify-results.json'))
ov = json.load(open('browser_verified.json'))
BANNED = set(ov.get('unverified', {}).keys())

review = {'rechecked': 0, 'flipped_to_200': [], 'still_zero': [],
          'removed_dead': [], 'removed_junk_final': [],
          'unrelated_redirect_flagged': []}

targets = [t for t in tools if t.get('http') == 0 and t['url'] not in BANNED]
print('sequential recheck of http==0 tools:', len(targets))
results = {}
for i, t in enumerate(targets, 1):
    try:
        results[t['url']] = check(t['url'])
    except Exception:
        results[t['url']] = (0, t['url'])
    if i % 25 == 0:
        print('...', i, 'done')

out_tools, seen_final = [], {}
for t in tools:
    orig_url = t['url']
    if orig_url not in results:
        k = urlkey(t['url'])
        if k in seen_final:
            continue
        seen_final[k] = t
        out_tools.append(t)
        continue
    code, final = results[orig_url]
    review['rechecked'] += 1
    orig_host = urlparse(orig_url).netloc
    final_host = urlparse(final).netloc
    if code in (404, 410, 502):
        review['removed_dead'].append({'name': t['name'], 'url': orig_url, 'code': code})
        verify_out.pop(orig_url, None)
        continue
    if PARKING_RE.search(final):
        review['removed_junk_final'].append({'name': t['name'], 'url': orig_url,
                                             'final': final, 'code': code})
        verify_out.pop(orig_url, None)
        continue
    t = dict(t)
    t['http'] = code
    t['checked'] = TODAY
    t['checked_at'] = NOW
    if final_host and not related(orig_host, final_host):
        t['verified'] = False
        t['verified_via'] = 'curl'
        verify_out[orig_url] = {'alive': False, 'code': code, 'final': final,
                                'checked_at': NOW, 'method': 'curl',
                                'reason': 'unrelated-redirect'}
        review['unrelated_redirect_flagged'].append({'name': t['name'], 'url': orig_url,
                                                     'final': final, 'code': code})
    elif code == 200:
        t['url'] = final
        t['verified'] = True
        t['verified_via'] = 'curl'
        verify_out.pop(orig_url, None)
        verify_out[t['url']] = {'alive': True, 'code': 200, 'final': final,
                                'checked_at': NOW, 'method': 'curl'}
        review['flipped_to_200'].append({'name': t['name'], 'url': t['url']})
    else:
        t['verified'] = False
        t['verified_via'] = 'curl'
        verify_out[orig_url] = {'alive': False, 'code': code, 'final': final,
                                'checked_at': NOW, 'method': 'curl',
                                'reason': 'non-200, not verified by curl'}
        review['still_zero'].append({'name': t['name'], 'url': orig_url, 'code': code})
    k = urlkey(t['url'])
    if k in seen_final:
        prev = seen_final[k]
        def rank(x):
            return (1 if x.get('source') == 'flagship' else 0,
                    1 if x.get('free') is True else 0)
        if rank(t) > rank(prev):
            verify_out.pop(prev['url'], None)
            idx = out_tools.index(prev)
            out_tools[idx] = t
            seen_final[k] = t
        else:
            verify_out.pop(t['url'], None)
        continue
    seen_final[k] = t
    out_tools.append(t)

json.dump(out_tools, open('tools.json', 'w'), indent=1, ensure_ascii=False)
json.dump(verify_out, open('verify-results.json', 'w'), indent=1, ensure_ascii=False)
json.dump(review, open('verify-recheck2-2026-12-26.json', 'w'), indent=1, ensure_ascii=False)
print('tools kept:', len(out_tools), '| verify records:', len(verify_out))
print('rechecked:', review['rechecked'], '| flipped to 200:', len(review['flipped_to_200']),
      '| still 0/non-200:', len(review['still_zero']))
print('removed dead:', len(review['removed_dead']),
      '| removed junk-final:', len(review['removed_junk_final']),
      '| unrelated flagged:', len(review['unrelated_redirect_flagged']))
print('verified now:', sum(1 for x in out_tools if x.get('verified') is True),
      '| unverified:', sum(1 for x in out_tools if x.get('verified') is False))
print(collections.Counter(x['category'] for x in out_tools))
