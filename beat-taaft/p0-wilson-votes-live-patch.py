#!/usr/bin/env python3
"""P0-4 Wilson votes — patch applier for the LIVE solvefind website artifact.

Applies the exact P0-4 edits to a copy of the live index.html and verifies
each replacement hit exactly once. It does NOT touch the live artifact
itself: the parent applies the resulting diff through the artifact tools
(this subagent session has no artifact edit tool — only artifact.restore).

Usage:
  python3 beat-taaft/p0-wilson-votes-live-patch.py [--check-only]
  # writes /tmp/solvefind-p0-4-patched.html + beat-taaft/p0-wilson-votes-live.patch
  # --check-only: verify the anchors still match the live file, apply nothing
"""
import difflib
import sys

LIVE = '/home/hatch/workspace/ts-spaces/solvefind/index.html'
PATCHED = '/tmp/solvefind-p0-4-patched.html'
DIFF = '/home/hatch/workspace/solvefind/beat-taaft/p0-wilson-votes-live.patch'

EDITS = []

# 1. Inline search vote block: Wilson pick + Wilson most-voted sort.
EDITS.append(('inline search vote block (Wilson pick/sort)', '''  const voteStore=opts.voteStore||null;
  if(voteStore){
    results.forEach(r=>{r.votes=voteStore.count(r.url);});
    const voted=results.filter(r=>r.votes>0);
    if(voted.length){
      const pick=voted.reduce((a,b)=>(b.votes>a.votes?b:a),voted[0]);
      pick.communityPick=true;
    }
    if(opts.sort==='most-voted'){
      results=results.map((r,i)=>({r,i})).sort((a,b)=>b.r.votes-a.r.votes||a.i-b.i).map(x=>x.r);
    }
  }''', '''  const voteStore=opts.voteStore||null;
  if(voteStore){
    /* P0-4: rank by the Wilson lower bound, display the raw count. */
    const wilsonOf=voteStore.wilson?(u=>voteStore.wilson(u)):(u=>wilsonLower(voteStore.count(u)));
    results.forEach(r=>{r.votes=voteStore.count(r.url);});
    const voted=results.filter(r=>r.votes>0);
    if(voted.length){
      const pick=voted.reduce((a,b)=>(wilsonOf(b.url)>wilsonOf(a.url)?b:a),voted[0]);
      pick.communityPick=true;
    }
    if(opts.sort==='most-voted'){
      results=results.map((r,i)=>({r,i})).sort((a,b)=>wilsonOf(b.r.url)-wilsonOf(a.r.url)||a.i-b.i).map(x=>x.r);
    }
  }'''))

# 2. Votes port block: wilsonLower + map-branch base + store (wilson,
#    setBase/setBaseUrl/setVoted, velocity cap) + Wilson pick/sort/board
#    + live fetch/post helpers. Replaces baseFromVotesJson..leaderboard.
EDITS.append(('votes port block (Wilson + live helpers)', """function baseFromVotesJson(tools,votesJson){const base={};const arr=(votesJson&&votesJson.tools)||[];arr.forEach((n,i)=>{if(tools[i]&&n)base[tools[i].url]=n;});return base;}""",
"""function wilsonLower(votes,z){z=z||1.96;const up=votes+1,n=votes+2,p=up/n,z2=z*z;return(p+z2/(2*n)-z*Math.sqrt((p*(1-p))/n+z2/(4*n*n)))/(1+z2/n);}
function baseFromVotesJson(tools,votesJson){const base={};if(votesJson&&votesJson.votes&&typeof votesJson.votes==='object'){for(const k of Object.keys(votesJson.votes)){if(votesJson.votes[k])base[k]=votesJson.votes[k];}return base;}const arr=(votesJson&&votesJson.tools)||[];arr.forEach((n,i)=>{if(tools[i]&&n)base[tools[i].url]=n;});return base;}"""))

