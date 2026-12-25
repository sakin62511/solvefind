import json, re
merged = {t['url']: t for t in json.load(open('merged.json'))}
tools = json.load(open('tools.json'))
SUB_LABEL = {
 ('excel','formula'):'writing Excel formulas',('excel','clean'):'cleaning spreadsheet data',
 ('excel','dashboard'):'charts and dashboards',('excel','automate'):'automating spreadsheet work',
 ('website','build'):'building a website',('website','fix'):'fixing website problems',
 ('website','seo'):'website SEO',('website','design'):'website design',
 ('video','edit'):'editing videos',('video','captions'):'adding captions and subtitles',
 ('video','generate'):'generating videos with AI',('video','repurpose'):'repurposing videos into clips',
 ('design','logo'):'logos and branding',('design','image'):'AI images and illustration',
 ('design','social'):'social media design',('design','photo'):'photo editing',
 ('research','papers'):'finding research papers',('research','summarize'):'summarising papers and documents',
 ('research','search'):'searching with cited sources',('research','notes'):'organising research notes'}
def clean_task(t):
    t = re.sub(r'\s+', ' ', str(t or '')).strip().strip('."')
    return ' '.join(t.split()[:14])
def make_desc(task, kw, cat, sub):
    core = clean_task(task) or clean_task(kw)
    label = SUB_LABEL[(cat, sub)]
    words = core.lower().split()
    # fallback if the core is too short or just repeats the label words
    label_words = set(re.findall(r'[a-z]+', label))
    meaningful = [w for w in words if w not in label_words and len(w) > 2]
    if len(words) < 3 or len(meaningful) < 2:
        return f"AI tool for {label}."
    return f"AI tool for {label}: {core.lower()}."
fixed = 0
for t in tools:
    if t['source'] == 'flagship':
        continue
    m = merged.get(t['url'])
    if not m:
        # url may have changed after redirect-follow; match by name
        m = next((x for x in merged.values() if x['name'].lower() == t['name'].lower()), None)
    if not m:
        continue
    new = make_desc(m.get('task',''), m.get('keywords',''), t['category'], t['sub'])
    if new != t['desc']:
        t['desc'] = new
        fixed += 1
json.dump(tools, open('tools.json','w'), indent=1, ensure_ascii=False)
print('descriptions fixed:', fixed, '| total tools:', len(tools))
print('sample descs:')
for t in tools[:0]: pass
import collections
for cat in ['excel','website','video']:
    print('---', cat)
    for t in [x for x in tools if x['category']==cat][:4]:
        print(' *', t['name'], '=>', t['desc'])
