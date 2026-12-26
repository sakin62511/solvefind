// P1-7 "Show all verified matches" — SIMULATION against the patched live file copy.
// Runs the patched live index.html's three <script> blocks verbatim in a
// vm (inlined catalog + search port + app script) with DOM stubs, then
// drives the real renderResults/runSearch/delegated-click code paths.
// No browser, no network: fetch is stubbed and counted.
// What this CANNOT verify (needs the live browser — see dispatch):
// the 390px 0px-overflow audit with the list expanded, and the real-page
// paint. What it DOES verify: the button count N is the real post-filter
// genuine count; expansion lists exactly the genuine verified matches in
// rank order (06, 07, ...; rank 10 renders "10", not "010"); top 5
// unchanged (live order GPTExcel, ChatGPT, Better Analyst, Claude,
// AI Excel Translator); collapse returns to the Verified-5; <=5-genuine
// queries show no button; "More tools" still sits below, unchanged;
// the 20-render cap + count line; filter checks (Actually-Free drops N,
// expanded rows all actually free; Most-voted re-orders top 5 only);
// state rules (reset on query change, preserved on sort/price/vote,
// auto-collapse when a filter drops allGenuine to <= 5); zero fetches
// on toggle; empty + Saved views show no button.
const fs = require('fs');
const vm = require('vm');
const assert = require('assert');

