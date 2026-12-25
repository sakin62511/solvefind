import json, glob, re, sys
sys.path.insert(0, '.')
from flagships import FLAGSHIPS
from urllib.parse import urlparse

CAT_LABEL = {'excel':'Excel & spreadsheets','website':'Website development','video':'Video editing','design':'Graphic design','research':'Research'}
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

SUB_KW = {
 ('excel','formula'):['formula','excel formula','vlookup','sumif','index match'],
 ('excel','clean'):['clean','csv','deduplicate','organise','organize','data entry','messy data'],
 ('excel','dashboard'):['dashboard','chart','visualization','visualisation','report','forecast'],
 ('excel','automate'):['automat','workflow','agent','repetitive','connect','sync'],
 ('website','build'):['builder','build a website','create a website','no-code','no code','app builder','launch'],
 ('website','fix'):['debug','fix','error','bug','troubleshoot','code assistant','copilot','code completion','refactor'],
 ('website','seo'):['seo','rank','keyword','search engine','backlink'],
 ('website','design'):['ui','ux','mockup','prototype','design','landing page'],
 ('video','edit'):['edit','editor','cut','trim','timeline','effects'],
 ('video','captions'):['caption','subtitle','transcript','translation'],
 ('video','generate'):['generat','text to video','text-to-video','ai video','create video','avatar'],
 ('video','repurpose'):['repurpose','clip','shorts','highlight','viral','podcast'],
 ('design','logo'):['logo','brand','brandmark','brand kit'],
 ('design','image'):['image generat','text to image','illustration','art','image studio','ai image'],
 ('design','social'):['social media','instagram','post','thumbnail','poster','ad ','ads'],
 ('design','photo'):['photo','background remov','enhanc','upscale','restore','headshot'],
 ('research','papers'):['paper','literature','citation','academic','scholar','journal'],
 ('research','summarize'):['summar','explain','pdf','document','read'],
 ('research','search'):['search','answer','question','engine','evidence'],
 ('research','notes'):['note','organis','organize','knowledge','workspace','library'],
}
DEFAULT_SUB = {'excel':'formula','website':'build','video':'edit','design':'image','research':'papers'}

STEPS = {
 ('excel','formula'):["Open {tool} and sign in if it asks — the free tier needs no card.","Describe what you want in plain words, e.g. “add up sales by month, ignoring blanks”.","Copy the formula it gives you and paste it into your spreadsheet.","Check the first result by hand — if it is wrong, paste the error back and ask for a fix.","Save the working formula so you can reuse it next time."],
 ('excel','clean'):["Open {tool} and upload or paste your messy sheet.","Tell it what is wrong — duplicates, mixed formats, blank rows.","Let it clean the data, then spot-check 5–10 rows yourself.","Download the cleaned file and open it in Excel or Sheets.","Re-run the same clean-up next time instead of fixing rows by hand."],
 ('excel','dashboard'):["Open {tool} and upload your spreadsheet or connect your data.","Ask for the chart or dashboard you need, e.g. “monthly sales by region”.","Check the numbers against your sheet before you trust the chart.","Tweak colours and labels, then export or share the dashboard.","Set the data to refresh so the dashboard stays current."],
 ('excel','automate'):["Open {tool} and connect your spreadsheet.","Describe the repetitive job, e.g. “copy new orders into a summary sheet daily”.","Test the automation on a copy of your data first.","Turn it on and check the first automatic run.","Keep an eye on it weekly — automations break when columns move."],
 ('website','build'):["Open {tool} and describe the website you want in one or two sentences.","Pick the design it suggests, or ask for changes in plain words.","Add your real text, images and links — replace every placeholder.","Preview the site on phone and desktop before publishing.","Publish it, then open the live link and click every button yourself."],
 ('website','fix'):["Open {tool} and paste the broken code or the error message.","Describe what should happen versus what actually happens.","Apply the fix it suggests, one change at a time.","Test the page again after each change.","If the fix breaks something else, paste the new error back and ask again."],
 ('website','seo'):["Open {tool} and enter your website address.","Run the check and read the top 3 issues it lists — ignore the rest for now.","Fix those 3 issues first: titles, speed, or missing descriptions.","Re-run the check to confirm the fixes worked.","Repeat weekly — SEO is a habit, not a one-time fix."],
 ('website','design'):["Open {tool} and describe the site or screen you want.","Start from its draft layout instead of a blank page.","Swap in your own colours, fonts and images.","Test the design on a phone screen — most visitors are on mobile.","Export the design or hand it to your builder with the specs."],
 ('video','edit'):["Open {tool} and upload your video clip.","Cut the boring parts first — silence, mistakes, long pauses.","Add captions so people can follow with the sound off.","Check the export size and quality before you publish.","Export in 1080p vertical for Shorts, Reels and TikTok."],
 ('video','captions'):["Open {tool} and upload your video.","Let it generate captions automatically, then read them through.","Fix any wrong words — names and slang are where it slips.","Style the captions so they are readable on a phone.","Export with captions burned in for social feeds."],
 ('video','generate'):["Open {tool} and write a short prompt describing the scene.","Pick the style and length, then generate a first draft.","Watch it fully — AI video often has small glitches.","Regenerate the weak shots with a clearer prompt.","Export and check it on a phone before posting."],
 ('video','repurpose'):["Open {tool} and upload your long video or paste its link.","Let it find the best moments — check its picks, don't trust blindly.","Pick 2–3 clips with a clear hook in the first 2 seconds.","Add captions and a title card to each clip.","Post one clip, see how it does, then post the next."],
 ('design','logo'):["Open {tool} and type your business name and what it does.","Pick a style you like from its suggestions.","Try 3–4 variations before you settle.","Check the logo small — if it is unreadable as a profile picture, simplify.","Download the files you need and keep the originals safe."],
 ('design','image'):["Open {tool} and describe the image in plain words.","Be specific: subject, style, colours, mood.","Generate 3–4 versions and pick the best.","Fix small errors with its edit or inpainting tool.","Download at the highest quality for your use."],
 ('design','social'):["Open {tool} and pick the post size for your platform.","Start from a template, then swap in your text and images.","Keep text short — one idea per post.","Check the design on a phone screen before posting.","Export and post at the time your audience is online."],
 ('design','photo'):["Open {tool} and upload your photo.","Pick the fix you need — background removal, enhance, or upscale.","Compare before and after at full size.","Undo anything that looks over-processed.","Download the highest-quality version."],
 ('research','papers'):["Open {tool} and type your research question in plain words.","Skim the top results — read titles and abstracts first.","Open 3–5 papers that actually match your question.","Save the useful ones and note why each matters.","Follow their citations to find the next papers."],
 ('research','summarize'):["Open {tool} and upload the paper or document.","Ask for a short summary first, then the details you need.","Check any claim that matters against the original text.","Ask follow-up questions about the parts you don't understand.","Save the summary with a link to the original."],
 ('research','search'):["Open {tool} and ask your question in a full sentence.","Read the answer, then click the sources it cites.","Open at least 2 sources to confirm the answer.","If sources disagree, say so in your notes — don't pick one silently.","Save the sources with your answer."],
 ('research','notes'):["Open {tool} and create a notebook for your topic.","Add your papers, links and notes in one place.","Ask it questions about your own material.","Check its answers against your sources.","Keep adding to the same notebook — it gets more useful over time."],
}

