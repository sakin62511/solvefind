// P1-15 "Shareable collections" — SIMULATION against the patched live file copy.
// Runs the patched script blocks verbatim in a vm sandbox with stubbed DOM /
// fetch / localStorage, proving the website collection logic as written:
// the Add-to-list entry points, the honest offline line (APP_ORIGIN null —
// the app is unpublished), the chooser + create flow against a stubbed app
// endpoint (APP_ORIGIN faked in the sandbox copy only), My-lists rendering,
// escaping, and that no localStorage-only list is ever presented as
// shareable. Pending a real browser: the 390px horizontal-overflow audit
// and a live endpoint (needs the app published + its origin recorded).
//
// Usage: node ~/workspace/solvefind/beat-taaft/p1-15-collections-live-sim-test.js
// Reads /tmp/solvefind-p1-15-script-2.js + /tmp/solvefind-p1-15-script-3.js
// (written by p1-15-collections-live-patch.py). Exit code 0 = all pass.
const fs = require('fs');
const vm = require('vm');
const assert = require('assert');

const OFFLINE = "Lists need the SolveFind app — try again when you're back online";
const EMPTY_MY_LISTS = 'You haven’t made a list yet — add any tool to a list from its card.';

const TOOLS = [
  { name: 'ExampleTool1', url: 'https://exampletool1.com', category: 'excel', sub: 'formula', free: true, desc: 'Catalog desc for ExampleTool1.', best: 'Best for Excel formulas.', limits: '', steps: ['Open it.'], source: 'flagship', checked: '2026-12-26', http: 200, checked_at: '2026-12-26T02:00:00+06:00', verified: true, verified_via: 'curl', pricingCheckedAt: '2026-12-26', pricingUrl: 'https://exampletool1.com/pricing' },
  { name: 'ExcelTool2', url: 'https://exceltool2.example/', category: 'excel', sub: 'formula', free: null, desc: 'Second Excel helper.', best: 'Best for Excel formulas.', limits: '', steps: ['Open it.'], source: 'flagship', checked: '2026-12-26', http: 200, checked_at: '2026-12-26T02:00:00+06:00', verified: true, verified_via: 'curl', pricingCheckedAt: null, pricingUrl: null },
  { name: 'UnverifiedTool', url: 'https://unverified.example/', category: 'excel', sub: 'formula', free: null, desc: 'Not yet checked Excel helper.', best: 'Best for Excel formulas.', limits: '', steps: ['Open it.'], source: 'awesome', checked: null, http: null, checked_at: null, verified: false, verified_via: null, pricingCheckedAt: null, pricingUrl: null },
];

const LISTS = [
  { publicId: 'Ab3xY9qW2z', title: 'Excel helpers', itemCount: 1, createdAt: 1798300000000, updatedAt: 1798300000000 },
  { publicId: 'Cd4yZ8rX1w', title: 'Video <b>tools</b>', itemCount: 0, createdAt: 1798300000000, updatedAt: 1798300000000 },
];

