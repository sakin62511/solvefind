#!/usr/bin/env python3
"""P2-20 mobile bottom-sheet filters + published performance budget —
patch applier for the LIVE solvefind website artifact.

Applies the exact P2-20 edits to a copy of the live index.html and
verifies each replacement hits exactly once. It does NOT touch the live
artifact itself: the parent applies the resulting diff through the
artifact tools (this subagent session has no artifact edit tool).

Base: the live copy at ~/workspace/ts-spaces/solvefind/index.html
(live v30: P1-9 platform filters live, no typeDemo, placeholder
"Type your problem…"). If the live artifact has moved on since this
copy, the anchor/currency checks below fail loudly instead of
applying blindly.

What the patch does (brief: beat-taaft/p2-20-mobile-filters-perf-budget-impl.md):
 1. CSS: .filter-sheet overlay/panel/handle/close/show + .filter-sheet-btn
    (display:none above 640px) + .perf-budget paragraph style.
 2. Static sheet markup after the detail modal (backdrop button, panel
    with drag handle, header + X, #filterSheetBody, "Show results").
 3. state.sheetOpen:false; reset on query change in runSearch (same rule
    as compareOpen/showAllOpen); reset in renderSaved.
 4. renderResults: shared sortSeg/sheetBtn/sheetFilters strings; the
    trigger button renders inside the toolbar (results view only, never
    the empty state); the sheet body is refilled from the same strings
    the toolbar uses; syncFilterSheet() keeps visibility + scroll lock
    in step on every render path.
 5. Sheet behaviour: openFilterSheet/closeFilterSheet (focus to the
    panel heading on open, back to the trigger on close), scroll lock,
    Escape close + Tab focus trap, drag-down (>60px) close on the
    handle, focus preservation across sheet-body re-renders.
 6. Delegated click handler: [data-filter-sheet] opens,
    [data-filter-sheet-close] (backdrop / X / Show results) closes.
    No second listener; filter taps inside the sheet hit the existing
    [data-sort]/[data-price]/[data-platform] branches — one state, two
    presentations. No new network request when the sheet opens.
 7. Methodology: the Performance budget paragraph (brief §4 exact copy,
    numbers from perf-measurement.json 2026-12-27: 9.28 MB cold,
    0.76 MB repeat — over budget, fix is P1-12) as static last-known
    copy + loadPerfBudget()/renderPerfBudget() background refresh, same
    pattern as the ledger (a failed fetch leaves the static copy).
    perf-measurement.json itself is written by perf_budget.py.

Usage:
  python3 beat-taaft/p2-20-mobile-filters-live-patch.py [--check-only]
  # writes /tmp/solvefind-p2-20-patched.html + beat-taaft/p2-20-mobile-filters-live.patch
  # --check-only: verify the anchors still match the live file, apply nothing
"""
import difflib
import subprocess
import sys
import tempfile
import os

LIVE = '/home/hatch/workspace/ts-spaces/solvefind/index.html'
PATCHED = '/tmp/solvefind-p2-20-patched.html'
DIFF = '/home/hatch/workspace/solvefind/beat-taaft/p2-20-mobile-filters-live.patch'

EDITS = []

# Currency markers: the base must be live v30 (P1-9 live) before any edit.
CURRENCY = [
    ('build comment carries P1-9 sync note 49ed3ce', '49ed3ce'),
    ('platformHtml present (P1-9 live)', 'function platformHtml(r)'),
    ('loadJustLanded present (P1-5 live)', 'function loadJustLanded()'),
    ('P1-7 rank padStart repair present', "String(i+1).padStart(2,'0')"),
    ('state.platforms present (P1-9 live)', 'platforms:[]'),
    ('search placeholder is live text', 'placeholder="Type your problem…'),
]

