// P1-13 "Dark-mode theme" — SIMULATION against the patched live file copy.
// Runs the patched script blocks verbatim in a vm sandbox with stubbed DOM /
// matchMedia / localStorage, proving the theme logic as written: the
// system -> light -> dark -> system cycle with persistence, OS-following
// while in system, a manual Light choice surviving a dark OS, the no-flash
// script sitting before the stylesheet, zero colour literals outside the
// token definitions, and the contrast table re-measured from the shipped
// token values. Pending a real browser: cold-load flash check, 390px
// topbar fit, and screenshots in both modes at 390px and 1280px.
const fs = require('fs');
const vm = require('vm');
const assert = require('assert');

const PATCHED = '/tmp/solvefind-p1-13-patched.html';
const VOTES = { generated: '2026-12-26', votes: {}, saves: {} };
const TOOLS = [
  { name: 'ExampleTool1', url: 'https://exampletool1.com', category: 'excel', sub: 'formula', free: true, desc: 'Catalog desc.', best: 'Best for Excel formulas.', limits: '', steps: ['Open it.'], source: 'flagship', checked: '2026-12-26', http: 200, checked_at: '2026-12-26T02:00:00+06:00', verified: true, verified_via: 'curl', pricingCheckedAt: '2026-12-26', pricingUrl: 'https://exampletool1.com/pricing' },
];

function makeEl() {
  const el = {
    innerHTML: '', textContent: '', value: '', hidden: false,
    classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } },
    style: {}, dataset: {}, _handlers: {},
    setAttribute(k, v) { el['attr:' + k] = v; }, getAttribute(k) { return el['attr:' + k] || null; },
    addEventListener(t, fn) { (el._handlers[t] = el._handlers[t] || []).push(fn); },
    removeEventListener() {},
    click() { (el._handlers.click || []).forEach(fn => fn({ target: el })); },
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
  // blocks: [0] no-flash, [1] inlined catalog, [2] JS part 1, [3] JS part 2
  assert.strictEqual(blocks.length, 4, 'expected 4 plain <script> blocks, got ' + blocks.length);
  return { noflash: blocks[0], js1: blocks[2], js2: blocks[3] };
}

// osDark: the OS preference the stub matchMedia reports. seedStore:
// localStorage contents at load (simulates a returning visitor).
function makeSandbox(osDark, seedStore) {
  const { noflash, js1, js2 } = extractScripts();
  const els = {};
  const store = Object.assign({}, seedStore || {});
  const listeners = [];
  const mm = { matches: !!osDark, addEventListener: (t, fn) => { listeners.push(fn); }, removeEventListener: () => {} };
  const documentElement = { dataset: {} };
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
      documentElement,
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
  sandbox.window.matchMedia = () => mm;
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  sandbox.window.SOLVEFIND_TOOLS = TOOLS;
  vm.runInContext(noflash, sandbox); // head script, before anything else
  const bootIdx = js2.indexOf('/* ---------- boot ---------- */');
  vm.runInContext(js1, sandbox);
  vm.runInContext(js2.slice(0, bootIdx), sandbox);
  vm.runInContext(
    `;globalThis.__live = { loadData, runSearch, initTheme, applyTheme,
       themeSetting, resolveTheme,
       get dataset() { return document.documentElement.dataset; } };`,
    sandbox);
  return { sandbox, E: sandbox.__live, els, store, mm, listeners, documentElement };
}

