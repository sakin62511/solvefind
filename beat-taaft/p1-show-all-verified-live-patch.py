#!/usr/bin/env python3
"""P1-7 "Show all verified matches" — patch applier for the LIVE solvefind website artifact.

Applies the exact P1-7 edits to a copy of the live index.html and verifies
each replacement hit exactly once (one honesty-line edit replaces all 4
occurrences by design — asserted). It does NOT touch the live artifact
itself: the parent applies the resulting diff through the artifact tools
(this subagent session has no artifact edit tool — only artifact.restore).

Base: the live copy at ~/workspace/ts-spaces/solvefind/index.html
(post-P1-6: compare toggle + table live, live v26).
NOTE: if the live artifact has moved on since this copy, the anchor
checks below fail loudly instead of applying blindly.

Usage:
  python3 beat-taaft/p1-show-all-verified-live-patch.py [--check-only]
  # writes /tmp/solvefind-p1-7-patched.html + beat-taaft/p1-show-all-verified-live.patch
  # --check-only: verify the anchors still match the live file, apply nothing

Design decisions (impl §2-§4, live divergences noted):
- VERIFIED_COUNT = 5 (default) is a parameter in the search port AND in
  repo search.js (probe-verify.js SA1-SA4 runs against the repo copy).
  Only this constant changes if the owner picks 10 — the answer becomes
  the Verified-10, the button appears only when genuine > 10, and the
  expansion still renders up to EXPANDED_RENDER_CAP = 20 (brief §2
  deviation: capping the expansion at the answer size would make the
  button a no-op). Confirm this reading in the build report.
- allGenuine is built from the LIVE port's genuine set (intent-aware,
  freeOnly/freshness-aware) with the same host dedupe as S-P11, WITHOUT
  fill backfill and WITHOUT the S-P11 backfill tools. `top` is computed
  exactly as before — the Verified-5 and its order are byte-identical
  (probe SA4 + live sim check).
- applyPriceFilter filters allGenuine by the SAME rule as results
  (isFreshFree / isFreshPaid / unverified-neither) — the button count N
  is the post-filter genuine count. freeOnly is pool-level inside
  search(), so it already restricts allGenuine.
- Expanded rows stay in best-match rank order even under Most-voted:
  allGenuine is never re-sorted by votes (votes apply to results only).
- Rank fix (required): rowHtml '0'+(i+1) rendered rank 10 as 010;
  now String(i+1).padStart(2,'0'). The compare table's own '0'+(i+1)
  is untouched — it only ever renders ranks 01-05.
- "of 5" UI strings now build from r.total (toolbar, honestyLine x4,
  demoTitle, whybox heading/count) so they follow VERIFIED_COUNT; the
  wording at the default 5 is byte-identical. The static marketing
  section "Why these 5 — and only 5." is prose, not an answer-size
  string, and is left alone.
- State: state.showAllOpen next to state.compareOpen; reset on query
  change (runSearch); preserved across sort/price/vote (re-render from
  state.result, never re-running search on toggle); auto-collapse when
  a filter drops allGenuine to <= VERIFIED_COUNT.
- Do NOT repair the P1-6 fidelity gaps (inspection e12193a0) — none of
  them are touched by this patch.
"""
import difflib
import sys

LIVE = '/home/hatch/workspace/ts-spaces/solvefind/index.html'
PATCHED = '/tmp/solvefind-p1-7-patched.html'
DIFF = '/home/hatch/workspace/solvefind/beat-taaft/p1-show-all-verified-live.patch'

EDITS = []  # (name, old, new) — old must occur exactly once
EDITS_MULTI = []  # (name, old, new, expected_count) — replace all