# 1. CSS: sheet + trigger + perf-budget paragraph, after the toolbar rules.
EDITS.append(('sheet CSS (.filter-sheet / .filter-sheet-btn / .perf-budget)',
""".toolbar .honesty b{font-weight:700}""",
""".toolbar .honesty b{font-weight:700}

/* Mobile filter sheet (P2-20) — the desktop toolbar's filters in a
   bottom sheet at ≤640px. One state, two presentations: the sheet
   holds the same price chips, sort and platform controls the toolbar
   holds, and taps them through the same delegated handler. The sheet
   is position:fixed inset:0, so it cannot widen the page; the panel
   carries safe-area padding so "Show results" sits above the iPhone
   home indicator. The slide uses the site's .rise timing; the
   existing prefers-reduced-motion rule disables it. */
.filter-sheet-btn{display:none}
.filter-sheet{position:fixed;inset:0;z-index:30;display:none}
.filter-sheet.open{display:block}
.filter-sheet .fs-scrim{position:absolute;inset:0;border:0;background:rgba(22,19,15,.55);cursor:pointer}
.filter-sheet .fs-panel{position:absolute;left:0;right:0;bottom:0;background:var(--paper);border-top:1px solid var(--hair-strong);padding:10px 20px calc(16px + env(safe-area-inset-bottom));max-height:88vh;overflow:auto}
.filter-sheet .fs-handle{width:36px;height:4px;border-radius:2px;background:var(--hair-strong);margin:0 auto 10px}
.filter-sheet .fs-head{display:flex;align-items:center;justify-content:space-between;margin-bottom:10px}
.filter-sheet .fs-head h2{font-size:15px;font-weight:800;letter-spacing:-.01em}
.filter-sheet .fs-close{border:1px solid var(--hair-strong);background:#fff;border-radius:50%;width:44px;height:44px;font-size:20px;line-height:1}
.filter-sheet .fs-body{display:flex;flex-wrap:wrap;align-items:center;gap:6px}
.filter-sheet .fs-body .platformrow{flex-basis:100%}
.filter-sheet .pricechip{border:1px solid var(--hair-strong);background:#fff;border-radius:999px;padding:6px 11px;font-size:13px;font-weight:600;min-height:32px}
.filter-sheet .pricechip[aria-pressed="true"]{background:var(--ink);color:#fff;border-color:var(--ink)}
.filter-sheet .fs-show{display:block;width:100%;min-height:48px;margin-top:14px;border:0;border-radius:999px;background:var(--ink);color:#fff;font-size:15px;font-weight:700}
@media(max-width:640px){
  .filter-sheet-btn{display:inline-flex;align-items:center;border:1px solid var(--ink);background:#fff;border-radius:999px;padding:9px 16px;font-size:13px;font-weight:700;min-height:44px}
}
@media(min-width:641px){
  .filter-sheet{display:none !important}
}

/* Performance budget paragraph (P2-20 §4) — same width/voice as the
   methodology articles. Numbers are data from perf-measurement.json,
   refreshed in the background by loadPerfBudget(). */
.perf-budget{margin-top:16px;font-size:14.5px;color:var(--ink-soft);max-width:70ch}
.perf-budget b{color:var(--ink)}"""))

# 2. Static sheet markup after the detail modal (before the first <script>).
EDITS.append(('sheet markup (after modal)',
"""    <div class="body" id="modalBody"></div>
  </div>
</div>

<script>""",
"""    <div class="body" id="modalBody"></div>
  </div>
</div>

<!-- Mobile filter sheet (P2-20): the desktop toolbar's filters in a
     bottom sheet at ≤640px. #filterSheetBody is filled by renderResults
     with the same controls the toolbar holds — one state, two
     presentations. Filters apply the moment they are tapped; "Show
     results" only closes the sheet, it never applies anything. -->
<div class="filter-sheet" id="filterSheet" role="dialog" aria-modal="true" aria-label="Filters and sort">
  <button type="button" class="fs-scrim" data-filter-sheet-close aria-label="Close filters"></button>
  <div class="fs-panel rise" id="filterSheetPanel">
    <div class="fs-handle" id="filterSheetHandle" aria-hidden="true"></div>
    <div class="fs-head">
      <h2 id="filterSheetTitle" tabindex="-1">Filters &amp; sort</h2>
      <button type="button" class="fs-close" data-filter-sheet-close aria-label="Close filters panel">×</button>
    </div>
    <div class="fs-body" id="filterSheetBody"></div>
    <button type="button" class="fs-show" data-filter-sheet-close>Show results</button>
  </div>
</div>

<script>"""))

# 3. Methodology: Performance budget paragraph (brief §4 exact copy,
#    numbers from perf-measurement.json 2026-12-27) before the ledger.
EDITS.append(('methodology Performance budget paragraph (static last-known copy)',
"""  <!-- Public verification ledger: static last-known values (26 Dec 2026) render""",
"""  <p class="perf-budget" id="perfBudget"><b>Performance budget.</b> Our homepage must load in under 1.5 MB total, measured cold on a Moto G Power over Slow 4G. Last measured 27 Dec 2026: 9.28 MB cold, 0.76 MB repeat — currently 9.28 MB, over budget; the fix is the search-index split (P1-12). We count everything the page fetches, including the tool catalog in the background — a budget that ignored it would be a lie. If a change would push the homepage over budget, it doesn&rsquo;t ship until something else gets smaller.</p>
  <!-- Public verification ledger: static last-known values (26 Dec 2026) render"""))