// --- contrast helpers (WebAIM formula, same as the build measurement) ---
function lum(hex) {
  const h = hex.replace('#', '');
  const [r, g, b] = [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
  const f = c => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}
function ratio(a, b) {
  const hi = Math.max(lum(a), lum(b)), lo = Math.min(lum(a), lum(b));
  return (hi + 0.05) / (lo + 0.05);
}
function blend(fg, bg, alpha) {
  const fh = [0, 2, 4].map(i => parseInt(fg.slice(i + 1, i + 3), 16));
  const bh = [0, 2, 4].map(i => parseInt(bg.slice(i + 1, i + 3), 16));
  return '#' + fh.map((f, i) => Math.round(alpha * f + (1 - alpha) * bh[i]).toString(16).padStart(2, '0')).join('');
}
function parseTokens(block) {
  const out = {};
  for (const m of block.matchAll(/--([\w-]+)\s*:\s*([^;]+);/g)) out[m[1]] = m[2].trim();
  return out;
}

let pass = 0, fail = 0;
const checks = [];
function check(name, fn) { checks.push([name, fn]); }

check('no-flash script sits before the stylesheet in <head>', async () => {
  const html = fs.readFileSync(PATCHED, 'utf8');
  const nf = html.indexOf("localStorage.getItem('solvefind-theme')");
  assert.ok(nf !== -1, 'no-flash script present');
  assert.ok(nf < html.indexOf('<style>'), 'no-flash runs before the stylesheet');
  assert.ok(html.indexOf("document.documentElement.dataset.theme") !== -1, 'sets data-theme on <html>');
});

check('fresh browser, dark OS: no-flash resolves dark before boot', async () => {
  const { E } = makeSandbox(true);
  assert.strictEqual(E.dataset.theme, 'dark', 'no-flash already set dark from the OS');
});

check('fresh browser, light OS: no-flash resolves light', async () => {
  const { E } = makeSandbox(false);
  assert.strictEqual(E.dataset.theme, 'light');
});

check('cycle: system -> light -> dark -> system, persisted, label names the next state', async () => {
  const { E, els, store } = makeSandbox(false); // light OS
  E.initTheme();
  const btn = els.themeBtn;
  assert.strictEqual(E.themeSetting(), 'system');
  assert.strictEqual(E.dataset.theme, 'light', 'system resolves to the light OS');
  assert.strictEqual(btn.getAttribute('aria-label'), 'Switch to light mode', 'label names the next state');
  btn.click(); // -> light
  assert.strictEqual(store['solvefind-theme'], 'light', 'choice persisted');
  assert.strictEqual(E.dataset.theme, 'light');
  assert.strictEqual(btn.getAttribute('aria-label'), 'Switch to dark mode');
  assert.strictEqual(btn.textContent, '☾', 'glyph shows the next state');
  btn.click(); // -> dark
  assert.strictEqual(store['solvefind-theme'], 'dark');
  assert.strictEqual(E.dataset.theme, 'dark');
  assert.strictEqual(btn.getAttribute('aria-label'), 'Use system theme');
  assert.strictEqual(btn.textContent, '◐');
  btn.click(); // -> system
  assert.strictEqual(store['solvefind-theme'], 'system');
  assert.strictEqual(E.dataset.theme, 'light', 'back to system, following the light OS');
});

check('stored light on a dark OS stays light (media query must not override)', async () => {
  const { E } = makeSandbox(true, { 'solvefind-theme': 'light' });
  E.initTheme();
  assert.strictEqual(E.dataset.theme, 'light', 'manual Light wins over a dark OS');
  assert.strictEqual(E.themeSetting(), 'light');
});

check('stored dark on a light OS stays dark', async () => {
  const { E } = makeSandbox(false, { 'solvefind-theme': 'dark' });
  E.initTheme();
  assert.strictEqual(E.dataset.theme, 'dark');
});

check('OS change while in system re-resolves live; while manual it is ignored', async () => {
  const { E, mm, listeners, store } = makeSandbox(false);
  E.initTheme();
  assert.strictEqual(E.dataset.theme, 'light');
  assert.ok(listeners.length >= 1, 'a matchMedia change listener is registered');
  mm.matches = true;
  listeners.forEach(fn => fn());
  assert.strictEqual(E.dataset.theme, 'dark', 'system follows the OS live');
  // Now a manual choice pins the theme against further OS changes.
  store['solvefind-theme'] = 'light';
  E.applyTheme();
  assert.strictEqual(E.dataset.theme, 'light');
  mm.matches = false;
  listeners.forEach(fn => fn());
  assert.strictEqual(E.dataset.theme, 'light', 'manual Light ignores OS changes');
});

check('toggle button exists once, is a real button, 44px class present', async () => {
  const html = fs.readFileSync(PATCHED, 'utf8');
  assert.strictEqual((html.match(/id="themeBtn"/g) || []).length, 1, 'exactly one toggle');
  assert.ok(html.includes('<button type="button" id="themeBtn" class="themebtn"'), 'real <button>');
  assert.ok(html.includes('.themebtn{width:44px'), '44px touch target in CSS');
  assert.ok(html.includes('aria-label="Switch to light mode"'), 'label names the next state');
});

check('zero colour literals outside the token definitions', async () => {
  const html = fs.readFileSync(PATCHED, 'utf8');
  let css = html.slice(html.indexOf('<style>'), html.indexOf('</style>'));
  css = css.replace(/:root\{[^}]*\}/, '').replace(/html\[data-theme="dark"\]\{[^}]*\}/, '');
  const lits = css.match(/#[0-9a-fA-F]{3,8}\b|rgba?\([^)]*\)/g) || [];
  assert.deepStrictEqual(lits, [], 'literals left: ' + JSON.stringify(lits.slice(0, 5)));
  assert.ok(!css.includes('linear-gradient') && !css.includes('radial-gradient'), 'no gradients');
});

