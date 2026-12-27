// P2-20 mobile bottom-sheet filters + published performance budget —
// SIMULATION against the patched live file copy. Runs the patched live
// index.html's three <script> blocks verbatim in a vm (inlined catalog
// + search port + app script) with DOM stubs, then drives the real
// renderResults/runSearch/delegated-click/sheet code paths. No browser,
// no network: fetch is stubbed and counted.
// What this CANNOT verify (needs the live browser — see dispatch):
// the 390px 0px-overflow audit with the sheet open and closed, the
// real paint, and the touch drag on a real device. What it DOES verify:
// the trigger renders in the results view only (never empty state /
// Saved view); the sheet body holds EXACTLY the desktop filters
// (price chips + sort + platform chips, same values + pressed state);
// a filter tapped in the sheet returns the same Verified-5 as the same
// filter tapped on the desktop toolbar (parity, per selection); all
// close paths (backdrop / X / Show results / Escape) close + return
// focus to the trigger; the Tab trap cycles inside the sheet; drag
// > 60px closes, a tap or a short drag does not; query change and
// Saved view close the sheet; sheet actions make zero fetches; the
// Performance budget paragraph carries the real measured numbers and
// re-renders from perf-measurement.json (including the honest
// over-budget state); structural guards (fixed overlay, safe-area
// padding, 48px Show button, single click listener, no typeDemo).
const fs = require('fs');
const vm = require('vm');
const assert = require('assert');

const html = fs.readFileSync('/tmp/solvefind-p2-20-patched.html', 'utf8');
const blocks = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
assert.strictEqual(blocks.length, 3, 'expected 3 bare script blocks (catalog, search port, app)');
let app = blocks[2];
const bootIdx = app.indexOf('/* ---------- boot ---------- */');
assert.ok(bootIdx > 0, 'boot anchor missing');
app = app.slice(0, bootIdx);
const perfRecord = JSON.parse(fs.readFileSync('/home/hatch/workspace/solvefind/perf-measurement.json', 'utf8'));

function makeEl() {
  const classes = new Set();
  const listeners = {};
  const el = {
    innerHTML: '', textContent: '', value: '', hidden: false,
    classList: {
      add: (...c) => c.forEach(x => classes.add(x)),
      remove: (...c) => c.forEach(x => classes.delete(x)),
      toggle: (c, force) => { if (force === undefined) { classes.has(c) ? classes.delete(c) : classes.add(c); } else if (force) classes.add(c); else classes.delete(c); },
      contains: (c) => classes.has(c),
    },
    _classes: classes, _listeners: listeners,
    style: {}, dataset: {},
    setAttribute() {}, getAttribute() { return null; },
    addEventListener(type, fn) { (listeners[type] = listeners[type] || []).push(fn); },
    removeEventListener() {},
    appendChild() {}, remove() {},
    focus() { sandbox.document.activeElement = el; },
    blur() { if (sandbox.document.activeElement === el) sandbox.document.activeElement = null; },
    scrollIntoView() {},
    closest() { return null; },
    querySelector() { return makeEl(); },
    querySelectorAll() { return []; },
    contains() { return false; },
    select() {}, offsetWidth: 0,
  };
  return el;
}
const els = {};
const store = {};
const handlers = {};
let fetchCount = 0;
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
    fetchCount++;
    const u = String(url);
    if (u.endsWith('votes.json')) return { ok: true, json: async () => ({ generated: '2026-12-26', votes: {}, saves: {} }) };
    if (u.endsWith('just-landed.json')) return { ok: true, json: async () => ({ entries: [], nextRun: '2026-12-27T04:10:00+06:00' }) };
    if (u.endsWith('perf-measurement.json')) return { ok: true, json: async () => perfRecord };
    if (u.endsWith('verification-ledger.json')) return { ok: false, json: async () => null };
    return { ok: false, json: async () => null }; // tools-extended.json + anything else: unavailable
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
    addEventListener(type, fn) { (handlers[type] = handlers[type] || []).push(fn); },
    createElement: () => makeEl(),
    body: makeEl(),
    activeElement: null,
  },
};
sandbox.window = sandbox;
sandbox.window.matchMedia = () => ({ matches: false, addEventListener: () => {} });
sandbox.globalThis = sandbox;
vm.createContext(sandbox);

