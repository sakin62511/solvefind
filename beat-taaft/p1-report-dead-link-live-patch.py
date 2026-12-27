#!/usr/bin/env python3
"""P1-14 "Report dead link on every row + re-check within 24h" — patch
applier for the LIVE solvefind website artifact.

Applies the exact P1-14 website edits to a copy of the live index.html and
verifies each replacement hit exactly once. It does NOT touch the live
artifact itself: the parent applies the resulting diff through the artifact
tools (this subagent session has no artifact edit tool).

Base: the live copy at ~/workspace/ts-spaces/solvefind/index.html
(post-v30: P1-5 Just Landed, P1-6 comparison, P1-7 show-all, P1-9 platform
filters live; no typeDemo).

Scope (impl p1-14-report-dead-link-impl.md, website only):
- `Report dead link` control on every row: Verified-5 rows (rowHtml),
  detail modal, "More tools (not yet verified)" rows, the P1-6 comparison
  table's Tool cells, Just Landed feed cards, and (via rowHtml) the P1-7
  expanded rows and the Saved view. Every place a tool link is shown.
- One tap -> "Reported — we'll re-check within 24h", disabled, remembered
  per browser in localStorage `solvefind-reported-v1`. No form, no dialog,
  no sign-in, no personal data. Client velocity cap: max 10 report taps
  per minute per browser (mirrors the vote cap).
- Primary path: POST the app's `reportDeadLink` action (same /actions
  transport as P0-4 votes). APP_ORIGIN is null today, so the primary path
  is unreachable and reports queue in `solvefind-reported-pending-v1`,
  retried on the next load (one failed delivery stops that load's retry);
  entries older than 7 days are dropped (the daily sweep covers the URL
  by then). The button still shows "Reported…" immediately — the tap is
  honoured in the UI; delivery is best-effort.
- Resolution clearing: on the ledger fetch, `reportsResolved` URLs (a
  field the ledger JSON gains when the app's re-check job surfaces
  outcomes) clear the submitted state. The ledger block gains the
  "N dead links removed after visitor reports (latest: <date>)" line
  (only when the count is > 0) plus the one-sentence mechanism note
  ("a report never removes a tool by itself").
- Reports NEVER change a tool's verified state on report alone — only a
  failed re-check demotes, and that happens in the app's liveness job,
  not in this patch.

OUT OF SCOPE for this website patch (app surface, needs its own build):
- The app server: `reports` table, `reportDeadLink` / `listReports`
  actions, the reports pass in `refreshLiveness`, the admin Reports
  section, and the `reportsResolved` / `reportDead` ledger fields.
  Until those land, website reports queue locally and no re-check runs —
  the honest limit of the static surface, stated in the code comments.
  Acceptance criteria 3–6 and 8 (server-side re-check, demotion,
  abuse test, server rate limit) cannot be met by this patch alone.

Usage:
  python3 beat-taaft/p1-report-dead-link-live-patch.py [--check-only]
  # writes /tmp/solvefind-p1-14-patched.html + beat-taaft/p1-report-dead-link-live.patch
  # --check-only: verify the anchors still match the live file, apply nothing
"""
import difflib
import re
import sys

LIVE = '/home/hatch/workspace/ts-spaces/solvefind/index.html'
PATCHED = '/tmp/solvefind-p1-14-patched.html'
DIFF = '/home/hatch/workspace/solvefind/beat-taaft/p1-report-dead-link-live.patch'

EDITS = []

# 1. CSS: quiet text button, same touch target as the other row controls.
#    The .row.first / .cmp-first overrides need P1-13's --on-dark-muted
#    token — this patch applies after P1-13 in the bundle order; if it
#    ever landed first, the override would fall back to the inherited
#    colour (still readable), never to an error.
EDITS.append(('reportbtn CSS', """@media(max-width:640px){.landed-card{grid-template-columns:1fr}.landed-card .actions{grid-column:1}}""",
"""@media(max-width:640px){.landed-card{grid-template-columns:1fr}.landed-card .actions{grid-column:1}}

/* Report dead link (P1-14) — deliberately quieter than Vote/Save so it
   is not mistaken for a primary action. */
.reportbtn{border:0;background:transparent;font-size:13px;font-weight:600;color:var(--muted);padding:8px 6px;min-height:44px;text-decoration:underline;text-underline-offset:3px}
.reportbtn:hover{color:var(--ink)}
.reportbtn:disabled{color:var(--muted);text-decoration:none;cursor:default}
.reportbtn.small{min-height:32px;font-size:12px;padding:4px 2px}
.row.first .reportbtn{color:var(--on-dark-muted)}
.row.first .reportbtn:hover{color:var(--on-dark)}
.compare-table tr.cmp-first .reportbtn{color:var(--on-dark-muted)}
.compare-table tr.cmp-first .reportbtn:hover{color:var(--on-dark)}"""))