# 4. state: sheetOpen:false.
EDITS.append(('state.sheetOpen',
"""let state={query:'',result:null,sort:'best',price:'all',freeOnly:false,platforms:[],compareOpen:false,showAllOpen:false,savedView:false,demo:true};""",
"""let state={query:'',result:null,sort:'best',price:'all',freeOnly:false,platforms:[],compareOpen:false,showAllOpen:false,savedView:false,sheetOpen:false,demo:true};"""))

# 5. runSearch: reset sheetOpen on query change (same rule as compareOpen).
EDITS.append(('runSearch resets sheetOpen on query change',
"""if(query!==state.query){state.price='all';state.freeOnly=false;state.platforms=[];state.compareOpen=false;state.showAllOpen=false;$('#freeToggle').setAttribute('aria-pressed','false');}""",
"""if(query!==state.query){state.price='all';state.freeOnly=false;state.platforms=[];state.compareOpen=false;state.showAllOpen=false;state.sheetOpen=false;$('#freeToggle').setAttribute('aria-pressed','false');}"""))

# 6. renderSaved: the Saved view never shows the sheet.
EDITS.append(('renderSaved closes the sheet',
"""function renderSaved(){
  const items=TOOLS.filter(t=>saved.has(t.url));""",
"""function renderSaved(){
  state.sheetOpen=false;refillSheetBody('');syncFilterSheet(); /* P2-20: the Saved view never shows the sheet */
  const items=TOOLS.filter(t=>saved.has(t.url));"""))

# 7. renderResults: shared filter strings (sortSeg / sheetBtn / sheetFilters).
EDITS.append(('renderResults shared filter strings',
"""  const shown=applyPlatformFilter(r,state.platforms);
  /* The demo title is re-synced here (same construction as runSearch)""",
"""  const shown=applyPlatformFilter(r,state.platforms);
  /* P2-20: one state, two presentations. sortSeg + chips + platformHtml
     are the toolbar's filters; the sheet body is filled from the same
     strings (sheetFilters), so the sheet can never lag desktop by a
     filter. The trigger label mirrors the app: active price / sort /
     platform state, and it renders only in the results view — never
     in the empty state (count===0) and never in the Saved view. */
  const sortSeg='<span class="sortseg" role="group" aria-label="Sort results"><button type="button" data-sort="best" aria-pressed="'+(state.sort==='best')+'">Best match</button><button type="button" data-sort="most-voted" aria-pressed="'+(state.sort==='most-voted')+'">Most voted</button></span>';
  const sheetBtn='<button type="button" class="filter-sheet-btn" data-filter-sheet aria-haspopup="dialog">Filters &amp; sort'+(state.price==='free'?' · Actually free':'')+(state.sort==='most-voted'?' · Most voted':'')+(state.platforms.length?' · '+state.platforms.length+' platform'+(state.platforms.length===1?'':'s'):'')+'</button>';
  const sheetFilters=sortSeg+chips+platformHtml(r);
  /* The demo title is re-synced here (same construction as runSearch)"""))

# 8. renderResults empty state (count===0): keep the sheet hidden.
EDITS.append(('renderResults empty state hides the sheet',
"""'</div>';
    return;
  }
  const chips=[['all','All'],['free','Actually free'],['paid','Paid'],['unverified','Pricing not verified']].map(([k,l])=>'<button type="button" class="pricechip" data-price="'+k+'" aria-pressed="'+(state.price===k)+'">'+l+'</button>').join('');""",
"""'</div>';
    refillSheetBody('');syncFilterSheet();
    return;
  }
  const chips=[['all','All'],['free','Actually free'],['paid','Paid'],['unverified','Pricing not verified']].map(([k,l])=>'<button type="button" class="pricechip" data-price="'+k+'" aria-pressed="'+(state.price===k)+'">'+l+'</button>').join('');"""))

# 9. renderResults platform-empty branch: trigger + sheet stay (needed to
#    clear the filter), refill the sheet body, sync visibility.
EDITS.append(('renderResults platform-empty branch keeps the sheet',
"""      +moreToolsHtml(state.query);
    return;
  }
  area.innerHTML='<div class="toolbar"><span class="count"><b>'+shown.count+' of '+r.total+'</b> verified tools for &ldquo;'+esc(state.query)+'&rdquo;</span>'""",
"""      +moreToolsHtml(state.query);
    refillSheetBody(sheetFilters);syncFilterSheet();
    return;
  }
  area.innerHTML='<div class="toolbar"><span class="count"><b>'+shown.count+' of '+r.total+'</b> verified tools for &ldquo;'+esc(state.query)+'&rdquo;</span>'
    +sheetBtn"""))