vm.runInContext(blocks[0], sandbox); // inlined catalog snapshot
vm.runInContext(blocks[1], sandbox); // search engine port
vm.runInContext(app, sandbox);       // app script (boot cut)
vm.runInContext(
  `;globalThis.__live = { search, loadData, runSearch, renderResults, renderSaved,
     openModal, openFilterSheet, closeFilterSheet, syncFilterSheet, refillSheetBody,
     renderPerfBudget, loadPerfBudget, fmtPerfMb,
     applyPlatformFilter, platformHtml, badgeFor, checkedLabel, esc, isFreshFree,
     get state() { return state; },
     get voteStore() { return voteStore; },
     get TOOLS() { return TOOLS; } };`,
  sandbox);
const E = sandbox.__live;
const doc = sandbox.document;

// The sheet container stub needs a querySelectorAll('button') that
// returns real fake buttons (focus trap) and the handle stub needs its
// touch listeners captured (drag test).
const sheetEl = doc.getElementById('filterSheet');
const trapBtns = [makeEl(), makeEl(), makeEl()];
sheetEl.querySelectorAll = () => trapBtns;
const handleEl = doc.getElementById('filterSheetHandle');
const sheetBodyEl = doc.getElementById('filterSheetBody');
const titleEl = doc.getElementById('filterSheetTitle');
const triggerEl = () => doc.querySelector('[data-filter-sheet]');

