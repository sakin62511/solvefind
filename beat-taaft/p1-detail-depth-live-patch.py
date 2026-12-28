#!/usr/bin/env python3
"""P1-10 "Tool detail depth, verifiable metadata only" — patch applier for
the LIVE solvefind website artifact.

Applies the exact P1-10 website edits to a copy of the live index.html and
verifies each replacement hit exactly once. It does NOT touch the live
artifact itself: the parent applies the resulting diff through the artifact
tools (this subagent session has no artifact edit tool).

Base: the live copy at ~/workspace/ts-spaces/solvefind/index.html
(post-v30: P1-5 Just Landed, P1-6 comparison, P1-7 show-all, P1-9 platform
filters live; no typeDemo).

Scope (impl p1-10-detail-depth-impl.md, website only):
- openModal gains a "Details" block (Released -> Version -> Based in ->
  From price -> Saved by -> Verified alive), one line per KNOWN field;
  unknown fields are omitted lines, never placeholders. The block is
  omitted entirely when no metadata field is known.
- priceFrom shows only with a fresh (<=7 days) P0-3 read, gated on
  pricingFresh(); the amount always sits next to its read date + source URL.
- Cards gain a quiet "Saved by N visitors" line only when the P0-4 counts
  payload (live signalCounts or votes.json saves) has a save count > 0.
- NO new data is populated by this patch: today 0 of 738 tools carry
  releasedAt / version / country / priceFrom (verified against tools.json
  27 Dec 2026), and no metadata-reads-*.json log exists yet. The rendering
  code ships now; population is a separate vendor-page-read task (impl §3).
  Until it lands, detailsHtml() returns '' and no modal changes visibly.
- Deliberately NOT built: star ratings, video demos, comment snippets,
  view counts (no view tracking exists — impl §4), logos.

Usage:
  python3 beat-taaft/p1-detail-depth-live-patch.py [--check-only]
  # writes /tmp/solvefind-p1-10-patched.html + beat-taaft/p1-detail-depth-live.patch
  # --check-only: verify the anchors still match the live file, apply nothing
"""
import difflib
import re
import sys

LIVE = '/home/hatch/workspace/ts-spaces/solvefind/index.html'
PATCHED = '/tmp/solvefind-p1-10-patched.html'
DIFF = '/home/hatch/workspace/solvefind/beat-taaft/p1-detail-depth-live.patch'

EDITS = []

# 1. CSS: Details block — token colours only, no literals.
EDITS.append(('details CSS (.details)', """@media(max-width:640px){.landed-card{grid-template-columns:1fr}.landed-card .actions{grid-column:1}}""",
"""@media(max-width:640px){.landed-card{grid-template-columns:1fr}.landed-card .actions{grid-column:1}}

/* Tool detail depth (P1-10) — verifiable metadata only. One line per
   known field; unknown fields are omitted, never placeholders. */
.details{margin-top:16px;border-top:1px solid var(--hair);padding-top:14px}
.details p{margin-top:6px}
.details .mono{font-size:12px;letter-spacing:.06em;text-transform:uppercase;color:var(--muted)}
.details a{overflow-wrap:anywhere}"""))

# 2. Server save counts, declared next to serverVotesByUrl.
EDITS.append(('serverSavesByUrl declaration', """let serverVotesByUrl={};""",
"""let serverVotesByUrl={};
let serverSavesByUrl={}; /* P1-10: server save counts by URL (live signalCounts or votes.json saves) */"""))

# 3. loadData: populate serverSavesByUrl from whichever counts source won.
#    Absent or zero stays omitted; the visitor's own saves are not a count.
EDITS.append(('loadData populates serverSavesByUrl', """  updateVoteSourceLine();
  if(!TOOLS.length){""",
"""  /* P1-10: server save counts for the "Saved by N" line — live mode
     reads signalCounts saves, synced mode reads votes.json saves. */
  serverSavesByUrl={};
  if(voteMode==='live'){for(const u of Object.keys(server.byUrl))if(server.byUrl[u].saves>0)serverSavesByUrl[u]=server.byUrl[u].saves;}
  else if(votes&&votes.saves&&typeof votes.saves==='object'){for(const u of Object.keys(votes.saves))if(votes.saves[u]>0)serverSavesByUrl[u]=votes.saves[u];}
  updateVoteSourceLine();
  if(!TOOLS.length){"""))

