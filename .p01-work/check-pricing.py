#!/usr/bin/env python3
"""P0-1 pricing check (26 Dec 2026): fetch each confirmed tool's pricing page
with browser-grade headers; save body; extract 'free'-plan evidence.
Free=true ONLY when the vendor's own page shows a free tier with no card.
Guesses: /pricing first; if that 404s/redirects to homepage, homepage body.
"""
import json, os, re, subprocess

BASE = '/home/hatch/workspace/solvefind/'
WORK = BASE + '.p01-work/'
PDIR = WORK + 'pricing/'
os.makedirs(PDIR, exist_ok=True)

UA = ('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 '
      '(KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36')
HDRS = ['-H', 'Accept: text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        '-H', 'Accept-Language: en-US,en;q=0.9',
        '-H', 'Upgrade-Insecure-Requests: 1']

CONFIRMED = {
 'trip': [('Layla AI', 'https://layla.ai'), ('Tripplanner AI', 'https://tripplanner.ai'),
          ('Aitinerary', 'https://aitinerary.ai'), ('Her Trip Planner', 'https://hertripplanner.ai'),
          ('Tripetta', 'https://tripetta.com'), ('Explra', 'https://explra.com')],
 'language': [('Memrise', 'https://memrise.com'), ('Mondly', 'https://mondly.com'),
          ('HelloTalk', 'https://hellotalk.com'), ('Preply', 'https://preply.com'),
          ('Langotalk', 'https://langotalk.org'), ('LingoLooper', 'https://lingolooper.com'),
          ('Lingvist', 'https://lingvist.com')],
 'crm': [('HubSpot', 'https://hubspot.com'), ('Close', 'https://close.com'),
          ('Pipedrive', 'https://pipedrive.com'), ('Salesforce', 'https://salesforce.com/platform'),
          ('Attio', 'https://attio.com'), ('EngageBay', 'https://engagebay.com'),
          ('Streak', 'https://streak.com/ai')],
 'email': [('Mailchimp', 'https://mailchimp.com'), ('ActiveCampaign', 'https://activecampaign.com'),
          ('MailerLite', 'https://mailerlite.com'), ('GetResponse', 'https://getresponse.com'),
          ('Klaviyo', 'https://klaviyo.com'), ('Omnisend', 'https://omnisend.com'),
          ('Mailmodo', 'https://mailmodo.com')],
 'background': [('Erase.bg', 'https://erase.bg'), ('Slazzer', 'https://slazzer.com'),
          ('Clipping Magic', 'https://clippingmagic.com'), ('PhotoScissors', 'https://photoscissors.com'),
          ('Removal.ai', 'https://removal.ai'), ('Clipdrop', 'https://clipdrop.co'),
          ('Pixian.AI', 'https://pixian.ai')],
 'resume': [('Resume.io', 'https://resume.io'), ('Novoresume', 'https://novoresume.com'),
          ('Kickresume', 'https://kickresume.com/en'), ('FlowCV', 'https://flowcv.com'),
          ('Rezi', 'https://rezi.ai'), ('Jobfy', 'https://jobfy.io')],
 'pdf': [('iLovePDF', 'https://ilovepdf.com'), ('PDFCandy', 'https://pdfcandy.com/edit-pdf.html'),
          ('TopPDF', 'https://toppdf.co'), ('PDF Converter', 'https://pdf-converter.ai'),
          ('Foxit', 'https://foxit.com'), ('UPDF', 'https://updf.com')],
}

def slug(name):
    return re.sub(r'[^a-z0-9]+', '_', name.lower()).strip('_')

def fetch(url, outfile):
    r = subprocess.run(['curl', '-skL', '--http2', '-A', UA] + HDRS +
                       ['-o', outfile, '-w', '%{http_code} %{url_effective}',
                        '--max-time', '20', url],
                       capture_output=True, text=True, timeout=30)
    out = r.stdout.strip().split()
    code = int(out[0]) if out and out[0].isdigit() else 0
    final = out[1] if len(out) > 1 else url
    if code == 0:
        r = subprocess.run(['curl', '-skL', '-A', UA] + HDRS +
                           ['-o', outfile, '-w', '%{http_code} %{url_effective}',
                            '--max-time', '20', url],
                           capture_output=True, text=True, timeout=30)
        out = r.stdout.strip().split()
        code = int(out[0]) if out and out[0].isdigit() else 0
        final = out[1] if len(out) > 1 else url
    return code, final

def clean_text(raw):
    text = re.sub(r'<script.*?</script>|<style.*?</style>|<noscript.*?</noscript>|<[^>]+>', ' ', raw, flags=re.S | re.I)
    return re.sub(r'\s+', ' ', text).strip()

results = {}
for intent, tools in CONFIRMED.items():
    for name, url in tools:
        base = url.rstrip('/')
        if url.endswith('/en'):
            base = url
        cand = base + '/pricing'
        fn = PDIR + slug(name) + '_pricing.html'
        code, final = fetch(cand, fn)
        used = cand
        if code == 404 or code == 0:
            code2, final2 = fetch(base, fn)
            if code2 == 200:
                code, final, used = code2, final2, base
        raw = open(fn, encoding='utf-8', errors='ignore').read()
        text = clean_text(raw)
        # free-tier evidence windows
        ev = []
        for m in re.finditer(r'free', text, re.I):
            s = max(0, m.start() - 70)
            ev.append(text[s:m.end() + 70].strip())
        results.setdefault(intent, []).append({
            'name': name, 'url': url, 'pricing_url': used, 'pricing_http': code,
            'pricing_final': final, 'text_len': len(text),
            'free_mentions': len(ev), 'evidence': ev[:6],
        })
        print(f'{name}: pricing {used} -> {code} ({final}) free-mentions={len(ev)}', flush=True)

json.dump(results, open(WORK + 'pricing.json', 'w'), indent=1)
print('saved .p01-work/pricing.json')