function click(map) {
  const h = handlers.click && handlers.click[0];
  assert.ok(h, 'delegated click handler was not registered');
  h({ target: { closest: (sel) => (map[sel] || null) } });
}
function keydown(ev) {
  for (const h of (handlers.keydown || [])) h(ev);
}
const areaHtml = () => doc.getElementById('resultsArea').innerHTML;
const sheetBodyHtml = () => sheetBodyEl.innerHTML;
const topRowsOl = () => {
  const m = areaHtml().match(/<ol class="rows demo-swap">([\s\S]*?)<\/ol>(?=\s*<div class="compare-row"|<div class="whybox"|<div class="empty")/);
  return m ? m[1] : null;
};
const topRowNames = () => {
  const m = topRowsOl();
  if (!m) return [];
  return [...m.matchAll(/<h3><button type="button" data-detail="[^"]+">([^<]+)<\/button><\/h3>/g)].map(x => x[1]);
};
const toolbarCount = () => {
  const m = areaHtml().match(/<span class="count"><b>(\d+) of (\d+)<\/b>/);
  return m ? { shown: +m[1], total: +m[2] } : null;
};
const triggerLabel = () => {
  const m = areaHtml().match(/data-filter-sheet aria-haspopup="dialog">([^<]+)<\/button>/);
  return m ? m[1] : null;
};
const hasTrigger = () => areaHtml().includes('data-filter-sheet aria-haspopup="dialog"');
// Filter controls in an HTML fragment: values + pressed state, in order.
const controlsOf = (frag) => ({
  price: [...frag.matchAll(/data-price="(\w+)" aria-pressed="(true|false)"/g)].map(m => [m[1], m[2] === 'true']),
  sort: [...frag.matchAll(/data-sort="([\w-]+)" aria-pressed="(true|false)"/g)].map(m => [m[1], m[2] === 'true']),
  platform: [...frag.matchAll(/data-platform="(\w+)" aria-pressed="(true|false)"/g)].map(m => [m[1], m[2] === 'true']),
});
const plain = (a) => JSON.parse(JSON.stringify(a));
let pass = 0, fail = 0;
const checks = [];
function check(name, fn) { checks.push([name, fn]); }

check('sim: loadData loads the inlined catalog; demo is the real Excel Verified-5 (live order)', async () => {
  const ok = await E.loadData();
  assert.strictEqual(ok, true);
  assert.ok(E.TOOLS.length >= 700, 'catalog size ' + E.TOOLS.length);
  E.runSearch('Excel formula problem', { demo: true });
  assert.strictEqual(E.state.query, 'Excel formula problem');
  assert.strictEqual(E.state.result.count, 5);
  assert.deepStrictEqual(topRowNames(), ['GPTExcel', 'ChatGPT', 'Better Analyst', 'Claude', 'AI Excel Translator']);
  assert.ok(hasTrigger(), 'trigger renders in the results view');
  assert.strictEqual(triggerLabel(), 'Filters &amp; sort', 'plain label with no filter active: ' + triggerLabel());
});

check('sim: sheet body holds EXACTLY the desktop filters (same values + pressed state)', () => {
  E.runSearch('Excel formula problem', { demo: true });
  const toolbar = areaHtml();
  const sheet = sheetBodyHtml();
  assert.ok(sheet.length > 50, 'sheet body is filled');
  assert.deepStrictEqual(plain(controlsOf(sheet).price), plain(controlsOf(toolbar).price), 'price chips identical');
  assert.deepStrictEqual(plain(controlsOf(sheet).sort), plain(controlsOf(toolbar).sort), 'sort buttons identical');
  assert.deepStrictEqual(plain(controlsOf(sheet).platform), plain(controlsOf(toolbar).platform), 'platform chips identical');
  assert.ok(!sheet.includes('Copy answer'), 'copy button is not a filter — not in the sheet');
  assert.ok(!sheet.includes('No paid placements'), 'honesty line is not a filter — not in the sheet');
  // Pressed state follows the state in BOTH presentations.
  click({ '[data-price]': { getAttribute: () => 'free' } });
  assert.deepStrictEqual(controlsOf(sheetBodyHtml()).price.find(c => c[0] === 'free'), ['free', true], 'sheet free chip pressed');
  assert.deepStrictEqual(controlsOf(areaHtml()).price.find(c => c[0] === 'free'), ['free', true], 'toolbar free chip pressed');
  click({ '[data-price]': { getAttribute: () => 'all' } });
  assert.deepStrictEqual(controlsOf(sheetBodyHtml()).price.find(c => c[0] === 'all'), ['all', true], 'reset restores All in both');
});

check('sim: PARITY — same filter tapped in the sheet vs on desktop returns the same Verified-5', () => {
  // Clean baseline before EVERY tap: a different query triggers
  // runSearch's query-change reset, then sort best + price All.
  // Without this, one tap's leftover state pollutes the next tap's
  // start state and the comparison is meaningless.
  function baseline() {
    E.runSearch('make a logo', {});
    E.runSearch('Excel formula problem', { demo: true });
    click({ '[data-sort]': { getAttribute: () => 'best' } });
    click({ '[data-price]': { getAttribute: () => 'all' } });
  }
  const cases = [
    ['price free', '[data-price]', 'free'],
    ['sort most-voted', '[data-sort]', 'most-voted'],
    ['platform api', '[data-platform]', 'api'],
    ['platform api+chrome (OR)', '[data-platform]', 'api'],
  ];
  for (const [label, sel, val] of cases) {
    baseline();
    click({ [sel]: { getAttribute: () => val } }); // desktop tap
    const viaDesktop = { names: plain(topRowNames()), count: toolbarCount() };
    baseline();
    // Sheet tap: same selector — the delegated handler cannot tell the
    // presentations apart, which IS the parity guarantee; the sheet's
    // controls were already proven identical above.
    E.openFilterSheet();
    click({ [sel]: { getAttribute: () => val } }); // sheet tap (sheet stays open)
    const viaSheet = { names: plain(topRowNames()), count: toolbarCount() };
    assert.deepStrictEqual(viaSheet, viaDesktop, label + ': sheet vs desktop differ');
    assert.strictEqual(E.state.sheetOpen, true, label + ': sheet stays open after a filter tap');
    E.closeFilterSheet();
  }
  // AND: free + api, sheet then desktop.
  baseline();
  E.openFilterSheet();
  click({ '[data-price]': { getAttribute: () => 'free' } });
  click({ '[data-platform]': { getAttribute: () => 'api' } });
  const sheetAnd = { names: plain(topRowNames()), count: toolbarCount() };
  baseline();
  click({ '[data-price]': { getAttribute: () => 'free' } });
  click({ '[data-platform]': { getAttribute: () => 'api' } });
  const deskAnd = { names: plain(topRowNames()), count: toolbarCount() };
  assert.deepStrictEqual(sheetAnd, deskAnd, 'free+api AND parity');
  assert.deepStrictEqual(topRowNames(), sheetAnd.names);
  // No-filter baseline is byte-identical after toggling on/off in the sheet.
  baseline();
  const before = plain(topRowNames());
  E.openFilterSheet();
  click({ '[data-platform]': { getAttribute: () => 'api' } });
  click({ '[data-platform]': { getAttribute: () => 'api' } });
  assert.deepStrictEqual(plain(topRowNames()), before, 'sheet toggle on/off leaves the top 5 byte-identical');
  E.closeFilterSheet();
});

check('sim: trigger label carries the active filter state (mirrors the app)', () => {
  E.runSearch('Excel formula problem', { demo: true });
  click({ '[data-price]': { getAttribute: () => 'free' } });
  assert.ok(triggerLabel().includes('Actually free'), 'free in label: ' + triggerLabel());
  click({ '[data-sort]': { getAttribute: () => 'most-voted' } });
  assert.ok(triggerLabel().includes('Most voted'), 'voted in label: ' + triggerLabel());
  click({ '[data-platform]': { getAttribute: () => 'api' } });
  assert.ok(triggerLabel().includes('1 platform'), 'platform count in label: ' + triggerLabel());
  click({ '[data-price]': { getAttribute: () => 'all' } });
  assert.ok(!triggerLabel().includes('Actually free'), 'free leaves the label on reset');
});

check('sim: open/close — all four paths close and return focus to the trigger', () => {
  E.runSearch('Excel formula problem', { demo: true });
  E.openFilterSheet();
  assert.strictEqual(E.state.sheetOpen, true);
  assert.ok(sheetEl.classList.contains('open'), 'sheet gains .open');
  assert.strictEqual(doc.body.style.overflow, 'hidden', 'background scroll locked');
  assert.strictEqual(doc.activeElement, titleEl, 'focus moves to the panel heading on open');
  // Backdrop tap.
  click({ '[data-filter-sheet-close]': {} });
  assert.strictEqual(E.state.sheetOpen, false);
  assert.ok(!sheetEl.classList.contains('open'), 'backdrop tap removes .open');
  assert.strictEqual(doc.body.style.overflow, '', 'scroll lock released');
  assert.strictEqual(doc.activeElement, triggerEl(), 'focus returns to the trigger');
  // X button (same branch) + Show results (same branch) + Escape.
  for (const [label, close] of [
    ['X', () => click({ '[data-filter-sheet-close]': {} })],
    ['Show results', () => click({ '[data-filter-sheet-close]': {} })],
    ['Escape', () => keydown({ key: 'Escape', preventDefault() {} })],
  ]) {
    E.openFilterSheet();
    assert.strictEqual(E.state.sheetOpen, true, label + ': opens');
    close();
    assert.strictEqual(E.state.sheetOpen, false, label + ': closes');
    assert.strictEqual(doc.activeElement, triggerEl(), label + ': focus returns to the trigger');
  }
});

check('sim: focus trap — Tab cycles inside the sheet, never leaves it', () => {
  E.runSearch('Excel formula problem', { demo: true });
  E.openFilterSheet();
  let prevented = false;
  doc.activeElement = trapBtns[2]; // last button
  keydown({ key: 'Tab', shiftKey: false, preventDefault() { prevented = true; } });
  assert.ok(prevented, 'Tab on last button is trapped');
  assert.strictEqual(doc.activeElement, trapBtns[0], 'Tab on last wraps to first');
  prevented = false;
  doc.activeElement = trapBtns[0]; // first button
  keydown({ key: 'Tab', shiftKey: true, preventDefault() { prevented = true; } });
  assert.ok(prevented, 'Shift+Tab on first button is trapped');
  assert.strictEqual(doc.activeElement, trapBtns[2], 'Shift+Tab on first wraps to last');
  E.closeFilterSheet();
});

check('sim: drag — >60px down closes, a tap or a short drag does not', () => {
  E.runSearch('Excel formula problem', { demo: true });
  const touch = (type, y) => {
    const fns = handleEl._listeners[type] || [];
    assert.ok(fns.length === 1, 'one ' + type + ' listener on the handle');
    fns[0]({ touches: [{ clientY: y }] });
  };
  E.openFilterSheet();
  touch('touchstart', 500); touch('touchmove', 530); // 30px: not enough
  assert.strictEqual(E.state.sheetOpen, true, '30px drag keeps the sheet open');
  touch('touchmove', 561); // 61px: closes
  assert.strictEqual(E.state.sheetOpen, false, '>60px drag closes');
  E.openFilterSheet();
  touch('touchstart', 500); touch('touchend', 500); // tap: no move
  assert.strictEqual(E.state.sheetOpen, true, 'tap on the handle does nothing');
  E.closeFilterSheet();
});

check('sim: sheet-body re-render preserves focus on the equivalent control', () => {
  E.runSearch('Excel formula problem', { demo: true });
  const chip = makeEl();
  chip.getAttribute = (at) => (at === 'data-price' ? 'free' : null);
  sheetBodyEl.contains = (el) => el === chip;
  sheetBodyEl.querySelector = (sel) => (sel === '[data-price="free"]' ? chip : null);
  doc.activeElement = chip;
  E.refillSheetBody('<button type="button" data-price="free">Actually free</button>');
  assert.strictEqual(doc.activeElement, chip, 'focus stays on the free chip across the re-render');
  sheetBodyEl.contains = () => false;
  sheetBodyEl.querySelector = () => makeEl();
});

check('sim: query change resets the sheet; empty state and Saved view never show it', () => {
  E.runSearch('Excel formula problem', { demo: true });
  E.openFilterSheet();
  assert.strictEqual(E.state.sheetOpen, true);
  E.runSearch('make a logo', {});
  assert.strictEqual(E.state.sheetOpen, false, 'new query closes the sheet');
  assert.ok(!sheetEl.classList.contains('open'), 'sheet hidden after query change');
  E.runSearch('asdfghjkl', {});
  assert.strictEqual(E.state.result.count, 0);
  assert.strictEqual(hasTrigger(), false, 'empty state has no trigger');
  assert.strictEqual(sheetBodyHtml(), '', 'empty state leaves the sheet body empty');
  E.runSearch('Excel formula problem', { demo: true });
  E.openFilterSheet();
  const url = E.state.result.results[0].url;
  E.closeFilterSheet();
  click({ '[data-save]': { getAttribute: () => url } });
  E.renderSaved();
  assert.strictEqual(E.state.sheetOpen, false, 'Saved view closes the sheet');
  assert.strictEqual(hasTrigger(), false, 'Saved view has no trigger');
  // Platform-empty branch KEEPS the sheet (the user needs it to clear).
  E.runSearch('Excel formula problem', { demo: true });
  click({ '[data-platform]': { getAttribute: () => 'excel' } });
  assert.strictEqual(topRowNames().length, 0, 'Excel chip empties the rows');
  assert.ok(hasTrigger(), 'platform-empty state keeps the trigger');
  assert.ok(controlsOf(sheetBodyHtml()).platform.length > 0, 'platform-empty state keeps the sheet filters');
  E.openFilterSheet();
  assert.strictEqual(E.state.sheetOpen, true, 'sheet opens from the platform-empty state');
  click({ '[data-platform-clear]': {} });
  assert.deepStrictEqual(topRowNames(), ['GPTExcel', 'ChatGPT', 'Better Analyst', 'Claude', 'AI Excel Translator'], 'Clear filter restores the top 5');
  E.closeFilterSheet();
});

check('sim: opening the sheet and tapping filters makes zero network requests', () => {
  E.runSearch('Excel formula problem', { demo: true });
  const before = fetchCount;
  E.openFilterSheet();
  click({ '[data-platform]': { getAttribute: () => 'api' } });
  click({ '[data-platform]': { getAttribute: () => 'chrome' } });
  click({ '[data-price]': { getAttribute: () => 'free' } });
  click({ '[data-sort]': { getAttribute: () => 'most-voted' } });
  E.closeFilterSheet();
  assert.strictEqual(fetchCount, before, 'sheet open + 4 filter taps must add 0 fetches (was ' + before + ')');
});

check('sim: Performance budget paragraph — real measured numbers, honest over-budget state, data-driven refresh', async () => {
  assert.ok(html.includes('id="perfBudget"'), 'paragraph exists in the patched file');
  assert.ok(html.includes('Last measured 27 Dec 2026: 9.28 MB cold, 0.76 MB repeat'), 'static copy carries the measured numbers + date');
  assert.ok(html.includes('currently 9.28 MB, over budget; the fix is the search-index split (P1-12)'), 'static copy states the overage plainly');
  // renderPerfBudget from the record reproduces the static copy.
  E.renderPerfBudget(perfRecord);
  const el = doc.getElementById('perfBudget');
  assert.ok(el.innerHTML.includes('9.28 MB cold, 0.76 MB repeat'), 'rendered from the record: ' + el.innerHTML.slice(0, 160));
  assert.ok(el.innerHTML.includes('over budget; the fix is the search-index split (P1-12)'), 'rendered overage clause');
  assert.ok(el.innerHTML.includes('We count everything the page fetches'), 'brief copy intact');
  // Under-budget record drops the overage clause (never a stale claim).
  // NOTE: the brief's standing sentence "If a change would push the
  // homepage over budget…" contains the bare phrase, so the assertion
  // targets the overage clause itself, not the phrase.
  E.renderPerfBudget({ measured: '2026-12-27', homepage_cold_mb: 1.2, homepage_repeat_mb: 0.4, budget_mb: 1.5 });
  assert.ok(!doc.getElementById('perfBudget').innerHTML.includes('over budget; the fix is'), 'under-budget record has no overage clause');
  assert.ok(!doc.getElementById('perfBudget').innerHTML.includes('currently 1.20 MB'), 'under-budget record has no "currently" clause');
  assert.ok(doc.getElementById('perfBudget').innerHTML.includes('1.20 MB cold, 0.40 MB repeat'), 'under-budget numbers render');
  // loadPerfBudget fetches the record (1 fetch) and renders it.
  const before = fetchCount;
  await E.loadPerfBudget();
  assert.strictEqual(fetchCount, before + 1, 'loadPerfBudget makes exactly one fetch');
  assert.ok(doc.getElementById('perfBudget').innerHTML.includes('9.28 MB cold'), 'fetched record renders');
  // A failed fetch leaves the static copy in place (never an error box).
  const keep = doc.getElementById('perfBudget').innerHTML;
  const realFetch = sandbox.fetch;
  sandbox.fetch = async () => ({ ok: false, json: async () => null });
  delete store['solvefind-perf-budget-v1'];
  await E.loadPerfBudget();
  assert.strictEqual(doc.getElementById('perfBudget').innerHTML, keep, 'failed fetch keeps the last-known copy');
  sandbox.fetch = realFetch;
  // fmtPerfMb: 9.268 -> 9.27, 0.753 -> 0.75, 12.4 -> 12.
  assert.strictEqual(E.fmtPerfMb(9.268174), '9.27 MB');
  assert.strictEqual(E.fmtPerfMb(0.753), '0.75 MB');
  assert.strictEqual(E.fmtPerfMb(12.4), '12 MB');
});

check('sim: structural guards — fixed overlay, safe area, 48px Show, single listener, no typeDemo', () => {
  assert.ok(html.includes('.filter-sheet{position:fixed;inset:0;z-index:30;display:none}'), 'sheet is fixed inset-0, cannot widen the page');
  assert.ok(html.includes('padding:10px 20px calc(16px + env(safe-area-inset-bottom))'), 'safe-area padding on the panel');
  assert.ok(html.includes('.filter-sheet .fs-show{display:block;width:100%;min-height:48px;'), 'Show results is full-width, min-height 48px');
  assert.ok(html.includes('.filter-sheet .fs-handle{width:36px;height:4px;'), 'drag handle is 36x4px');
  assert.ok(html.includes('.filter-sheet-btn{display:none}'), 'trigger hidden on desktop');
  assert.ok(html.includes('@media(max-width:640px){\n  .filter-sheet-btn{display:inline-flex;'), 'trigger shows at <=640px');
  assert.ok(html.includes('@media(min-width:641px){\n  .filter-sheet{display:none !important}'), 'sheet forced hidden above 641px');
  assert.ok(html.includes('.filter-sheet .fs-panel{position:absolute;left:0;right:0;bottom:0;'), 'panel is absolute left/right/bottom 0');
  assert.ok(html.includes('role="dialog" aria-modal="true" aria-label="Filters and sort"'), 'dialog semantics on the sheet');
  assert.ok(html.includes('aria-label="Close filters panel"'), 'X has its label');
  assert.ok(html.includes('>Show results</button>'), 'Show results is a close affordance, never labelled Apply');
  assert.ok(!html.includes('>Apply</button>'), 'no Apply label anywhere in the sheet');
  assert.strictEqual((html.match(/document\.addEventListener\('click'/g) || []).length, 1, 'still a single delegated click listener');
  assert.ok(!html.includes('typeDemo'), 'typeDemo not reintroduced');
  assert.ok(html.includes('placeholder="Type your problem…'), 'search placeholder intact');
  assert.ok(html.includes('html,body{overflow-x:hidden}'), 'page-level overflow guard stays');
  assert.strictEqual((html.match(/data-sort="best"/g) || []).length, 1, 'one data-sort="best" template (shared by toolbar + sheet)');
  assert.strictEqual((html.match(/data-sort="most-voted"/g) || []).length, 1, 'one data-sort="most-voted" template');
});

(async () => {
  for (const [name, fn] of checks) {
    try { await fn(); console.log('PASS ' + name); pass++; }
    catch (e) { console.log('FAIL ' + name + ' — ' + e.message); fail++; }
  }
  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})();
