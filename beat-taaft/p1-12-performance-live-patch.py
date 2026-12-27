#!/usr/bin/env python3
"""P1-12 Performance — patch applier for the LIVE solvefind website artifact.

Removes the 8.4 MB tools-extended.json background fetch (loadExtended) and
replaces it with per-category MiniSearch shard files + a Blob-URL Web Worker
search. The Verified-5 path is NOT touched: search() runs on the main thread
over the inlined verified pool exactly as before. Shards serve only the
"More tools (not yet verified)" section. Any shard/worker failure degrades
to the inlined-only answer — never an error box.

Applies the exact P1-12 edits to a copy of the live index.html and verifies
each replacement hit exactly once. It does NOT touch the live artifact
itself: the parent applies the resulting diff through the artifact tools.

Base: the live copy at ~/workspace/ts-spaces/solvefind/index.html (live v30).
Shards + manifest: ~/workspace/solvefind/shards/ (build-index.mjs).
Vendored MiniSearch 7.3.0 (minified, 19,014 B): beat-taaft/p1-12/vendor/.
Worker source: beat-taaft/p1-12/search-worker.js.

Usage:
  python3 beat-taaft/p1-12-performance-live-patch.py [--check-only]
  # writes /tmp/solvefind-p1-12-patched.html + beat-taaft/p1-12-performance-live.patch
  # then re-runs build-index.mjs --page on the patched copy so the manifest
  # records the real measured homepage bytes.
  # --check-only: verify the anchors still match the live file, apply nothing
"""
import difflib
import json
import subprocess
import sys

LIVE = '/home/hatch/workspace/ts-spaces/solvefind/index.html'
PATCHED = '/tmp/solvefind-p1-12-patched.html'
DIFF = '/home/hatch/workspace/solvefind/beat-taaft/p1-12-performance-live.patch'
VENDOR = '/home/hatch/workspace/solvefind/beat-taaft/p1-12/vendor/minisearch-7.3.0.min.js'
WORKER = '/home/hatch/workspace/solvefind/beat-taaft/p1-12/search-worker.js'
BUILD_INDEX = '/home/hatch/workspace/solvefind/build-index.mjs'
REPO = '/home/hatch/workspace/solvefind'

MINI = open(VENDOR, encoding='utf-8').read()
WORKER_SRC = open(WORKER, encoding='utf-8').read()
assert '</script' not in MINI, 'vendored MiniSearch must not contain </script'
assert '</script' not in WORKER_SRC, 'worker source must not contain </script'
assert 'typeDemo' not in WORKER_SRC