# 2. Report machinery, before handleVote (same neighbourhood as the vote
#    machinery). See the module docstring for the delivery limits.
EDITS.append(('report functions', """async function handleVote(url){""",
"""/* ---------- Report dead link (P1-14) — the second net between sweeps ----------
   One tap, no form, no sign-in, no personal data. The report only
   triggers a re-check within 24h — it never demotes a tool on its own
   (only a failed re-check does that, in the app's liveness job).
   Website reports POST the app's reportDeadLink action (same /actions
   transport as P0-4 votes). APP_ORIGIN is null today, so the primary
   path is unreachable and reports queue in localStorage for retry on
   the next load; the button still shows "Reported…" immediately. The
   queue drops entries older than 7 days (the daily sweep covers the
   URL by then). */
const REPORT_KEY='solvefind-reported-v1';
const REPORT_QUEUE_KEY='solvefind-reported-pending-v1';
let reportTimes=[];
function reportedUrls(){try{return new Set(JSON.parse(localStorage.getItem(REPORT_KEY)||'[]'));}catch(e){return new Set();}}
function markReported(url){try{const s=reportedUrls();s.add(canonicalUrl(url));localStorage.setItem(REPORT_KEY,JSON.stringify([...s]));}catch(e){}}
function isReported(url){return reportedUrls().has(canonicalUrl(url));}
function reportBtnHtml(url,small){
  if(!url)return '';
  return isReported(url)
    ?'<button type="button" class="reportbtn'+(small?' small':'')+'" data-report="'+esc(url)+'" disabled>Reported \\u2014 we\\u2019ll re-check within 24h</button>'
    :'<button type="button" class="reportbtn'+(small?' small':'')+'" data-report="'+esc(url)+'">Report dead link</button>';
}
function reportBtnState(url){
  document.querySelectorAll('[data-report]').forEach(b=>{
    if(canonicalUrl(b.getAttribute('data-report'))===canonicalUrl(url)){
      b.disabled=true;b.textContent='Reported \\u2014 we\\u2019ll re-check within 24h';
    }
  });
}
async function postReport(url,name){
  if(!APP_ORIGIN)return false;
  try{
    const ctrl=new AbortController();const timer=setTimeout(()=>ctrl.abort(),5000);
    let res;
    try{res=await fetch(String(APP_ORIGIN).replace(/\\/+$/,'')+'/actions',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'reportDeadLink',args:{url,name,browserToken:getBrowserToken()}}),signal:ctrl.signal});}finally{clearTimeout(timer);}
    return !!(res&&res.ok);
  }catch(e){return false;}
}
async function submitReport(url){
  const now=Date.now();
  reportTimes=reportTimes.filter(t=>now-t<60000);
  if(reportTimes.length>=10)return; /* client velocity cap, mirrors the vote cap */
  reportTimes.push(now);
  markReported(url);
  reportBtnState(url);
  const t=TOOLS.find(x=>x.url===url);
  const sent=await postReport(url,t?t.name:null);
  if(!sent){
    try{
      const q=JSON.parse(localStorage.getItem(REPORT_QUEUE_KEY)||'[]');
      q.push({url,name:t?t.name:null,reportedAt:new Date().toISOString()});
      localStorage.setItem(REPORT_QUEUE_KEY,JSON.stringify(q));
    }catch(e){}
  }
}
async function flushReportQueue(){
  if(!APP_ORIGIN)return;
  let q=[];
  try{q=JSON.parse(localStorage.getItem(REPORT_QUEUE_KEY)||'[]');}catch(e){q=[];}
  if(!Array.isArray(q)||!q.length)return;
  const cutoff=Date.now()-7*24*60*60*1000;
  const fresh=q.filter(x=>{try{return new Date(x.reportedAt).getTime()>cutoff;}catch(e){return false;}});
  let rest=[];
  for(let i=0;i<fresh.length;i++){
    const ok=await postReport(fresh[i].url,fresh[i].name);
    if(!ok){rest=fresh.slice(i);break;} /* one failed delivery stops this load's retry */
  }
  try{localStorage.setItem(REPORT_QUEUE_KEY,JSON.stringify(rest));}catch(e){}
}
function clearResolvedReports(d){
  const resolved=d&&Array.isArray(d.reportsResolved)?d.reportsResolved:[];
  if(!resolved.length)return;
  try{
    const s=reportedUrls();
    let changed=false;
    for(const u of resolved){if(s.delete(canonicalUrl(u)))changed=true;}
    if(changed)localStorage.setItem(REPORT_KEY,JSON.stringify([...s]));
  }catch(e){}
}
async function handleVote(url){"""))