# 1. CSS: show-all rows + count line (same pill as the compare toggle).
EDITS.append(('show-all CSS (.showall-row/.showall-count)',
""".compare-table tr.cmp-first .cmp-tool button:hover{text-decoration-color:#F5F1E8}""",
""".compare-table tr.cmp-first .cmp-tool button:hover{text-decoration-color:#F5F1E8}

/* Show all verified matches (P1-7) — expands the Verified-5 to the full
   genuine list in the same card style, capped at 20 rendered. The
   button reuses the .compare-toggle pill; the list never widens the
   page because it is the same .rows list as the Verified-5. */
.showall-row{margin-top:14px}
.showall-count{font-family:var(--mono);font-size:12px;color:var(--muted);margin:12px 0 0}"""))

# 2. Constants: VERIFIED_COUNT + EXPANDED_RENDER_CAP next to the other
#    search constants in the port.
EDITS.append(('VERIFIED_COUNT + EXPANDED_RENDER_CAP constants',
"""const PRICING_FRESH_DAYS=7;""",
"""const PRICING_FRESH_DAYS=7;
/* P1-7: the answer size is a parameter, default 5 — if the owner picks
   10, only this changes (the answer becomes the Verified-10, the
   show-all button appears only when genuine > 10, the expansion still
   renders up to 20 — capping the expansion at the answer size would
   make the button a no-op). The render cap is a guard, not the answer
   size, and does not change with the 5-vs-10 decision. */
const VERIFIED_COUNT=5;
const EXPANDED_RENDER_CAP=20;"""))

# 3. search() port: genuine slice uses the parameter.
EDITS.append(('search() genuine slice',
"""  let top=genuine.slice(0,5);""",
"""  let top=genuine.slice(0,VERIFIED_COUNT);"""))

# 4. search() port: non-intent fill guard + slice.
EDITS.append(('search() non-intent fill guard',
"""  if(!intent&&top.length<5&&cat){""",
"""  if(!intent&&top.length<VERIFIED_COUNT&&cat){"""))
EDITS.append(('search() non-intent fill slice',
"""    top=top.concat(scored.filter(x=>x.t.category===cat&&(!freeOnly||!sub||x.t.sub===sub)&&!inTop.has(x.t.url)).slice(0,5-top.length));""",
"""    top=top.concat(scored.filter(x=>x.t.category===cat&&(!freeOnly||!sub||x.t.sub===sub)&&!inTop.has(x.t.url)).slice(0,VERIFIED_COUNT-top.length));"""))

# 5. search() port: intent fill guard + slice.
EDITS.append(('search() intent fill guard',
"""  if(intent&&top.length<5&&intent.category&&intent.sub){""",
"""  if(intent&&top.length<VERIFIED_COUNT&&intent.category&&intent.sub){"""))
EDITS.append(('search() intent fill slice',
"""    top=top.concat(scored.filter(x=>x.t.category===intent.category&&x.t.sub===intent.sub&&!inTop.has(x.t.url)).slice(0,5-top.length));""",
"""    top=top.concat(scored.filter(x=>x.t.category===intent.category&&x.t.sub===intent.sub&&!inTop.has(x.t.url)).slice(0,VERIFIED_COUNT-top.length));"""))

# 6. search() port: S-P4 empty branch gains allGenuine: [].
EDITS.append(('search() empty branch allGenuine',
"""    return{query,tokens,category:cat,sub,intent:intent?intent.label:null,ambiguous:false,count:0,total:5,genuineCount:0,filledCount:0,staleHidden,results:[]};""",
"""    return{query,tokens,category:cat,sub,intent:intent?intent.label:null,ambiguous:false,count:0,total:VERIFIED_COUNT,genuineCount:0,filledCount:0,staleHidden,results:[],allGenuine:[]};"""))

# 7. search() port: S-P11 dedupe guard + backfill break.
EDITS.append(('search() S-P11 dedupe guard',
"""    if(deduped.length<5&&cat){""",
"""    if(deduped.length<VERIFIED_COUNT&&cat){"""))
EDITS.append(('search() S-P11 backfill break',
"""        if(deduped.length>=5)break;""",
"""        if(deduped.length>=VERIFIED_COUNT)break;"""))

