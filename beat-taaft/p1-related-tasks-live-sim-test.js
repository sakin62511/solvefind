// P1-11 "Related-tasks links" — SIMULATION against the patched live file copy.
// Runs the patched script blocks verbatim in a vm sandbox with stubbed DOM /
// fetch / localStorage, proving the related logic as written: Excel answer
// shows the other 3 excel tiles + the research neighbour (never itself),
// counts equal SolveFind's own genuine-match totals, an empty-answer tile
// is excluded, a single-tile category falls back to its neighbour alone,
// tapping a link re-runs the search and re-derives the block, and empty
// answers get no block. Pending a real browser: the 390px audit.
const fs = require('fs');
const vm = require('vm');
const assert = require('assert');

const PATCHED = '/tmp/solvefind-p1-11-patched.html';

const base = (o) => Object.assign(
  { free: null, desc: '', best: '', limits: '', steps: ['Open it.'], source: 'flagship',
    checked: '2026-12-26', http: 200, checked_at: '2026-12-26T02:00:00+06:00',
    verified: true, verified_via: 'curl', pricingCheckedAt: null, pricingUrl: null }, o);

const TOOLS_WITH_NEIGHBOUR = [
  base({ name: 'FormulaOne', url: 'https://formulaone.example/', category: 'excel', sub: 'formula', desc: 'Excel formula problem solver.', best: 'Best for Excel formulas.' }),
  base({ name: 'FormulaTwo', url: 'https://formulatwo.example/', category: 'excel', sub: 'formula', desc: 'Write Excel formulas.', best: 'Best for Excel formulas.' }),
  base({ name: 'DataCleaner', url: 'https://datacleaner.example/', category: 'excel', sub: 'clean', desc: 'Clean messy data in Excel.', best: 'Best for cleaning messy data.' }),
  base({ name: 'ChartMaker', url: 'https://chartmaker.example/', category: 'excel', sub: 'dashboard', desc: 'Excel dashboard chart builder.', best: 'Best for Excel dashboard charts.' }),
  base({ name: 'AutoSheet', url: 'https://autosheet.example/', category: 'excel', sub: 'automate', desc: 'Automate repetitive Excel work.', best: 'Best for automating Excel work.' }),
  base({ name: 'PdfSum', url: 'https://pdfsum.example/', category: 'research', sub: 'summarize', desc: 'Summarise a pdf in one page.', best: 'Best for summarising PDFs.' }),
  base({ name: 'AnswerSearch', url: 'https://answersearch.example/', category: 'research', sub: 'search', desc: 'Search for answers with sources.', best: 'Best for searching with sources.' }),
  base({ name: 'TripPlanner', url: 'https://tripplanner.example/', category: 'travel', sub: 'trip-planning', desc: 'Plan a trip from one description.', best: 'Best for planning trips.' }),
  base({ name: 'UnverifiedExcel', url: 'https://unverifiedexcel.example/', category: 'excel', sub: 'formula', verified: false, desc: 'Unverified Excel formula helper.', best: 'Best for Excel formulas.' }),
];
// Same, but the research neighbour's query returns an empty answer.
const TOOLS_NEIGHBOUR_EMPTY = TOOLS_WITH_NEIGHBOUR.filter(t => t.name !== 'PdfSum');

const VOTES = { generated: '2026-12-26', votes: {}, saves: {} };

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
  assert.strictEqual(blocks.length, 3, 'expected 3 plain <script> blocks, got ' + blocks.length);
  return { js1: blocks[1], js2: blocks[2] };
}

function makeSandbox(tools) {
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
  sandbox.window.SOLVEFIND_TOOLS = tools;
  const bootIdx = js2.indexOf('/* ---------- boot ---------- */');
  vm.runInContext(js1, sandbox);
  vm.runInContext(js2.slice(0, bootIdx), sandbox);
  vm.runInContext(
    `;globalThis.__live = { loadData, runSearch, search, relatedProblems,
       relatedHtml, get state() { return state; } };`,
    sandbox);
  return { sandbox, E: sandbox.__live, els, store };
}

const relatedSection = els => {
  const html = els.resultsArea.innerHTML;
  const i = html.indexOf('class="related"');
  return i === -1 ? null : html.slice(i);
};
const linkQueries = els => {
  const sec = relatedSection(els);
  if (!sec) return [];
  return [...sec.matchAll(/data-niche="([^"]+)"/g)].map(m => m[1]);
};

let pass = 0, fail = 0;
const checks = [];
function check(name, fn) { checks.push([name, fn]); }