# 3. Delegated click handler: report branch first (a report button
#    carries no data-vote / data-detail, so order is only for clarity).
EDITS.append(('click handler report branch', """document.addEventListener('click',e=>{
  const v=e.target.closest('[data-vote]');""",
"""document.addEventListener('click',e=>{
  const rp=e.target.closest('[data-report]');
  if(rp&&!rp.disabled){submitReport(rp.getAttribute('data-report'));return;}
  const v=e.target.closest('[data-vote]');"""))

# 4. Verified-5 rows (+ P1-7 expanded rows + Saved view, via rowHtml).
EDITS.append(('rowHtml report button', """    +'<button type="button" class="savebtn" data-save="'+esc(t.url)+'">'+(isSaved?'★ Saved':'☆ Save')+'</button>'
    +'</div></li>';""",
"""    +'<button type="button" class="savebtn" data-save="'+esc(t.url)+'">'+(isSaved?'★ Saved':'☆ Save')+'</button>'
    +reportBtnHtml(t.url)
    +'</div></li>';"""))

# 5. "More tools (not yet verified)" rows — the likeliest dead links.
EDITS.append(('moreTools report button', """        +'<div class="actions"><a class="visit" href="'+esc(t.url)+'" target="_blank" rel="noopener">Visit tool <span class="arr">&nearr;</span></a></div></li>').join('')+'</ol></section>';""",
"""        +'<div class="actions"><a class="visit" href="'+esc(t.url)+'" target="_blank" rel="noopener">Visit tool <span class="arr">&nearr;</span></a>'+reportBtnHtml(t.url)+'</div></li>').join('')+'</ol></section>';"""))

# 6. Comparison table Tool cells — small link under the name.
EDITS.append(('compare table report link', """    +(t.limits?'<p class="cmp-limits">Watch out: '+esc(t.limits)+'</p>':'')
    +'</td><td>'+badgeFor(t)+'</td>""",
"""    +(t.limits?'<p class="cmp-limits">Watch out: '+esc(t.limits)+'</p>':'')
    +reportBtnHtml(t.url,true)
    +'</td><td>'+badgeFor(t)+'</td>"""))

# 7. Just Landed feed cards.
EDITS.append(('landed card report button', """    +'<div class="actions"><a class="visit" href="'+esc(e.url||'')+'" target="_blank" rel="noopener">Visit tool <span class="arr">↗</span></a></div></li>';""",
"""    +'<div class="actions"><a class="visit" href="'+esc(e.url||'')+'" target="_blank" rel="noopener">Visit tool <span class="arr">↗</span></a>'+(e.url?reportBtnHtml(e.url):'')+'</div></li>';"""))

# 8. Detail modal, under the verification paragraph (after the pricing
#    line — P1-10's Details block, if present, sits above it).
EDITS.append(('modal report button', """    +pricingModalLine(t)
    +'<p style="margin-top:18px"><a class="visit" href="'+esc(t.url)+'" target="_blank" rel="noopener">Visit tool <span class="arr">↗</span></a></p>';""",
"""    +pricingModalLine(t)
    +'<p style="margin-top:14px">'+reportBtnHtml(t.url)+'</p>'
    +'<p style="margin-top:18px"><a class="visit" href="'+esc(t.url)+'" target="_blank" rel="noopener">Visit tool <span class="arr">↗</span></a></p>';"""))