# The shard machinery. MINISEARCH_SRC / WORKER_SRC are JSON strings spliced
# in by .replace() below (never a template literal: the minified source
# contains backticks and ${). The worker is a Blob-URL worker: the artifact
# is a single self-contained file, so there is no same-origin
# search-worker.js to load, and a worker script fetched cross-origin from
# REPO_RAW would be blocked.
SHARD_CODE = r'''/* ---------- P1-12: MiniSearch shards + Web Worker search ----------
   The 8.4 MB tools-extended.json background fetch is gone. The not-yet-
   verified pool (34,369 tools) now ships as per-category index shards
   (build-index.mjs in the repo): compact records + a MiniSearch index
   built in the worker from those records. The homepage loads with the
   inlined verified pool only; shards load on demand, per search, and only
   the shard(s) a query needs. The Verified-5 never waits for a shard and
   never depends on one: it is computed on the main thread from the
   inlined pool exactly as before. Shards serve only the "More tools (not
   yet verified)" section (and name lookups). Any shard/worker failure
   degrades to the inlined-only answer + "More tools" from the inlined
   pool — never an error box. Shards live in the repo (shards/*.json +
   manifest.json) and are fetched relative-first with the same REPO_RAW
   fallback as the other JSON files. */
const MINISEARCH_SRC=__MINISEARCH_SRC__;
const WORKER_SRC=__WORKER_SRC__;
const SHARD_MANIFEST_URLS=['shards/manifest.json',REPO_RAW+'shards/manifest.json'];
const SHARD_KEY_PREFIX='solvefind-shard-';
let shardManifest=null,shardManifestFailed=false;
let shardMem={}; /* key -> parsed shard JSON */
let namesShardMem=null; /* [[name, shardKey, idx]] */
let shardWorker=null,shardWorkerFailed=false,shardWorkerSeq=0;
const shardWorkerPending=new Map(); /* id -> {resolve,reject} */
let shardSentToWorker=new Set(),namesSentToWorker=false;
async function sha256hex(str){
  try{
    if(!(window.crypto&&crypto.subtle))return null;
    const buf=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(str));
    return Array.from(new Uint8Array(buf),function(x){return x.toString(16).padStart(2,'0');}).join('');
  }catch(e){return null;}
}
/* Fetch a shard as raw text so the manifest sha256 is checked against the
   exact bytes served (a parse/stringify round-trip is not byte-stable). */
async function fetchShardRaw(key,info){
  const urls=info?[info.file,REPO_RAW+info.file]:['shards/'+key+'.json',REPO_RAW+'shards/'+key+'.json'];
  for(const u of urls){
    try{
      const r=await fetch(u);
      if(!r.ok)continue;
      const text=await r.text();
      if(info&&info.sha256){
        const h=await sha256hex(text);
        if(h&&h!==info.sha256){try{console.warn('shard '+key+' hash mismatch — discarding');}catch(e){}continue;}
      }
      return JSON.parse(text);
    }catch(e){}
  }
  return null;
}
async function fetchShardJson(key){
  if(shardMem[key])return shardMem[key];
  const info=shardManifest&&shardManifest.shards?shardManifest.shards[key]:null;
  if(info&&info.sha256){
    try{
      const c=JSON.parse(localStorage.getItem(SHARD_KEY_PREFIX+key+'-v1')||'null');
      if(c&&c.sha256===info.sha256&&c.data){shardMem[key]=c.data;return c.data;}
      if(c)localStorage.removeItem(SHARD_KEY_PREFIX+key+'-v1');
    }catch(e){}
  }
  const d=await fetchShardRaw(key,info);
  if(!d)return null;
  if(info&&info.sha256){
    try{localStorage.setItem(SHARD_KEY_PREFIX+key+'-v1',JSON.stringify({sha256:info.sha256,data:d}));}catch(e){}
  }
  shardMem[key]=d;return d;
}
async function loadShardManifest(){
  if(shardManifest||shardManifestFailed)return shardManifest;
  try{
    const m=await fetchJson(SHARD_MANIFEST_URLS);
    if(m&&m.shards&&m.totals){shardManifest=m;refreshTrustStatsFromManifest(m);refreshPerfLine(m);}
    else shardManifestFailed=true;
  }catch(e){shardManifestFailed=true;}
  return shardManifest;
}
function shardKeysForQuery(cat,sub){
  if(!cat)return [];
  if(cat==='research')return sub?['research-'+sub]:['research-papers','research-search','research-summarize','research-notes'];
  return [cat];
}
/* Name/tag matches across the whole unverified pool (the page's own
   nameHas/tagHas rules — authoritative here, not a worker copy). Their
   shard keys join the fetch set so a cross-category name match never
   waits for a second round trip. */
function nameMatchedShardKeys(tokens){
  if(!namesShardMem)return [];
  const out=new Set();
  for(const entry of namesShardMem){
    const helpers=nameTagHelpers({name:entry[0]});
    if(tokens.some(helpers.nameHas)||tokens.some(helpers.tagHas))out.add(entry[1]);
  }
  return Array.from(out);
}
function getShardWorker(){
  if(shardWorker||shardWorkerFailed)return shardWorker;
  try{
    if(typeof Worker==='undefined')throw new Error('no Worker');
    const blob=new Blob([MINISEARCH_SRC+'\n'+WORKER_SRC],{type:'text/javascript'});
    const w=new Worker(URL.createObjectURL(blob));
    w.onmessage=function(ev){
      const msg=ev.data||{};
      if(msg.type==='result'||msg.type==='error'){
        const p=shardWorkerPending.get(msg.id);
        if(p){shardWorkerPending.delete(msg.id);if(msg.type==='result')p.resolve(msg);else p.reject(new Error(msg.message||'worker error'));}
      }
    };
    w.onerror=function(){shardWorkerFailed=true;};
    shardWorker=w;return w;
  }catch(e){shardWorkerFailed=true;return null;}
}
function workerSearch(req){
  return new Promise(function(resolve,reject){
    const w=getShardWorker();
    if(!w){reject(new Error('no worker'));return;}
    const id=++shardWorkerSeq;
    shardWorkerPending.set(id,{resolve:resolve,reject:reject});
    try{w.postMessage(Object.assign({type:'search',id:id},req));}
    catch(e){shardWorkerPending.delete(id);reject(e);return;}
    setTimeout(function(){if(shardWorkerPending.has(id)){shardWorkerPending.delete(id);reject(new Error('worker timeout'));}},10000);
  });
}
async function transferShardToWorker(key){
  const w=getShardWorker();if(!w)return false;
  if(shardSentToWorker.has(key))return true;
  const shard=await fetchShardJson(key);if(!shard)return false;
  try{w.postMessage({type:'loadShard',key:key,shard:shard});}catch(e){return false;}
  shardSentToWorker.add(key);return true;
}
async function ensureShardsForQuery(tokens,cat,sub,intent){
  await loadShardManifest();
  const keys=shardKeysForQuery(cat,sub);
  const names=await fetchShardJson('names');
  if(names&&Array.isArray(names.names))namesShardMem=names.names;
  let routed=keys.slice();
  if(namesShardMem)routed=routed.concat(nameMatchedShardKeys(tokens).filter(function(k){return routed.indexOf(k)===-1;}));
  /* Intent lists (build-time, verbatim intent tests): the only way to
     find a tool that matches only in its description — a CV tool filed
     under design whose name never says "cv", a PDF compressor in any
     category. The list's [shardKey, idx] pairs route the shards to load;
     the records themselves are added by the worker (source d) / sync
     fallback. Without this, intent queries are silently partial. */
  let intentRecords=[];
  if(intent){
    for(const id of intentIdsFor(intent,tokens)){
      const list=await fetchIntentJson(id);
      if(list&&Array.isArray(list.records)){
        for(const pair of list.records){
          intentRecords.push(pair);
          if(routed.indexOf(pair[0])===-1)routed.push(pair[0]);
        }
      }
    }
  }
  /* Only fetch shards the manifest knows. An absent key (travel, language,
     business, email — every extended row there was already promoted into
     the inlined pool) is an empty pool, not a 404. */
  const known=routed.filter(function(k){return shardManifest&&shardManifest.shards&&shardManifest.shards[k];});
  const loaded={};
  for(const k of known){const s=await fetchShardJson(k);if(s)loaded[k]=s;}
  return {keys:known,loaded:loaded,intentRecords:intentRecords};
}
/* PDF action stems (the page's PDF_ACTIONS table is a LOCAL const inside
   detectIntent, so the stems are inlined here, same order). The worker
   carries the matching regexes; only the action ids cross the boundary.
   pdfWantedActions returns the ACTION id (first stem) for each action the
   query's tokens want — a "shrink" query wants the compress action. */
const PDF_STEMS=[['compress','shrink','reduc'],['merge','combin'],['convert'],['split'],['rotat'],['sign','signature'],['extract'],['unlock'],['protect'],['watermark'],['resize']];
function pdfWantedActions(tokens){
  const actions=[];
  for(const entry of PDF_STEMS){
    if(entry.some(function(w){return tokens.some(function(t){return t.indexOf(w)===0;});})){
      if(actions.indexOf(entry[0])===-1)actions.push(entry[0]);
    }
  }
  return actions;
}
function intentIdsFor(intent,tokens){
  if(!intent)return [];
  if(intent.id==='cv-resume')return ['cv-resume'];
  if(intent.id==='background-removal')return ['background-removal'];
  if(intent.id==='pdf-tools')return pdfWantedActions(tokens).map(function(s){return 'pdf-'+s;});
  return [];
}
let intentMem={}; /* intent id -> parsed intent list (session cache) */
async function fetchIntentJson(id){
  if(intentMem[id])return intentMem[id];
  const info=shardManifest&&shardManifest.intents&&shardManifest.intents[id];
  /* Intent lists are tiny (cv-resume 8.6 KB, pdf actions <1 KB): fetched
     fresh per session, sha-checked against the manifest when known, no
     localStorage (the browser HTTP cache covers repeats). */
  const urls=info?['shards/intent-'+id+'.json',REPO_RAW+'shards/intent-'+id+'.json']:['shards/intent-'+id+'.json'];
  for(const u of urls){
    try{
      const r=await fetch(u);if(!r.ok)continue;
      const txt=await r.text();
      const data=JSON.parse(txt);
      if(info&&info.sha256){const h=await sha256hex(txt);if(h!==info.sha256)continue;}
      if(!data||!Array.isArray(data.records))continue;
      intentMem[id]=data;return data;
    }catch(e){}
  }
  return null;
}
function workerIntent(intent,tokens){
  if(!intent)return null;
  if(intent.id==='pdf-tools')return {id:'pdf-tools',stems:pdfWantedActions(tokens)};
  return {id:intent.id};
}
function expandCandidate(c){
  return {idx:c[0],name:c[1],url:c[2],category:c[3],sub:c[4],desc:c[5]||'',best:'',source:c[6]||'',verified:false};
}
/* Main-thread twin of the worker's candidate computation (no MiniSearch):
   every record in the query's category shard(s) + name/tag matches from
   the names shard. Only the POOL comes from here — the pool goes through
   the page's moreToolsHtml scoring loop, so the ranking is the page's own. */
function syncCandidates(tokens,cat,sub,loaded,intentRecords){
  const pool=[];const seen=new Set();
  function addRec(t){if(!seen.has(t.idx)){seen.add(t.idx);pool.push(t);}}
  function expand(key,r){return {idx:r[0],name:r[1],url:r[2],category:key.indexOf('research-')===0?'research':key,sub:r[3],desc:r[4]||'',best:'',source:r[5]||'',verified:false};}
  const keys=shardKeysForQuery(cat,sub);
  for(const k of keys){const s=loaded[k];if(!s)continue;for(const r of s.tools)addRec(expand(k,r));}
  if(namesShardMem){
    for(const entry of namesShardMem){
      const helpers=nameTagHelpers({name:entry[0]});
      if(!(tokens.some(helpers.nameHas)||tokens.some(helpers.tagHas)))continue;
      const s=loaded[entry[1]];if(!s)continue;
      for(const r of s.tools){if(r[0]===entry[2]){addRec(expand(entry[1],r));break;}}
    }
  }
  /* (d) intent records: the build-time list of tools whose haystack
     passes the query's intent test. Without these, an intent query is
     silently partial in the fallback (no MiniSearch here). */
  if(intentRecords){
    for(const pair of intentRecords){
      const s=loaded[pair[0]];if(!s)continue;
      for(const r of s.tools){if(r[0]===pair[1]){addRec(expand(pair[0],r));break;}}
    }
  }
  return pool;
}
let morePending={}; /* query -> {done, pool} */
async function resolveMoreTools(query){
  if(morePending[query]&&morePending[query].done)return;
  morePending[query]={done:false,pool:null};
  try{
    const tokens=tokenize(query);
    const intent=detectIntent(tokens);
    const cat=intent?intent.category:detectCategory(tokens);
    let sub=intent?intent.sub:detectSub(cat,tokens,query.toLowerCase());
    if(!intent&&cat&&!sub){const raw=translateBangla(query.toLowerCase());if(PROBLEM_WORDS.some(function(w){return raw.indexOf(w)!==-1;}))sub=DEFAULT_SUB_ON_PROBLEM[cat]||null;}
    const ens=await ensureShardsForQuery(tokens,cat,sub,intent);
    /* Exactness gate (impl §5): the top-10 is only exact when every shard
       it could draw from actually loaded. A needed category shard (or the
       names shard, or an intent-routed shard) that failed to load hides
       "More tools" for this query instead of showing a partial list. A
       shard the manifest does not list (travel/language/business/email —
       all promoted already) is legitimately empty. A failed manifest
       fails every query. */
    const needed=shardKeysForQuery(cat,sub);
    for(const pair of ens.intentRecords){if(needed.indexOf(pair[0])===-1)needed.push(pair[0]);}
    const namesOk=!!namesShardMem;
    const catOk=needed.every(function(k){
      if(!(shardManifest&&shardManifest.shards&&shardManifest.shards[k]))return true;
      return !!ens.loaded[k];
    });
    if(!shardManifest||!namesOk||!catOk)throw new Error('shard unavailable');
    const w=getShardWorker();
    let cands=[];
    if(w){
      for(const k of Object.keys(ens.loaded)){await transferShardToWorker(k);}
      if(namesShardMem&&!namesSentToWorker){try{w.postMessage({type:'loadNames',names:namesShardMem});}catch(e){}namesSentToWorker=true;}
      const req={tokens:tokens,cat:cat,sub:sub,intent:workerIntent(intent,tokens),intentRecords:ens.intentRecords};
      let res=await workerSearch(req);
      cands=(res.candidates||[]).map(expandCandidate);
      const retryKeys=(res.needShards||[]).concat(res.missing||[]).filter(function(k,i,a){return a.indexOf(k)===i;});
      if(retryKeys.length){
        let retried=false;
        for(const k of retryKeys){if(shardManifest&&shardManifest.shards&&shardManifest.shards[k]){const s=await fetchShardJson(k);if(s){await transferShardToWorker(k);retried=true;}}}
        if(retried){res=await workerSearch(req);cands=(res.candidates||[]).map(expandCandidate);}
      }
      /* A manifest-known shard still missing after the retry means the
         top-10 cannot be exact (impl §5): fail the query instead of
         showing a partial list. Manifest-absent keys (travel etc.) are
         legitimately empty and never fail. */
      if(res.missing&&res.missing.length){
        const realMissing=res.missing.filter(function(k){return shardManifest&&shardManifest.shards&&shardManifest.shards[k];});
        if(realMissing.length)throw new Error('shard unavailable');
      }
      if(res.needShards&&res.needShards.length){
        const stillMissing=res.needShards.filter(function(k){return shardManifest&&shardManifest.shards&&shardManifest.shards[k];});
        if(stillMissing.length)throw new Error('shard unavailable');
      }
    }else{
      /* Same exactness gate for the main-thread fallback: a name-matched
         shard that failed to load would make the top-10 partial. */
      const nameKeys=nameMatchedShardKeys(tokens).filter(function(k){return shardManifest&&shardManifest.shards&&shardManifest.shards[k];});
      if(nameKeys.some(function(k){return !ens.loaded[k];}))throw new Error('shard unavailable');
      cands=syncCandidates(tokens,cat,sub,ens.loaded,ens.intentRecords);
    }
    /* Union with the 5 inlined verified:false tools (never sharded), in
       merged-catalog order — the scoring loop breaks ties by array
       position, so the order is the ranking. */
    const pool=cands.slice();
    TOOLS.forEach(function(t,i){if(t.verified===false)pool.push(Object.assign({},t,{idx:i}));});
    pool.sort(function(a,b){return a.idx-b.idx;});
    morePending[query]={done:true,pool:pool};
    if(state.query===query&&!state.savedView)refreshMoreTools();
  }catch(e){
    /* Any shard/worker failure: hide "More tools" for this query (impl §5)
       and re-render so the interim inlined-only list is replaced by
       nothing. The Verified-5 never depends on this path; console only. */
    try{console.warn('more-tools shards unavailable:',(e&&e.message)||e);}catch(e2){}
    morePending[query]={done:true,pool:null};
    if(state.query===query&&!state.savedView)refreshMoreTools();
  }
}
function refreshMoreTools(){
  if(!state.result||state.savedView)return;
  renderResults(state.result,state.demo?'demo':'search');
}
function moreToolsHtmlLive(query){
  const p=morePending[query];
  if(p&&p.done){if(p.pool)return moreToolsHtml(query,p.pool);return '';}
  if(!p)resolveMoreTools(query).catch(function(){});
  return moreToolsHtml(query);
}
function shardFingerprint(){
  return Object.keys(shardMem).sort().join(',')+'|'+(shardManifest?shardManifest.generated:'');
}
/* Trust stats from the manifest (same numbers as the static strip/logline,
   computed by build-index.mjs from the merged catalog as of 26 Dec 2026),
   applied only when the manifest arrives with sane totals — the guard
   pattern from the ledger. The static values stand until then and whenever
   the manifest fetch fails. Nothing here reads TOOLS: the merged pool no
   longer exists on the page. */
function overdueSegmentFromManifest(od){
  const count=(od&&od.count)||0;
  if(!count)return '0 free badges overdue for re-check';
  const bits=[];
  if(od.oldestDated)bits.push('last read '+pricingDateLabel({pricingCheckedAt:od.oldestDated}));
  if(od.undated)bits.push(od.undated===count?'no dated read on record':od.undated+' with no dated read on record');
  return count+' free badge'+(count===1?'':'s')+' overdue for re-check ('+bits.join('; ')+')';
}
function refreshTrustStatsFromManifest(m){
  if(!m||!m.totals)return;
  const t=m.totals;
  if(!(t.total>0&&t.alive>0&&t.alive<=t.total))return;
  const counts=$$('#trustStrip .count');
  if(counts[0])counts[0].setAttribute('data-count',String(t.total));
  if(counts[1])counts[1].setAttribute('data-count',String(t.alive));
  if(counts[2])counts[2].setAttribute('data-count',String(t.freeN));
  $$('#trustStrip .count').forEach(function(el){const target=parseInt(el.getAttribute('data-count'),10);if(!Number.isNaN(target))el.textContent=target.toLocaleString('en-US');});
  const log=$('#verifyLog');
  if(log)log.textContent='Verification log — last run 26 Dec 2026 · '+t.total.toLocaleString('en-US')+' tools listed · '+t.alive+' verified alive · '+t.pending.toLocaleString('en-US')+' not yet verified, being checked in daily batches · '+t.freeN+' actually free · '+overdueSegmentFromManifest(t.overdue)+' · '+t.paidN+' paid-only · '+t.unverN+' pricing not verified · 5 of the 738 checked tools are kept in the catalog but never badged and never in a Verified-5 (4 bot-blocked / login-gated, 1 dead site) · '+ledgerDeadCount+' dead removed (latest: '+ledgerDeadLatest+') · method: automated link check (curl, one retry) + browser fetch for bot-blocked sites. An HTTP check proves the link is alive — it does not claim the tool’s features were tested.';
}
/* Performance line: data-driven from the manifest measurement. If a later
   change pushes the homepage over the 1.5 MB budget, the paragraph says so
   with the real number — never a stale "under 1.5 MB" claim (impl §6). */
function refreshPerfLine(m){
  const el=document.getElementById('perfBudgetLine');if(!el||!m.measured)return;
  const ms=m.measured;
  if(!(ms.homepageBytes>0))return;
  const total=(ms.homepageBytes/1048576).toFixed(2)+' MB';
  const toolsTotal=(m.totals&&m.totals.total?m.totals.total:35107).toLocaleString('en-US');
  if(ms.homepageBytes<1500000){
    el.textContent='This page loads in under 1.5 MB. The verified tools ship with the page; the full '+toolsTotal+'-tool directory is searched from small index files that load only when your search needs them. Last measured '+ms.date+': '+total+' transferred, largest file '+ms.largestFile+' ('+ms.largestBytes.toLocaleString('en-US')+' B).';
  }else{
    el.textContent='This page currently loads in '+total+' — over the 1.5 MB budget. The verified tools ship with the page; the full '+toolsTotal+'-tool directory is searched from small index files that load only when your search needs them. Last measured '+ms.date+': '+total+' transferred, largest file '+ms.largestFile+' ('+ms.largestBytes.toLocaleString('en-US')+' B). The fix is queued: shrink the page until it is under budget again.';
  }
}'''
SHARD_CODE = SHARD_CODE.replace('__MINISEARCH_SRC__', json.dumps(MINI)).replace('__WORKER_SRC__', json.dumps(WORKER_SRC))

