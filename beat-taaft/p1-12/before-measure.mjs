// P1-12 BEFORE measurement (live v30 page): homepage weight, cold-load search
// latency, Verified-5 independence from tools-extended.json, More-tools baseline.
import fs from 'node:fs';
import vm from 'node:vm';
const live = fs.readFileSync('/home/hatch/workspace/ts-spaces/solvefind/index.html','utf8');
const scripts = [...live.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m=>m[1]);
let s2 = scripts[1], s3 = scripts[2];
const bootIdx = s3.indexOf('/* ---------- boot ---------- */');
if (bootIdx < 0) { console.log('BOOT MARKER NOT FOUND'); process.exit(1); }
s3 = s3.slice(0, bootIdx);
function makeEl(){ return { innerHTML:'', textContent:'', value:'', hidden:false,
  classList:{add(){},remove(){},toggle(){},contains(){return false}}, style:{}, dataset:{},
  setAttribute(){}, getAttribute(){return null}, addEventListener(){}, removeEventListener(){},
  appendChild(){}, remove(){}, focus(){}, scrollIntoView(){}, closest(){return null},
  querySelector(){return makeEl()}, querySelectorAll(){return []}, select(){}, offsetWidth:0 }; }
const els = {};
const sandbox = { console, setTimeout, clearTimeout, URL, URLSearchParams,
  performance:{now:()=>Date.now()}, requestAnimationFrame:fn=>setTimeout(()=>fn(Date.now()),0),
  localStorage:{ getItem:()=>null, setItem(){}, removeItem(){} },
  fetch: async ()=>{ throw new Error('no fetch in BEFORE measure'); },
  AbortController,
  navigator:{ clipboard:{ writeText: async ()=>{} } },
  location:{ search:'', pathname:'/', hash:'' }, history:{ replaceState(){} },
  document:{ getElementById:id=>(els[id]=els[id]||makeEl()),
    querySelector:sel=>{ if(sel.startsWith('#')) return sandbox.document.getElementById(sel.slice(1)); return (els[sel]=els[sel]||makeEl()); },
    querySelectorAll:()=>[], addEventListener(){}, createElement:()=>makeEl(), body:makeEl(), activeElement:null } };
