// P1-14 "Report dead link" — SIMULATION against the patched live file copy.
// Runs the patched script blocks verbatim in a vm sandbox with stubbed DOM /
// fetch / localStorage, proving the report logic as written: the control on
// every row surface (Verified-5, modal, More tools, compare table, Just
// Landed), one tap -> submitted + remembered, queueing while APP_ORIGIN is
// null (the honest static-surface limit), the 10/min velocity cap, the
// ledger line + mechanism sentence, resolution clearing, and — critically
// — that a report never changes the tool's verified state. Pending a real
// browser: the 390px audit, and the server side (reports table, re-check
// job, demotion) which this website patch does not and cannot provide.
const fs = require('fs');
const vm = require('vm');
const assert = require('assert');

const PATCHED = '/tmp/solvefind-p1-14-patched.html';

const base = (o) => Object.assign(
  { free: null, desc: '', best: '', limits: '', steps: ['Open it.'], source: 'flagship',
    checked: '2026-12-26', http: 200, checked_at: '2026-12-26T02:00:00+06:00',
    verified: true, verified_via: 'curl', pricingCheckedAt: null, pricingUrl: null }, o);

const TOOLS = [
  base({ name: 'FormulaOne', url: 'https://formulaone.example/', category: 'excel', sub: 'formula', desc: 'Excel formula problem solver.', best: 'Best for Excel formulas.' }),
  base({ name: 'FormulaTwo', url: 'https://formulatwo.example/', category: 'excel', sub: 'formula', desc: 'Write Excel formulas.', best: 'Best for Excel formulas.' }),
  base({ name: 'UnverifiedExcel', url: 'https://unverifiedexcel.example/', category: 'excel', sub: 'formula', verified: false, desc: 'Unverified Excel formula helper.', best: 'Best for Excel formulas.' }),
];
const VOTES = { generated: '2026-12-26', votes: {}, saves: {} };
const FLIPS = { generated: '2026-12-27T04:10:00+06:00', nextRun: '2026-12-28T04:10:00+06:00', entries: [
  { name: 'FreshFlip', url: 'https://freshflip.example/', category: 'excel', sub: 'formula', desc: 'Newly verified flip.', flippedDate: '2026-12-27', checkedDate: '2026-12-27' },
] };

function makeEl() {
  const el = {
    innerHTML: '', textContent: '', value: '', hidden: false,
    classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } },
    style: {}, dataset: {}, _handlers: {},
    setAttribute(k, v) { el['attr:' + k] = v; }, getAttribute(k) { return el['attr:' + k] || null; },
    addEventListener(t, fn) { (el._handlers[t] = el._handlers[t] || []).push(fn); },
    removeEventListener() {},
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

function makeSandbox() {
  const { js1, js2 } = extractScripts();
  const els = {};
  const store = {};
  const docHandlers = {};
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
      if (u.includes('just-landed.json')) return { ok: true, json: async () => FLIPS };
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
      addEventListener: (t, fn) => { (docHandlers[t] = docHandlers[t] || []).push(fn); },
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
    `;globalThis.__live = { loadData, runSearch, openModal, renderLedger,
       clearResolvedReports, submitReport, isReported, reportBtnHtml,
       flushReportQueue, get state() { return state; } };`,
    sandbox);
  // Dispatch a synthetic click through the real delegated document handler.
  const dispatchClick = (target) => {
    for (const fn of (docHandlers.click || [])) fn({ target });
  };
  return { sandbox, E: sandbox.__live, els, store, dispatchClick };
}

const tick = () => new Promise(r => setTimeout(r, 10));
const reportButtons = html => (html.match(/Report dead link/g) || []).length;
const reportedButtons = html => (html.match(/Reported — we/g) || []).length;
// A fake event target whose closest() answers for [data-report] only.
const reportTarget = (url) => ({
  closest: (sel) => (sel === '[data-report]' ? { getAttribute: () => url, disabled: false } : null),
});

const LEDGER = {
  lastSweepDate: '2026-12-26', checkedLast30Days: 738, notYetVerified: 34374,
  verifiedAlive: { website: 733, app: 723, difference: 10, differenceTools: [] },
  deadRemoved: { count: 1, entries: [{ name: 'Excelformularizer', reason: 'hosting expired', dateDemoted: '2026-12-26' }] },
  checkedAndFailed: { count: 5, blocked: 4, dead: 1, entries: [] },
  blockedNotDead: { count: 14, entries: [] },
  statesLegend: { ok: 'ok', broken: 'broken', blocked: 'blocked', 'never-checked': 'never-checked' },
};

let pass = 0, fail = 0;
const checks = [];
function check(name, fn) { checks.push([name, fn]); }

check('Verified-5 rows: every row carries Report dead link', async () => {
  const { E, els } = makeSandbox();
  await E.loadData();
  E.runSearch('Excel formula problem', {});
  assert.ok(reportButtons(els.resultsArea.innerHTML) >= 2, 'one control per result row');
  assert.ok(!els.resultsArea.innerHTML.includes('Reported'), 'nothing pre-reported');
});

check('modal: the control sits under the verification paragraph', async () => {
  const { E, els } = makeSandbox();
  await E.loadData();
  E.openModal('https://formulaone.example/');
  assert.ok(els.modalBody.innerHTML.includes('Report dead link'), 'modal control present');
});

check('More tools rows: unverified rows carry the control too', async () => {
  const { E, els } = makeSandbox();
  await E.loadData();
  E.runSearch('Excel formula problem', {});
  const html = els.resultsArea.innerHTML;
  const moreIdx = html.indexOf('More tools');
  assert.ok(moreIdx !== -1, 'More tools section renders');
  assert.ok(html.slice(moreIdx).includes('Report dead link'), 'unverified row has the control');
});