def steps_for(cat, sub, tool, free):
    # Step 1 must never claim a free tier unless the tool is verified free.
    steps = [s.format(tool=tool) for s in STEPS[(cat, sub)]]
    if free is not True and steps and 'the free tier needs no card' in steps[0]:
        steps[0] = f"Open {tool} and sign in if it asks — check the pricing page before you pay."
    return steps

def urlkey(u):
    try:
        p = urlparse(u)
        return p.netloc.lower().removeprefix('www.') + p.path.rstrip('/').lower()
    except Exception:
        return u.lower()

def clean_task(t):
    t = re.sub(r'\s+', ' ', str(t or '')).strip().strip('."')
    words = t.split()
    return ' '.join(words[:14])

def make_desc(task, cat, sub):
    core = clean_task(task)
    if core:
        return f"AI tool for {SUB_LABEL[(cat, sub)]}: {core.lower()}."
    return f"AI tool for {SUB_LABEL[(cat, sub)]}."

def assign_sub(cat, text):
    best, bestscore = DEFAULT_SUB[cat], 0
    for (c, s), kws in SUB_KW.items():
        if c != cat: continue
        sc = sum(1 for k in kws if k in text)
        if sc > bestscore:
            best, bestscore = s, sc
    return best

tools, seen = {}, set()

# Tools removed by verification (SF-10/SF-12: dead, parked, junk or
# repurposed destinations). A re-run of merge.py must NEVER resurrect
# them — verify_curl.py removes dead tools from tools.json, and this
# blocklist stops the merge from putting them back. Keyed by registrable
# host; checked against the URL's host in add_tool() and in the flagship
# loop (which writes directly to tools and bypasses add_tool).
# NOT blocked: formulabot.com / excelformulabot.com — Formula Bot is a
# legitimate tool (its URL redirects to betteranalyst.com); deduping it
# belongs in the verify step, not here.
BLOCKED_HOSTS = {
    'tablesmith.io', 'excelformulabot.me', 'calcleads.com', 'ninjavid.com',
    'imgtovideoai.com', 'slaw.ai', 'arro.co', 'cognitivemill.com',
    'klipmeapp.com', 'reportpdf.com', 'chatgpt-phantom.vercel.app',
    'aifacefy.com', 'scribblediffusion.com', 'codewp.ai', 'askrobi.com',
    'paperbrain.study', 'sqlbuddy.herokuapp.com', 'chatgpt-i18n.vercel.app',
    'askexcel.cc', 'excelwhisper.com',
    # 26 Dec 2026 (89981c4 cleanup, SF-12): hosts removed by verification —
    # parked/junk/dead destinations. Added here so a re-merge can never
    # resurrect them. NOT blocked on purpose: 'betteranalyst.com' (Formula
    # Bot still lives there — the dup record was removed by name, not host)
    # and 'devin.ai' (Windsurf still lives at devin.ai/desktop).
    'aimochi1.com', 'makelanding.ai', 'softr.io', 'lofitutor.com',
    'seemaker.si', 'xoilaczde.tv', 'armorysystem.com', 'picassopix.com',
}
def reg_host(url):
    h = urlparse(url).netloc.lower()
    if h.startswith('www.'): h = h[4:]
    return h