EDITS = []

# 1. Replace the whole loadExtended block (leading comment + function) with
#    the shard machinery. Big-block anchor by markers: the block is the only
#    text between the two markers, and it must contain loadExtended exactly
#    as expected — asserted in main() before replacing.
EDITS.append(('__BLOCK__loadExtended', None, SHARD_CODE))

# 2. loadData: fire the manifest loader instead of the extended fetch.
EDITS.append(('loadData calls loadShardManifest (fire-and-forget)',
              "  loadExtended();\n  loadJustLanded(); /* P1-5: background, never awaited — the Verified-5 renders first */",
              "  loadShardManifest(); /* P1-12: background, never awaited — replaces the 8.4 MB extended fetch; the Verified-5 renders first */\n  loadJustLanded(); /* P1-5: background, never awaited — the Verified-5 renders first */"))

# 3. Ledger + feed comments: the extended file is gone as a reference point.
EDITS.append(('ledger comment: manifest replaces extended file',
              "  loads in the background like tools-extended.json — never blocks first\n   paint — and only overwrites the block when the fetch actually succeeds",
              "  loads in the background like the shard manifest (P1-12) — never blocks first\n   paint — and only overwrites the block when the fetch actually succeeds"))
EDITS.append(('feed comment: manifest replaces extended file',
              "   Flip events from just-landed.json, fetched in the background like\n   tools-extended.json — never blocks first paint. The section is static",
              "   Flip events from just-landed.json, fetched in the background like\n   the shard manifest (P1-12) — never blocks first paint. The section is static"))