# 9b. Platform-empty branch toolbar: the trigger stays (the user needs
#     the sheet to clear the filter from here too).
EDITS.append(('renderResults platform-empty toolbar keeps the trigger',
"""    area.innerHTML='<div class="toolbar"><span class="count"><b>0 of '+r.total+'</b> verified tools for &ldquo;'+esc(state.query)+'&rdquo;</span>'
      +chips""",
"""    area.innerHTML='<div class="toolbar"><span class="count"><b>0 of '+r.total+'</b> verified tools for &ldquo;'+esc(state.query)+'&rdquo;</span>'
      +sheetBtn
      +chips"""))

# 10. renderResults main toolbar: sortSeg shared (was inline), trigger
#     after the count, sheet refill + sync after the rows render.
EDITS.append(('renderResults main toolbar uses sortSeg + sheetBtn',
"""  area.innerHTML='<div class="toolbar"><span class="count"><b>'+shown.count+' of '+r.total+'</b> verified tools for &ldquo;'+esc(state.query)+'&rdquo;</span>'
    +sheetBtn
    +'<span class="sortseg" role="group" aria-label="Sort results"><button type="button" data-sort="best" aria-pressed="'+(state.sort==='best')+'">Best match</button><button type="button" data-sort="most-voted" aria-pressed="'+(state.sort==='most-voted')+'">Most voted</button></span>'
    +'<button type="button" class="copybtn" id="copyAnswer">⧉ Copy answer list</button>'""",
"""  area.innerHTML='<div class="toolbar"><span class="count"><b>'+shown.count+' of '+r.total+'</b> verified tools for &ldquo;'+esc(state.query)+'&rdquo;</span>'
    +sheetBtn
    +sortSeg
    +'<button type="button" class="copybtn" id="copyAnswer">⧉ Copy answer list</button>'"""))
EDITS.append(('renderResults main branch refills the sheet body',
"""    +moreToolsHtml(state.query);
  const cb=$('#copyAnswer');""",
"""    +moreToolsHtml(state.query);
  refillSheetBody(sheetFilters);syncFilterSheet();
  const cb=$('#copyAnswer');"""))

# 11. Sheet behaviour block after the modal Escape handler.
EDITS.append(('sheet behaviour (open/close/focus/trap/drag)',
"""document.addEventListener('keydown',e=>{if(e.key==='Escape')$('#modal').classList.remove('open');});""",
"""document.addEventListener('keydown',e=>{if(e.key==='Escape')$('#modal').classList.remove('open');});

/* ---------- mobile filter sheet (P2-20) ----------
   One state, two presentations: the sheet holds the same price chips,
   sort and platform controls the toolbar holds, and taps them through
   the same delegated click handler — no second handler, no new state
   beyond state.sheetOpen (reset on query change like compareOpen).
   Filters apply the moment they are tapped; "Show results" only
   closes the sheet. No new network request: the sheet is pure
   client-side; renderResults refills its body from the same strings
   the toolbar uses. Focus returns to the trigger on close; the
   trigger is re-created by every render, so it is re-queried fresh. */
function syncFilterSheet(){
  const sh=$('#filterSheet');if(!sh)return;
  const open=!!state.sheetOpen&&!state.savedView&&!!(state.result&&state.result.count>0);
  sh.classList.toggle('open',open);
  try{document.body.style.overflow=open?'hidden':'';}catch(e){}
}
function openFilterSheet(){
  if(state.savedView||!state.result||!state.result.count)return;
  state.sheetOpen=true;syncFilterSheet();
  const t=$('#filterSheetTitle');if(t)t.focus();
}
function closeFilterSheet(){
  state.sheetOpen=false;syncFilterSheet();
  const b=document.querySelector('[data-filter-sheet]');if(b)b.focus();
}
function refillSheetBody(html){
  const body=$('#filterSheetBody');if(!body)return;
  /* A tap inside the sheet re-renders its body (same as the toolbar);
     keep focus on the equivalent control instead of dropping it. */
  let key=null;
  try{const a=document.activeElement;
    if(a&&body.contains(a)){
      for(const at of ['data-price','data-sort','data-platform']){
        const v=a.getAttribute?a.getAttribute(at):null;
        if(v){key=at+'="'+v+'"';break;}
      }
    }
  }catch(e){}
  body.innerHTML=html;
  if(key){try{const el=body.querySelector('['+key+']');if(el)el.focus();}catch(e){}}
}
document.addEventListener('keydown',e=>{
  if(!state.sheetOpen)return;
  if(e.key==='Escape'){closeFilterSheet();return;}
  if(e.key==='Tab'){
    const sh=$('#filterSheet');if(!sh)return;
    const f=sh.querySelectorAll('button');
    if(!f.length)return;
    const first=f[0],last=f[f.length-1];
    if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();}
    else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}
  }
});
/* Drag-down-to-close on the handle: > 60px down closes; a tap on the
   handle does nothing. Convenience only — backdrop, X, Escape and
   "Show results" all close too. */
(function(){
  const h=$('#filterSheetHandle');if(!h)return;
  let y0=null;
  h.addEventListener('touchstart',e=>{try{y0=e.touches[0].clientY;}catch(err){y0=null;}},{passive:true});
  h.addEventListener('touchmove',e=>{if(y0===null)return;try{if(e.touches[0].clientY-y0>60){y0=null;closeFilterSheet();}}catch(err){}},{passive:true});
  h.addEventListener('touchend',()=>{y0=null;},{passive:true});
})();"""))