check('contrast table re-measured from the shipped token values', async () => {
  const html = fs.readFileSync(PATCHED, 'utf8');
  const css = html.slice(html.indexOf('<style>'), html.indexOf('</style>'));
  const light = parseTokens(css.match(/:root\{([^}]*)\}/)[1]);
  const dark = parseTokens(css.match(/html\[data-theme="dark"\]\{([^}]*)\}/)[1]);
  const pairs = [
    ['body light', light.ink, light.paper, 7],
    ['body dark', dark.ink, dark.paper, 7],
    ['muted light', light.muted, light.paper, 4.5],
    ['muted dark', dark.muted, dark.paper, 4.5],
    ['on-dark light', light['on-dark'], light.dark, 7],
    ['on-dark dark', light['on-dark'], dark.dark, 7], // --on-dark is mode-independent (defined once, in :root)
    ['on-dark-muted light', blend(light['on-dark'], light.dark, 0.62), light.dark, 4.5],
    ['on-dark-muted dark', blend(light['on-dark'], dark.dark, 0.62), dark.dark, 4.5],
    ['green-deep light', light['green-deep'], light.paper, 4.5],
    ['green-deep dark', dark['green-deep'], dark.paper, 4.5],
    ['green dark', dark.green, dark.paper, 4.5],
    ['amber light', light.amber, light.paper, 4.5],
    ['amber dark', dark.amber, dark.paper, 4.5],
    ['on-green on green-bright', light['on-green'], light['green-bright'], 4.5],
    ['on-green-deep light', light['on-green-deep'], light['green-deep'], 4.5],
    ['on-green-deep dark', dark['on-green-deep'], dark['green-deep'], 4.5],
    ['on-btn light', light['on-btn'], light.btn, 4.5],
    ['on-btn dark', dark['on-btn'], dark.btn, 4.5],
  ];
  for (const [name, a, b, req] of pairs) {
    const r = ratio(a, b);
    assert.ok(r >= req, name + ': ' + r.toFixed(2) + ':1 < ' + req + ':1 (' + a + ' on ' + b + ')');
  }
  // --green light is 3.08:1, but its only uses are the focus ring
  // (non-text, 3:1) and the large bold demo heading (large text, 3:1).
  assert.ok(ratio(light.green, light.paper) >= 3, 'green light clears the 3:1 bar for its large-text/focus uses');
});

check('no regression: search still renders after the theme code lands', async () => {
  const { E, els } = makeSandbox(false);
  E.initTheme();
  await E.loadData();
  E.runSearch('Excel formula problem', { demo: true });
  assert.ok(els.resultsArea.innerHTML.includes('ExampleTool1'), 'Verified-5 intact');
  assert.strictEqual(E.dataset.theme, 'light', 'theme untouched by searching');
});

(async () => {
  for (const [name, fn] of checks) {
    try { await fn(); console.log('PASS ' + name); pass++; }
    catch (e) { console.log('FAIL ' + name + ' — ' + e.message); fail++; }
  }
  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})();