# 4. Trust-stats comment: the merge no longer exists; the manifest carries
#    the same totals.
EDITS.append(('trust comment: manifest, not merge',
              "/* ---------- trust stats: computed from the catalog, never hardcoded ---------- */\n/* Total = every tool listed (738 checked records + extended catalog once\n   it merges = 35,107). Verified alive = verified!==false (733 — the 5\n   checked-and-failed tools stay excluded because the inlined records win\n   the merge). The pricing split is counted across the 738 tools checked on\n   26 Dec 2026: actually free = fresh free badges only (86), stale free\n   badges are published separately as overdue (6, no dated read), paid-only\n   verdicts 21, pricing not verified 625 — 86+6+21+625=738. Pending = verified===false\n   (34,374 not yet verified = 34,369 never checked + the 5\n   checked-and-failed, disclosed in the logline below: 4 bot-blocked /\n   login-gated, 1 dead site).\n   Only recompute once the extended merge has actually succeeded: before\n   that (or if the extended fetch fails) TOOLS holds just the inlined 738,\n   and recomputing would downgrade the correct static strip/logline\n   (35,107 listed · 733 verified alive · 34,374 not yet verified) to\n   738 / 5. Leave the static values in place until extendedLoaded. */",
              "/* ---------- trust stats: from the shard manifest, never hardcoded ---------- */\n/* Total = every tool listed (738 checked records + 34,369 sharded unverified\n   = 35,107). Verified alive = verified!==false (733 — the 5\n   checked-and-failed tools stay excluded; they are inlined, never sharded).\n   The pricing split is counted across the 738 tools checked on\n   26 Dec 2026: actually free = fresh free badges only (86), stale free\n   badges are published separately as overdue (6, no dated read), paid-only\n   verdicts 21, pricing not verified 625 — 86+6+21+625=738. Pending = verified===false\n   (34,374 not yet verified = 34,369 never checked + the 5\n   checked-and-failed, disclosed in the logline below: 4 bot-blocked /\n   login-gated, 1 dead site).\n   Only repaint once the shard manifest has actually arrived: before that\n   (or if the manifest fetch fails) the static strip/logline\n   (35,107 listed · 733 verified alive · 34,374 not yet verified) stands —\n   it is the same numbers the manifest carries, computed by build-index.mjs\n   from the merged catalog as of 26 Dec 2026. Leave the static values in\n   place until the manifest arrives. */"))