EDITS.append(('createVoteStore (wilson/setBase/cap)', """function createVoteStore(baseByUrl,storage){const base=baseByUrl||{};const store=storage||defaultStorage();let voted=new Set(store.get().filter(u=>typeof u==='string'));function save(){store.set([...voted]);}return{count(url){return(base[url]||0)+(voted.has(url)?1:0);},hasVoted(url){return voted.has(url);},toggle(url){if(voted.has(url))voted.delete(url);else voted.add(url);save();return this.count(url);},votedUrls(){return[...voted];},totalVotes(){return Object.values(base).reduce((a,b)=>a+b,0)+voted.size;}};}""",
"""function createVoteStore(baseByUrl,storage){let base=baseByUrl||{};const store=storage||defaultStorage();let voted=new Set(store.get().filter(u=>typeof u==='string'));let toggleTimes=[],capHitAt=0;function save(){store.set([...voted]);}return{count(url){return(base[url]||0)+(voted.has(url)?1:0);},wilson(url){return wilsonLower(this.count(url));},hasVoted(url){return voted.has(url);},setBase(nb){base=nb||{};},setBaseUrl(url,n){base[url]=n;},setVoted(url,on){if(on)voted.add(url);else voted.delete(url);save();return this.count(url);},toggle(url){const now=Date.now();toggleTimes=toggleTimes.filter(t=>now-t<60000);if(toggleTimes.length>=10){capHitAt=now;return null;}toggleTimes.push(now);if(voted.has(url))voted.delete(url);else voted.add(url);save();return this.count(url);},capHitRecently(){return Date.now()-capHitAt<10000;},votedUrls(){return[...voted];},totalVotes(){return Object.values(base).reduce((a,b)=>a+b,0)+voted.size;}};}"""))

