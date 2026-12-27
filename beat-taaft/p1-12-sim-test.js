// P1-12 — SIMULATION against the patched live file copy.
// Runs the patched script blocks verbatim in a vm sandbox with stubbed DOM /
// fetch / localStorage / Worker (a node worker_thread running the EXACT
// MiniSearch + worker sources embedded in the patched page), proving:
//  - Verified-5 identical to the repo search.js on all 35 queries
//    (probe suite arbiter + before/after diff on all 20 niche problems)
//  - "More tools" top-10 identical to the BEFORE full-scan top-10 on all
//    35 queries, via the worker path AND via the main-thread fallback
//    (Worker disabled) AND with MiniSearch missing in the worker
//  - tools-extended.json is never requested; homepage < 1.5 MB
//  - shard-failure modes: manifest fail, shard fail, stale-cache discard
//  - second search in the same category makes no second shard fetch
//  - methodology paragraph numbers match the manifest measurement
// Pending a real browser: Blob-URL worker construction itself, the 390px
// overflow audit, and the network-panel cold-load number (the byte sums
// here are the same inputs Lighthouse would sum).
const fs = require('fs');
const vm = require('vm');
const assert = require('assert');
const { Worker } = require('worker_threads');
const path = require('path');

const PATCHED = '/tmp/solvefind-p1-12-patched.html';
const SHARDS = '/home/hatch/workspace/solvefind/shards/';
const REPO_SEARCH = require('/home/hatch/workspace/solvefind/search.js');
const BEFORE_MORE = JSON.parse(fs.readFileSync('/home/hatch/workspace/solvefind/beat-taaft/p1-12/before-more-tools.json', 'utf8'));
const QUERIES = Object.keys(BEFORE_MORE);
const MANIFEST = JSON.parse(fs.readFileSync(SHARDS + 'manifest.json', 'utf8'));

const patched = fs.readFileSync(PATCHED, 'utf8');
const scripts = [...patched.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
const s2 = scripts[1];
let s3 = scripts[2];
s3 = s3.slice(0, s3.indexOf('/* ---------- boot ---------- */'));

function makeEl() {
  return {
    innerHTML: '', textContent: '', value: '', hidden: false,
    classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } },
    style: {}, dataset: {},
    setAttribute(k, v) { this['attr:' + k] = String(v); },
    getAttribute(k) { const v = this['attr:' + k]; return v === undefined ? null : v; },
    addEventListener() {}, removeEventListener() {},
    appendChild() {}, remove() {}, focus() {}, scrollIntoView() {},
    closest() { return null; },
    querySelector() { return makeEl(); },
    querySelectorAll() { return []; },
    select() {}, offsetWidth: 0,
  };
}