# 5. overdueSegment + refreshTrustStats -> manifest-driven refresh.
#    overdueSegment was used only by refreshTrustStats (line 1694).
EDITS.append(('overdueSegment + refreshTrustStats -> manifest refresh',
              """/* Logline segment: stale free badges are counted in the open, with the
   oldest read date — the overdue count is never hidden. */
function overdueSegment(checked){
  const stale=checked.filter(isStaleFree);
  if(!stale.length)return '0 free badges overdue for re-check';
  const dated=stale.filter(t=>pricingDateLabel(t)).map(t=>t.pricingCheckedAt).sort();
  const undated=stale.length-dated.length;
  const bits=[];
  if(dated.length)bits.push('last read '+pricingDateLabel({pricingCheckedAt:dated[0]}));
  if(undated)bits.push(undated===stale.length?'no dated read on record':undated+' with no dated read on record');
  return stale.length+' free badge'+(stale.length===1?'':'s')+' overdue for re-check ('+bits.join('; ')+')';
}
function refreshTrustStats(){
  if(!extendedLoaded)return;
  const total=TOOLS.length;
  const alive=TOOLS.filter(t=>t.verified!==false);
  const checked=TOOLS.filter(t=>t.checked==='2026-12-26');
  const freeN=checked.filter(isFreshFree).length;
  const paidN=checked.filter(t=>t.free===false).length;
  const unverN=checked.filter(t=>t.free!==true&&t.free!==false).length;
  const pending=TOOLS.filter(t=>t.verified===false).length;
  const counts=$$('#trustStrip .count');
  if(counts[0])counts[0].setAttribute('data-count',String(total));
  if(counts[1])counts[1].setAttribute('data-count',String(alive.length));
  if(counts[2])counts[2].setAttribute('data-count',String(freeN));
  const log=$('#verifyLog');
  if(log)log.textContent='Verification log — last run 26 Dec 2026 · '+total.toLocaleString('en-US')+' tools listed · '+alive.length+' verified alive · '+pending.toLocaleString('en-US')+' not yet verified, being checked in daily batches · '+freeN+' actually free · '+overdueSegment(checked)+' · '+paidN+' paid-only · '+unverN+' pricing not verified · 5 of the 738 checked tools are kept in the catalog but never badged and never in a Verified-5 (4 bot-blocked / login-gated, 1 dead site) · '+ledgerDeadCount+' dead removed (latest: '+ledgerDeadLatest+') · method: automated link check (curl, one retry) + browser fetch for bot-blocked sites. An HTTP check proves the link is alive — it does not claim the tool’s features were tested.';
}""",
              """/* Logline segment from the manifest's overdue record (same wording as
   overdueSegment had — the count is never hidden). The merged pool no
   longer exists on the page, so this reads numbers, not tools. */
function overdueSegmentFromManifest(od){
  const count=(od&&od.count)||0;
  if(!count)return '0 free badges overdue for re-check';
  const bits=[];
  if(od.oldestDated)bits.push('last read '+pricingDateLabel({pricingCheckedAt:od.oldestDated}));
  if(od.undated)bits.push(od.undated===count?'no dated read on record':od.undated+' with no dated read on record');
  return count+' free badge'+(count===1?'':'s')+' overdue for re-check ('+bits.join('; ')+')';
}
function refreshTrustStatsFromManifest(m){
  if(!m||!m.totals)return;
  const t=m.totals;
  if(!(t.total>0&&t.alive>0&&t.alive<=t.total))return;
  const counts=$$('#trustStrip .count');
  if(counts[0])counts[0].setAttribute('data-count',String(t.total));
  if(counts[1])counts[1].setAttribute('data-count',String(t.alive));
  if(counts[2])counts[2].setAttribute('data-count',String(t.freeN));
  const log=$('#verifyLog');
  if(log)log.textContent='Verification log — last run 26 Dec 2026 · '+t.total.toLocaleString('en-US')+' tools listed · '+t.alive+' verified alive · '+t.pending.toLocaleString('en-US')+' not yet verified, being checked in daily batches · '+t.freeN+' actually free · '+overdueSegmentFromManifest(t.overdue)+' · '+t.paidN+' paid-only · '+t.unverN+' pricing not verified · 5 of the 738 checked tools are kept in the catalog but never badged and never in a Verified-5 (4 bot-blocked / login-gated, 1 dead site) · '+ledgerDeadCount+' dead removed (latest: '+ledgerDeadLatest+') · method: automated link check (curl, one retry) + browser fetch for bot-blocked sites. An HTTP check proves the link is alive — it does not claim the tool’s features were tested.';
}"""))