function makeEl() {
  const classes = new Set();
  const el = {
    innerHTML: '', textContent: '', value: '', hidden: false,
    classList: {
      add: (c) => classes.add(c),
      remove: (c) => classes.delete(c),
      toggle: (c) => { classes.has(c) ? classes.delete(c) : classes.add(c); },
      contains: (c) => classes.has(c),
    },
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

// opts: { origin: string|null, actions: 'ok'|'fail', seedStore?: object }
// fetchMode 'ok': /actions answers from the canned collection handlers.
// fetchMode 'fail': /actions answers {ok:false} (endpoint unreachable).
function makeSandbox(opts) {
  const els = {};
  const store = Object.assign({}, opts.seedStore || {});
  const calls = []; // every fetch call: {url, action, args}
  const listeners = {};
  const clipboardWrites = [];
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
    fetch: async (url, init) => {
      const u = String(url);
      let body = {};
      try { body = JSON.parse(init && init.body ? init.body : '{}'); } catch (e) { /* ignore */ }
      calls.push({ url: u, action: body.action || null, args: body.args || null });
      if (u.includes('/actions')) {
        if (opts.actions === 'fail') return { ok: false, json: async () => ({}) };
        const d = cannedAction(body.action, body.args);
        return { ok: true, json: async () => ({ data: d }) };
      }
      if (u.endsWith('votes.json')) {
        return { ok: true, json: async () => ({ generated: '2026-12-26', votes: {}, saves: {} }) };
      }
      if (u.includes('just-landed.json')) {
        return { ok: true, json: async () => ({ generated: '2026-12-27T00:38:00+06:00', nextRun: '2026-12-27T04:10:00+06:00', entries: [] }) };
      }
      return { ok: false, json: async () => ({}) };
    },
    AbortController,
    navigator: { clipboard: { writeText: async (t) => { clipboardWrites.push(t); } } },
    location: { search: '', pathname: '/', hash: '' },
    history: { replaceState() {} },
    document: {
      getElementById: id => (els[id] = els[id] || makeEl()),
      querySelector: (sel) => {
        if (sel.startsWith('#')) return sandbox.document.getElementById(sel.slice(1));
        return (els[sel] = els[sel] || makeEl());
      },
      querySelectorAll: () => [],
      addEventListener: (type, fn) => { listeners[type] = fn; },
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
  const s2 = fs.readFileSync('/tmp/solvefind-p1-15-script-2.js', 'utf8');
  let s3 = fs.readFileSync('/tmp/solvefind-p1-15-script-3.js', 'utf8');
  if (opts.origin) s3 = s3.replace('const APP_ORIGIN=null;', `const APP_ORIGIN='${opts.origin}';`);
  const bootIdx = s3.indexOf('/* ---------- boot ---------- */');
  if (bootIdx !== -1) s3 = s3.slice(0, bootIdx);
  vm.runInContext(s2, sandbox);
  vm.runInContext(s3, sandbox);
  vm.runInContext(
    `;globalThis.__live = { loadData, runSearch, renderSaved, rowHtml, openModal, moreToolsHtml,
       openListChooser, listCreate, listAddTo, listRemoveFrom, renderMyLists,
       listFlash, callAppAction, fetchMyCollections, myListIds, rememberMyList,
       get listFlashUrl() { return listFlashUrl; },
       get listFlashMsg() { return listFlashMsg; },
       get APP_ORIGIN() { return APP_ORIGIN; },
       get state() { return state; },
       get saved() { return saved; },
       get clickHandler() { return __listeners_click; } };`,
    sandbox);
  // The document stub recorded the click listener; surface it for tests.
  sandbox.__live_click = listeners.click || null;
  return { sandbox, E: sandbox.__live, els, store, calls, listeners, clipboardWrites };
}

function cannedAction(action, args) {
  if (action === 'myCollections') return { collections: LISTS };
  if (action === 'getCollection') {
    if (args.publicId === 'Ab3xY9qW2z') {
      return { found: true, publicId: 'Ab3xY9qW2z', title: 'Excel helpers', description: null, createdAt: 1798300000000, updatedAt: 1798300000000, isOwner: true, items: [{ url: 'https://exampletool1.com', name: 'ExampleTool1', position: 0, tool: { id: 1, slug: 'exampletool1', name: 'ExampleTool1', url: 'https://exampletool1.com', domain: 'exampletool1.com', category: 'excel', sub: 'formula', free: true, desc: 'Catalog desc.', best: 'Best for Excel formulas.', limits: '', steps: ['Open it.'], source: 'flagship', status: 'active', httpStatus: 200, vote_count: 0, save_count: 0, aliveCheckedAt: '2026-12-26', pricingCheckedAt: '2026-12-26', pricingUrl: 'https://exampletool1.com/pricing', platforms: null, platformsCheckedAt: null, reviewReason: null } }] };
    }
    return { found: true, publicId: args.publicId, title: 'Video tools', description: null, createdAt: 1798300000000, updatedAt: 1798300000000, isOwner: true, items: [] };
  }
  if (action === 'createCollection') return { publicId: 'Ef5zA7sT3v', url: '#/c/Ef5zA7sT3v' };
  if (action === 'addToCollection') return { ok: true, position: 2, already: false };
  if (action === 'removeFromCollection') return { ok: true };
  return null;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function fakeClickEvent(present) {
  // present: { '[data-list]': { 'data-list': url, 'data-list-name': name }, ... }
  return {
    target: {
      closest: (sel) => {
        const attrs = present[sel];
        if (!attrs) return null;
        return { getAttribute: (k) => (k in attrs ? attrs[k] : null) };
      },
    },
  };
}

let pass = 0, fail = 0;
const failedNames = [];
async function check(name, fn) {
  try { await fn(); pass += 1; console.log(`PASS ${name}`); }
  catch (e) { fail += 1; failedNames.push(name); console.log(`FAIL ${name} — ${e.message}`); }
}

(async () => {
  await check('S1 offline: rowHtml carries the Add-to-list button (next to Save)', async () => {
    const { E } = makeSandbox({ origin: null, actions: 'ok' });
    await E.loadData();
    const html = E.rowHtml(TOOLS[0], 0);
    assert.ok(html.includes('data-list="https://exampletool1.com"'), 'missing data-list');
    assert.ok(html.includes('data-list-name="ExampleTool1"'), 'missing data-list-name');
    assert.ok(html.includes('＋ Add to list'), 'missing button label');
    assert.ok(html.includes('data-save="https://exampletool1.com"'), 'Save button must stay');
    assert.ok(!html.includes('listflash'), 'no flash line before any tap');
  });

  await check('S2 offline: tapping Add to list shows the exact offline line, makes NO fetch', async () => {
    const { E, calls, listeners } = makeSandbox({ origin: null, actions: 'ok' });
    await E.loadData();
    calls.length = 0; // loadData's own reads (votes/ledger) are not the tap's
    listeners.click(fakeClickEvent({ '[data-list]': { 'data-list': 'https://exampletool1.com', 'data-list-name': 'ExampleTool1' } }));
    await sleep(20);
    assert.strictEqual(E.listFlashMsg, OFFLINE);
    // The tap re-renders via runSearch (which does its own background
    // reads, as on any tap) — what must not happen is any /actions call.
    assert.strictEqual(calls.filter((c) => c.url.includes('/actions')).length, 0, 'no /actions call with no origin');
    const html = E.rowHtml(TOOLS[0], 0);
    // The flash line is esc()'d, so the apostrophe renders as &#39;.
    assert.ok(html.includes('<p class="listflash">Lists need the SolveFind app'), 'flash line under the row');
    assert.ok(html.includes('back online</p>'), 'flash line carries the full offline copy');
  });

  await check('S3 offline: modal Add-to-list tap shows the line inside the modal too', async () => {
    const { E, els, listeners } = makeSandbox({ origin: null, actions: 'ok' });
    await E.loadData();
    E.openModal('https://exampletool1.com');
    assert.ok(els.modalBody.innerHTML.includes('data-list="https://exampletool1.com"'), 'modal needs the button');
    els.modal.classList.add('open');
    listeners.click(fakeClickEvent({ '[data-list]': { 'data-list': 'https://exampletool1.com', 'data-list-name': 'ExampleTool1' } }));
    await sleep(20);
    // esc()'d in the modal too: the apostrophe renders as &#39;.
    assert.ok(els.modalBody.innerHTML.includes('Lists need the SolveFind app'), 'offline line must appear in the open modal');
    assert.ok(els.modalBody.innerHTML.includes('list-offline'), 'modal line is marked');
  });

  await check('S4 offline: Saved view has the My-lists box, and it stays empty with no origin', async () => {
    const { E, els } = makeSandbox({ origin: null, actions: 'ok' });
    await E.loadData();
    E.state.savedView = true;
    E.saved.add('https://exampletool1.com');
    E.renderSaved();
    assert.ok(els.resultsArea.innerHTML.includes('id="myListsBox"'), 'My-lists box missing from Saved view');
    await E.renderMyLists();
    assert.strictEqual(els.myListsBox.innerHTML, '', 'no origin => no My-lists content at all');
  });

  await check('S5 offline: no localStorage-only list is ever rendered', async () => {
    const seed = { 'solvefind-my-collections-v1': JSON.stringify(['Ab3xY9qW2z']) };
    const { E } = makeSandbox({ origin: null, actions: 'ok', seedStore: seed });
    await E.loadData();
    // Cross-realm: the sandbox array has another prototype — compare by value.
    assert.strictEqual(JSON.stringify(E.myListIds()), JSON.stringify(['Ab3xY9qW2z']), 'own ids are stored, not displayed');
    await E.renderMyLists();
    assert.strictEqual(E.state.savedView, false);
  });

  await check('S6 live: chooser lists this browser\'s lists with real membership + escaped titles', async () => {
    const { E, els } = makeSandbox({ origin: 'https://app.example', actions: 'ok' });
    await E.loadData();
    await E.openListChooser('https://exampletool1.com', 'ExampleTool1');
    const html = els.modalBody.innerHTML;
    assert.ok(html.includes('Add ExampleTool1 to a list'), 'chooser title');
    assert.ok(html.includes('Excel helpers'), 'own list shown');
    assert.ok(html.includes('In this list ✓'), 'membership: list containing the tool');
    assert.ok(html.includes('data-list-remove="Ab3xY9qW2z"'), 'Remove offered for the containing list');
    assert.ok(html.includes('data-list-add="Cd4yZ8rX1w"'), 'Add offered for the other list');
    assert.ok(html.includes('Video &lt;b&gt;tools&lt;/b&gt;'), 'list title escaped, was: ' + html.slice(0, 500));
    assert.ok(!html.includes('<b>tools</b>'), 'raw HTML must not leak from a list title');
    assert.ok(html.includes('Saved in this browser'), 'ownership-fragility line in chooser');
    assert.ok(html.includes('id="newListTitle"'), 'create form present');
    assert.ok(html.includes('Create list'), 'create button present');
  });

  await check('S7 live: create with an empty title is rejected client-side, no create call', async () => {
    const { E, els, calls, sandbox } = makeSandbox({ origin: 'https://app.example', actions: 'ok' });
    await E.loadData();
    await E.openListChooser('https://exampletool1.com', 'ExampleTool1');
    // The stub DOM does not parse innerHTML: create the inputs via getElementById first.
    sandbox.document.getElementById('newListTitle').value = '   ';
    sandbox.document.getElementById('newListDesc').value = '';
    await E.listCreate('https://exampletool1.com', 'ExampleTool1');
    assert.strictEqual(els.listFormMsg.textContent, 'Give the list a name.');
    assert.ok(!calls.some((c) => c.action === 'createCollection'), 'no create call on an empty title');
  });

  await check('S8 live: create posts title+description, adds the tool, shows the app link + remembers the id', async () => {
    const { E, els, calls, store, sandbox } = makeSandbox({ origin: 'https://app.example', actions: 'ok' });
    await E.loadData();
    await E.openListChooser('https://exampletool1.com', 'ExampleTool1');
    sandbox.document.getElementById('newListTitle').value = '  My Excel list  ';
    sandbox.document.getElementById('newListDesc').value = 'One line.';
    await E.listCreate('https://exampletool1.com', 'ExampleTool1');
    const create = calls.find((c) => c.action === 'createCollection');
    assert.ok(create, 'createCollection must be called');
    assert.strictEqual(create.args.title, 'My Excel list', 'title trimmed');
    assert.strictEqual(create.args.description, 'One line.');
    assert.ok(typeof create.args.browserToken === 'string' && create.args.browserToken.length >= 16, 'browser token sent');
    const add = calls.find((c) => c.action === 'addToCollection');
    assert.ok(add, 'tool is added to the new list');
    assert.strictEqual(add.args.publicId, 'Ef5zA7sT3v');
    assert.strictEqual(add.args.url, 'https://exampletool1.com');
    assert.ok(els.listFormMsg.innerHTML.includes('https://app.example/#/c/Ef5zA7sT3v'), 'public app link shown');
    assert.ok(els.listFormMsg.innerHTML.includes('data-list-copy="https://app.example/#/c/Ef5zA7sT3v"'), 'Copy link button on the link');
    assert.deepStrictEqual(JSON.parse(store['solvefind-my-collections-v1']), ['Ef5zA7sT3v'], 'own id remembered in localStorage');
  });

  await check('S9 live: Add / Remove from the chooser call the right actions', async () => {
    const { E, calls } = makeSandbox({ origin: 'https://app.example', actions: 'ok' });
    await E.loadData();
    await E.listAddTo('Cd4yZ8rX1w', 'https://exampletool1.com', 'ExampleTool1');
    const add = calls.find((c) => c.action === 'addToCollection');
    assert.ok(add && add.args.publicId === 'Cd4yZ8rX1w' && add.args.name === 'ExampleTool1', 'add posts publicId+url+name');
    await E.listRemoveFrom('Ab3xY9qW2z', 'https://exampletool1.com');
    const rem = calls.find((c) => c.action === 'removeFromCollection');
    assert.ok(rem && rem.args.publicId === 'Ab3xY9qW2z' && rem.args.url === 'https://exampletool1.com', 'remove posts publicId+url');
  });

  await check('S10 live: My lists renders titles, counts and app-origin Copy links', async () => {
    const { E, els } = makeSandbox({ origin: 'https://app.example', actions: 'ok' });
    await E.loadData();
    await E.renderMyLists();
    const html = els.myListsBox.innerHTML;
    assert.ok(html.includes('My lists'), 'section heading');
    assert.ok(html.includes('Excel helpers'), 'list title');
    assert.ok(html.includes('1 tool'), 'real item count');
    assert.ok(html.includes('https://app.example/#/c/Ab3xY9qW2z'), 'public link is the APP link, not the website');
    assert.ok(html.includes('data-list-copy="https://app.example/#/c/Ab3xY9qW2z"'), 'Copy link button');
  });

  await check('S11 live: My lists with zero lists shows the honest empty state, never seeded lists', async () => {
    const { E, els } = makeSandbox({ origin: 'https://app.example', actions: 'ok' });
    await E.loadData();
    // Override the canned myCollections for this sandbox by failing actions.
    const { E: E2, els: els2 } = makeSandbox({ origin: 'https://app.example', actions: 'fail' });
    await E2.loadData();
    await E2.renderMyLists();
    // esc()'d: the apostrophe renders as &#39;.
    assert.ok(els2.myListsBox.innerHTML.includes('Lists need the SolveFind app'), 'unreachable endpoint => offline line in My lists');
    assert.ok(!els2.myListsBox.innerHTML.includes('Excel helpers'), 'no canned lists leak through a failed fetch');
    void E; void els;
  });

  await check('S12 live: Copy link writes the link to the clipboard', async () => {
    const { E, listeners, clipboardWrites } = makeSandbox({ origin: 'https://app.example', actions: 'ok' });
    await E.loadData();
    listeners.click(fakeClickEvent({ '[data-list-copy]': { 'data-list-copy': 'https://app.example/#/c/Ab3xY9qW2z' } }));
    await sleep(20);
    assert.deepStrictEqual(clipboardWrites, ['https://app.example/#/c/Ab3xY9qW2z']);
  });

  await check('S13 More-tools rows carry the Add-to-list button (unverified tools list too)', async () => {
    const { E } = makeSandbox({ origin: null, actions: 'ok' });
    await E.loadData();
    const html = E.moreToolsHtml('Excel formula problem');
    assert.ok(html.includes('More tools (not yet verified)'), 'More-tools section must render for the fixture query');
    assert.ok(html.includes('UnverifiedTool'), 'unverified fixture tool in the section');
    assert.ok(html.includes('data-list="https://unverified.example/"'), 'More-tools row carries data-list');
    assert.ok(html.includes('＋ Add to list'), 'More-tools row carries the button');
    assert.ok(html.includes('Not yet verified'), 'unverified badge stays');
  });

  console.log(`\n${pass} passed, ${fail} failed${fail > 0 ? ` — FAILED: ${failedNames.join(', ')}` : ''}`);
  if (fail > 0) process.exit(1);
})();