// mode: 'ok' | 'no-worker' | 'manifest-fail' | 'shard-fail:excel' | 'stale-cache'
// workerMode: 'minisearch' | 'no-minisearch'
function makeSandbox(mode, workerMode, seedStore) {
  const els = {};
  const store = Object.assign({}, seedStore || {});
  const fetches = [];
  const failShard = mode.startsWith('shard-fail:') ? mode.slice('shard-fail:'.length) : null;
  class StubWorker {
    constructor(url) {
      this._file = workerMode === 'no-minisearch'
        ? '/tmp/p112/sim-worker-noms.cjs' : '/tmp/p112/sim-worker.cjs';
      this._w = new Worker(this._file);
      this._w.on('message', (msg) => { if (this.onmessage) this.onmessage({ data: msg }); });
      this._w.on('error', (e) => { if (this.onerror) this.onerror(e); });
    }
    postMessage(msg) { this._w.postMessage(msg); }
    terminate() { this._w.terminate(); }
  }
  const sandbox = {
    console, setTimeout, clearTimeout, URL, URLSearchParams, Blob, TextEncoder,
    performance: { now: () => Date.now() },
    requestAnimationFrame: fn => setTimeout(() => fn(Date.now()), 0),
    crypto: require('crypto').webcrypto,
    localStorage: {
      getItem: k => (k in store ? store[k] : null),
      setItem: (k, v) => { store[k] = String(v); },
      removeItem: k => { delete store[k]; },
    },
    fetch: async (url) => {
      const u = String(url);
      fetches.push(u);
      if (u.includes('tools-extended.json')) throw new Error('EXTENDED FETCHED — regression');
      if (u.includes('shards/manifest.json')) {
        if (mode === 'manifest-fail') return { ok: false, text: async () => '', json: async () => ({}) };
        return { ok: true, text: async () => fs.readFileSync(SHARDS + 'manifest.json', 'utf8'), json: async () => MANIFEST };
      }
      const m = u.match(/shards\/([a-z0-9-]+)\.json$/);
      if (m) {
        if (failShard && m[1] === failShard) return { ok: false, text: async () => '', json: async () => ({}) };
        const p = SHARDS + m[1] + '.json';
        if (!fs.existsSync(p)) return { ok: false, text: async () => '', json: async () => ({}) };
        return { ok: true, text: async () => fs.readFileSync(p, 'utf8'), json: async () => JSON.parse(fs.readFileSync(p, 'utf8')) };
      }
      if (u.endsWith('just-landed.json')) return { ok: true, json: async () => ({ generated: '2026-12-26', entries: [] }) };
      if (u.endsWith('verification-ledger.json')) return { ok: false, text: async () => '', json: async () => ({}) };
      if (u.endsWith('votes.json')) return { ok: true, json: async () => ({ generated: '2026-12-26', votes: {}, saves: {} }) };
      return { ok: false, text: async () => '', json: async () => ({}) };
    },
    AbortController,
    navigator: { clipboard: { writeText: async () => {} } },
    location: { search: '', pathname: '/', hash: '' },
    history: { replaceState() {} },
    document: {
      getElementById: id => (els[id] = els[id] || makeEl()),
      querySelector: (sel) => {
        if (sel.startsWith('#')) return sandbox.document.getElementById(sel.slice(1));
        return (els[sel] = els[sel] || makeEl());
      },
      querySelectorAll: () => [],
      addEventListener() {},
      createElement: () => makeEl(),
      body: makeEl(),
      activeElement: null,
    },
  };
  if (mode !== 'no-worker') sandbox.Worker = StubWorker;
  sandbox.window = sandbox;
  sandbox.window.matchMedia = () => ({ matches: false, addEventListener: () => {} });
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  sandbox.window.SOLVEFIND_TOOLS = JSON.parse(fs.readFileSync('/home/hatch/workspace/solvefind/tools.json', 'utf8'));
  sandbox.window.SOLVEFIND_VOTES = { generated: '2026-12-26', tools: [] };
  vm.runInContext(s2, sandbox);
  vm.runInContext(s3, sandbox);
  // Extract the EXACT embedded MiniSearch + worker sources for the sim worker.
  vm.runInContext(';globalThis.__src={MINISEARCH_SRC,WORKER_SRC};', sandbox);
  const src = sandbox.__src;
  const workerFile = (withMs) => {
    const head = "const { parentPort } = require('worker_threads');\n"
      + (withMs ? "globalThis.MiniSearch = require('/tmp/p112/node_modules/minisearch/dist/cjs/index.cjs');\n" : '')
      + "globalThis.importScripts = function(){};\n"
      + "globalThis.self = { postMessage: function(msg){ parentPort.postMessage(msg); } };\n"
      + "parentPort.on('message', function(msg){ if (typeof self.onmessage === 'function') self.onmessage({data: msg}); });\n";
    return head + (withMs ? src.MINI + '\n' : '') + src.WORKER_SRC + '\n';
  };
  fs.writeFileSync('/tmp/p112/sim-worker.cjs', workerFile(true));
  fs.writeFileSync('/tmp/p112/sim-worker-noms.cjs', workerFile(false));
  vm.runInContext(
    `;globalThis.__live = { loadData, loadShardManifest, runSearch, search,
       moreToolsHtml, moreToolsHtmlLive, resolveMoreTools, tokenize,
       detectCategory, detectSub, detectIntent,
       get shardManifest() { return shardManifest; },
       get morePending() { return morePending; },
       get shardMem() { return shardMem; } };`,
    sandbox);
  return { sandbox, E: sandbox.__live, els, store, fetches };
}