def is_blocked(url):
    return reg_host(url) in BLOCKED_HOSTS

UNVERIFIED_LIMITS = 'Pricing not verified — check the pricing page on the tool’s site before you pay.'
def sanitize_limits(free, limits):
    # SF-02: a tool whose pricing was never verified must never render a
    # "free trial then paid" claim — the only honest wording is unverified.
    if free is not True and limits and 'free trial' in limits.lower():
        return UNVERIFIED_LIMITS
    return limits or UNVERIFIED_LIMITS

def add_tool(rec, source):
    if is_blocked(rec['url']): return False
    k = urlkey(rec['url'])
    nk = rec['name'].strip().lower()
    if k in seen or nk in seen: return False
    seen.add(k); seen.add(nk)
    tools[k] = rec
    return True

# 1. dataset candidates
cands = json.load(open('candidates.json'))
n0 = 0
for cat, lst in cands.items():
    for x in lst:
        text = (x['name'] + ' ' + x['task'] + ' ' + x['keywords']).lower()
        sub = assign_sub(cat, text)
        rec = {'name': x['name'], 'url': x['url'], 'category': cat, 'sub': sub,
               'free': None, 'desc': make_desc(x['task'], cat, sub),
               'best': f"Best for {SUB_LABEL[(cat, sub)]}.",
               'limits': 'Pricing not verified — check the pricing page on the tool’s site before you pay.',
               'steps': steps_for(cat, sub, x['name'], None),
               'source': 'dataset'}
        if add_tool(rec, 'dataset'): n0 += 1
print('from dataset:', n0)

# 2. awesome-ai-tools
AW_MAP = {'video-and-media':'video', 'creativity-and-design':'design', 'computer-vision':'design',
          'ai-search-and-research':'research', 'research-and-education':'research',
          'code-generation-and-development':'website', 'no-code-low-code-ai':'website',
          'data-science-and-analytics':'excel', 'business-and-marketing':'website'}
n1 = 0
for f in glob.glob('awesome-full/*/catalog/tools/*.json'):
    try: d = json.load(open(f))
    except Exception: continue
    cat = AW_MAP.get(d.get('category',''))
    if not cat: continue
    name, url = d.get('name','').strip(), (d.get('url') or '').strip()
    if not name or not url.startswith('http'): continue
    subcat = (d.get('subcategory') or {}).get('name','')
    text = (name + ' ' + d.get('description','') + ' ' + subcat).lower()
    if cat == 'excel' and not any(k in text for k in ['excel','spreadsheet','csv','data clean','table','sheet']):
        continue
    if cat == 'website' and d.get('category') == 'business-and-marketing' and 'seo' not in text:
        continue
    if cat == 'design' and 'video' in text:
        cat = 'video'
    sub = assign_sub(cat, text)
    if cat == 'website' and d.get('category') == 'business-and-marketing':
        sub = 'seo'
    rec = {'name': name, 'url': url, 'category': cat, 'sub': sub,
           'free': None, 'desc': make_desc(d.get('description',''), cat, sub),
           'best': f"Best for {SUB_LABEL[(cat, sub)]}.",
           'limits': 'Pricing not verified — check the pricing page on the tool’s site before you pay.',
           'steps': steps_for(cat, sub, name, None),
           'source': 'awesome'}
    if add_tool(rec, 'awesome'): n1 += 1
print('from awesome:', n1)

# 3. flagships (win on conflict: remove any existing record with same key/name first)
n2 = 0
for (name, url, cat, sub, free, desc, best, limits) in FLAGSHIPS:
    if is_blocked(url): continue
    k = urlkey(url)
    # drop a weaker record with same url or name
    for kk in [kk for kk, v in tools.items() if urlkey(v['url']) == k or v['name'].strip().lower() == name.strip().lower()]:
        del tools[kk]
    seen.discard(k); seen.discard(name.strip().lower())
    rec = {'name': name, 'url': url, 'category': cat, 'sub': sub, 'free': free,
           'desc': desc, 'best': best,
           'limits': sanitize_limits(free, limits),
           'steps': steps_for(cat, sub, name, free),
           'source': 'flagship'}
    tools[urlkey(url)] = rec
    seen.add(urlkey(url)); seen.add(name.strip().lower())
    n2 += 1
print('flagships added:', n2)

import collections
print('TOTAL merged:', len(tools), collections.Counter(v['category'] for v in tools.values()))
print('free=True:', sum(1 for v in tools.values() if v['free'] is True),
      '| free=False:', sum(1 for v in tools.values() if v['free'] is False),
      '| unverified:', sum(1 for v in tools.values() if v['free'] is None))
json.dump(list(tools.values()), open('merged.json','w'), indent=1, ensure_ascii=False)