# 12. Delegated click handler: open / close branches.
EDITS.append(('delegated handler sheet open/close',
"""  const pc=e.target.closest('[data-platform-clear]');
  if(pc){state.platforms=[];if(state.result)renderResults(state.result,state.demo?'demo':'search');return;}""",
"""  const pc=e.target.closest('[data-platform-clear]');
  if(pc){state.platforms=[];if(state.result)renderResults(state.result,state.demo?'demo':'search');return;}
  const fs=e.target.closest('[data-filter-sheet]');
  if(fs){openFilterSheet();return;}
  const fc=e.target.closest('[data-filter-sheet-close]');
  if(fc){closeFilterSheet();return;}"""))

# 13. Performance budget refresh (same pattern as the ledger) + call.
EDITS.append(('loadPerfBudget + renderPerfBudget',
"""  if(justLandedData)renderJustLanded(justLandedData);
}
async function loadData(){""",
"""  if(justLandedData)renderJustLanded(justLandedData);
}

/* ---------- Performance budget (P2-20) ----------
   perf-measurement.json is written by beat-taaft/perf_budget.py (repo
   script, same commit flow as the catalog). The paragraph in #methodology
   carries the last-known numbers as static copy; this refreshes them in
   the background, same pattern as the ledger — a failed fetch leaves the
   static copy in place, never an error box. Numbers are data, never
   hand-typed: the paragraph is re-rendered from the record. */
const PERF_KEY='solvefind-perf-budget-v1';
function fmtPerfMb(mb){const n=Number(mb);if(!isFinite(n))return '';return (n>=10?n.toFixed(0):n.toFixed(2))+' MB';}
function renderPerfBudget(d){
  const el=document.getElementById('perfBudget');if(!el||!d)return;
  const cold=fmtPerfMb(d.homepage_cold_mb),rep=fmtPerfMb(d.homepage_repeat_mb);
  const over=Number(d.homepage_cold_mb)>Number(d.budget_mb||1.5);
  el.innerHTML='<b>Performance budget.</b> Our homepage must load in under 1.5 MB total, measured cold on a Moto G Power over Slow 4G. Last measured '+esc(fmtLedgerDate(d.measured))+': '+cold+' cold, '+rep+' repeat'+(over?' — currently '+cold+', over budget; the fix is the search-index split (P1-12)':'')+'. We count everything the page fetches, including the tool catalog in the background — a budget that ignored it would be a lie. If a change would push the homepage over budget, it doesn&rsquo;t ship until something else gets smaller.';
}
async function loadPerfBudget(){
  let d=null;
  try{d=await fetchJson(['perf-measurement.json',REPO_RAW+'perf-measurement.json']);}
  catch(e){d=null;}
  if(d&&typeof d.homepage_cold_mb==='number'){try{localStorage.setItem(PERF_KEY,JSON.stringify({fetchedAt:Date.now(),data:d}));}catch(e){}renderPerfBudget(d);return;}
  try{
    const c=JSON.parse(localStorage.getItem(PERF_KEY)||'null');
    if(c&&c.data&&typeof c.data.homepage_cold_mb==='number'){renderPerfBudget(c.data);return;}
  }catch(e){}
}
async function loadData(){"""))
EDITS.append(('loadData calls loadPerfBudget (fire-and-forget)',
"""  loadExtended();
  loadJustLanded(); /* P1-5: background, never awaited — the Verified-5 renders first */
  return true;""",
"""  loadExtended();
  loadJustLanded(); /* P1-5: background, never awaited — the Verified-5 renders first */
  loadPerfBudget(); /* P2-20: background, same pattern — the static paragraph stands if it fails */
  return true;"""))