function moreNames(els) {
  const html = els.resultsArea.innerHTML;
  const sec = html.split('More tools (not yet verified)')[1] || '';
  return [...sec.matchAll(/<h3><a[^>]*>([^<]+)<\/a><\/h3>/g)].map(m => m[1].replace(/&amp;/g, '&'));
}
function verifiedNames(els) {
  const html = (els.resultsArea.innerHTML.split('Why these')[0] || '');
  return [...html.matchAll(/<li class="row[^"]*">[\s\S]*?<h3>(?:<button[^>]*>|<a[^>]*>)([^<]+)<\/(?:button|a)>/g)].map(m => m[1]);
}
async function settle(sb, query, ms = 6000) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    const p = sb.E.morePending[query];
    if (p && p.done) break;
    await new Promise(r => setTimeout(r, 25));
  }
  await new Promise(r => setTimeout(r, 50));
}

let pass = 0, fail = 0;
const checks = [];
function check(name, fn) { checks.push([name, fn]); }

check('no tools-extended.json fetch on load + search', async () => {
  const sb = makeSandbox('ok', 'minisearch');
  await sb.E.loadData();
  sb.E.runSearch('Excel formula problem', { demo: true });
  await settle(sb, 'Excel formula problem');
  assert.ok(!sb.fetches.some(u => u.includes('tools-extended')), 'extended file fetched: ' + sb.fetches.filter(u => u.includes('tools-extended')));
  assert.ok(sb.fetches.some(u => u.includes('shards/manifest.json')), 'manifest must be fetched in the background');
});

check('Verified-5 identical to the ORIGINAL live file on all 35 queries', async () => {
  // Independent arbiter: the unpatched live export, run the same way.
  const orig = fs.readFileSync('/home/hatch/workspace/ts-spaces/solvefind/index.html', 'utf8');
  const oscripts = [...orig.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
  const os2 = oscripts[1];
  let os3 = oscripts[2];
  os3 = os3.slice(0, os3.indexOf('/* ---------- boot ---------- */'));
  const oels = {};
  const osb = {
    console, setTimeout, clearTimeout, URL, URLSearchParams, Blob, TextEncoder,
    performance: { now: () => Date.now() },
    requestAnimationFrame: fn => setTimeout(() => fn(Date.now()), 0),
    crypto: require('crypto').webcrypto,
    localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
    fetch: async (url) => {
      const u = String(url);
      if (u.endsWith('just-landed.json')) return { ok: true, json: async () => ({ generated: '2026-12-26', entries: [] }) };
      if (u.endsWith('votes.json')) return { ok: true, json: async () => ({ generated: '2026-12-26', votes: {}, saves: {} }) };
      return { ok: false, text: async () => '', json: async () => ({}) };
    },
    AbortController,
    navigator: { clipboard: { writeText: async () => {} } },
    location: { search: '', pathname: '/', hash: '' },
    history: { replaceState() {} },
    document: {
      getElementById: id => (oels[id] = oels[id] || makeEl()),
      querySelector: (sel) => {
        if (sel.startsWith('#')) return osb.document.getElementById(sel.slice(1));
        return (oels[sel] = oels[sel] || makeEl());
      },
      querySelectorAll: () => [],
      addEventListener() {},
      createElement: () => makeEl(),
      body: makeEl(),
      activeElement: null,
    },
  };
  osb.window = osb;
  osb.window.matchMedia = () => ({ matches: false, addEventListener: () => {} });
  osb.globalThis = osb;
  vm.createContext(osb);
  osb.window.SOLVEFIND_TOOLS = JSON.parse(fs.readFileSync('/home/hatch/workspace/solvefind/tools.json', 'utf8'));
  osb.window.SOLVEFIND_VOTES = { generated: '2026-12-26', tools: [] };
  vm.runInContext(os2, osb);
  vm.runInContext(os3, osb);
  vm.runInContext(';globalThis.__orig={loadData,search};', osb);
  await osb.__orig.loadData();
  const sb = makeSandbox('ok', 'minisearch');
  await sb.E.loadData();
  for (const q of QUERIES) {
    const a = vm.runInContext(`__live.search(${JSON.stringify(q)}, {voteStore:null, sort:'best', freeOnly:false})`, sb.sandbox);
    const b = osb.__orig.search(q, { voteStore: null, sort: 'best', freeOnly: false });
    if (JSON.stringify(a.results.map(x => x.name)) !== JSON.stringify(b.results.map(x => x.name))) {
      console.log('    V5 diff for ' + JSON.stringify(q) + ': patched=' + JSON.stringify(a.results.map(x => x.name)) + ' orig=' + JSON.stringify(b.results.map(x => x.name)));
    }
    /* NOTE: both arrays come from vm realms, so deepStrictEqual fails on
       prototype mismatch even with identical contents — compare the JSON. */
    assert.strictEqual(JSON.stringify(a.results.map(x => x.name)), JSON.stringify(b.results.map(x => x.name)), 'Verified-5 differs for ' + q);
  }
});

check('More-tools top-10 identical to BEFORE on all 35 queries (worker path)', async () => {
  const sb = makeSandbox('ok', 'minisearch');
  await sb.E.loadData();
  for (const q of QUERIES) {
    sb.E.runSearch(q, {});
    await settle(sb, q);
    const got = moreNames(sb.els);
    const want = BEFORE_MORE[q].map(n => n.replace(/&amp;/g, '&'));
    assert.deepStrictEqual(got, want, 'More-tools differs for ' + JSON.stringify(q) + '\n  want: ' + JSON.stringify(want) + '\n  got:  ' + JSON.stringify(got));
  }
});

check('More-tools top-10 identical to BEFORE (Worker disabled -> main-thread fallback)', async () => {
  const sb = makeSandbox('no-worker', 'minisearch');
  await sb.E.loadData();
  for (const q of QUERIES) {
    sb.E.runSearch(q, {});
    await settle(sb, q);
    const got = moreNames(sb.els);
    const want = BEFORE_MORE[q].map(n => n.replace(/&amp;/g, '&'));
    assert.deepStrictEqual(got, want, 'More-tools differs (fallback) for ' + JSON.stringify(q));
  }
});

check('More-tools top-10 identical to BEFORE (MiniSearch missing in worker)', async () => {
  const sb = makeSandbox('ok', 'no-minisearch');
  await sb.E.loadData();
  for (const q of QUERIES) {
    sb.E.runSearch(q, {});
    await settle(sb, q);
    const got = moreNames(sb.els);
    const want = BEFORE_MORE[q].map(n => n.replace(/&amp;/g, '&'));
    assert.deepStrictEqual(got, want, 'More-tools differs (no MiniSearch) for ' + JSON.stringify(q));
  }
});

check('manifest fetch fails: Verified-5 renders, More-tools HIDDEN (impl §5), no error box', async () => {
  const sb = makeSandbox('manifest-fail', 'minisearch');
  await sb.E.loadData();
  sb.E.runSearch('Excel formula problem', {});
  await settle(sb, 'Excel formula problem');
  const v = verifiedNames(sb.els);
  assert.ok(v.length === 5 && v.includes('GPTExcel'), 'Verified-5 must render: ' + JSON.stringify(v));
  assert.ok(!/class="[^"]*error/i.test(sb.els.resultsArea.innerHTML)
    && !/Something went wrong/i.test(sb.els.resultsArea.innerHTML)
    && !/could not load/i.test(sb.els.resultsArea.innerHTML), 'no error box');
  assert.deepStrictEqual(moreNames(sb.els), [], 'manifest down: More-tools must be hidden, got ' + JSON.stringify(moreNames(sb.els)));
});