# 6. countUp comment: the manifest refreshes data-count now.
EDITS.append(('countUp comment: manifest refresh',
              "    /* Read the target fresh each frame: the background extended-catalog\n         merge updates data-count while this may still be animating. */",
              "    /* Read the target fresh each frame: the background shard-manifest\n         refresh updates data-count while this may still be animating. */"))

# 7. Boot: no refreshTrustStats call (the manifest loader repaints).
EDITS.append(('boot: drop refreshTrustStats call',
              "  const ok=await loadData();\n  if(ok)refreshTrustStats();\n  countUp();",
              "  const ok=await loadData();\n  countUp();"))

# 8. moreToolsHtml: pool parameter + shard-aware cache key. The scoring
#    loop itself is NOT touched.
EDITS.append(('moreCache gains shard fingerprint + pool length',
              "let moreCache={q:'',n:-1,html:''};",
              "let moreCache={q:'',n:-1,shards:'',plen:-1,html:''};"))
EDITS.append(('moreToolsHtml takes a pool (worker candidates)',
              "function moreToolsHtml(query){\n  if(moreCache.q===query&&moreCache.n===TOOLS.length)return moreCache.html;",
              "function moreToolsHtml(query,poolOverride){\n  if(moreCache.q===query&&moreCache.n===TOOLS.length&&moreCache.shards===shardFingerprint()&&moreCache.plen===(poolOverride?poolOverride.length:-1))return moreCache.html;"))