# 9. loadData: retry the queued reports in the background, never awaited
#    before the Verified-5 renders.
EDITS.append(('loadData flushes report queue', """  loadExtended();
  loadJustLanded(); /* P1-5: background, never awaited — the Verified-5 renders first */""",
"""  loadExtended();
  loadJustLanded(); /* P1-5: background, never awaited — the Verified-5 renders first */
  flushReportQueue(); /* P1-14: background, never awaited — delivers queued reports when the app is reachable */"""))

# 10. Ledger: the "N dead links removed after visitor reports" line
#     (only when the count is > 0 — 0 today, so it renders nothing yet)
#     plus the mechanism sentence, always. The count line reads the
#     `reportDead` field the app's re-check job adds to the ledger JSON.
EDITS.append(('renderLedger report line', """function renderLedger(d){""",
"""function reportLedgerHtml(d){
  const rep=d.reportDead||{};
  if(!rep.count)return '';
  return '<p class="note">'+rep.count+' dead link'+(rep.count===1?'':'s')+' removed after visitor reports'+(rep.latestDate?' (latest: '+esc(fmtLedgerDate(rep.latestDate))+')':'')+'. A report only triggers a re-check \\u2014 it never removes a tool on its own.</p>';
}
function renderLedger(d){"""))
EDITS.append(('renderLedger tail', """    +'<h4>Four states, never binary</h4><ul class="ledger-states">'+states+'</ul>';""",
"""    +'<h4>Four states, never binary</h4><ul class="ledger-states">'+states+'</ul>'
    +reportLedgerHtml(d)
    +'<p class="note">A visitor report never removes a tool by itself \\u2014 it only triggers a re-check within 24 hours; only a failed re-check removes the link, and every outcome is written here.</p>';"""))

# 11. Static ledger fallback: the same mechanism sentence (no count line —
#     0 report-driven removals today, so there is nothing honest to count).
EDITS.append(('static ledger mechanism sentence', """      <li><span class="ledger-state never-checked">never-checked</span> No check yet; labelled &lsquo;Not yet verified&rsquo;, never in a Verified-5.</li>
    </ul>
  </div>""",
"""      <li><span class="ledger-state never-checked">never-checked</span> No check yet; labelled &lsquo;Not yet verified&rsquo;, never in a Verified-5.</li>
    </ul>
    <p class="note">A visitor report never removes a tool by itself — it only triggers a re-check within 24 hours; only a failed re-check removes the link, and every outcome is written here.</p>
  </div>"""))

# 12. loadLedger: clear the submitted state for reports the ledger says
#     are resolved, so a confirmed-alive tool's control returns to
#     "Report dead link" on the next render.
EDITS.append(('loadLedger clears resolved reports', """  renderLedger(d);
}""",
"""  renderLedger(d);
  clearResolvedReports(d);
}"""))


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
    assert text.count('function reportBtnHtml') == 1, 'exactly one reportBtnHtml'
    assert text.count('reportBtnHtml(') == 6, 'definition + 5 call sites (rows, more, compare, landed, modal)'
    assert text.count('data-report') == 6, '2 button templates + state query + getter + handler closest + handler getter'
    assert text.count('function submitReport') == 1, 'exactly one submitReport'
    assert text.count('function flushReportQueue') == 1, 'exactly one flushReportQueue'
    assert text.count('function clearResolvedReports') == 1, 'exactly one clearResolvedReports'
    assert text.count('function reportLedgerHtml') == 1, 'exactly one reportLedgerHtml'
    # Token-only new CSS: no colour literals in the added lines.
    added = [line for line in text.split('\n') if line not in original.split('\n')]
    for line in added:
        assert not re.search(r'#[0-9a-fA-F]{3,8}\b', line), 'colour literal in added line: %s' % line
        assert 'rgba(' not in line and 'rgb(' not in line, 'rgb literal in added line: %s' % line
    with open(PATCHED, 'w', encoding='utf-8') as f:
        f.write(text)
    diff = difflib.unified_diff(
        original.splitlines(keepends=True), text.splitlines(keepends=True),
        fromfile='index.html (live, v30)',
        tofile='index.html (P1-14 report dead link)')
    with open(DIFF, 'w', encoding='utf-8') as f:
        f.writelines(diff)
    print('Wrote %s (%d bytes) and %s' % (PATCHED, len(text), DIFF))


if __name__ == '__main__':
    main()