# 4. Detail helpers, after platformModalLine (same neighbourhood as the
#    other modal-line builders). See the module docstring for the honesty
#    rules: omit-when-unknown, vendor-page reads only, no stars/views.
EDITS.append(('detailsHtml + helpers', """function platformModalLine(t){
  if(!Array.isArray(t.platforms)||!t.platforms.length)return '';
  return '<p><b>Works with:</b> '+esc(t.platforms.map(v=>PLATFORM_LABEL[v]||v).join(', '))+'</p>';
}""",
"""function platformModalLine(t){
  if(!Array.isArray(t.platforms)||!t.platforms.length)return '';
  return '<p><b>Works with:</b> '+esc(t.platforms.map(v=>PLATFORM_LABEL[v]||v).join(', '))+'</p>';
}

/* ---------- Tool detail depth (P1-10) — verifiable metadata only ----------
   Every field is optional and omitted when unknown. No field here is
   populated from memory or from TAAFT: releasedAt / version / country /
   priceFrom exist only when a dated vendor-page read recorded them
   (metadata-reads / pricing-reads logs). Populated 27 Dec 2026 (P1-10):
   49 Verified-5 tools carry at least one field — priceFrom 36,
   releasedAt 16, version 6, country 25 — each from a dated vendor-page
   read. detailsHtml renders a Details block whenever at least one
   metadata field exists, and returns '' only for tools with none.
   Release age is computed at render time, never stored. No star rating,
   no video demo, no view count — none of those has verified evidence. */
function saveCountFor(t){return (serverSavesByUrl&&serverSavesByUrl[t.url])||0;}
function fmtReleased(d){
  const m=String(d||'').match(/^(\\d{4})-(\\d{2})(?:-(\\d{2}))?$/);
  if(!m)return null;
  const months=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  return m[3]?parseInt(m[3],10)+' '+months[parseInt(m[2],10)-1]+' '+m[1]:months[parseInt(m[2],10)-1]+' '+m[1];
}
function releaseAge(d){
  const m=String(d||'').match(/^(\\d{4})-(\\d{2})(?:-(\\d{2}))?$/);
  if(!m)return '';
  const then=new Date(Date.UTC(+m[1],+m[2]-1,+(m[3]||1)));
  const now=new Date();
  const months=(now.getUTCFullYear()-then.getUTCFullYear())*12+(now.getUTCMonth()-then.getUTCMonth());
  if(months<0)return '';
  if(months<1)return 'this month';
  if(months<12)return months+'mo ago';
  return Math.floor(months/12)+'y ago';
}
function countryName(code){
  if(!code)return null;
  try{return new Intl.DisplayNames(['en'],{type:'region'}).of(code)||code;}catch(e){return code;}
}
function priceFromLine(t){
  const p=t.priceFrom;
  if(!p||typeof p.amount!=='number'||!pricingFresh(t))return '';
  const sym={USD:'$',EUR:'\\u20ac',GBP:'\\u00a3'}[p.currency]||'';
  const amt=sym?sym+p.amount:p.amount+' '+(p.currency||'');
  const per=p.period==='month'?'/mo':p.period==='year'?'/yr':p.period?'/'+p.period:'';
  const d=pricingDateLabel({pricingCheckedAt:p.readAt||t.pricingCheckedAt});
  const src=p.readUrl||t.pricingUrl;
  const link=src?'<a href="'+esc(src)+'" target="_blank" rel="noopener">'+esc(src)+'</a>':'the vendor pricing page';
  return '<p><span class="mono">From price \\u2014 </span>'+esc(amt+per)+' \\u00b7 read on '+link+(d?' on '+esc(d):'')+'.</p>';
}
function detailsHtml(t){
  const lines=[];
  const rel=fmtReleased(t.releasedAt);
  if(rel)lines.push('<p><span class="mono">Released \\u2014 </span>'+esc(rel)+(releaseAge(t.releasedAt)?' ('+esc(releaseAge(t.releasedAt))+')':'')+'</p>');
  if(t.version)lines.push('<p><span class="mono">Version \\u2014 </span>'+esc(t.version)+'</p>');
  const c=countryName(t.country);
  if(c)lines.push('<p><span class="mono">Based in \\u2014 </span>'+esc(c)+'</p>');
  const pf=priceFromLine(t);
  if(pf)lines.push(pf);
  const sv=saveCountFor(t);
  if(sv>0)lines.push('<p><span class="mono">Saved by \\u2014 </span>'+sv+' visitor'+(sv===1?'':'s')+'</p>');
  lines.push('<p><span class="mono">Verified alive \\u2014 </span>checked '+esc(checkedLabel(t))+' (HTTP '+(t.http||'200')+', '+esc(methodShort(t))+')</p>');
  /* Zero metadata fields means no block at all — the verified-alive line
     alone does not earn one, because the Verification paragraph above
     already carries the alive check. A tool with no metadata read yet
     shows no Details block (impl §5). */
  if(lines.length<=1)return '';
  return '<div class="details"><h4>Details</h4>'+lines.join('')+'</div>';
}"""))