EDITS.append(('communityPick/sortMostVoted/leaderboard (Wilson)', """function communityPick(results,voteStore){let pick=null,best=0;for(const r of results){const v=voteStore.count(r.url);if(v>best){best=v;pick=r;}}return pick;}
function sortMostVoted(results,voteStore){return results.map((r,i)=>({r,i})).sort((a,b)=>voteStore.count(b.r.url)-voteStore.count(a.r.url)||a.i-b.i).map(x=>x.r);}
function leaderboard(tools,voteStore,n){n=n||10;return tools.map(t=>({name:t.name,url:t.url,category:t.category,votes:voteStore.count(t.url)})).filter(x=>x.votes>0).sort((a,b)=>b.votes-a.votes||a.name.localeCompare(b.name)).slice(0,n);}""",
"""function communityPick(results,voteStore){let pick=null,best=-1;for(const r of results){const v=voteStore.count(r.url);if(v===0)continue;const w=voteStore.wilson?voteStore.wilson(r.url):wilsonLower(v);if(w>best){best=w;pick=r;}}return pick;}
function sortMostVoted(results,voteStore){const w=voteStore.wilson?(u=>voteStore.wilson(u)):(u=>wilsonLower(voteStore.count(u)));return results.map((r,i)=>({r,i})).sort((a,b)=>w(b.r.url)-w(a.r.url)||a.i-b.i).map(x=>x.r);}
function leaderboard(tools,voteStore,n){n=n||10;const w=voteStore.wilson?(u=>voteStore.wilson(u)):(u=>wilsonLower(voteStore.count(u)));return tools.map(t=>({name:t.name,url:t.url,category:t.category,votes:voteStore.count(t.url)})).filter(x=>x.votes>0).sort((a,b)=>w(b.url)-w(a.url)||a.name.localeCompare(b.name)).slice(0,n);}
/* P0-4 live vote read/write (mode A). APP_ORIGIN is null until the app's
   public origin is recorded (spec §6 Q1); with no origin every call below
   returns null and the site stays in synced mode. The deployed app worker
   sends no Access-Control-Allow-Origin headers, so a cross-origin read
   fails until the platform allows the website's origin — fallback (B)
   stands. Action names are the app's real ones: signalCounts (read) and
   toggleVote (write, args {toolId, browserToken}). Live mode also needs
   signalCounts entries to carry the tool id — they don't yet. */
const SERVER_VOTES_KEY='sf-server-votes',BROWSER_TOKEN_KEY='sf-browser-token';
let _svMem=null,_svMemAt=0;
async function fetchServerVotes(appOrigin){if(!appOrigin)return null;const now=Date.now();if(_svMem&&now-_svMemAt<300000)return _svMem;try{const c=JSON.parse(localStorage.getItem(SERVER_VOTES_KEY)||'null');if(c&&now-(c.fetchedAt||0)<=300000&&c.data){_svMem=c.data;_svMemAt=now;return c.data;}}catch(e){}try{const ctrl=new AbortController();const timer=setTimeout(()=>ctrl.abort(),5000);let res;try{res=await fetch(String(appOrigin).replace(/\\/+$/,'')+'/actions',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'signalCounts',args:{}}),signal:ctrl.signal});}finally{clearTimeout(timer);}if(!res||!res.ok)return null;const j=await res.json();const d=j&&j.data?j.data:j;if(!d||!Array.isArray(d.counts))return null;const byUrl={};let hasToolId=false;for(const x of d.counts){if(!x||!x.url)continue;byUrl[x.url]={votes:x.votes||0,saves:x.saves||0,slug:x.slug||null,toolId:x.id||null};if(x.id)hasToolId=true;}const out={byUrl,totalVotes:d.totalVotes||0,totalSaves:d.totalSaves||0,generatedAt:d.generatedAt||null,hasToolId};_svMem=out;_svMemAt=now;try{localStorage.setItem(SERVER_VOTES_KEY,JSON.stringify({fetchedAt:now,data:out}));}catch(e){}return out;}catch(e){return null;}}
function getBrowserToken(){try{let t=localStorage.getItem(BROWSER_TOKEN_KEY);if(!t){const b=new Uint8Array(24);if(window.crypto&&crypto.getRandomValues)crypto.getRandomValues(b);else for(let i=0;i<b.length;i++)b[i]=Math.floor(Math.random()*256);t=Array.from(b,x=>x.toString(16).padStart(2,'0')).join('');localStorage.setItem(BROWSER_TOKEN_KEY,t);}return t;}catch(e){return null;}}
async function postServerVote(appOrigin,toolId,browserToken){if(!appOrigin||!toolId||!browserToken)return null;try{const ctrl=new AbortController();const timer=setTimeout(()=>ctrl.abort(),5000);let res;try{res=await fetch(String(appOrigin).replace(/\\/+$/,'')+'/actions',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'toggleVote',args:{toolId,browserToken}}),signal:ctrl.signal});}finally{clearTimeout(timer);}if(!res||!res.ok)return null;const j=await res.json();const d=j&&j.data?j.data:j;if(!d||typeof d.vote_count!=='number'||typeof d.voted!=='boolean')return null;return{voted:d.voted,vote_count:d.vote_count};}catch(e){return null;}}"""))

# 3. App-state block: vote mode state + source-line updater.
EDITS.append(('vote mode state', """let voteStore=createVoteStore({});
let saved=new Set();""", """let voteStore=createVoteStore({});
/* P0-4 vote mode. APP_ORIGIN is null until the app's public origin is
   recorded (spec §6 Q1) — live mode stays dormant and the site runs in
   synced mode (votes.json), honestly labelled in the methodology. */
const APP_ORIGIN=null;
let voteMode='synced'; /* 'live' once signalCounts answers with tool ids */
let serverVotesByUrl={};
let votesSyncDate='26 Dec 2026';
let voteFlashUrl=null,voteFlashMsg='';
function updateVoteSourceLine(){
  const el=document.getElementById('voteSourceLine');if(!el)return;
  if(voteMode==='live')el.textContent='Vote counts: live from the SolveFind app.';
  else el.textContent='Vote counts: last synced '+votesSyncDate+' — votes cast here count on this browser until the next server sync.';
}
let saved=new Set();"""))

