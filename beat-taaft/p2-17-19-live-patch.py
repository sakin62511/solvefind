#!/usr/bin/env python3
"""P2-17 guides + P2-19 static task pages — patch applier for the LIVE solvefind website artifact.

Applies the exact P2-17/P2-19 edits to a copy of the live index.html and verifies
each replacement hit exactly once. It does NOT touch the live artifact itself:
the parent applies the resulting diff through the artifact tools (this subagent
session has no artifact edit tool).

Why a patch, not separate files: the artifact is a single-file web_static
export. Real multi-file pages (site/guides/<slug>/index.html,
site/tasks/<slug>/index.html, sitemap.xml, robots.txt) are generated in the
repo by build_guides.py / build_task_pages.py for a multi-file host. On THIS
artifact the same content ships as hash views (#/guides/<slug>, #/guides,
#/tasks/<slug>) rendered from guides.json + task-pages.json (fetched like
just-landed.json, same last-known localStorage guard) and the live search
result. The Verified-5 is never stored: it renders from search(query) at view
time; the stored fingerprint only detects staleness.

Base: the live copy at ~/workspace/ts-spaces/solvefind/index.html
(live v30; sections 01 Just Landed, 02 Niches, 03 Why, 04 Methodology,
05 Most Voted; no guides/tasks/related-tasks block yet).

Usage:
  python3 beat-taaft/p2-17-19-live-patch.py [--check-only]
  # writes /tmp/solvefind-p2-17-19-patched.html + beat-taaft/p2-17-19-live.patch
  # --check-only: verify the anchors still match the live file, apply nothing
"""
import difflib
import sys

LIVE = '/home/hatch/workspace/ts-spaces/solvefind/index.html'
PATCHED = '/tmp/solvefind-p2-17-19-patched.html'
DIFF = '/home/hatch/workspace/solvefind/beat-taaft/p2-17-19-live.patch'

EDITS = []

# 1. CSS: guide/task view styles only — everything else reuses .rows/.row/
#    .whybox/.badge/.visit/details.steps. 390px-safe (no fixed widths).
EDITS.append(('guide/task view CSS', """.empty p{color:var(--ink-soft);margin-top:8px;max-width:52ch;margin-left:auto;margin-right:auto}""",
""".empty p{color:var(--ink-soft);margin-top:8px;max-width:52ch;margin-left:auto;margin-right:auto}

/* Guides + task pages (P2-17 / P2-19) — hash views inside this single file.
   Rows, badges, whybox and steps are reused; only the deltas live here. */
.guide-view h1{font-size:28px;line-height:1.2;letter-spacing:-.02em;margin:10px 0 4px}
.guide-view h2{font-size:20px;margin:32px 0 8px;letter-spacing:-.01em}
.guide-view h3{font-size:16px;margin:18px 0 2px}
.guide-view .lede{font-size:18px;line-height:1.55}
.guide-view .updated{font-family:var(--mono);font-size:12.5px;color:var(--muted)}
.perm-links{margin-top:14px;font-size:14.5px}
.stale-banner{border:1px solid var(--amber);background:var(--amber-bg);border-radius:4px;padding:12px 16px;margin:14px 0;font-size:14.5px}
.guide-index{list-style:none;padding:0;margin:16px 0}
.guide-index li{margin:10px 0}
.guide-index .mono{margin-left:6px}"""))

# 2. Discovery links under the Verified-5 rows on a matching ?q= answer.
EDITS.append(('discovery links under results', """    +showAllHtml(shown)
    +moreToolsHtml(state.query);""",
"""    +showAllHtml(shown)
    +guideTaskLinksHtml(state.query)
    +moreToolsHtml(state.query);"""))

# 3. Boot: hash routes render before the ?q=/demo logic. Guides data loads in
#    the background for normal loads; a guide/task hash awaits it first so
#    the first paint is the guide, not the demo.
EDITS.append(('boot hash routing', """  renderBoard();
  if(!ok)return;""",
"""  renderBoard();
  if(/^#\\/(guides|tasks)/.test(location.hash)){await loadGuidesData();if(routeHash())return;}
  else loadGuidesData(); /* P2-17/19: background, never awaited — guides + task pages */
  if(!ok)return;"""))