const html = fs.readFileSync('/tmp/solvefind-p1-7-patched.html', 'utf8');
const blocks = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
assert.strictEqual(blocks.length, 3, 'expected 3 bare script blocks (catalog, search port, app)');
let app = blocks[2];
const bootIdx = app.indexOf('/* ---------- boot ---------- */');
assert.ok(bootIdx > 0, 'boot anchor missing');
app = app.slice(0, bootIdx);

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
     badgeFor, checkedLabel, esc, isFreshFree,
     get state() { return state; },
     get voteStore() { return voteStore; },
     get TOOLS() { return TOOLS; } };`,
  sandbox);
const E = sandbox.__live;

function click(map) {
  const h = handlers.click && handlers.click[0];
  assert.ok(h, 'delegated click handler was not registered');
  h({ target: { closest: (sel) => (map[sel] || null) } });
}
const areaHtml = () => sandbox.document.getElementById('resultsArea').innerHTML;
// Top-5 row names only (the first <ol class="rows demo-swap">). The
// closing </ol> must be the one followed by the compare toggle / whybox —
// a row's own steps <ol> closes with </details> instead.
const topRowsOl = () => {
  const m = areaHtml().match(/<ol class="rows demo-swap">([\s\S]*?)<\/ol>(?=\s*<div class="compare-row"|<div class="whybox")/);
  return m ? m[1] : null;
};
const topRowNames = () => {
  const m = topRowsOl();
  if (!m) return [];
  return [...m.matchAll(/<h3><button type="button" data-detail="[^"]+">([^<]+)<\/button><\/h3>/g)].map(x => x[1]);
};
const topRowRanks = () => {
  const m = topRowsOl();
  if (!m) return [];
  return [...m.matchAll(/<div class="rank"><b>(\d+)<\/b><\/div>/g)].map(x => x[1]);
};
// Show-all buttons (top + bottom when open).
const showAllButtons = () => [...areaHtml().matchAll(/class="compare-toggle" data-showall-toggle aria-expanded="(true|false)" aria-controls="showAllList">([^<]+)</g)]
  .map(m => ({ expanded: m[1] === 'true', label: m[2] }));
const hasShowAllList = () => areaHtml().includes('id="showAllList"');
// Expanded rows: names + ranks inside #showAllList's <ol> only. The
// closing </ol> must be the one followed by the count line / bottom
// collapse button — a row's own steps <ol> closes with </details>.
const expandedOl = () => {
  const m = areaHtml().match(/<div id="showAllList"><ol class="rows">([\s\S]*?)<\/ol>(?=\s*(?:<p class="showall-count"|<div class="showall-row"))/);
  return m ? m[1] : null;
};
const expandedNames = () => {
  const s = expandedOl();
  if (!s) return null;
  return [...s.matchAll(/<h3><button type="button" data-detail="[^"]+">([^<]+)<\/button><\/h3>/g)].map(x => x[1]);
};
const expandedRanks = () => {
  const s = expandedOl();
  if (!s) return null;
  return [...s.matchAll(/<div class="rank"><b>(\d+)<\/b><\/div>/g)].map(x => x[1]);
};
const countLine = () => {
  const m = areaHtml().match(/<p class="showall-count">([^<]+)<\/p>/);
  return m ? m[1] : null;
};

// Cross-realm plain copy: values built inside the vm have a different
// Array prototype, so assert.deepStrictEqual against a host array fails
// ("same structure but not reference-equal") without this.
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
  // Live port order (differs from repo search.js: the port's intent +
  // pricing-freshness routing ranks Better Analyst above Claude here).
  assert.deepStrictEqual(topRowNames(), ['GPTExcel', 'ChatGPT', 'Better Analyst', 'Claude', 'AI Excel Translator']);
  assert.deepStrictEqual(topRowRanks(), ['01', '02', '03', '04', '05']);
});

check('sim: Excel button shows the real genuine count; allGenuine first 5 == Verified-5', () => {
  const r = E.state.result;
  assert.ok(Array.isArray(r.allGenuine), 'allGenuine must be an array');
  assert.ok(r.allGenuine.length > 5, 'Excel genuine pool must exceed 5, got ' + r.allGenuine.length);
  assert.deepStrictEqual(plain(r.allGenuine.slice(0, 5).map(x => x.name)), topRowNames(), 'allGenuine first 5 must equal the Verified-5');
  assert.ok(r.allGenuine.every(x => x.genuine === true), 'every allGenuine entry carries genuine:true');
  assert.ok(r.allGenuine.every(x => x.verified !== false), 'every allGenuine entry is verified');
  const btns = showAllButtons();
  assert.strictEqual(btns.length, 1, 'one show-all button when closed, got ' + btns.length);
  assert.strictEqual(btns[0].label, 'Show all verified matches (' + r.allGenuine.length + ')', 'button label must state the real count');
  assert.strictEqual(btns[0].expanded, false);
  assert.strictEqual(hasShowAllList(), false, 'no expanded list while closed');
  console.log('    (live Excel genuine count N = ' + r.allGenuine.length + ')');
});

check('sim: expanding lists exactly the genuine matches in rank order; rank 10 is "10"', () => {
  const r = E.state.result;
  const n = r.allGenuine.length;
  click({ '[data-showall-toggle]': {} });
  assert.strictEqual(E.state.showAllOpen, true);
  const btns = showAllButtons();
  assert.strictEqual(btns.length, 2, 'open state has top + bottom buttons');
  assert.strictEqual(btns[0].label, 'Show only the Verified 5');
  assert.strictEqual(btns[0].expanded, true);
  assert.ok(btns[1].label.startsWith('Show only the Verified 5'), 'bottom collapse affordance present: ' + btns[1].label);
  assert.strictEqual(hasShowAllList(), true);
  const names = expandedNames();
  const ranks = expandedRanks();
  const expectRows = Math.min(n, 20) - 5;
  assert.strictEqual(names.length, expectRows, 'expanded rows must be min(N,20)-5, got ' + names.length);
  assert.deepStrictEqual(plain(names), plain(r.allGenuine.slice(5, 20).map(x => x.name)), 'expanded rows must be allGenuine[5..20) in rank order');
  assert.deepStrictEqual(plain(ranks), plain(r.allGenuine.slice(5, 20).map((_, i) => String(6 + i).padStart(2, '0'))), 'ranks must read 06, 07, ...');
  assert.ok(ranks.includes('10'), 'rank 10 must render as "10"');
  assert.ok(!areaHtml().includes('<b>010</b>'), 'rank 10 must never render as "010"');
  assert.ok(!areaHtml().includes('<b>06</b></div>') === false, 'rank 06 present');
  // Top 5 unchanged by expanding.
  assert.deepStrictEqual(topRowNames(), ['GPTExcel', 'ChatGPT', 'Better Analyst', 'Claude', 'AI Excel Translator']);
  // Placement: after the whybox, before "More tools (not yet verified)".
  const h = areaHtml();
  assert.ok(h.indexOf('Show all verified matches') === -1 || h.indexOf('Show only the Verified 5') > h.indexOf('whybox'), 'button sits after the whybox');
  assert.ok(h.indexOf('showAllList') < h.indexOf('More tools (not yet verified)'), 'expanded list sits above More tools');
  assert.ok(h.includes('More tools (not yet verified)'), 'More tools section still present below');
  // Count line only when N > 20.
  if (n > 20) assert.strictEqual(countLine(), 'Showing 20 of ' + n + ' verified matches');
  else assert.strictEqual(countLine(), null, 'no count line when N <= 20');
});

check('sim: bottom collapse button collapses; top button re-opens and re-collapses', () => {
  // Bottom button is the second [data-showall-toggle] in the DOM; the
  // delegated handler flips the same flag either way.
  click({ '[data-showall-toggle]': {} });
  assert.strictEqual(E.state.showAllOpen, false);
  assert.strictEqual(hasShowAllList(), false);
  assert.strictEqual(showAllButtons().length, 1);
  assert.deepStrictEqual(topRowNames(), ['GPTExcel', 'ChatGPT', 'Better Analyst', 'Claude', 'AI Excel Translator']);
  click({ '[data-showall-toggle]': {} });
  assert.strictEqual(E.state.showAllOpen, true);
  assert.strictEqual(hasShowAllList(), true);
  click({ '[data-showall-toggle]': {} });
  assert.strictEqual(E.state.showAllOpen, false);
  assert.strictEqual(hasShowAllList(), false);
});

check('sim: <=5-genuine queries show no button (canva: 1; Clean messy data: 3)', () => {
  E.runSearch('canva', {});
  assert.strictEqual(E.state.result.allGenuine.length, 1);
  assert.strictEqual(showAllButtons().length, 0, 'canva must show no button');
  assert.strictEqual(hasShowAllList(), false);
  E.runSearch('Clean messy data', {});
  assert.strictEqual(E.state.result.allGenuine.length, 3);
  assert.strictEqual(showAllButtons().length, 0, 'Clean messy data must show no button');
  assert.strictEqual(E.state.result.genuineCount, 3, 'honesty line still 3 exact + 2 related');
  assert.strictEqual(E.state.result.filledCount, 2);
});

check('sim: 20-render cap — a >20-genuine query renders 15 extra rows + count line', () => {
  E.runSearch('build a website', {});
  const n = E.state.result.allGenuine.length;
  console.log('    (live "build a website" genuine N = ' + n + ')');
  assert.ok(n > 5, 'build-a-website must have a button');
  click({ '[data-showall-toggle]': {} });
  const names = expandedNames();
  if (n > 20) {
    assert.strictEqual(names.length, 15, 'cap: exactly 15 expanded rows when N > 20');
    assert.deepStrictEqual(plain(expandedRanks()), ['06', '07', '08', '09', '10', '11', '12', '13', '14', '15', '16', '17', '18', '19', '20']);
    assert.strictEqual(countLine(), 'Showing 20 of ' + n + ' verified matches');
  } else {
    assert.strictEqual(names.length, n - 5);
    assert.strictEqual(countLine(), null);
  }
  assert.deepStrictEqual(plain(names), plain(E.state.result.allGenuine.slice(5, 20).map(x => x.name)));
});

check('sim: query change resets showAllOpen to closed', () => {
  E.runSearch('Excel formula problem', { demo: true });
  click({ '[data-showall-toggle]': {} });
  assert.strictEqual(E.state.showAllOpen, true);
  E.runSearch('make a logo', {});
  assert.strictEqual(E.state.showAllOpen, false, 'new query starts collapsed');
  assert.strictEqual(hasShowAllList(), false);
});

check('sim: Actually-Free chip drops N to the filtered genuine count; expanded rows are all actually free', () => {
  E.runSearch('Excel formula problem', { demo: true });
  const nAll = E.state.result.allGenuine.length;
  click({ '[data-showall-toggle]': {} });
  assert.strictEqual(E.state.showAllOpen, true);
  click({ '[data-price]': { getAttribute: () => 'free' } });
  const r = E.state.result;
  assert.ok(r.allGenuine.length <= nAll, 'free filter must not grow N (' + r.allGenuine.length + ' vs ' + nAll + ')');
  assert.ok(r.allGenuine.length >= 1, 'free Excel genuine pool is non-empty');
  // Invariant: button present iff filtered N > 5; open state preserved
  // iff N > 5, auto-collapsed otherwise.
  if (r.allGenuine.length > 5) {
    assert.strictEqual(E.state.showAllOpen, true, 'open state preserved across price-filter change when N stays > 5');
    const btns = showAllButtons();
    assert.strictEqual(btns[0].label, 'Show all verified matches (' + r.allGenuine.length + ')', 'button N is the post-filter count');
    const names = expandedNames();
    const byUrl = {};
    for (const t of E.TOOLS) byUrl[t.url] = t;
    for (const name of names) {
      const row = r.allGenuine.find(x => x.name === name);
      assert.ok(row, 'expanded row must come from allGenuine: ' + name);
      assert.ok(E.isFreshFree(byUrl[row.url]), 'expanded row must be actually free (fresh read): ' + name);
    }
    assert.ok(names.every(nm => {
      const row = r.allGenuine.find(x => x.name === nm);
      return row && E.isFreshFree(byUrl[row.url]);
    }), 'every expanded row actually free');
  } else {
    assert.strictEqual(E.state.showAllOpen, false, 'auto-collapse when the filter drops allGenuine to <= 5');
    assert.strictEqual(showAllButtons().length, 0, 'no button when filtered N <= 5');
    assert.strictEqual(hasShowAllList(), false);
  }
  console.log('    (free-filtered Excel genuine N = ' + r.allGenuine.length + ')');
  click({ '[data-price]': { getAttribute: () => 'all' } });
  assert.strictEqual(E.state.result.allGenuine.length, nAll, 'back to All restores the unfiltered N');
});

check('sim: price-filter preservation with a big pool — open state survives when N stays > 5', () => {
  E.runSearch('build a website', {});
  const nAll = E.state.result.allGenuine.length;
  assert.ok(nAll > 20, 'build-a-website pool is big (' + nAll + ')');
  click({ '[data-showall-toggle]': {} });
  assert.strictEqual(E.state.showAllOpen, true);
  click({ '[data-price]': { getAttribute: () => 'free' } });
  const r = E.state.result;
  console.log('    (free-filtered build-a-website genuine N = ' + r.allGenuine.length + ')');
  if (r.allGenuine.length > 5) {
    assert.strictEqual(E.state.showAllOpen, true, 'open state preserved when filtered N stays > 5');
    assert.strictEqual(showAllButtons().length, 2, 'top + bottom buttons while open');
    assert.strictEqual(showAllButtons()[0].label, 'Show only the Verified 5', 'open-state label is the collapse label');
    assert.strictEqual(expandedNames().length, Math.min(r.allGenuine.length, 20) - 5, 'expanded rows match the filtered N');
    const byUrl = {};
    for (const t of E.TOOLS) byUrl[t.url] = t;
    assert.ok(expandedNames().every(nm => {
      const row = r.allGenuine.find(x => x.name === nm);
      return row && E.isFreshFree(byUrl[row.url]);
    }), 'every expanded row actually free under the free filter');
  } else {
    assert.strictEqual(E.state.showAllOpen, false, 'auto-collapse when the filter drops N to <= 5');
    assert.strictEqual(showAllButtons().length, 0);
  }
  click({ '[data-price]': { getAttribute: () => 'all' } });
  assert.strictEqual(E.state.result.allGenuine.length, nAll);
});

check('sim: Most-voted re-orders the top 5 only; expanded rows stay in best-match rank order', () => {
  E.runSearch('Excel formula problem', { demo: true });
  click({ '[data-showall-toggle]': {} });
  const bestOrder = plain(E.state.result.allGenuine.map(x => x.name));
  const bestExpanded = plain(expandedNames());
  // Vote the #5 tool so Most-voted must move it.
  const fifth = E.state.result.results[4];
  click({ '[data-vote]': { getAttribute: () => fifth.url } });
  assert.strictEqual(E.state.showAllOpen, true, 'voting must not collapse the expansion');
  click({ '[data-sort]': { getAttribute: () => 'most-voted' } });
  assert.strictEqual(E.state.showAllOpen, true, 'sorting must not collapse the expansion');
  const top = topRowNames();
  assert.strictEqual(top[0], fifth.name, 'voted tool leads the top 5 in Most-voted order');
  assert.notDeepStrictEqual(plain(top), ['GPTExcel', 'ChatGPT', 'Better Analyst', 'Claude', 'AI Excel Translator'], 'top 5 must have re-ordered');
  assert.deepStrictEqual(plain(E.state.result.allGenuine.map(x => x.name)), bestOrder, 'allGenuine itself never re-sorts');
  assert.deepStrictEqual(plain(expandedNames()), bestExpanded, 'expanded rows stay in best-match rank order under Most-voted');
  assert.deepStrictEqual(plain(topRowNames()), plain(E.state.result.results.map(x => x.name)), 'top rows are the re-ordered results, in order');
  click({ '[data-sort]': { getAttribute: () => 'best' } });
  assert.deepStrictEqual(topRowNames(), ['GPTExcel', 'ChatGPT', 'Better Analyst', 'Claude', 'AI Excel Translator'], 'back to Best match restores the live top 5');
  assert.strictEqual(E.state.showAllOpen, true, 'still open after sorting back');
});

check('sim: empty state and Saved view never show the button or list', () => {
  E.runSearch('asdfghjkl', {});
  assert.strictEqual(E.state.result.count, 0);
  assert.strictEqual(showAllButtons().length, 0, 'empty state must not render the button');
  assert.strictEqual(hasShowAllList(), false);
  E.runSearch('Excel formula problem', { demo: true });
  const url = E.state.result.results[0].url;
  click({ '[data-save]': { getAttribute: () => url } });
  E.renderSaved();
  assert.ok(areaHtml().includes('GPTExcel'), 'saved view lists the saved tool');
  assert.strictEqual(showAllButtons().length, 0, 'Saved view must not render the button');
  assert.strictEqual(hasShowAllList(), false);
});

check('sim: toggling makes zero network requests', () => {
  E.runSearch('Excel formula problem', { demo: true });
  const before = fetchCount;
  click({ '[data-showall-toggle]': {} });
  click({ '[data-showall-toggle]': {} });
  click({ '[data-showall-toggle]': {} });
  assert.strictEqual(fetchCount, before, 'three toggle flips must add 0 fetches (was ' + before + ')');
});

check('sim: port results all carry a boolean genuine flag; allGenuine shape matches results', () => {
  for (const q of ['Excel formula problem', 'Clean messy data', 'automate repetitive Excel work', 'make a logo']) {
    const r = E.search(q, { voteStore: E.voteStore });
    assert.ok(r.results.every(x => typeof x.genuine === 'boolean'), q + ': every result needs a boolean genuine flag');
    assert.ok(Array.isArray(r.allGenuine), q + ': allGenuine must exist');
    assert.ok(r.allGenuine.every(x => x.genuine === true && x.verified !== false), q + ': allGenuine entries genuine + verified');
    const keys = Object.keys(r.results[0] || {}).filter(k => k !== 'votes' && k !== 'communityPick').sort();
    assert.ok(r.allGenuine.every(x => {
      const xk = Object.keys(x).sort();
      return JSON.stringify(xk) === JSON.stringify(keys);
    }), q + ': allGenuine entries must share the results object shape');
    assert.strictEqual(r.count, r.results.length, q + ': count unchanged');
    assert.strictEqual(r.total, 5, q + ': total is VERIFIED_COUNT (5)');
  }
});

check('sim: structural guards — pill + count line styles, single click listener, no 010 anywhere', () => {
  assert.ok(html.includes('.showall-row{margin-top:14px}'), 'showall-row CSS present');
  assert.ok(html.includes('.showall-count{font-family:var(--mono);font-size:12px;color:var(--muted);margin:12px 0 0}'), 'count-line CSS present');
  assert.ok(html.includes('html,body{overflow-x:hidden}'), 'page-level overflow guard stays');
  assert.ok(!html.includes('<b>010</b>'), 'no 010 literal anywhere in the patched file');
  assert.ok(html.includes("String(i+1).padStart(2,'0')"), 'rowHtml rank uses padStart');
  assert.strictEqual((html.match(/document\.addEventListener\('click'/g) || []).length, 1, 'still a single delegated click listener');
  assert.strictEqual((html.match(/data-showall-toggle/g) || []).length, 3, 'two buttons + one handler branch');
  // The P1-6 compare toggle is untouched by this patch.
  assert.ok(html.includes('data-compare-toggle'), 'compare toggle still present');
  assert.strictEqual((html.match(/data-compare-toggle/g) || []).length, 2, 'compare toggle: one button + one handler branch');
});

(async () => {
  for (const [name, fn] of checks) {
    try { await fn(); console.log('PASS ' + name); pass++; }
    catch (e) { console.log('FAIL ' + name + ' — ' + e.message); fail++; }
  }
  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})();