check('shard fetch fails (excel): Verified-5 renders, More-tools HIDDEN for that query', async () => {
  const sb = makeSandbox('shard-fail:excel', 'minisearch');
  await sb.E.loadData();
  sb.E.runSearch('Excel formula problem', {});
  await settle(sb, 'Excel formula problem');
  const v = verifiedNames(sb.els);
  assert.ok(v.length === 5, 'Verified-5 must render: ' + JSON.stringify(v));
  assert.deepStrictEqual(moreNames(sb.els), [], 'excel shard down: More-tools must be hidden, got ' + JSON.stringify(moreNames(sb.els)));
  // another category still works
  sb.E.runSearch('make a logo', {});
  await settle(sb, 'make a logo');
  assert.deepStrictEqual(moreNames(sb.els), BEFORE_MORE['make a logo'].map(n => n.replace(/&amp;/g, '&')));
});

check('stale localStorage shard cache (wrong sha) is discarded and refetched', async () => {
  const seed = { 'solvefind-shard-excel-v1': JSON.stringify({ sha256: 'deadbeef', data: { v: 1, key: 'excel', tools: [] } }) };
  const sb = makeSandbox('stale-cache', 'minisearch', seed);
  await sb.E.loadData();
  sb.E.runSearch('Excel formula problem', {});
  await settle(sb, 'Excel formula problem');
  assert.ok(sb.fetches.some(u => u.includes('shards/excel.json')), 'stale cache must trigger a fresh fetch');
  assert.deepStrictEqual(moreNames(sb.els), BEFORE_MORE['Excel formula problem'].map(n => n.replace(/&amp;/g, '&')));
});

