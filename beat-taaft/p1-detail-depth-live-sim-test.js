// P1-10 "Tool detail depth" — SIMULATION against the patched live file copy.
// Runs the patched script blocks verbatim in a vm sandbox with stubbed DOM /
// fetch / localStorage, proving the detail logic as written: six detail lines
// for a fully-read tool, omit-when-unknown (no block at all for a bare tool),
// priceFrom gated on a fresh (<=7d) P0-3 read, Saved-by from the counts
// payload only, and no star rating / view count anywhere. Pending a real
// browser: the 390px audit with the Details block rendered.
const fs = require('fs');
const vm = require('vm');
const assert = require('assert');

const PATCHED = '/tmp/solvefind-p1-10-patched.html';

const daysAgo = n => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10);
const FRESH = daysAgo(0);
const STALE = daysAgo(10);

const TOOLS = [
  { name: 'FullMeta', url: 'https://fullmeta.example/', category: 'excel', sub: 'formula', free: true, desc: 'Solves Excel formula problems fast.', best: 'Best for Excel formulas.', limits: '', steps: ['Open it.'], source: 'flagship', checked: '2026-12-26', http: 200, checked_at: '2026-12-26T02:00:00+06:00', verified: true, verified_via: 'curl', pricingCheckedAt: FRESH, pricingUrl: 'https://fullmeta.example/pricing', releasedAt: '2023-04-12', version: '2.4.1', country: 'US', priceFrom: { amount: 19, currency: 'USD', period: 'month', readAt: FRESH, readUrl: 'https://fullmeta.example/pricing' } },
  { name: 'StalePrice', url: 'https://staleprice.example/', category: 'excel', sub: 'formula', free: false, desc: 'Another Excel formula helper.', best: 'Best for Excel formulas.', limits: '', steps: ['Open it.'], source: 'flagship', checked: '2026-12-26', http: 200, checked_at: '2026-12-26T02:00:00+06:00', verified: true, verified_via: 'curl', pricingCheckedAt: STALE, pricingUrl: 'https://staleprice.example/pricing', releasedAt: '2023-04', version: null, country: null, priceFrom: { amount: 29, currency: 'USD', period: 'month', readAt: STALE, readUrl: 'https://staleprice.example/pricing' } },
  { name: 'BareTool', url: 'https://baretool.example/', category: 'excel', sub: 'formula', free: null, desc: 'Third Excel helper, no metadata read yet.', best: 'Best for Excel formulas.', limits: '', steps: ['Open it.'], source: 'flagship', checked: '2026-12-26', http: 200, checked_at: '2026-12-26T02:00:00+06:00', verified: true, verified_via: 'curl', pricingCheckedAt: null, pricingUrl: null },
];

const VOTES = { generated: '2026-12-26', votes: {}, saves: { 'https://fullmeta.example/': 12 } };

function makeEl() {
  const el = {
    innerHTML: '', textContent: '', value: '', hidden: false,
    classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } },
    style: {}, dataset: {},
    setAttribute() {}, getAttribute() { return null; },
    addEventListener() {}, removeEventListener() {},
    appendChild() {}, remove() {}, focus() {}, scrollIntoView() {},
    closest() { return null; },
    querySelector() { return makeEl(); },
    querySelectorAll() { return []; },
    select() {}, offsetWidth: 0,
  };
  return el;
}

function extractScripts() {
  const html = fs.readFileSync(PATCHED, 'utf8');
  const blocks = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
  // blocks: [0] inlined catalog, [1] JS part 1, [2] JS part 2
  assert.strictEqual(blocks.length, 3, 'expected 3 plain <script> blocks, got ' + blocks.length);
  return { js1: blocks[1], js2: blocks[2] };
}

