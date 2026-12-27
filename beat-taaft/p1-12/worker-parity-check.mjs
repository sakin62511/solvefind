// P1-12 worker parity pre-check (node): run the REAL worker code
// (search-worker.js, with the real MiniSearch) over the built shards and
// compare its More-tools top-10 against the BEFORE full-scan top-10.
// The main-thread re-score step is simulated with the live page's
// moreToolsHtml scoring loop (extracted from the live file, same as the
// BEFORE measure) over (worker top-50 + 5 inlined unverified tools).
import fs from 'node:fs';
import vm from 'node:vm';
globalThis.MiniSearch = (await import('/tmp/p112/node_modules/minisearch/dist/es/index.js')).default;
const worker = await import('/home/hatch/workspace/solvefind/beat-taaft/p1-12/search-worker.js');
// search-worker.js is a CommonJS-style module in node (module.exports).
const W = worker.default ?? worker;
// Load all shards + names + intent lists
const SH = '/home/hatch/workspace/solvefind/shards/';
const intentLists = {};
for (const f of fs.readdirSync(SH)) {
  if (f === 'manifest.json') continue;
  const j = JSON.parse(fs.readFileSync(SH + f, 'utf8'));
  if (f.startsWith('intent-')) { intentLists[j.key.replace('intent-', '')] = j.records; continue; }
  if (j.key === 'names') W.setNames(j.names);
  else W.loadShard(j.key, j);
}
// The worker builds its MiniSearch indexes off the critical path
// (setTimeout 0 in loadShard): let those timers run before scoring, so
// the parity check tests the worker with its insurance index in place.
await new Promise(r => setTimeout(r, 250));
// Live page context for tokens/cat/sub/intent + the scoring loop
const live = fs.readFileSync('/home/hatch/workspace/ts-spaces/solvefind/index.html', 'utf8');
const scripts = [...live.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
let s2 = scripts[1], s3 = scripts[2];
s3 = s3.slice(0, s3.indexOf('/* ---------- boot ---------- */'));
function makeEl() { return { innerHTML: '', textContent: '', value: '', hidden: false, classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } }, style: {}, dataset: {}, setAttribute() {}, getAttribute() { return null; }, addEventListener() {}, removeEventListener() {}, appendChild() {}, remove() {}, focus() {}, scrollIntoView() {}, closest() { return null; }, querySelector() { return makeEl(); }, querySelectorAll() { return []; }, select() {}, offsetWidth: 0 }; }
const els = {};
const sandbox = { console, setTimeout, clearTimeout, URL, URLSearchParams, performance: { now: () => Date.now() }, requestAnimationFrame: fn => setTimeout(() => fn(Date.now()), 0), localStorage: { getItem: () => null, setItem() {}, removeItem() {} }, fetch: async () => { throw new Error('no fetch'); }, AbortController, navigator: { clipboard: { writeText: async () => {} } }, location: { search: '', pathname: '/', hash: '' }, history: { replaceState() {} }, document: { getElementById: id => (els[id] = els[id] || makeEl()), querySelector: sel => { if (sel.startsWith('#')) return sandbox.document.getElementById(sel.slice(1)); return (els[sel] = els[sel] || makeEl()); }, querySelectorAll: () => [], addEventListener() {}, createElement: () => makeEl(), body: makeEl(), activeElement: null } };
sandbox.window = sandbox; sandbox.window.matchMedia = () => ({ matches: false, addEventListener: () => {} }); sandbox.globalThis = sandbox;
vm.createContext(sandbox);
vm.runInContext(s2, sandbox); vm.runInContext(s3, sandbox);
vm.runInContext(';globalThis.__live={search,moreToolsHtml,tokenize,detectCategory,detectSub,detectIntent};', sandbox);
const inlined = JSON.parse(fs.readFileSync('/home/hatch/workspace/solvefind/tools.json', 'utf8'));
const inlinedUnver = inlined.filter(t => t.verified === false);
const before = JSON.parse(fs.readFileSync('/home/hatch/workspace/solvefind/beat-taaft/p1-12/before-more-tools.json', 'utf8'));
const QUERIES = Object.keys(before);
// intent descriptor for the worker (stems for pdf-tools) + the build-time
// intent record lists the real client passes (source d).
const PDF_STEMS = [['compress', 'shrink', 'reduc'], ['merge', 'combin'], ['convert'], ['split'], ['rotat'], ['sign', 'signature'], ['extract'], ['unlock'], ['protect'], ['watermark'], ['resize']];
function intentFor(q) {
  const tokens = vm.runInContext(`__live.tokenize(${JSON.stringify(q)})`, sandbox);
  const intent = vm.runInContext(`__live.detectIntent(${JSON.stringify(tokens)})`, sandbox);
  if (!intent) return null;
  if (intent.id === 'pdf-tools') {
    const stems = [];
    for (const entry of PDF_STEMS) {
      if (entry.some(w => tokens.some(t => t.startsWith(w))) && !stems.includes(entry[0])) stems.push(entry[0]);
    }
    return { id: 'pdf-tools', stems };
  }
  return { id: intent.id };
}
function intentRecordsFor(q) {
  const tokens = vm.runInContext(`__live.tokenize(${JSON.stringify(q)})`, sandbox);
  const intent = vm.runInContext(`__live.detectIntent(${JSON.stringify(tokens)})`, sandbox);
  if (!intent) return [];
  let ids = [];
  if (intent.id === 'cv-resume') ids = ['cv-resume'];
  else if (intent.id === 'background-removal') ids = ['background-removal'];
  else if (intent.id === 'pdf-tools') {
    for (const entry of PDF_STEMS) {
      if (entry.some(w => tokens.some(t => t.startsWith(w))) && !ids.includes('pdf-' + entry[0])) ids.push('pdf-' + entry[0]);
    }
  }
  return ids.flatMap(id => intentLists[id] || []);
}
let pass = 0, fail = 0; const fails = [];
const t0 = Date.now();
for (const q of QUERIES) {
  const tokens = vm.runInContext(`__live.tokenize(${JSON.stringify(q)})`, sandbox);
  const cat = vm.runInContext(`__live.detectCategory(${JSON.stringify(tokens)})`, sandbox);
  const sub = vm.runInContext(`__live.detectSub(${JSON.stringify(cat)}, ${JSON.stringify(tokens)}, ${JSON.stringify(q.toLowerCase())})`, sandbox);
  const intent = intentFor(q);
  const r = W.computeCandidates({ tokens, cat, sub, intent, intentRecords: intentRecordsFor(q) });
  // main-thread re-score: expand candidates + inlined unverified, run the
  // page's moreToolsHtml scoring via a synthetic TOOLS pool.
  const pool = r.candidates.map(c => ({ idx: c[0], name: c[1], url: c[2], category: c[3], sub: c[4], desc: c[5], best: '', source: c[6], verified: false }));
  inlinedUnver.forEach((t, i) => pool.push({ ...t, idx: i }));
  pool.sort((a, b) => a.idx - b.idx); // merged-catalog order: the scoring loop breaks ties by array position
  sandbox.__pool = pool;
  vm.runInContext('TOOLS = __pool;', sandbox);
  const html = vm.runInContext(`__live.moreToolsHtml(${JSON.stringify(q)})`, sandbox);
  const names = [...html.matchAll(/<h3><a[^>]*>([^<]+)<\/a><\/h3>/g)].map(m => m[1].replace(/&amp;/g, '&'));
  const want = before[q].map(n => n.replace(/&amp;/g, '&'));
  const ok = JSON.stringify(names) === JSON.stringify(want);
  if (ok) pass++; else { fail++; fails.push({ q, want, got: names }); }
}
console.log(`worker-parity: ${pass} pass, ${fail} fail (${Date.now() - t0}ms for ${QUERIES.length} queries)`);
for (const f of fails) console.log('FAIL', JSON.stringify(f.q), '\n  want:', JSON.stringify(f.want), '\n  got :', JSON.stringify(f.got));
process.exit(fail ? 1 : 0);