check('compare table: Tool cells carry the small control', async () => {
  const { E, els } = makeSandbox();
  await E.loadData();
  E.runSearch('Excel formula problem', {});
  E.state.compareOpen = true;
  E.runSearch('Excel formula problem', {});
  const html = els.resultsArea.innerHTML;
  assert.ok(html.includes('compare-table'), 'table renders');
  assert.ok(html.includes('reportbtn small'), 'small report control in the table');
});

check('Just Landed cards: feed cards carry the control', async () => {
  const { E, els } = makeSandbox();
  await E.loadData();
  await tick();
  const html = els.landedList.innerHTML;
  assert.ok(html.includes('FreshFlip'), 'flip card renders');
  assert.ok(html.includes('Report dead link'), 'feed card has the control');
});

check('one tap (via the real delegated handler): submitted, disabled, remembered', async () => {
  const { E, els, store, dispatchClick } = makeSandbox();
  await E.loadData();
  E.runSearch('Excel formula problem', {});
  dispatchClick(reportTarget('https://formulaone.example/'));
  await tick();
  assert.ok(E.isReported('https://formulaone.example/'), 'reported set has the URL');
  // Stored under the canonical URL (canonicalUrl strips the trailing
  // slash), so assert the persisted entry, not the raw string.
  assert.strictEqual(JSON.parse(store['solvefind-reported-v1']).length, 1, 'one persisted entry');
  E.runSearch('Excel formula problem', {});
  const html = els.resultsArea.innerHTML;
  assert.ok(reportedButtons(html) >= 1, 're-render shows the submitted state');
  assert.ok(html.includes('disabled'), 'submitted control is disabled');
  // The second row is untouched.
  assert.ok(html.includes('Report dead link'), 'other rows still offer the control');
});

check('APP_ORIGIN is null: the report queues locally for retry', async () => {
  const { E, store } = makeSandbox();
  await E.loadData();
  await E.submitReport('https://formulatwo.example/');
  await tick();
  const q = JSON.parse(store['solvefind-reported-pending-v1'] || '[]');
  assert.strictEqual(q.length, 1, 'one queued report');
  assert.strictEqual(q[0].url, 'https://formulatwo.example/');
  assert.ok(q[0].reportedAt, 'queued with a timestamp');
  await E.flushReportQueue(); // no-op while the app origin is unset
  assert.strictEqual(JSON.parse(store['solvefind-reported-pending-v1']).length, 1, 'queue untouched, nothing lost');
});

check('velocity cap: the 11th report tap in a minute is ignored', async () => {
  const { E, store } = makeSandbox();
  await E.loadData();
  for (let i = 0; i < 11; i++) E.submitReport('https://example' + i + '.com/');
  await tick();
  const reported = JSON.parse(store['solvefind-reported-v1'] || '[]');
  assert.strictEqual(reported.length, 10, 'at most 10 reports per minute per browser, got ' + reported.length);
});

check('a report never changes the tool\'s verified state', async () => {
  const { E, els } = makeSandbox();
  await E.loadData();
  await E.submitReport('https://formulaone.example/');
  await tick();
  E.runSearch('Excel formula problem', {});
  assert.ok(els.resultsArea.innerHTML.includes('FormulaOne'), 'reported tool still in the Verified-5');
  assert.ok(els.resultsArea.innerHTML.includes('✓ Verified alive'), 'still badged verified');
});

check('ledger: report-driven removals render with real numbers; mechanism sentence always', async () => {
  const { E, els } = makeSandbox();
  await E.loadData();
  E.renderLedger(Object.assign({}, LEDGER, { reportDead: { count: 2, latestDate: '2026-12-27' } }));
  const html = els.ledgerBlock.innerHTML;
  assert.ok(html.includes('2 dead links removed after visitor reports (latest: 27 Dec 2026)'), 'count line with real numbers');
  assert.ok(html.includes('A visitor report never removes a tool by itself'), 'mechanism sentence');
  E.renderLedger(LEDGER); // no reportDead field
  const html2 = els.ledgerBlock.innerHTML;
  assert.ok(!html2.includes('removed after visitor reports'), 'no count line at zero reports');
  assert.ok(html2.includes('A visitor report never removes a tool by itself'), 'mechanism sentence still present');
});

check('resolution clearing: a resolved report returns the control to Report dead link', async () => {
  const { E, els, store } = makeSandbox();
  await E.loadData();
  await E.submitReport('https://formulaone.example/');
  await tick();
  assert.ok(E.isReported('https://formulaone.example/'));
  E.clearResolvedReports({ reportsResolved: ['https://formulaone.example/'] });
  assert.ok(!E.isReported('https://formulaone.example/'), 'submitted state cleared');
  E.runSearch('Excel formula problem', {});
  assert.ok(els.resultsArea.innerHTML.includes('Report dead link'), 'control offered again');
  assert.ok(!els.resultsArea.innerHTML.includes('Reported — we'), 'no stale submitted state');
});

check('no regression: votes, saves and ranking untouched', async () => {
  const { E, els } = makeSandbox();
  await E.loadData();
  E.runSearch('Excel formula problem', {});
  const html = els.resultsArea.innerHTML;
  assert.ok(html.includes('FormulaOne') && html.indexOf('FormulaOne') < html.indexOf('FormulaTwo'), 'order preserved');
  assert.ok(html.includes('data-vote'), 'vote control intact');
  assert.ok(html.includes('data-save'), 'save control intact');
});

(async () => {
  for (const [name, fn] of checks) {
    try { await fn(); console.log('PASS ' + name); pass++; }
    catch (e) { console.log('FAIL ' + name + ' — ' + e.message); fail++; }
  }
  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})();