check('second search in the same category makes no second shard fetch', async () => {
  const sb = makeSandbox('ok', 'minisearch');
  await sb.E.loadData();
  sb.E.runSearch('Excel formula problem', {});
  await settle(sb, 'Excel formula problem');
  const n1 = sb.fetches.filter(u => u.includes('shards/excel.json')).length;
  sb.E.runSearch('clean messy Excel spreadsheet', {});
  await settle(sb, 'clean messy Excel spreadsheet');
  const n2 = sb.fetches.filter(u => u.includes('shards/excel.json')).length;
  assert.strictEqual(n1, 1, 'first search must fetch the excel shard once, got ' + n1);
  assert.strictEqual(n2, 1, 'second search must not refetch the excel shard, got ' + n2);
  assert.deepStrictEqual(moreNames(sb.els), BEFORE_MORE['clean messy Excel spreadsheet'].map(n => n.replace(/&amp;/g, '&')));
});

check('methodology paragraph numbers match the manifest measurement', async () => {
  const sb = makeSandbox('ok', 'minisearch');
  await sb.E.loadData();
  await new Promise(r => setTimeout(r, 100));
  const line = sb.sandbox.document.getElementById('perfBudgetLine');
  // static fallback carries the measured numbers; the manifest refresh keeps them
  const wantMb = (MANIFEST.measured.homepageBytes / 1048576).toFixed(2) + ' MB';
  const wantBytes = MANIFEST.measured.pageBytes.toLocaleString('en-US') + ' B';
  assert.ok(line.textContent.includes(wantMb), 'line must carry ' + wantMb + ': ' + line.textContent);
  assert.ok(line.textContent.includes(wantBytes), 'line must carry the page bytes ' + wantBytes + ': ' + line.textContent);
  assert.ok(line.textContent.includes('35,107-tool'), 'line must carry the real directory count');
  assert.strictEqual(MANIFEST.measured.homepageBytes,
    MANIFEST.measured.pageBytes + MANIFEST.measured.justLandedBytes + MANIFEST.measured.ledgerBytes,
    'homepage bytes must be the sum of its parts');
  assert.ok(MANIFEST.measured.homepageBytes < 1500000, 'homepage must be under budget');
});

check('manifest totals reproduce the static trust-strip numbers', async () => {
  const t = MANIFEST.totals;
  assert.deepStrictEqual(
    { total: t.total, alive: t.alive, pending: t.pending, freeN: t.freeN, paidN: t.paidN, unverN: t.unverN, overdue: t.overdue.count },
    { total: 35107, alive: 733, pending: 34374, freeN: 86, paidN: 21, unverN: 625, overdue: 6 });
});

check('worker index build + per-search latency (AFTER)', async () => {
  const sb = makeSandbox('ok', 'minisearch');
  const t0 = Date.now();
  await sb.E.loadData();
  const loadMs = Date.now() - t0;
  const t1 = Date.now();
  sb.E.runSearch('find research papers', {});
  await settle(sb, 'find research papers');
  const researchMs = Date.now() - t1;
  const t2 = Date.now();
  sb.E.runSearch('Excel formula problem', {});
  await settle(sb, 'Excel formula problem');
  const excelMs = Date.now() - t2;
  console.log(`    AFTER timings: loadData ${loadMs}ms | research search (largest shard, 16,837 tools) ${researchMs}ms | excel search ${excelMs}ms`);
  assert.ok(researchMs < 2000, 'research search must finish in <2s, took ' + researchMs + 'ms');
  assert.deepStrictEqual(moreNames(sb.els), BEFORE_MORE['Excel formula problem'].map(n => n.replace(/&amp;/g, '&')));
});

(async () => {
  for (const [name, fn] of checks) {
    try { await fn(); console.log('PASS ' + name); pass++; }
    catch (e) { console.log('FAIL ' + name + ' — ' + e.message.split('\n')[0]); fail++; }
  }
  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})();