# 8. search() port: allGenuine — the full deduped genuine list in rank
#    order, built AFTER the S-P11 pass. Same host rule, no fill backfill,
#    no S-P11 backfill tools. `top` above is untouched.
EDITS.append(('search() allGenuine build',
"""  const genuineCount=top.filter(x=>genuineUrls.has(x.t.url)).length;""",
"""  /* P1-7: the full deduped genuine list in rank order — the "Show all
     verified matches" expansion. Same host rule as S-P11, WITHOUT fill
     backfill and WITHOUT the S-P11 backfill tools (those are fill, not
     genuine). allGenuine is never re-sorted by votes. */
  const genuineDeduped=[];
  {
    const hostOf=u=>{try{return new URL(u).hostname.replace(/^www\\./,'');}catch(e){return u;}};
    const seenHosts=new Set();
    for(const x of genuine){const h=hostOf(x.t.url);if(seenHosts.has(h))continue;seenHosts.add(h);genuineDeduped.push(x);}
  }
  const allGenuine=genuineDeduped.map(x=>({name:x.t.name,url:x.t.url,category:x.t.category,sub:x.t.sub,free:x.t.free,pricingCheckedAt:x.t.pricingCheckedAt||null,pricingUrl:x.t.pricingUrl||null,score:x.s,desc:x.t.desc,best:x.t.best,limits:x.t.limits,steps:x.t.steps||[],checked:x.t.checked,checked_at:x.t.checked_at,verified_via:x.t.verified_via,http:x.t.http,verified:x.t.verified!==false,genuine:true}));
  const genuineCount=top.filter(x=>genuineUrls.has(x.t.url)).length;"""))

# 9. search() port: final return gains allGenuine, total parameterised.
EDITS.append(('search() final return allGenuine',
"""  return{query,tokens,category:cat,sub,intent:intent?intent.label:null,ambiguous:false,count:results.length,total:5,genuineCount,filledCount:top.length-genuineCount,staleHidden,results};""",
"""  return{query,tokens,category:cat,sub,intent:intent?intent.label:null,ambiguous:false,count:results.length,total:VERIFIED_COUNT,genuineCount,filledCount:top.length-genuineCount,staleHidden,results,allGenuine};"""))

# 10. Rank fix (required): '0'+(i+1) rendered rank 10 as 010.
EDITS.append(('rowHtml rank padStart fix',
"""    +'<div class="rank"><b>0'+(i+1)+'</b></div>'""",
"""    +'<div class="rank"><b>'+String(i+1).padStart(2,'0')+'</b></div>'"""))

# 11. State: showAllOpen next to compareOpen.
EDITS.append(('state.showAllOpen',
"""let state={query:'',result:null,sort:'best',price:'all',freeOnly:false,compareOpen:false,savedView:false,demo:true};""",
"""let state={query:'',result:null,sort:'best',price:'all',freeOnly:false,compareOpen:false,showAllOpen:false,savedView:false,demo:true};"""))

# 12. showAllHtml + expanded-list builder, before renderResults().
#     Built from r.allGenuine (post-filter, best-match rank order) — no
#     new fetch, no re-sort. Shown only when genuine > VERIFIED_COUNT.
EDITS.append(('showAllHtml builder',
"""function renderResults(r,mode){""",
"""/* ---------- Show all verified matches (P1-7) ----------
   The Verified-5 stays the answer; a visitor who wants more expands to
   every genuine verified match, in best-match rank order, same card
   style (rowHtml with the rank continuing 06, 07, ...). Pure view
   state: toggling flips state.showAllOpen and re-renders
   renderResults(state.result); it never re-runs search(), never changes
   the URL, never fetches. The button lives only in renderResults()
   when r.count > 0 — never in the empty state, never in the Saved view.
   The expanded list is genuine ONLY — never fill, never unverified,
   never invented to reach a round number. At most EXPANDED_RENDER_CAP
   (20) genuine matches render in total; beyond that a count line says
   so. A second collapse affordance sits at the bottom of the list. */
function showAllHtml(r){
  const all=r.allGenuine||[];
  if(all.length<=VERIFIED_COUNT)return ''; /* nothing to expand */
  const open=state.showAllOpen;
  const label=open?('Show only the Verified '+VERIFIED_COUNT):('Show all verified matches ('+all.length+')');
  let html='<div class="showall-row"><button type="button" class="compare-toggle" data-showall-toggle aria-expanded="'+open+'" aria-controls="showAllList">'+label+'</button></div>';
  if(open){
    const extra=all.slice(VERIFIED_COUNT,EXPANDED_RENDER_CAP);
    html+='<div id="showAllList"><ol class="rows">'+extra.map((t,i)=>rowHtml(t,VERIFIED_COUNT+i)).join('')+'</ol>'
      +(all.length>EXPANDED_RENDER_CAP?'<p class="showall-count">Showing '+EXPANDED_RENDER_CAP+' of '+all.length+' verified matches</p>':'')
      +'<div class="showall-row"><button type="button" class="compare-toggle" data-showall-toggle aria-expanded="true" aria-controls="showAllList">Show only the Verified '+VERIFIED_COUNT+' \\u2191</button></div></div>';
  }
  return html;
}
function renderResults(r,mode){"""))

