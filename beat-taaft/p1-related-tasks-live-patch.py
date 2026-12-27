#!/usr/bin/env python3
"""P1-11 "Related-tasks links under results" — patch applier for the LIVE
solvefind website artifact.

Applies the exact P1-11 website edits to a copy of the live index.html and
verifies each replacement hit exactly once. It does NOT touch the live
artifact itself: the parent applies the resulting diff through the artifact
tools (this subagent session has no artifact edit tool).

Base: the live copy at ~/workspace/ts-spaces/solvefind/index.html
(post-v30: P1-5 Just Landed, P1-6 comparison, P1-7 show-all, P1-9 platform
filters live; no typeDemo).

Scope (impl p1-11-related-tasks-impl.md, website only):
- relatedProblems(r): derived from the NICHE_TILES single source (never a
  hand-written table, never TAAFT's tasks). Rule 1: same-category tiles,
  at most 3. Rule 2: exactly one cross-category neighbour from the
  RELATED_NEIGHBOUR constant. Total at most 4 links.
- Each candidate tile's query is run through the live search() at render
  time; the count shown is SolveFind's own genuine-match total
  (allGenuine.length), and a tile whose query returns an empty answer is
  excluded — never a dead end dressed as a pivot.
- The tile matching the current query (case-insensitive) is excluded; so
  is a same-category tile whose query resolves to the same category+sub
  as the answer (same job, different wording).
- Block sits after "More tools (not yet verified)", at the bottom of the
  answer. Links are data-niche buttons, so tapping one runs a new search
  exactly like a niche-tile tap (URL updates, compare/show-all reset).
- Shown only when the answer has >=1 genuine match and >=1 link survives.

LIVE-DATA DEVIATIONS from the impl (written against the 20-tile repo):
- The live bento has 27 tiles in 9 categories (P0-1 added travel,
  language, business x2, email, design "remove background", research
  "compress a pdf"). Rule 1 therefore takes the first 3 same-category
  tiles after exclusions instead of assuming exactly 4 per category.
  Categories with a single tile (travel, language, email) yield 0 Rule-1
  links and rely on the Rule-2 neighbour alone.
- RELATED_NEIGHBOUR is extended for the 4 new categories (workflow
  adjacency, same judgement-call basis as the impl's table): travel ->
  research "search for answers"; language -> research "organise my
  notes"; business -> excel "Excel formula problem"; email -> business
  "find a free CRM".
- Per-tile genuine counts are session-cached per query+TOOLS.length
  (same pattern as moreCache) so compare/show-all/platform re-renders
  do not re-run the 4 searches.

Usage:
  python3 beat-taaft/p1-related-tasks-live-patch.py [--check-only]
  # writes /tmp/solvefind-p1-11-patched.html + beat-taaft/p1-related-tasks-live.patch
  # --check-only: verify the anchors still match the live file, apply nothing
"""
import difflib
import re
import sys

LIVE = '/home/hatch/workspace/ts-spaces/solvefind/index.html'
PATCHED = '/tmp/solvefind-p1-11-patched.html'
DIFF = '/home/hatch/workspace/solvefind/beat-taaft/p1-related-tasks-live.patch'

EDITS = []

# 1. CSS: Related block — compact tile-style pills, token colours only.
EDITS.append(('related CSS (.related)', """@media(max-width:640px){.landed-card{grid-template-columns:1fr}.landed-card .actions{grid-column:1}}""",
"""@media(max-width:640px){.landed-card{grid-template-columns:1fr}.landed-card .actions{grid-column:1}}

/* Related problems (P1-11) — bottom-of-answer pivot to a neighbouring
   problem. Compact tile-style buttons; counts are SolveFind's own
   genuine-match totals, computed at render time. */
.related{margin-top:28px;border-top:2px solid var(--ink);padding-top:16px}
.related h3{font-size:clamp(1.3rem,2.6vw,1.8rem);font-weight:800;letter-spacing:-.03em;line-height:1.05;margin-top:6px}
.related-links{display:flex;flex-wrap:wrap;gap:10px;margin-top:16px}
.related-link{border:1px solid var(--hair-strong);background:var(--card);border-radius:4px;padding:14px 16px;min-height:64px;display:flex;flex-direction:column;gap:4px;text-align:left;min-width:180px;flex:1 1 200px}
.related-link:hover{border-color:var(--ink)}
.related-link b{font-size:15.5px;font-weight:700;letter-spacing:-.01em}
.related-link .mono{font-size:11.5px;color:var(--muted);letter-spacing:.06em}"""))