# 4. loadData: try server votes first, fall back to votes.json.
EDITS.append(('loadData (server first, votes.json fallback)', """  let votes=null;
  if(window.SOLVEFIND_VOTES)votes=window.SOLVEFIND_VOTES;
  else votes=await fetchJson(['votes.json',REPO_RAW+'votes.json']);
  voteStore=createVoteStore(baseFromVotesJson(TOOLS,votes));""", """  let votes=null;
  if(window.SOLVEFIND_VOTES)votes=window.SOLVEFIND_VOTES;
  else votes=await fetchJson(['votes.json',REPO_RAW+'votes.json']);
  /* P0-4: live server counts first (mode A), votes.json fallback (mode B).
     Live mode engages only when signalCounts answers AND its entries carry
     a tool id (needed for the vote POST); otherwise the site stays in
     synced mode and says so in the methodology. */
  const server=await fetchServerVotes(APP_ORIGIN);
  if(server&&server.hasToolId){
    voteMode='live';
    serverVotesByUrl=server.byUrl;
    const base={};
    for(const url of Object.keys(server.byUrl))base[url]=server.byUrl[url].votes||0;
    voteStore=createVoteStore(base);
  }else{
    voteMode='synced';
    if(votes&&votes.generated)votesSyncDate=fmtLedgerDate(votes.generated);
    voteStore=createVoteStore(baseFromVotesJson(TOOLS,votes));
  }
  updateVoteSourceLine();"""))

# 5. Vote button: honest pressed-state label + flash message slot.
EDITS.append(('vote button label/flash', """    +'<button type="button" class="vote" data-vote="'+esc(t.url)+'" aria-pressed="'+voted+'" aria-label="Vote for '+esc(t.name)+'">▲ <span>'+vc+'</span> <small>'+(vc===0?'be the first':(vc===1?'vote':'votes'))+'</small></button>'""",
"""    +'<button type="button" class="vote" data-vote="'+esc(t.url)+'" aria-pressed="'+voted+'" aria-label="'+(voted?(voteMode==='live'?'Remove your vote for ':'Your vote on this browser — tap to remove it for '):'Vote for ')+esc(t.name)+'">▲ <span>'+vc+'</span> <small>'+(voteFlashUrl===t.url?esc(voteFlashMsg):(vc===0?'be the first':(vc===1?'vote':'votes')))+'</small></button>'"""))

# 6. Vote click handler: live POST path with revert, else local toggle.
EDITS.append(('vote click handler (live POST + revert)', """  const v=e.target.closest('[data-vote]');
  if(v){const url=v.getAttribute('data-vote');voteStore.toggle(url);runSearch(state.query||'Excel formula problem',{demo:state.demo});return;}""",
"""  const v=e.target.closest('[data-vote]');
  if(v){handleVote(v.getAttribute('data-vote'));return;}"""))

EDITS.append(('handleVote function', """/* ---------- events ---------- */
document.addEventListener('click',e=>{""", """/* ---------- votes: live POST when the app is reachable, local toggle otherwise ----------
   Live mode: optimistic local toggle, POST toggleVote, then reconcile the
   base from the authoritative vote_count (base = server count minus this
   browser's own vote, so the displayed count equals the server's). On ANY
   POST failure the optimistic toggle is reverted and the button says so —
   never leave a vote displayed the server didn't record. Synced mode:
   local-only toggle with the velocity cap (10/min); the pressed state
   means "your vote on this browser". */
async function handleVote(url){
  const wasVoted=voteStore.hasVoted(url);
  const r=voteStore.toggle(url);
  if(r===null){voteFlash(url,'Too many votes — wait a minute and try again.');return;}
  runSearch(state.query||'Excel formula problem',{demo:state.demo});
  if(voteMode!=='live')return;
  const entry=serverVotesByUrl[url];
  if(!entry||!entry.toolId)return; /* safety net: live mode engages only when entries carry ids */
  const res=await postServerVote(APP_ORIGIN,entry.toolId,getBrowserToken());
  if(!res){voteStore.setVoted(url,wasVoted);voteFlash(url,"Vote didn't reach the server — try again");runSearch(state.query||'Excel formula problem',{demo:state.demo});return;}
  voteStore.setBaseUrl(url,Math.max(0,res.vote_count-(res.voted?1:0)));
  /* Pressed state follows the server, not the optimistic guess. */
  voteStore.setVoted(url,res.voted);
  runSearch(state.query||'Excel formula problem',{demo:state.demo});
}
function voteFlash(url,msg){
  voteFlashUrl=url;voteFlashMsg=msg;
  runSearch(state.query||'Excel formula problem',{demo:state.demo});
  setTimeout(()=>{if(voteFlashUrl===url){voteFlashUrl=null;voteFlashMsg='';runSearch(state.query||'Excel formula problem',{demo:state.demo});}},4000);
}

/* ---------- events ---------- */
document.addEventListener('click',e=>{"""))