# 13. renderResults(): show-all button after the whybox, before
#     moreToolsHtml (the "More tools" section stays below, unchanged).
EDITS.append(('renderResults inserts showAllHtml after whybox',
"""    +moreToolsHtml(state.query);
  const cb=$('#copyAnswer');""",
"""    +showAllHtml(r)
    +moreToolsHtml(state.query);
  const cb=$('#copyAnswer');"""))

# 14. whybox heading + "All five" condition follow the parameter
#     (wording at the default 5 is byte-identical).
EDITS.append(('whybox heading parameterised',
"""(r.count===5?'5':r.count)""",
"""(r.count===VERIFIED_COUNT?VERIFIED_COUNT:r.count)"""))
EDITS.append(('whybox All-five condition parameterised',
"""(r.count===5?'All five are exact matches.'""",
"""(r.count===VERIFIED_COUNT?'All five are exact matches.'"""))

# 15b. honestyLine count<5 boundary is an answer-size comparison, not
#      prose — it follows the parameter too (the "fewer than 5 exact
#      matches" sentence inside the whybox is prose and stays as is).
EDITS.append(('honestyLine count<5 boundary parameterised',
"""  if(r.count<5)return '<span class="honesty">Showing <b>'+r.count+' of 5</b> verified tools — '+r.count+' exact match'+(r.count===1?'':'es')+'. Only '+r.count+' verified tool'+(r.count===1?'':'s')+' genuinely do'+(r.count===1?'es':'')+' this, so no filler is added.</span>';""",
"""  if(r.count<VERIFIED_COUNT)return '<span class="honesty">Showing <b>'+r.count+' of 5</b> verified tools — '+r.count+' exact match'+(r.count===1?'':'es')+'. Only '+r.count+' verified tool'+(r.count===1?'':'s')+' genuinely do'+(r.count===1?'es':'')+' this, so no filler is added.</span>';"""))

# 15. honestyLine "of 5" x4 — build from r.total (replace-all, asserted).
EDITS_MULTI.append(('honestyLine "of 5" -> "of "+r.total (x4)',
""" of 5</b> verified tools — """,
""" of '+r.total+'</b> verified tools — """, 4))

# 16. toolbar "of 5" builds from r.total.
EDITS.append(('toolbar "of 5" -> r.total',
"""  area.innerHTML='<div class="toolbar"><span class="count"><b>'+r.count+' of 5</b> verified tools for &ldquo;'+esc(state.query)+'&rdquo;</span>'""",
"""  area.innerHTML='<div class="toolbar"><span class="count"><b>'+r.count+' of '+r.total+'</b> verified tools for &ldquo;'+esc(state.query)+'&rdquo;</span>'"""))