# 2. RELATED_NEIGHBOUR + relatedProblems + relatedHtml, right after the
#    NICHE_TILES single source. The tile list is the only list: the bento
#    and the Related block read the same NICHE_TILES.
EDITS.append(('relatedProblems + RELATED_NEIGHBOUR', """ {cat:'research',q:'compress a pdf',t:'Compress a PDF',d:'Smaller file, same document.'}
];""",
""" {cat:'research',q:'compress a pdf',t:'Compress a PDF',d:'Smaller file, same document.'}
];
/* ---------- Related problems (P1-11) — the task graph, derived ----------
   Rule 1: same-category tiles (at most 3). Rule 2: exactly one
   cross-category neighbour, fixed by workflow in RELATED_NEIGHBOUR.
   Every candidate is run through search() at render time: the count is
   SolveFind's own genuine-match total (allGenuine.length), and a tile
   whose query returns an empty answer is excluded. The current problem
   is never linked — neither by exact query match nor by a tile that
   resolves to the same category+sub as the answer. */
const RELATED_NEIGHBOUR={
  excel:{q:'summarise a pdf',t:'Summarise a document'},
  website:{q:'make a logo',t:'Make a logo'},
  video:{q:'generate an image',t:'Generate an image'},
  design:{q:'edit a video',t:'Edit a video'},
  research:{q:'Excel formula problem',t:'Excel formulas'},
  travel:{q:'search for answers',t:'Search with sources'},
  language:{q:'organise my notes',t:'Organise my notes'},
  business:{q:'Excel formula problem',t:'Excel formulas'},
  email:{q:'find a free CRM',t:'Find a free CRM'}
};
let relatedCache={q:'',n:-1,html:''};
function relatedProblems(r){
  if(!r||!r.category||!r.count)return [];
  const q0=(state.query||'').trim().toLowerCase();
  const out=[];
  const consider=tile=>{
    if(!tile)return;
    if(tile.q.trim().toLowerCase()===q0)return;
    if(out.some(o=>o.q===tile.q))return;
    let rr=null;
    try{rr=search(tile.q,{voteStore,sort:'best',freeOnly:false});}catch(e){rr=null;}
    if(!rr)return;
    const n=(rr.allGenuine?rr.allGenuine.length:rr.genuineCount)||0;
    if(n<1)return; /* never link to an honest-empty problem */
    if(r.sub&&rr.category===r.category&&rr.sub===r.sub)return; /* same job, different wording — not a pivot */
    out.push({q:tile.q,t:tile.t,cat:tile.cat,count:n});
  };
  const same=NICHE_TILES.filter(t=>t.cat===r.category);
  for(const t of same){if(out.length>=3)break;consider(t);}
  const nb=RELATED_NEIGHBOUR[r.category];
  if(nb&&out.length<4){const tile=NICHE_TILES.find(t=>t.q===nb.q);if(tile)consider(tile);}
  return out.slice(0,4);
}
function relatedHtml(r){
  if(relatedCache.q===state.query&&relatedCache.n===TOOLS.length)return relatedCache.html;
  let html='';
  const links=relatedProblems(r);
  if(links.length){
    html='<section class="related" aria-label="Related problems"><p class="eyebrow">Related problems</p><h3>Not quite it? Try a neighbouring problem.</h3><div class="related-links">'
      +links.map(l=>'<button type="button" class="related-link" data-niche="'+esc(l.q)+'"><b>'+esc(l.t)+'</b><span class="mono">'+esc(l.cat)+' \\u00b7 '+l.count+' verified tool'+(l.count===1?'':'s')+'</span></button>').join('')
      +'</div></section>';
  }
  relatedCache={q:state.query,n:TOOLS.length,html};
  return html;
}"""))

# 3. renderResults (normal branch only): Related block after More tools,
#    at the bottom of the answer. Empty answers and the Saved view never
#    reach this branch, so they never get a block.
EDITS.append(('renderResults appends relatedHtml', """    +showAllHtml(shown)
    +moreToolsHtml(state.query);""",
"""    +showAllHtml(shown)
    +moreToolsHtml(state.query)
    +relatedHtml(shown);"""))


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
    if check_only:
        print('All %d anchors match the live file.' % len(EDITS))
        return
    assert 'typeDemo' not in text, 'typeDemo must not be reintroduced'
    assert 'placeholder="Type your problem…"' in text, 'search placeholder must stay live text'
    assert text.count('function relatedProblems') == 1, 'exactly one relatedProblems'
    assert text.count('function relatedHtml') == 1, 'exactly one relatedHtml'
    assert text.count('relatedHtml(shown)') == 1, 'one call site in renderResults'
    assert text.count('RELATED_NEIGHBOUR') == 3, 'comment mention + constant + one use'
    # Token-only new CSS/JS: no colour literals in the added lines.
    added = [line for line in text.split('\n') if line not in original.split('\n')]
    for line in added:
        assert not re.search(r'#[0-9a-fA-F]{3,8}\b', line), 'colour literal in added line: %s' % line
        assert 'rgba(' not in line and 'rgb(' not in line, 'rgb literal in added line: %s' % line
    with open(PATCHED, 'w', encoding='utf-8') as f:
        f.write(text)
    diff = difflib.unified_diff(
        original.splitlines(keepends=True), text.splitlines(keepends=True),
        fromfile='index.html (live, v30)',
        tofile='index.html (P1-11 related tasks)')
    with open(DIFF, 'w', encoding='utf-8') as f:
        f.writelines(diff)
    print('Wrote %s (%d bytes) and %s' % (PATCHED, len(text), DIFF))


if __name__ == '__main__':
    main()