sandbox.window = sandbox;
sandbox.window.matchMedia = () => ({ matches:false, addEventListener:()=>{} });
sandbox.globalThis = sandbox;
vm.createContext(sandbox);
vm.runInContext(s2, sandbox);
vm.runInContext(s3, sandbox);
vm.runInContext(';globalThis.__live={search,moreToolsHtml};', sandbox);
const inlined = JSON.parse(fs.readFileSync('/home/hatch/workspace/solvefind/tools.json','utf8'));
function canonicalUrl(u){ try{ const p=new URL(u); return p.hostname.toLowerCase().replace(/^www\./,'')+p.pathname.toLowerCase().replace(/\/+$/,''); }catch(e){ return String(u||'').toLowerCase().replace(/^https?:\/\//,'').replace(/^www\./,'').replace(/[?#].*$/,'').replace(/\/+$/,''); } }
function merge(inlined, ext){
  const tools = inlined.map(t=>({...t}));
  const seen = new Set(tools.map(t=>canonicalUrl(t.url)));
  const names = new Set(tools.map(t=>t.name.toLowerCase()));
  let added=0, verTrueSurvived=0;
  for(const t of ext){ const k=canonicalUrl(t.url); if(seen.has(k)||names.has(String(t.name||'').toLowerCase())) continue; seen.add(k);
    if(!('pricingCheckedAt' in t))t.pricingCheckedAt=null; if(!('pricingUrl' in t))t.pricingUrl=null;
    if(!('platforms' in t))t.platforms=null; if(!('platformsCheckedAt' in t))t.platformsCheckedAt=null;
    tools.push(t); added++; if(t.verified===true) verTrueSurvived++; }
  return { tools, added, verTrueSurvived };
}
const QUERIES = ['Excel formula problem','build a website','edit a video','summarise a pdf','make a logo',
 'clean messy Excel spreadsheet','Excel dashboard chart','automate repetitive Excel work','fix my broken website',
 'website SEO ranking','redesign my website','add captions to video','generate video from text','repurpose video into clips',
 'generate an image','design social media post','remove background from photo','find research papers','organise my notes',
 'search for answers','plan a trip','learn a language','find a free CRM','automate emails','write a CV','compress a pdf',
 'remove background','canva','chatgpt','remove noise from audio','translate document','speech to text transcribe audio',
 'এক্সেল ফর্মুলা সমস্যা','ভিডিও এডিট','লোগো তৈরি'];
let t0 = Date.now();
const extParsed = JSON.parse(fs.readFileSync('/home/hatch/workspace/solvefind/tools-extended.json','utf8'));
const parseMs = Date.now()-t0;
t0 = Date.now(); const merged = merge(inlined, extParsed); const mergeMs = Date.now()-t0;
console.log('BEFORE cold load: extended JSON.parse ms:', parseMs, '| merge ms:', mergeMs, '| merged total:', merged.tools.length,
  '| added:', merged.added, '| extended verified:true surviving merge:', merged.verTrueSurvived);
function setTools(arr){ sandbox.__arr = arr; vm.runInContext('TOOLS = __arr;', sandbox); }
function runAll(arr){
  setTools(arr); const out = {};
  for(const q of QUERIES){
    const r = vm.runInContext(`__live.search(${JSON.stringify(q)}, {voteStore:null, sort:'best', freeOnly:false})`, sandbox);
    out[q] = r.results.map(x=>x.name);
  }
  return out;
}
const t1 = Date.now(); const a = runAll(inlined.map(t=>({...t}))); const inlinedMs = Date.now()-t1;
const t2 = Date.now(); const b = runAll(merged.tools); const mergedMs = Date.now()-t2;
let diffs = 0;
for(const q of QUERIES){ if(JSON.stringify(a[q])!==JSON.stringify(b[q])){ diffs++; console.log('VERIFIED-5 DIFF', q, '\n  inlined:', a[q].join(' | '), '\n  merged :', b[q].join(' | ')); } }
console.log('Verified-5 identical inlined-vs-merged on', QUERIES.length, 'queries:', diffs===0, `(${diffs} diffs)`);
console.log(`search() over ${QUERIES.length} queries: inlined-only ${inlinedMs}ms, merged-pool ${mergedMs}ms (sync, main thread)`);
setTools(merged.tools);
const t3 = Date.now();
const moreBefore = {};
for(const q of QUERIES){ const html = vm.runInContext(`__live.moreToolsHtml(${JSON.stringify(q)})`, sandbox);
  moreBefore[q] = [...html.matchAll(/<h3><a[^>]*>([^<]+)<\/a><\/h3>/g)].map(m=>m[1]); }
const moreMs = Date.now()-t3;
console.log(`moreToolsHtml over ${QUERIES.length} queries (merged pool, sync): ${moreMs}ms`);
for(const q of QUERIES) console.log('MORE-BEFORE', JSON.stringify(q), '=>', JSON.stringify(moreBefore[q]));
fs.writeFileSync('/home/hatch/workspace/solvefind/beat-taaft/p1-12/before-more-tools.json', JSON.stringify(moreBefore,null,2));
const page = fs.statSync('/home/hatch/workspace/ts-spaces/solvefind/index.html').size;
const extB = fs.statSync('/home/hatch/workspace/solvefind/tools-extended.json').size;
const jl = fs.statSync('/home/hatch/workspace/solvefind/just-landed.json').size;
const lg = fs.statSync('/home/hatch/workspace/solvefind/verification-ledger.json').size;
const total = page+extB+jl+lg;
console.log('HOMEPAGE BEFORE: page', page, 'B + extended', extB, 'B + just-landed', jl, 'B + ledger', lg, 'B =', total, 'B =', (total/1048576).toFixed(2), 'MiB; budget 1.5MB ->', total < 1500000 ? 'PASS' : 'FAIL (over by '+(total-1500000)+' B)');
console.log('HOMEPAGE BEFORE (page only, no background fetch):', page, 'B =', (page/1048576).toFixed(2), 'MiB');