# 17. demoTitle "5 verified answers" follows the parameter.
EDITS.append(('demoTitle parameterised',
"""  demoTitle.innerHTML='<span class="q">&ldquo;'+esc(query)+'&rdquo;</span> <span class="g">→ '+(shownN===5&&state.price==='all'?'5 verified answers.':shownN+' verified answer'+(shownN===1?'':'s')+'.')+'</span>';""",
"""  demoTitle.innerHTML='<span class="q">&ldquo;'+esc(query)+'&rdquo;</span> <span class="g">→ '+(shownN===VERIFIED_COUNT&&state.price==='all'?VERIFIED_COUNT+' verified answers.':shownN+' verified answer'+(shownN===1?'':'s')+'.')+'</span>';"""))

# 18. applyPriceFilter must also filter allGenuine by the SAME rule
#     (fresh-free / fresh-paid / unverified-neither) — the button count
#     N is the post-filter genuine count.
EDITS.append(('applyPriceFilter filters allGenuine',
"""function applyPriceFilter(r){
  if(state.price==='all')return r;
  const keep=r.results.filter(t=>state.price==='free'?isFreshFree(t):state.price==='paid'?isFreshPaid(t):t.free!==true&&t.free!==false);
  return Object.assign({},r,{results:keep,count:keep.length});
}""",
"""function applyPriceFilter(r){
  if(state.price==='all')return r;
  const keepRule=t=>state.price==='free'?isFreshFree(t):state.price==='paid'?isFreshPaid(t):t.free!==true&&t.free!==false;
  const keep=r.results.filter(keepRule);
  const keepGenuine=(r.allGenuine||[]).filter(keepRule);
  return Object.assign({},r,{results:keep,count:keep.length,allGenuine:keepGenuine});
}"""))

# 19a. runSearch(): a QUERY change closes the expansion (next to the
#      existing compareOpen reset).
EDITS.append(('runSearch resets showAllOpen on query change',
"""  if(query!==state.query){state.price='all';state.freeOnly=false;state.compareOpen=false;$('#freeToggle').setAttribute('aria-pressed','false');}""",
"""  if(query!==state.query){state.price='all';state.freeOnly=false;state.compareOpen=false;state.showAllOpen=false;$('#freeToggle').setAttribute('aria-pressed','false');}"""))

# 19b. runSearch(): auto-collapse if a filter change drops allGenuine
#      to <= VERIFIED_COUNT (no orphan expanded rows under a button
#      that no longer exists).
EDITS.append(('runSearch auto-collapses when allGenuine <= VERIFIED_COUNT',
"""  state.result=shown; /* P1-6: last shown answer — the compare toggle re-renders from this, never re-runs search() */""",
"""  state.result=shown; /* P1-6: last shown answer — the compare toggle re-renders from this, never re-runs search() */
  if(state.showAllOpen&&(!shown.allGenuine||shown.allGenuine.length<=VERIFIED_COUNT))state.showAllOpen=false; /* P1-7: auto-collapse when a filter leaves <= VERIFIED_COUNT genuine */"""))

# 20. Delegated click handler: [data-showall-toggle] branch. Same single
#     document listener — no second global click listener is added.
EDITS.append(('delegated [data-showall-toggle] branch',
"""  const cmp=e.target.closest('[data-compare-toggle]');
  if(cmp){state.compareOpen=!state.compareOpen;if(state.result)renderResults(state.result,state.demo?'demo':'search');return;}""",
"""  const cmp=e.target.closest('[data-compare-toggle]');
  if(cmp){state.compareOpen=!state.compareOpen;if(state.result)renderResults(state.result,state.demo?'demo':'search');return;}
  const sa=e.target.closest('[data-showall-toggle]');
  if(sa){state.showAllOpen=!state.showAllOpen;if(state.result)renderResults(state.result,state.demo?'demo':'search');return;}"""))