EDITS.append(('moreToolsHtml pool comes from the caller when given',
              "    const pool=TOOLS.filter(t=>t.verified===false);",
              "    const pool=poolOverride||TOOLS.filter(t=>t.verified===false);"))
EDITS.append(('moreToolsHtml stores the shard fingerprint in the cache',
              "  moreCache={q:query,n:TOOLS.length,html};",
              "  moreCache={q:query,n:TOOLS.length,shards:shardFingerprint(),plen:poolOverride?poolOverride.length:-1,html};"))

# 9. renderResults: the three More-tools call sites go through the live
#    (async shard-aware) wrapper.
EDITS.append(('renderResults empty state: live More-tools',
              "      +moreToolsHtml(state.query)\n      +'<div class=\"catgrid\">'",
              "      +moreToolsHtmlLive(state.query)\n      +'<div class=\"catgrid\">'"))
EDITS.append(('renderResults platform-empty state: live More-tools',
              "      +'<div class=\"empty\"><h3>No match for this filter</h3><p>No verified tool in this answer works with '+esc(labels)+'. Try clearing the filter.</p><p><button type=\"button\" class=\"compare-toggle\" data-platform-clear>Clear filter</button></p></div>'\n      +moreToolsHtml(state.query);",
              "      +'<div class=\"empty\"><h3>No match for this filter</h3><p>No verified tool in this answer works with '+esc(labels)+'. Try clearing the filter.</p><p><button type=\"button\" class=\"compare-toggle\" data-platform-clear>Clear filter</button></p></div>'\n      +moreToolsHtmlLive(state.query);"))
EDITS.append(('renderResults main: live More-tools',
              "    +showAllHtml(shown)\n    +moreToolsHtml(state.query);",
              "    +showAllHtml(shown)\n    +moreToolsHtmlLive(state.query);"))