# 4. The guides + task pages implementation. Inserted before the chips+bento
#    block (same script scope as rowHtml/search/state/renderResults, so all
#    of those are in scope here).
GUIDES_JS = r"""/* ---------- guides + task pages (P2-17 / P2-19) ----------
   Hash views inside this single-file artifact (#/guides/<slug>, #/guides,
   #/tasks/<slug>). Data comes from guides.json + task-pages.json, fetched
   like just-landed.json with the same last-known localStorage guard. The
   Verified-5 is NEVER stored: every view renders from search(query) at view
   time; the stored fingerprint only detects staleness (impl §4 banner).
   Niche tiles are <button>s, so no guide link is nested in them — guides
   are reached from answers (link under the rows) and from the index. */
let guidesData=null,taskData=null;
async function loadGuidesData(){
  try{const d=await fetchJson(['guides.json',REPO_RAW+'guides.json']);if(d&&Array.isArray(d.guides)){guidesData=d;try{localStorage.setItem('solvefind-guides-v1',JSON.stringify({fetchedAt:Date.now(),data:d}));}catch(e){}}}catch(e){}
  if(!guidesData){try{const c=JSON.parse(localStorage.getItem('solvefind-guides-v1')||'null');if(c&&c.data)guidesData=c.data;}catch(e){}}
  try{const d=await fetchJson(['task-pages.json',REPO_RAW+'task-pages.json']);if(d&&Array.isArray(d.pages)){taskData=d;try{localStorage.setItem('solvefind-tasks-v1',JSON.stringify({fetchedAt:Date.now(),data:d}));}catch(e){}}}catch(e){}
  if(!taskData){try{const c=JSON.parse(localStorage.getItem('solvefind-tasks-v1')||'null');if(c&&c.data)taskData=c.data;}catch(e){}}
}
function normQ(q){return String(q||'').toLowerCase().replace(/\s+/g,' ').trim();}
function findGuide(query){
  if(!guidesData)return null;const n=normQ(query);
  return guidesData.guides.find(g=>normQ(g.query)===n||(g.aliases||[]).some(a=>normQ(a)===n))||null;
}
function findTask(query){
  if(!taskData)return null;const n=normQ(query);
  const byQuery=taskData.pages.find(p=>p.kind==='task'&&normQ(p.query)===n);
  if(byQuery)return byQuery;
  const g=findGuide(query);
  return g?taskData.pages.find(p=>p.kind==='task'&&p.slug===g.slug)||null:null;
}
/* P1-10: no price amounts in generated output. The catalog limits lines for
   Mailmodo ($149/month) and FlowCV ($0 forever) carry amounts, and the live
   row renderer shows limits verbatim — the guide/task views redact them.
   (The ?q= rows and the detail modal still show the raw limits line; that
   is a pre-existing live issue, flagged in the build report, not fixed here.) */
function stripPrice(s){return String(s||'').replace(/\$\s?0(\.0+)?\b/g,'free').replace(/\$\s?\d[\d,]*(?:\.\d+)?(?:\s?\/\s?[A-Za-z]+)?/g,'a paid plan');}
function fpOf(r){return r.results.map(t=>t.url).join('|');}
function fmtGuideDate(iso){const m=String(iso||'').match(/^(\d{4})-(\d{2})-(\d{2})/);if(!m)return iso||'';const mo=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];return parseInt(m[3],10)+' '+mo[parseInt(m[2],10)-1]+' '+m[1];}
function setGuideJsonLd(obj){
  const old=document.getElementById('guideJsonLd');if(old)old.remove();
  if(!obj)return;
  const el=document.createElement('script');el.id='guideJsonLd';el.type='application/ld+json';
  el.textContent=JSON.stringify(obj).replace(/<\//g,'<\\/');
  document.head.appendChild(el);
}
function howtoLd(g,r){
  const first=r.results[0];
  return {'@context':'https://schema.org','@type':'HowTo','name':g.title,
    'description':g.short_answer.split('. ')[0]+'.',
    'datePublished':g.date_published,'dateModified':g.last_updated,
    'step':(first.steps||[]).map(s=>({'@type':'HowToStep','name':s.length<=60?s:s.slice(0,57).replace(/\\s+\\S*$/,'')+'…','text':s})),
    'tool':r.results.map(t=>{const e={'@type':'SoftwareApplication','name':t.name,'url':t.url,'applicationCategory':t.sub};if(isFreshFree(t))e.offers={'@type':'Offer','price':'0','priceCurrency':'USD'};return e;})};
}
function collectionLd(p,r,g){
  const gen=taskData&&taskData.generated?String(taskData.generated).slice(0,10):p.date_published;
  const col={'@context':'https://schema.org','@type':'CollectionPage','name':p.title.replace(' | SolveFind',''),'description':p.description,'datePublished':p.date_published,'dateModified':gen,'mainEntity':{'@type':'ItemList','itemListElement':r.results.map((t,i)=>({'@type':'ListItem','position':i+1,'url':t.url,'name':t.name}))}};
  if(!g)return col;
  return {'@context':'https://schema.org','@graph':[col,{'@type':'FAQPage','mainEntity':g.faq.map(f=>({'@type':'Question','name':f.q,'acceptedAnswer':{'@type':'Answer','text':f.a}}))}]};
}
function guideTaskLinksHtml(query){
  const g=findGuide(query),p=findTask(query);
  if(!g&&!p)return '';
  let s='<div class="perm-links">';
  if(g)s+='<a href="#/guides/'+g.slug+'">Read the guide →</a>';
  if(g&&p)s+=' · ';
  if(p)s+='<a href="#/tasks/'+p.slug+'">View the permanent page →</a>';
  return s+'</div>';
}
function renderGuide(slug){
  const g=guidesData&&guidesData.guides.find(x=>x.slug===slug);
  if(!g||!TOOLS.length)return false;
  const r=search(g.query);
  if(!r||!r.count)return false;
  const stale=fpOf(r)!==g.verified_five_fingerprint;
  let rows=r.results.map((t,i)=>rowHtml(t,i)).join('');
  let opened=0;rows=rows.replace(/<details class="steps">/g,m=>++opened<=2?'<details class="steps" open>':m);
  rows=stripPrice(rows);
  const watch=r.results.map(t=>'<li><b>'+esc(t.name)+':</b> '+esc(stripPrice(t.limits||'No limits noted.'))+'</li>').join('');
  const costs=r.results.map(t=>'<li><b>'+esc(t.name)+':</b> '+badgeFor(t)+'</li>').join('');
  const faq=g.faq.map(f=>'<h3>'+esc(f.q)+'</h3><p>'+esc(f.a)+'</p>').join('');
  const checked=r.results.map(t=>t.checked).sort().pop();
  const banner=stale?'<div class="stale-banner">This guide&rsquo;s answer changed since it was last updated on '+esc(fmtGuideDate(g.last_updated))+' — the tools below are the current verified answer.</div>':'';
  resultsArea.innerHTML='<div class="guide-view">'+banner
    +'<p class="mono"><a href="#/guides">Guides</a> / '+esc(g.slug)+'</p>'
    +'<h1>'+esc(g.title)+'</h1>'
    +'<p class="updated">Last updated '+esc(fmtGuideDate(g.last_updated))+'</p>'
    +'<p class="lede">'+esc(g.short_answer)+'</p>'
    +'<h2>The 5 verified tools</h2><ol class="rows demo-swap">'+rows+'</ol>'
    +'<h2>Watch out</h2><ul>'+watch+'</ul>'
    +'<h2>What it costs</h2><ul>'+costs+'</ul>'
    +'<h2>Questions</h2>'+faq
    +'<p class="mono">How we checked: these 5 tools were checked alive on '+esc(fmtGuideDate(checked))+' by a real link check. We earn nothing from any listing — 0 paid placements. <a href="/#methodology">Methodology →</a></p>'
    +'<p><a href="#/tasks/'+esc(g.slug)+'">See the permanent task page →</a> · <a href="/?q='+encodeURIComponent(g.query)+'">See the live answer →</a></p></div>';
  demoBadge.textContent='Guide';
  demoTitle.innerHTML='<span class="q">&ldquo;'+esc(g.query)+'&rdquo;</span> <span class="g">→ guide.</span>';
  setGuideJsonLd(howtoLd(g,r));
  qInput.value=g.query;
  $('#demo').scrollIntoView({behavior:reduceMotion?'auto':'smooth'});
  return true;
}
function relatedTasks(p){
  const tasks=taskData.pages.filter(x=>x.kind==='task'&&x.slug!==p.slug);
  return tasks.filter(x=>x.category===p.category).concat(tasks.filter(x=>x.category!==p.category));
}
function renderTaskPage(slug){
  const p=taskData&&taskData.pages.find(x=>x.slug===slug&&x.kind==='task');
  if(!p||!TOOLS.length)return false;
  const g=guidesData&&guidesData.guides.find(x=>x.slug===slug);
  state.query=p.query;state.demo=false;state.price='all';state.freeOnly=false;state.platforms=[];state.compareOpen=false;state.showAllOpen=false;
  $('#freeToggle').setAttribute('aria-pressed','false');
  const r=search(p.query);
  if(!r||!r.count)return false;
  const shown=applyPriceFilter(r);state.result=shown;
  demoBadge.textContent='Permanent page';
  renderResults(shown,'search');
  const stale=fpOf(r)!==p.verified_five_fingerprint;
  const checked=r.results.map(t=>t.checked).sort().pop();
  const gen=taskData&&taskData.generated?String(taskData.generated).slice(0,10):p.date_published;
  if(stale)resultsArea.insertAdjacentHTML('afterbegin','<div class="stale-banner">This page&rsquo;s answer changed since it was last generated on '+esc(fmtGuideDate(gen))+' — the tools below are the current verified answer.</div>');
  resultsArea.insertAdjacentHTML('beforeend',
    '<p class="mono">Answer last checked '+esc(fmtGuideDate(checked))+' · <a href="/?q='+encodeURIComponent(p.query)+'">See the live answer →</a></p>'
    +(g?'<p><a href="#/guides/'+esc(g.slug)+'">Read the guide →</a></p>':'')
    +'<nav class="related"><b>Related tasks</b><br>'+relatedTasks(p).map(q=>'<a href="#/tasks/'+q.slug+'">'+esc(q.title.replace(' | SolveFind',''))+'</a>').join('')+'</nav>');
  setGuideJsonLd(collectionLd(p,r,g));
  qInput.value=p.query;
  $('#demo').scrollIntoView({behavior:reduceMotion?'auto':'smooth'});
  return true;
}
function renderGuidesIndex(){
  if(!guidesData||!TOOLS.length)return false;
  resultsArea.innerHTML='<div class="guide-view"><h1>Guides</h1><p class="lede">Short guides to the problems people ask about most. Each guide is the verified answer in reading order — the same five tools the live search returns, with their steps and limits.</p><ul class="guide-index">'
    +guidesData.guides.map(g=>'<li><a href="#/guides/'+esc(g.slug)+'">'+esc(g.title)+'</a> <span class="mono">· Last updated '+esc(fmtGuideDate(g.last_updated))+'</span></li>').join('')+'</ul></div>';
  demoBadge.textContent='Guides';
  demoTitle.innerHTML='Guides <span class="g">→ short answers, verified.</span>';
  setGuideJsonLd(null);
  $('#demo').scrollIntoView({behavior:reduceMotion?'auto':'smooth'});
  return true;
}
function routeHash(){
  if(!TOOLS.length)return false;
  if(location.hash==='#/guides')return renderGuidesIndex();
  const m=location.hash.match(/^#\/(guides|tasks)\/([a-z0-9-]+)\/?$/);
  if(!m)return false;
  return m[1]==='guides'?renderGuide(m[2]):renderTaskPage(m[2]);
}
window.addEventListener('hashchange',()=>{routeHash();});

"""
EDITS.append(('guides + task pages JS block', "/* ---------- chips + bento ---------- */",
             GUIDES_JS + "/* ---------- chips + bento ---------- */"))


def apply(check_only=False):
    src = open(LIVE).read()
    out = src
    for label, old, new in EDITS:
        n = out.count(old)
        if n != 1:
            print(f'ANCHOR FAIL: {label}: found {n} times (want exactly 1)')
            return 2
        out = out.replace(old, new)
        print(f'anchor ok: {label}')
    if check_only:
        print('--check-only: all anchors hit exactly once; nothing written')
        return 0
    open(PATCHED, 'w').write(out)
    diff = difflib.unified_diff(src.splitlines(keepends=True), out.splitlines(keepends=True),
                                fromfile='index.html (live, v30)', tofile='index.html (P2-17+P2-19 guides/task pages)')
    open(DIFF, 'w').writelines(diff)
    print(f'wrote {PATCHED}\n wrote {DIFF}')
    return 0


if __name__ == '__main__':
    sys.exit(apply(check_only='--check-only' in sys.argv))
