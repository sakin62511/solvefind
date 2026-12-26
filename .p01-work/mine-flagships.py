#!/usr/bin/env python3
"""Second mining pass: name/domain lookup for well-known tools per intent.
Same rules: extended catalog only, exclude tools.json URLs + verified rows,
dedupe by canonical URL.
"""
import json, re
from urllib.parse import urlparse

BASE = '/home/hatch/workspace/solvefind/'
WORK = BASE + '.p01-work/'

def canon(u):
    try:
        p = urlparse((u or '').strip().lower())
        return p.netloc.removeprefix('www.') + p.path.rstrip('/')
    except Exception:
        return (u or '').strip().lower()

tools = json.load(open(BASE + 'tools.json'))
ext = json.load(open(BASE + 'tools-extended.json'))
have = {canon(t['url']) for t in tools}

FLAGSHIPS = {
 'trip': ['tripit', 'kayak', 'skyscanner', 'wanderlog', 'tripadvisor', 'rome2rio',
          'hopper', 'sygic', 'tripcase', 'tripping', 'travelocity', 'expedia',
          'wander', 'tripplanner', 'trip planner', 'lamatravel', 'kayak.com'],
 'language': ['duolingo', 'babbel', 'memrise', 'busuu', 'rosetta', 'lingq',
          'mondly', 'drops', 'pimsleur', 'italki', 'preply', 'hellotalk',
          'tandem', 'clozemaster', 'anki', 'lingodeer', 'mango languages',
          'language learning', 'learn a language'],
 'crm': ['hubspot', 'zoho crm', 'freshsales', 'freshworks', 'pipedrive', 'streak',
         'capsule', 'insightly', 'agile crm', 'bitrix24', 'monday crm', 'salesforce',
         'close.com', 'copper', 'nimble', 'less annoying', 'zoho.com/crm',
         'hubspot.com', 'salesforce.com'],
 'email': ['mailchimp', 'brevo', 'convertkit', 'mailerlite', 'activecampaign',
           'getresponse', 'omnisend', 'sender', 'moosend', 'mailjet', 'sendinblue',
           'aweber', 'constant contact', 'klaviyo', 'flodesk', 'drip.com',
           'emailoctopus', 'sendgrid', 'postmark', 'mailgun', 'email automation',
           'email marketing'],
 'background': ['remove.bg', 'erase.bg', 'slazzer', 'clippingmagic', 'photoscissors',
          'removal.ai', 'pixian', 'clipdrop', 'unscreen', 'fotor', 'bg remover',
          'background remover'],
 'resume': ['resume.io', 'novoresume', 'zety', 'enhancv', 'resumegenius', 'kickresume',
         'flowcv', 'resumake', 'reactive resume', 'hiration', 'jobscan', 'resume builder',
         'cv builder', 'myperfectresume', 'livecareer'],
 'pdf': ['ilovepdf', 'smallpdf', 'sejda', 'pdf24', 'pdfcandy', 'pdfelement', 'foxit',
         'adobe acrobat', 'pdfescape', 'pdf2go', 'sodapdf', 'pdf tools', 'pdf compressor',
         'pdf merger', 'pdf merge', 'compress pdf', 'merge pdf'],
}

out = {}
for intent, needles in FLAGSHIPS.items():
    seen = {}
    for x in ext:
        if x.get('verified'):
            continue
        c = canon(x.get('url'))
        if c in have or c in seen:
            continue
        text = ((x.get('name') or '') + ' ' + (x.get('desc') or '') + ' ' + (x.get('url') or '')).lower()
        if any(n in text for n in needles):
            seen[c] = x
    out[intent] = sorted(seen.values(), key=lambda x: x.get('name', '').lower())

for intent, items in out.items():
    print(f'=== {intent}: {len(items)} flagship matches ===')
    for x in items:
        print(f"  - {x.get('name')} | {x.get('url')} | {x.get('category')}|{x.get('sub')} | {x.get('desc','')[:100]}")

json.dump(out, open(WORK + 'flagships.json', 'w'), indent=1)
print('\nsaved .p01-work/flagships.json')