def node_check(html):
    import re
    blocks = re.findall(r'<script>([\s\S]*?)</script>', html)
    assert len(blocks) == 3, 'expected 3 bare script blocks, got %d' % len(blocks)
    for i, b in enumerate(blocks):
        with tempfile.NamedTemporaryFile('w', suffix='.js', delete=False) as f:
            f.write(b)
            path = f.name
        try:
            r = subprocess.run(['node', '--check', path], capture_output=True, text=True)
            assert r.returncode == 0, 'script block %d fails node --check: %s' % (i, r.stderr)
        finally:
            os.unlink(path)
    print('ok node --check: all 3 script blocks parse')


def main():
    check_only = '--check-only' in sys.argv
    with open(LIVE, encoding='utf-8') as f:
        original = f.read()
    for name, needle in CURRENCY:
        assert needle in original, 'CURRENCY FAIL: %s — %r not in live file' % (name, needle)
        print('ok currency: %s' % name)
    assert 'typeDemo' not in original, 'typeDemo must not be present in the base'
    assert original.count('data-filter-sheet') == 0, 'P2-20 already applied? data-filter-sheet found'
    assert original.count('perfBudget') == 0, 'P2-20 already applied? perfBudget found'
    text = original
    for name, old, new in EDITS:
        n = text.count(old)
        if n != 1:
            print('ANCHOR FAIL: %s — found %d (need exactly 1)' % (name, n))
            sys.exit(1)
        print('ok anchor: %s' % name)
        text = text.replace(old, new, 1)
    if check_only:
        print('All %d anchors match the live file.' % len(EDITS))
        return
    assert 'typeDemo' not in text, 'typeDemo must not be reintroduced'
    assert 'placeholder="Type your problem…' in text, 'search placeholder must stay live text'
    assert text.count('id="filterSheet"') == 1, 'exactly one sheet container'
    assert text.count('id="perfBudget"') == 1, 'exactly one perf-budget paragraph'
    assert text.count("'[data-filter-sheet]'") == 2, 'handler branch + closeFilterSheet focus query (got %d)' % text.count("'[data-filter-sheet]'")
    assert text.count('data-filter-sheet aria-haspopup') == 1, 'one trigger button template'
    assert text.count('data-filter-sheet-close') == 4, 'scrim + X + Show + handler branch (got %d)' % text.count('data-filter-sheet-close')
    assert text.count('state.sheetOpen') == 7, 'reset + sync + open + close + keydown + renderSaved + comment (got %d)' % text.count('state.sheetOpen')
    assert 'sheetOpen:false' in text, 'state literal carries sheetOpen:false'
    assert text.count('loadPerfBudget') == 3, 'definition + call site + CSS comment (got %d)' % text.count('loadPerfBudget')
    assert text.count('perf-measurement.json') == 4, 'CSS comment + JS comment + relative + raw fetch (got %d)' % text.count('perf-measurement.json')
    assert text.count("document.addEventListener('click'") == 1, 'still a single delegated click listener'
    assert text.count("document.addEventListener('keydown'") == 3, 'suggestions + modal Escape + sheet Escape/trap listeners'
    assert '9.28 MB cold, 0.76 MB repeat' in text, 'static paragraph carries the measured numbers'
    assert 'Last measured 27 Dec 2026' in text, 'static paragraph carries the measurement date'
    node_check(text)
    with open(PATCHED, 'w', encoding='utf-8') as f:
        f.write(text)
    patched_bytes = os.path.getsize(PATCHED)
    diff = difflib.unified_diff(
        original.splitlines(keepends=True), text.splitlines(keepends=True),
        fromfile='index.html (live v30, 2026-12-27)',
        tofile='index.html (P2-20 mobile bottom-sheet filters + performance budget)')
    with open(DIFF, 'w', encoding='utf-8') as f:
        f.writelines(diff)
    print('Wrote %s (%d bytes) and %s' % (PATCHED, patched_bytes, DIFF))


if __name__ == '__main__':
    main()
