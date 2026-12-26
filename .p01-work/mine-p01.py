#!/usr/bin/env python3
"""Mine tools-extended.json for P0-1 coverage expansion candidates (26 Dec 2026).
Reads tools-extended.json ONLY. No invention. Dedupe by canonical URL.
Excludes anything already in tools.json (verified or not) and anything
already verified=true in the extended catalog.
"""
import json
from urllib.parse import urlparse

BASE = '/home/hatch/workspace/solvefind/'
WORK = BASE + '.p01-work/'

def canon(u):
    try:
        p = urlparse((u or '').strip().lower())
        host = p.netloc.removeprefix('www.')
        path = p.path.rstrip('/') or ''
        return host + path
    except Exception:
        return (u or '').strip().lower()

tools = json.load(open(BASE + 'tools.json'))
ext = json.load(open(BASE + 'tools-extended.json'))
have = {canon(t['url']) for t in tools}

def hay(x):
    return ((x.get('name') or '') + ' ' + (x.get('desc') or '')).lower()

def has_any(text, words):
    return any(w in text for w in words)

INTENTS = {
 'trip': lambda h: has_any(h, ['itinerary', 'trip planner', 'plan a trip', 'plan your trip',
    'travel plan', 'travel itinerary', 'flight booking', 'hotel booking',
    'vacation plan', 'holiday plan', 'packing list', 'trip planning',
    'travel planning', 'plan trips', 'plan travel', 'tour planner',
    'travel guide', 'road trip plan']),
 'language': lambda h: has_any(h, ['language learning', 'learn a language',
    'learn spanish', 'learn french', 'learn english', 'learn japanese',
    'learn german', 'language tutor', 'learn languages', 'language practice',
    'speak spanish', 'speak english', 'vocabulary builder', 'language course',
    'learn korean', 'learn chinese', 'learn italian', 'learn portuguese',
    'learn a new language', 'language lessons', 'esl learning']),
 'crm': lambda h: has_any(h, ['crm', 'customer relationship management',
    'sales pipeline', 'customer relationship', 'lead management',
    'contact management', 'sales crm', 'free crm']),
 'email': lambda h: has_any(h, ['email automation', 'automate email',
    'email sequence', 'email marketing automation', 'email autoresponder',
    'automated email', 'drip email', 'email workflow', 'cold email automation',
    'email campaign automation', 'email auto-responder', 'email autoresponders']),
 'background': lambda h: has_any(h, ['remove background', 'background remover',
    'background removal', 'remove bg', 'bg remover', 'erase background',
    'background eraser', 'remove image background', 'remove photo background',
    'background-remover', 'remove the background']),
 'resume': lambda h: has_any(h, ['resume builder', 'cv builder', 'resume maker',
    'cv maker', 'resume creator', 'cv creator', 'build a resume', 'build your resume',
    'create a resume', 'resume template', 'cv template', 'resume writing',
    'curriculum vitae']),
 'pdf': lambda h: (has_any(h, ['pdf compress', 'compress pdf', 'pdf merge',
    'merge pdf', 'pdf convert', 'convert pdf', 'pdf converter', 'pdf editor',
    'pdf to word', 'word to pdf', 'pdf splitter', 'split pdf', 'pdf tools'])
    and not has_any(h, ['chat with pdf', 'ask your pdf', 'pdf chat',
    'summarize pdf', 'pdf summar', 'chat pdf', 'ask pdf', 'talk to pdf',
    'pdf question', 'pdf ai chat', 'summarise pdf'])),
}

out = {}
for intent, fn in INTENTS.items():
    seen = {}
    for x in ext:
        if x.get('verified'):
            continue
        c = canon(x.get('url'))
        if c in have or c in seen:
            continue
        if (x.get('url') or '').lower().startswith(('http://cv.cm', 'https://cv.cm')):
            continue
        if fn(hay(x)):
            seen[c] = x
    out[intent] = sorted(seen.values(), key=lambda x: x.get('name', '').lower())

for intent, items in out.items():
    print(f'=== {intent}: {len(items)} candidates ===')
    for x in items:
        print(f"  - {x.get('name')} | {x.get('url')} | {x.get('category')}|{x.get('sub')} | src={x.get('source')} | {x.get('desc','')[:110]}")

json.dump(out, open(WORK + 'candidates.json', 'w'), indent=1)
print('\nsaved .p01-work/candidates.json')