# 10. Methodology: the P1-12 §6 performance paragraph (new article 5).
#     '0.00' (4 chars, e.g. 0.77) and '000,000' (7 chars, e.g. 783,214)
#     are length-stable placeholders filled by main() from the measured
#     patched file, so the measurement stays exact.
EDITS.append(('methodology: performance paragraph (impl §6)',
              """<span class="mono">RULE: WILSON SCORE · ONE VOTE PER TOOL PER BROWSER</span></article>
  </div>""",
              """<span class="mono">RULE: WILSON SCORE · ONE VOTE PER TOOL PER BROWSER</span></article>
    <article><h3>5 · Light by design</h3><p id="perfBudgetLine">This page loads in under 1.5 MB. The verified tools ship with the page; the full 35,107-tool directory is searched from small index files that load only when your search needs them. Last measured 27 Dec 2026: 0.00 MB transferred, largest file index.html (000,000 B).</p><span class="mono">BUDGET: HOMEPAGE &lt; 1.5 MB · LARGEST SHARD research-papers (2,682,521 B / 576,060 B gz)</span></article>
  </div>"""))


def apply_block(text):
    """Replace the loadExtended block (marker-anchored, exact-once)."""
    start_marker = '/* Extended catalog'
    end_marker = '/* ---------- public verification ledger'
    n_start = text.count(start_marker)
    n_end = text.count(end_marker)
    if n_start != 1 or n_end != 1:
        print('ANCHOR FAIL: loadExtended block — start %d, end %d (need 1 each)' % (n_start, n_end))
        sys.exit(1)
    a = text.index(start_marker)
    b = text.index(end_marker)
    block = text[a:b]
    for must in ('async function loadExtended(){', 'extendedLoaded=true;', "fetchJson(['tools-extended.json'"):
        if block.count(must) != 1:
            print('ANCHOR FAIL: loadExtended block does not contain %r exactly once' % must)
            sys.exit(1)
    if not block.endswith('}\n'):
        print('ANCHOR FAIL: loadExtended block does not end with the function close')
        sys.exit(1)
    print('ok anchor: loadExtended block (%d bytes) -> shard machinery' % len(block))
    return text[:a] + SHARD_CODE + '\n' + text[b:]


def main():
    check_only = '--check-only' in sys.argv
    with open(LIVE, encoding='utf-8') as f:
        original = f.read()
    text = original
    for name, old, new in EDITS:
        if old is None:
            text = apply_block(text)
            continue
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
    assert "tools-extended.json'" not in text, 'no fetch of the 8.4 MB file may remain (one comment mention is intentional)'
    assert 'loadExtended' not in text, 'loadExtended must be gone'
    assert 'extendedLoaded' not in text, 'extendedLoaded must be gone'
    assert text.count('moreToolsHtmlLive(state.query)') == 3, 'all three renderResults call sites must use the live wrapper'
    assert text.count('id="perfBudgetLine"') == 1, 'exactly one performance paragraph'
    assert '__MINISEARCH_SRC__' not in text and '__WORKER_SRC__' not in text, 'vendor placeholders must be filled'
    assert 'MiniSearch' in text, 'vendored MiniSearch must be embedded'
    # Fill the length-stable performance placeholders from the measured
    # patched file (page + just-landed + ledger), then verify the fill did
    # not change the file size.
    with open(PATCHED, 'w', encoding='utf-8') as f:
        f.write(text)
    import os
    page_bytes = os.path.getsize(PATCHED)
    jl = os.path.getsize(os.path.join(REPO, 'just-landed.json'))
    lg = os.path.getsize(os.path.join(REPO, 'verification-ledger.json'))
    homepage_bytes = page_bytes + jl + lg
    mb = '%.2f' % (homepage_bytes / 1048576)
    page_fmt = '%s' % f'{page_bytes:,}'
    # '0.00' -> mb and '000,000' -> page_fmt are length-stable by construction.
    assert len(mb) == 4, 'MB placeholder width changed: %r' % mb
    assert len(page_fmt) == 7, 'page-bytes placeholder width changed: %r' % page_fmt
    frag_old = 'Last measured 27 Dec 2026: 0.00 MB transferred, largest file index.html (000,000 B).'
    frag_new = 'Last measured 27 Dec 2026: %s MB transferred, largest file index.html (%s B).' % (mb, page_fmt)
    assert text.count(frag_old) == 1, 'perf placeholder fragment not found exactly once'
    text = text.replace(frag_old, frag_new, 1)
    with open(PATCHED, 'w', encoding='utf-8') as f:
        f.write(text)
    assert os.path.getsize(PATCHED) == page_bytes, 'placeholder fill changed the file size'
    print('measured homepage: %d B (page %d + just-landed %d + ledger %d) = %s MB — budget 1,500,000 B: %s'
          % (homepage_bytes, page_bytes, jl, lg, mb, 'PASS' if homepage_bytes < 1500000 else 'FAIL'))
    # Record the measurement in the manifest (same numbers the page shows).
    r = subprocess.run(['node', BUILD_INDEX, '--page', PATCHED], cwd=REPO,
                       capture_output=True, text=True)
    print(r.stdout, end='')
    if r.returncode != 0:
        print(r.stderr, end='')
        print('build-index.mjs --page FAILED')
        sys.exit(1)
    diff = difflib.unified_diff(
        original.splitlines(keepends=True), text.splitlines(keepends=True),
        fromfile='index.html (live v30)',
        tofile='index.html (P1-12 MiniSearch shards + Web Worker search)')
    with open(DIFF, 'w', encoding='utf-8') as f:
        f.writelines(diff)
    print('Wrote %s (%d bytes) and %s' % (PATCHED, len(text), DIFF))


if __name__ == '__main__':
    main()