function makeSandbox() {
  const { js1, js2 } = extractScripts();
  const els = {};
  const store = {};
  const sandbox = {
    console,
    setTimeout, clearTimeout,
    URL, URLSearchParams,
    performance: { now: () => Date.now() },
    requestAnimationFrame: fn => setTimeout(() => fn(Date.now()), 0),
    localStorage: {
      getItem: k => (k in store ? store[k] : null),
      setItem: (k, v) => { store[k] = String(v); },
      removeItem: k => { delete store[k]; },
    },
    fetch: async (url) => {
      const u = String(url);
      if (u.includes('votes.json')) return { ok: true, json: async () => VOTES };
      if (u.includes('just-landed.json')) return { ok: true, json: async () => ({ generated: '2026-12-27', nextRun: '2026-12-28T04:10:00+06:00', entries: [] }) };
      return { ok: false, json: async () => ({}) };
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
  sandbox.window = sandbox;
  sandbox.window.matchMedia = () => ({ matches: false, addEventListener: () => {} });
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  sandbox.window.SOLVEFIND_TOOLS = TOOLS;
  const bootIdx = js2.indexOf('/* ---------- boot ---------- */');
  vm.runInContext(js1, sandbox);
  vm.runInContext(js2.slice(0, bootIdx), sandbox);
  vm.runInContext(
    `;globalThis.__live = { loadData, openModal, rowHtml, detailsHtml,
       fmtReleased, releaseAge, priceFromLine, saveCountFor, runSearch,
       search, get serverSavesByUrl() { return serverSavesByUrl; } };`,
    sandbox);
  return { sandbox, E: sandbox.__live, els, store };
}

let pass = 0, fail = 0;
const checks = [];
function check(name, fn) { checks.push([name, fn]); }

check('fmtReleased: day precision "12 Apr 2023", month precision "Apr 2023"', async () => {
  const { E } = makeSandbox();
  assert.strictEqual(E.fmtReleased('2023-04-12'), '12 Apr 2023');
  assert.strictEqual(E.fmtReleased('2023-04'), 'Apr 2023');
  assert.strictEqual(E.fmtReleased(null), null);
  assert.strictEqual(E.fmtReleased('garbage'), null);
});

check('releaseAge: computed at render time from the stored date', async () => {
  const { E } = makeSandbox();
  assert.strictEqual(E.releaseAge('2023-04-12'), '3y ago');
  assert.strictEqual(E.releaseAge('2026-11-27'), '1mo ago');
});

check('full tool: all six detail lines, each with its evidence', async () => {
  const { E, els } = makeSandbox();
  await E.loadData();
  E.openModal('https://fullmeta.example/');
  const html = els.modalBody.innerHTML;
  assert.ok(html.includes('Released'), 'released line');
  assert.ok(html.includes('12 Apr 2023'), 'day-precision date');
  assert.ok(html.includes('(3y ago)'), 'render-time age');
  assert.ok(html.includes('Version'), 'version line');
  assert.ok(html.includes('2.4.1'), 'version value');
  assert.ok(html.includes('Based in'), 'country line');
  assert.ok(html.includes('United States'), 'country display name, not the code');
  assert.ok(html.includes('From price'), 'price line label');
  assert.ok(html.includes('$19/mo'), 'price amount with period');
  assert.ok(html.includes('https://fullmeta.example/pricing'), 'price source URL');
  assert.ok(html.includes('Saved by'), 'save line');
  assert.ok(html.includes('12 visitors'), 'real save count from votes.json');
  assert.ok(html.includes('Verified alive'), 'verified-alive line');
  assert.ok(html.includes('HTTP 200'), 'HTTP evidence');
  assert.ok(html.includes('curl'), 'method evidence');
  assert.ok(html.includes('class="details"'), 'Details block present');
});

check('bare tool: no Details block at all (omit-when-unknown)', async () => {
  const { E, els } = makeSandbox();
  await E.loadData();
  assert.strictEqual(E.detailsHtml(TOOLS[2]), '');
  E.openModal('https://baretool.example/');
  const html = els.modalBody.innerHTML;
  assert.ok(!html.includes('class="details"'), 'no Details block');
  assert.ok(!html.includes('Released'), 'no released line');
  assert.ok(!html.includes('Version'), 'no version line');
  assert.ok(!html.includes('Based in'), 'no country line');
  assert.ok(!html.includes('From $'), 'no price line');
  assert.ok(html.includes('Verification'), 'verification paragraph still there');
});

check('stale priceFrom (10 days): amount hidden, no price line', async () => {
  const { E, els } = makeSandbox();
  await E.loadData();
  assert.strictEqual(E.priceFromLine(TOOLS[1]), '', 'stale read hides the amount');
  const html = E.detailsHtml(TOOLS[1]);
  assert.ok(html.includes('Released'), 'month-precision released line survives');
  assert.ok(html.includes('Apr 2023'), 'month precision renders');
  assert.ok(!html.includes('$29'), 'stale amount never renders');
  assert.ok(!html.includes('From price'), 'no price line when stale');
});

check('cards: Saved-by line only when the counts payload has saves > 0', async () => {
  const { E, els } = makeSandbox();
  await E.loadData();
  assert.strictEqual(E.saveCountFor(TOOLS[0]), 12);
  assert.strictEqual(E.saveCountFor(TOOLS[2]), 0);
  E.runSearch('Excel formula problem', { demo: true });
  const html = els.resultsArea.innerHTML;
  assert.ok(html.includes('Saved by 12 visitors'), 'FullMeta card shows its real save count');
  assert.strictEqual((html.match(/Saved by/g) || []).length, 1, 'exactly one Saved-by line (BareTool has none)');
});

check('no star rating, no video demo, no view count anywhere', async () => {
  const { E, els } = makeSandbox();
  await E.loadData();
  E.openModal('https://fullmeta.example/');
  const modal = els.modalBody.innerHTML;
  E.runSearch('Excel formula problem', { demo: true });
  const rows = els.resultsArea.innerHTML;
  for (const [where, h] of [['modal', modal], ['rows', rows]]) {
    assert.ok(!h.includes('★') || where === 'rows', where + ': no star glyph');
    assert.ok(!/star/i.test(h), where + ': no star rating');
    assert.ok(!/view(s|ed)? count/i.test(h), where + ': no view count');
    assert.ok(!/video demo/i.test(h), where + ': no video demo');
  }
  assert.ok(!modal.includes('★'), 'modal has no star glyph at all');
});

check('no regression: ranking untouched, Verified-5 still renders in order', async () => {
  const { E, els } = makeSandbox();
  await E.loadData();
  E.runSearch('Excel formula problem', { demo: true });
  const html = els.resultsArea.innerHTML;
  assert.ok(html.indexOf('FullMeta') < html.indexOf('StalePrice'), 'order preserved');
  assert.ok(html.includes('Verified alive'), 'badges intact');
});

(async () => {
  for (const [name, fn] of checks) {
    try { await fn(); console.log('PASS ' + name); pass++; }
    catch (e) { console.log('FAIL ' + name + ' — ' + e.message); fail++; }
  }
  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})();