def main():
    check_only = '--check-only' in sys.argv
    with open(LIVE, encoding='utf-8') as f:
        original = f.read()
    text = original
    for name, old, new in EDITS:
        n = text.count(old)
        if n != 1:
            print('ANCHOR FAIL: %s — found %d (need exactly 1)' % (name, n))
            sys.exit(1)
        print('ok anchor: %s' % name)
        text = text.replace(old, new, 1)
    for name, old, new, want in EDITS_MULTI:
        n = text.count(old)
        if n != want:
            print('ANCHOR FAIL: %s — found %d (need exactly %d)' % (name, n, want))
            sys.exit(1)
        print('ok anchor: %s (x%d)' % (name, n))
        text = text.replace(old, new)
    if check_only:
        print('All %d anchors (+%d multi) match the live file.' % (len(EDITS), len(EDITS_MULTI)))
        return
    assert 'typeDemo' not in text, 'typeDemo must not be reintroduced'
    assert 'placeholder="Type your problem…"' in text, 'search placeholder must stay live text'
    assert text.count('id="just-landed"') == 1, 'exactly one Just Landed section'
    assert text.count('data-compare-toggle') == 2, 'one compare toggle button + one handler branch'
    assert text.count('data-showall-toggle') == 3, 'two show-all buttons (top + bottom) + one handler branch'
    assert text.count('genuine:genuineUrls.has(x.t.url)') == 1, 'genuine flag still added once in the port'
    assert text.count("document.addEventListener('click'") == 1, 'still a single delegated click listener'
    assert text.count('VERIFIED_COUNT') >= 20, 'parameter used across search + render (got %d)' % text.count('VERIFIED_COUNT')
    assert text.count('EXPANDED_RENDER_CAP') == 5, 'cap constant: definition + constants comment + showAllHtml comment + slice + count line (got %d)' % text.count('EXPANDED_RENDER_CAP')
    assert text.count('showAllHtml') == 2, 'one definition + one call site (got %d)' % text.count('showAllHtml')
    assert text.count('state.showAllOpen') == 7, 'state init + showAllHtml read + query reset + auto-collapse + toggle flip x2 + comment (got %d)' % text.count('state.showAllOpen')
    assert text.count('allGenuine') == 9, 'allGenuine: empty branch + build comment + build const + return + showAllHtml code + filter comment + filter code + filter return + auto-collapse x2 (got %d)' % text.count('allGenuine')
    # Rank fix: rowHtml's old '<b>0'+(i+1) is gone; the only remaining
    # 0'+(i+1) is the compare table (ranks 01-05 only).
    assert text.count("'<b>0'+(i+1)") == 0, 'rowHtml rank must use padStart now'
    assert text.count("0'+(i+1)") == 1, 'only the compare-table rank keeps 0+(i+1) (got %d)' % text.count("0'+(i+1)")
    assert 'padStart(2,' in text, 'rowHtml rank uses padStart'
    assert 'Show all verified matches (' in text, 'button label present'
    assert 'Show only the Verified ' in text, 'collapse label present'
    assert 'Showing ' in text and 'verified matches</p>' in text, 'count line present'
    assert text.count(' of 5</b>') == 0, 'no literal "of 5" left in answer-size strings'
    assert text.count('r.count<5') == 0, 'no literal count<5 boundary left'
    assert text.count('genuine.slice(0,5)') == 0 and text.count('slice(0,5-top.length)') == 0, 'no literal-5 answer slice left in the search port (Just Landed entries.slice(0,5) and EXAMPLES.slice(0,5) are unrelated and stay)'
    assert text.count('total:5,') == 0, 'no literal total:5 left'
    assert text.count('showall-count') == 2, 'count-line CSS + one usage'
    with open(PATCHED, 'w', encoding='utf-8') as f:
        f.write(text)
    diff = difflib.unified_diff(
        original.splitlines(keepends=True), text.splitlines(keepends=True),
        fromfile='index.html (live, 2026-12-26 post-P1-6 v26)',
        tofile='index.html (P1-7 Show all verified matches)')
    with open(DIFF, 'w', encoding='utf-8') as f:
        f.writelines(diff)
    print('Wrote %s (%d bytes) and %s' % (PATCHED, len(text), DIFF))


if __name__ == '__main__':
    main()