check('Excel answer: other 3 excel tiles + research neighbour, never itself', async () => {
  const { E, els } = makeSandbox(TOOLS_WITH_NEIGHBOUR);
  await E.loadData();
  E.runSearch('Excel formula problem', {});
  const qs = linkQueries(els);
  assert.deepStrictEqual(qs, ['Clean messy data', 'Excel dashboard chart', 'automate repetitive Excel work', 'summarise a pdf'],
    'got: ' + JSON.stringify(qs));
  assert.ok(!qs.includes('Excel formula problem'), 'current problem never linked');
  assert.ok(qs.length <= 4, 'at most 4 links');
});

check('counts equal SolveFind\'s own genuine-match totals', async () => {
  const { E, els } = makeSandbox(TOOLS_WITH_NEIGHBOUR);
  await E.loadData();
  E.runSearch('Excel formula problem', {});
  const sec = relatedSection(els);
  for (const q of ['Clean messy data', 'Excel dashboard chart', 'automate repetitive Excel work', 'summarise a pdf']) {
    const r = E.search(q, { sort: 'best', freeOnly: false });
    const n = (r.allGenuine ? r.allGenuine.length : r.genuineCount) || 0;
    assert.ok(n >= 1, q + ' must have a genuine total');
    assert.ok(sec.includes(n + ' verified tool'), q + ' shows its own count ' + n + ': ' + sec.slice(0, 300));
  }
  assert.ok(!sec.includes('16'), 'no TAAFT count (16) anywhere');
});

check('empty-answer neighbour is excluded from the block', async () => {
  const { E, els } = makeSandbox(TOOLS_NEIGHBOUR_EMPTY);
  await E.loadData();
  const r = E.search('summarise a pdf', { sort: 'best', freeOnly: false });
  assert.strictEqual((r.allGenuine ? r.allGenuine.length : r.genuineCount) || 0, 0, 'neighbour query is honestly empty here');
  E.runSearch('Excel formula problem', {});
  const qs = linkQueries(els);
  assert.deepStrictEqual(qs, ['Clean messy data', 'Excel dashboard chart', 'automate repetitive Excel work'],
    'got: ' + JSON.stringify(qs));
  assert.ok(!relatedSection(els).includes('summarise a pdf'), 'empty neighbour not linked');
});

check('single-tile category (travel): Rule 1 yields nothing, neighbour alone', async () => {
  const { E, els } = makeSandbox(TOOLS_WITH_NEIGHBOUR);
  await E.loadData();
  const r = E.search('plan a trip', { sort: 'best', freeOnly: false });
  assert.ok(r.count >= 1, 'travel answer exists, count=' + r.count);
  E.runSearch('plan a trip', {});
  const qs = linkQueries(els);
  assert.deepStrictEqual(qs, ['search for answers'], 'got: ' + JSON.stringify(qs));
});

check('tapping a related link runs a new search and re-derives the block', async () => {
  const { E, els } = makeSandbox(TOOLS_WITH_NEIGHBOUR);
  await E.loadData();
  E.runSearch('Excel formula problem', {});
  const before = relatedSection(els);
  assert.ok(before.includes('summarise a pdf'), 'neighbour present before tap');
  // Simulate the data-niche tap: the handler sets the input and runSearches.
  E.runSearch('summarise a pdf', {});
  assert.strictEqual(E.state.query, 'summarise a pdf');
  const qs = linkQueries(els);
  assert.ok(!qs.includes('summarise a pdf'), 'new answer never links itself');
  assert.ok(qs.includes('Excel formula problem'), 'research answer links back to excel (Rule 2 neighbour)');
  assert.ok(!qs.includes('Clean messy data'), 'new block is re-derived, not the old one');
  assert.strictEqual(E.state.compareOpen, false, 'compare state reset on query change');
  assert.strictEqual(E.state.showAllOpen, false, 'show-all state reset on query change');
});

check('empty answer: no Related block', async () => {
  const { E, els } = makeSandbox(TOOLS_WITH_NEIGHBOUR);
  await E.loadData();
  E.runSearch('remove noise from audio', {});
  assert.strictEqual(relatedSection(els), null, 'no block under an empty answer');
});

check('no regression: Verified-5, whybox and More tools still render', async () => {
  const { E, els } = makeSandbox(TOOLS_WITH_NEIGHBOUR);
  await E.loadData();
  E.runSearch('Excel formula problem', {});
  const html = els.resultsArea.innerHTML;
  assert.ok(html.includes('FormulaOne'), 'Verified-5 intact');
  assert.ok(html.includes('Why these'), 'whybox intact');
  const relIdx = html.indexOf('class="related"');
  const moreIdx = html.indexOf('More tools');
  assert.ok(moreIdx !== -1 && relIdx > moreIdx, 'Related block sits after More tools');
});

(async () => {
  for (const [name, fn] of checks) {
    try { await fn(); console.log('PASS ' + name); pass++; }
    catch (e) { console.log('FAIL ' + name + ' — ' + e.message); fail++; }
  }
  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})();
