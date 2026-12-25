#!/usr/bin/env python3
"""Re-verify the tools the full run could NOT reach (SF-01 follow-up).

The 26 Dec 2026 full run recorded http=0 for 269 tools — curl could not
even connect (VM network/DNS flaps), not because the sites are dead: spot
checks right after the run returned 200 for the same URLs. Shipping 269
false "unverified" verdicts would wrongly exclude live tools from every
Verified-5, so this script re-probes ONLY the http==0 set (plus the
browser-fetch http post-fix below) with the same check() logic as
verify_curl.py, and merges the outcomes back into tools.json and
verify-results.json.

Also fixes two artifacts of the full run:
- The 28 browser-fetch overrides were written with curl's bot-blocked
  http (403/429/...) next to verified=true — the running process had
  loaded verify_curl.py before the http=200 override fix landed. A
  browser fetch that returned a real page IS a 200-equivalent outcome,
  so those 28 records get http=200 / code=200 here.
- `checked` was stamped with the VM's UTC date (2026-12-25) while
  checked_at carries the Dhaka +06 date (2026-12-26). The run happened
  on 26 Dec Dhaka time, so `checked` is normalized to 2026-12-26.

Never re-fetches the three banned hosts (lansiai.com, freepik.com,
youtube-to-chatbot.streamlit.app) — they are not in the http==0 set
anyway, and the runtime forbids retrying those failed fetches.

Usage: python3 reverify_unverified.py
Writes: tools.json, verify-results.json, votes.json (only if the tool
count changes), verify-recheck-2026-12-26.json.
"""
import json, sys, datetime, collections
from urllib.parse import urlparse
from concurrent.futures import ThreadPoolExecutor, as_completed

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
          'unrelated_redirect_flagged': [], 'override_http_fixed': [],
          'checked_date_normalized': 0}

# --- 1. post-fix the 28 browser-fetch overrides: http/code 200 ---
for t in tools:
    if t.get('verified_via') == 'browser-fetch' and t.get('http') != 200:
        review['override_http_fixed'].append({'name': t['name'], 'url': t['url'],
                                              'was_http': t['http']})
        t['http'] = 200
        rec = verify_out.get(t['url'])
        if rec:
            rec['code'] = 200
print('override http fixed:', len(review['override_http_fixed']))

# --- 2. normalize `checked` to the Dhaka date of the run ---
for t in tools:
    if t.get('checked') != TODAY:
        t['checked'] = TODAY
        review['checked_date_normalized'] += 1
print('checked dates normalized:', review['checked_date_normalized'])

# --- 3. re-probe the http==0 set ---
targets = [t for t in tools if t.get('http') == 0 and t['url'] not in BANNED]
print('rechecking http==0 tools:', len(targets))
results = {}
with ThreadPoolExecutor(max_workers=8) as ex:
    futs = {ex.submit(check, t['url']): t for t in targets}
    done = 0
    for f in as_completed(futs):
        t = futs[f]
        try:
            results[t['url']] = f.result()
        except Exception:
            results[t['url']] = (0, t['url'])
        done += 1
        if done % 50 == 0:
            print('...', done, 'done')

out_tools, seen_final = [], {}
removed_urls = set()
for t in tools:
    orig_url = t['url']
    if orig_url in removed_urls:
        continue
    if t in targets or t.get('http') == 0:
        # this tool was re-probed (or is a zero that was not targeted)
        if orig_url not in results:
            out_tools.append(t)
            seen_final[urlkey(t['url'])] = t
            continue
        code, final = results[orig_url]
        review['rechecked'] += 1
        orig_host = urlparse(orig_url).netloc
        final_host = urlparse(final).netloc
        if code in (404, 410, 502):
            review['removed_dead'].append({'name': t['name'], 'url': orig_url, 'code': code})
            verify_out.pop(orig_url, None)
            removed_urls.add(orig_url)
            continue
        if PARKING_RE.search(final):
            review['removed_junk_final'].append({'name': t['name'], 'url': orig_url,
                                                 'final': final, 'code': code})
            verify_out.pop(orig_url, None)
            removed_urls.add(orig_url)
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
        # dedupe by final destination URL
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
    else:
        # not re-probed: keep as-is, same rank rule on a final-URL collision
        k = urlkey(t['url'])
        if k in seen_final:
            prev = seen_final[k]
            def rank2(x):
                return (1 if x.get('source') == 'flagship' else 0,
                        1 if x.get('free') is True else 0)
            if rank2(t) > rank2(prev):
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
json.dump(review, open('verify-recheck-2026-12-26.json', 'w'), indent=1, ensure_ascii=False)
print('tools kept:', len(out_tools), '| verify records:', len(verify_out))
print('rechecked:', review['rechecked'], '| flipped to 200:', len(review['flipped_to_200']),
      '| still 0/non-200:', len(review['still_zero']))
print('removed dead:', len(review['removed_dead']),
      '| removed junk-final:', len(review['removed_junk_final']),
      '| unrelated flagged:', len(review['unrelated_redirect_flagged']))
print('verified now:', sum(1 for x in out_tools if x.get('verified') is True),
      '| unverified:', sum(1 for x in out_tools if x.get('verified') is False))
print('free=True:', sum(1 for x in out_tools if x['free'] is True),
      '| free=False:', sum(1 for x in out_tools if x['free'] is False),
      '| unverified pricing:', sum(1 for x in out_tools if x['free'] is None))
print(collections.Counter(x['category'] for x in out_tools))
