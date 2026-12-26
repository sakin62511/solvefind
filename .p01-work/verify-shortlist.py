#!/usr/bin/env python3
"""P0-1 liveness check (26 Dec 2026): curl with browser-grade headers,
follow redirects, save body for inspection. Same UA/headers as verify_curl.py.
401/403/429 = BLOCKED (never dead). Dead only on 404/410/repeated 5xx.
Body inspected for parked/for-sale/expired/unrelated signals.
"""
import json, os, re, subprocess, sys
from urllib.parse import urlparse

BASE = '/home/hatch/workspace/solvefind/'
WORK = BASE + '.p01-work/'
BODIES = WORK + 'bodies/'
os.makedirs(BODIES, exist_ok=True)

UA = ('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 '
      '(KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36')
HDRS = ['-H', 'Accept: text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
        '-H', 'Accept-Language: en-US,en;q=0.9',
        '-H', 'Sec-Ch-Ua: "Chromium";v="120", "Not-A.Brand";v="99"',
        '-H', 'Sec-Ch-Ua-Mobile: ?0', '-H', 'Sec-Ch-Ua-Platform: "Windows"',
        '-H', 'Sec-Fetch-Dest: document', '-H', 'Sec-Fetch-Mode: navigate',
        '-H', 'Sec-Fetch-Site: none', '-H', 'Sec-Fetch-User: ?1',
        '-H', 'Upgrade-Insecure-Requests: 1']

SHORTLIST = {
 'trip': ['https://exploresoul.ai', 'https://geniustrip.ai', 'https://hertripplanner.ai',
          'https://roamaround.io', 'https://travex.world', 'https://travlo.io',
          'https://tripsync.co', 'https://triptrio.co', 'https://tripetta.com',
          'https://trip.io', 'https://backpackk.com', 'https://biliki.ai',
          'https://explra.com', 'https://goeliza.com', 'https://planingo.ai',
          'https://wanderboat.ai', 'https://roamify.me'],
 'language': ['https://memrise.com', 'https://mondly.com', 'https://hellotalk.com',
          'https://preply.com', 'https://gliglish.com', 'https://langotalk.org',
          'https://lingolooper.com', 'https://chatlingo.app', 'https://lingvist.com'],
 'crm': ['https://hubspot.com', 'https://close.com', 'https://pipedrive.com',
          'https://salesforce.com/platform', 'https://attio.com', 'https://engagebay.com',
          'https://streak.com/ai', 'https://folk.app', 'https://nutshell.com/crm'],
 'email': ['https://mailchimp.com', 'https://activecampaign.com', 'https://mailerlite.com',
          'https://getresponse.com', 'https://kit.com', 'https://klaviyo.com',
          'https://omnisend.com', 'https://mailmodo.com', 'https://constantcontact.com'],
 'background': ['https://removebg.com', 'https://erase.bg', 'https://slazzer.com',
          'https://clippingmagic.com', 'https://photoscissors.com', 'https://removal.ai',
          'https://unscreen.com', 'https://clipdrop.co', 'https://pixian.ai',
          'https://video-background-remover.com'],
 'resume': ['https://resume.io', 'https://novoresume.com', 'https://kickresume.com/en',
          'https://flowcv.com', 'https://rezi.ai', 'https://tealhq.com',
          'https://resumeyay.com', 'https://jobfy.io'],
 'pdf': ['https://ilovepdf.com', 'https://pdfcandy.com/edit-pdf.html', 'https://toppdf.co',
          'https://pdf-converter.ai', 'https://foxit.com', 'https://updf.com',
          'https://convertpdftojson.com'],
}

PARK = re.compile(r'parked|for sale|domain for sale|buy this domain|expired hosting|'
                  r'service expired|account suspended|this domain is|hugedomains|sedo\.com|'
                  r'dan\.com|afternic|this site can.t be reached|404 not found|'
                  r'page not found', re.I)

def slug(u):
    h = urlparse(u).netloc.replace('.', '_')
    p = urlparse(u).path.strip('/').replace('/', '_')
    return (h + ('_' + p if p else ''))[:80]

def check(url):
    body_file = BODIES + slug(url) + '.html'
    r = subprocess.run(['curl', '-skL', '--http2', '-A', UA] + HDRS +
                       ['-o', body_file, '-w', '%{http_code} %{url_effective}',
                        '--max-time', '20', url],
                       capture_output=True, text=True, timeout=30)
    out = r.stdout.strip().split()
    code = int(out[0]) if out and out[0].isdigit() else 0
    final = out[1] if len(out) > 1 else url
    if code == 0:
        r = subprocess.run(['curl', '-skL', '-A', UA] + HDRS +
                           ['-o', body_file, '-w', '%{http_code} %{url_effective}',
                            '--max-time', '20', url],
                           capture_output=True, text=True, timeout=30)
        out = r.stdout.strip().split()
        code = int(out[0]) if out and out[0].isdigit() else 0
        final = out[1] if len(out) > 1 else url
    if code >= 500:
        r = subprocess.run(['curl', '-skL', '-A', UA] + HDRS +
                           ['-o', body_file, '-w', '%{http_code} %{url_effective}',
                            '--max-time', '20', url],
                           capture_output=True, text=True, timeout=30)
        out = r.stdout.strip().split()
        code2 = int(out[0]) if out and out[0].isdigit() else 0
        if code2:
            code, final = code2, (out[1] if len(out) > 1 else url)
    try:
        raw = open(body_file, encoding='utf-8', errors='ignore').read()
    except Exception:
        raw = ''
    text = re.sub(r'<script.*?</script>|<style.*?</style>|<[^>]+>', ' ', raw, flags=re.S | re.I)
    text = re.sub(r'\s+', ' ', text).strip()
    title = ''
    m = re.search(r'<title[^>]*>(.*?)</title>', raw, re.S | re.I)
    if m:
        title = re.sub(r'\s+', ' ', m.group(1)).strip()[:160]
    return {'url': url, 'http': code, 'final': final, 'title': title,
            'body_len': len(raw), 'text_snippet': text[:400],
            'park_hit': bool(PARK.search(text[:3000]))}

results = {}
only = sys.argv[1:] or None
for intent, urls in SHORTLIST.items():
    if only and intent not in only:
        continue
    for u in urls:
        print(f'checking {intent}: {u}', flush=True)
        results.setdefault(intent, []).append(check(u))

json.dump(results, open(WORK + 'liveness.json', 'w'), indent=1)
for intent, items in results.items():
    print(f'--- {intent} ---')
    for x in items:
        print(f"  {x['http']} | {x['url']} -> {x['final']} | park={x['park_hit']} | {x['title'][:80]}")
print('saved .p01-work/liveness.json')