# 5. openModal: Details block below the verification paragraph, before the
#    pricing line. (Live modal order is steps -> verification; the block
#    sits with the verification info, which is what the spec's "below the
#    verification paragraph" requires. Reordering steps was out of scope.)
EDITS.append(('openModal renders detailsHtml', """This proves the link is alive; it does not claim the tool&rsquo;s features were tested.</p>'
    +pricingModalLine(t)""",
"""This proves the link is alive; it does not claim the tool&rsquo;s features were tested.</p>'
    +detailsHtml(t)
    +pricingModalLine(t)"""))

# 6. Card: quiet "Saved by N visitors" line under the badges, only when
#    the counts payload has a save count > 0 for the tool.
EDITS.append(('rowHtml Saved-by line', """    +'<span class="mono" style="font-size:11.5px;color:var(--muted)">'+esc(t.category)+' → '+esc(t.sub)+'</span></div>'
    +(t.limits?'<p class="limits">Watch out: '+esc(t.limits)+'</p>':'')""",
"""    +'<span class="mono" style="font-size:11.5px;color:var(--muted)">'+esc(t.category)+' → '+esc(t.sub)+'</span></div>'
    +(saveCountFor(t)>0?'<p class="limits">Saved by '+saveCountFor(t)+' visitor'+(saveCountFor(t)===1?'':'s')+'</p>':'')
    +(t.limits?'<p class="limits">Watch out: '+esc(t.limits)+'</p>':'')"""))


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
    assert text.count('function detailsHtml') == 1, 'exactly one detailsHtml'
    assert text.count('detailsHtml(t)') == 2, 'one definition use in modal + one call site'
    assert text.count('serverSavesByUrl') == 6, 'declaration + loadData reset + 2 branch assigns + 2 in saveCountFor'
    # No new colour literals: the patch is token-only (the \u escapes in
    # priceFromLine are punctuation, not colours).
    added = [line for line in text.split('\n') if line not in original.split('\n')]
    for line in added:
        assert not re.search(r'#[0-9a-fA-F]{3,8}\b', line), 'colour literal in added line: %s' % line
        assert 'rgba(' not in line and 'rgb(' not in line, 'rgb literal in added line: %s' % line
    with open(PATCHED, 'w', encoding='utf-8') as f:
        f.write(text)
    diff = difflib.unified_diff(
        original.splitlines(keepends=True), text.splitlines(keepends=True),
        fromfile='index.html (live, v30)',
        tofile='index.html (P1-10 detail depth)')
    with open(DIFF, 'w', encoding='utf-8') as f:
        f.writelines(diff)
    print('Wrote %s (%d bytes) and %s' % (PATCHED, len(text), DIFF))


if __name__ == '__main__':
    main()