# 7. Copy: section-02 whybox gains the Wilson line.
EDITS.append(('section-02 whybox (Wilson line)', """and they re-order the five — they never choose which five appear.</p>""",
"""and they re-order the five — they never choose which five appear. Most voted ranks by Wilson score, so one vote can&rsquo;t crown a tool.</p>"""))

# 8. Copy: per-results whybox gains the Wilson line.
EDITS.append(('per-results whybox (Wilson line)', """No tool paid to be here — there is no paid slot to buy.</p><p class="nopay"><b>No paid placements — ever.</b></p></div>'""",
"""No tool paid to be here — there is no paid slot to buy. Most voted ranks by Wilson score, so one vote can&rsquo;t crown a tool.</p><p class="nopay"><b>No paid placements — ever.</b></p></div>'"""))

# 9. Copy: methodology gains article 4 (votes) with the source line.
EDITS.append(('methodology article 4 (votes)', """    <article><h3>3 · Pricing, stated honestly</h3><p>&ldquo;Actually free&rdquo; means a free tier was read on the vendor&rsquo;s own pricing page on the date shown on the badge. We re-read every priced tool weekly. A badge past its re-check date is shown as overdue and dropped from the free filter until it is read again.</p><span class="mono">RULE: FRESH VENDOR-PAGE READ (7 DAYS OR LESS) OR NO FREE BADGE</span></article>""",
"""    <article><h3>3 · Pricing, stated honestly</h3><p>&ldquo;Actually free&rdquo; means a free tier was read on the vendor&rsquo;s own pricing page on the date shown on the badge. We re-read every priced tool weekly. A badge past its re-check date is shown as overdue and dropped from the free filter until it is read again.</p><span class="mono">RULE: FRESH VENDOR-PAGE READ (7 DAYS OR LESS) OR NO FREE BADGE</span></article>
    <article><h3>4 · Votes, ranked honestly</h3><p>Votes are a community signal, not a verified fact — one vote per tool per browser, and they re-order the five, never choose them. &ldquo;Most voted&rdquo; ranks by Wilson score, so one vote can&rsquo;t crown a tool: a tool with 1 vote never outranks one with 95. <span id="voteSourceLine">Vote counts: last synced 26 Dec 2026 — votes cast here count on this browser until the next server sync.</span></p><span class="mono">RULE: WILSON SCORE · ONE VOTE PER TOOL PER BROWSER</span></article>"""))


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
    with open(PATCHED, 'w', encoding='utf-8') as f:
        f.write(text)
    diff = difflib.unified_diff(
        original.splitlines(keepends=True), text.splitlines(keepends=True),
        fromfile='index.html (live, 2026-12-26 17:22 UTC)',
        tofile='index.html (P0-4 Wilson votes)')
    with open(DIFF, 'w', encoding='utf-8') as f:
        f.writelines(diff)
    print('Wrote %s (%d bytes) and %s' % (PATCHED, len(text), DIFF))


if __name__ == '__main__':
    main()
