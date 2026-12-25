import pandas as pd, re, json, collections
from urllib.parse import urlparse, urlunparse

df = pd.read_parquet('full.parquet')

def clean_url(u):
    if not isinstance(u, str): return None
    u = u.strip()
    if not u.startswith(('http://','https://')): return None
    try: p = urlparse(u)
    except Exception: return None
    host = p.netloc.lower()
    if not host or 'aitoolbuzz.com' in host: return None
    return urlunparse(('https', host, p.path.rstrip('/') or '', '', '', ''))

def dedupe_key(u):
    p = urlparse(u)
    return p.netloc.lower().removeprefix('www.') + p.path.rstrip('/').lower()

# phrases (substring) and single words (token match)
CATS = {
 'excel': {
   'phrases': ['excel', 'spreadsheet', 'google sheets', 'pivot table', 'data cleaning', 'clean data', 'formula generator', 'csv file'],
   'words': ['formula', 'formulas', 'csv', 'workbook', 'spreadsheet', 'excel', 'vlookup', 'dashboard', 'charts', 'chart'],
   'cat_boost': ['Data And Analytics', 'Business And Finance']},
 'website': {
   'phrases': ['website builder', 'web development', 'website design', 'landing page', 'web design', 'build a website', 'create a website', 'website creation', 'web application', 'site builder'],
   'words': ['website', 'websites', 'webpage', 'wordpress', 'webflow', 'html', 'frontend', 'webapp'],
   'cat_boost': ['Technology And Development']},
 'video': {
   'phrases': ['video editing', 'video generation', 'video editor', 'edit videos', 'video creation', 'video maker', 'text to video', 'video content'],
   'words': ['video', 'videos', 'reels', 'captions', 'subtitle', 'subtitles', 'clip', 'clips', 'youtube', 'tiktok', 'footage'],
   'cat_boost': ['Media And Content Creation', 'Creative And Entertainment']},
 'design': {
   'phrases': ['logo design', 'graphic design', 'image generation', 'photo editing', 'image editing', 'brand identity', 'text to image', 'ai art'],
   'words': ['logo', 'illustration', 'branding', 'poster', 'thumbnail', 'banner', 'mockup', 'graphic', 'designer'],
   'cat_boost': ['Media And Content Creation', 'Creative And Entertainment']},
 'research': {
   'phrases': ['literature review', 'research paper', 'academic research', 'research assistant', 'find papers', 'scientific paper', 'systematic review'],
   'words': ['research', 'academic', 'citation', 'citations', 'scholar', 'survey', 'literature', 'papers'],
   'cat_boost': ['Education And Learning']},
}

def score(text, tokens, cat, category):
    s = 0
    for ph in CATS[cat]['phrases']:
        if ph in text: s += 3
    for w in CATS[cat]['words']:
        if w in tokens: s += 1
    if category in CATS[cat]['cat_boost']: s += 1
    return s

rows = []
seen_url, seen_name = set(), set()
for _, r in df.iterrows():
    url = clean_url(r.get('Website'))
    if not url: continue
    dk = dedupe_key(url)
    name = str(r.get('Name','')).strip()
    if not name or len(name) > 60: continue
    nk = name.lower()
    if dk in seen_url or nk in seen_name: continue
    seen_url.add(dk); seen_name.add(nk)
    text = ' '.join([str(r.get('Name','')), str(r.get('Primary Task','')), str(r.get('Keywords','')), str(r.get('Short Description',''))]).lower()
    tokens = set(re.findall(r'[a-z]+', text))
    category = str(r.get('Category',''))
    scores = {c: score(text, tokens, c, category) for c in CATS}
    best = max(scores, key=scores.get)
    if scores[best] < 2: continue
    rows.append({
        'name': name, 'url': url, 'category': best, 'score': scores[best],
        'task': str(r.get('Primary Task',''))[:300],
        'keywords': str(r.get('Keywords',''))[:300],
        'status': str(r.get('Website Status','')),
        'year': (int(r['Year Founded']) if pd.notna(r.get('Year Founded')) else None),
    })

print('candidates:', len(rows), collections.Counter(x['category'] for x in rows))
def rank_key(x):
    active = 1 if str(x['status']).strip().lower() == 'active' else 0
    return (active, x['score'], x['year'] or 0)
cands = {}
for cat in CATS:
    lst = sorted([x for x in rows if x['category']==cat], key=rank_key, reverse=True)
    cands[cat] = lst[:220]
    print(cat, 'kept:', len(lst[:220]), '| top5:', [x['name'] for x in lst[:5]])
json.dump(cands, open('candidates.json','w'), indent=1, ensure_ascii=False)
print('total:', sum(len(v) for v in cands.values()))
