// P0-4 live-mode SIMULATION against the patched live file copy.
// The real app origin is unknown and its worker sends no CORS headers, so
// no live endpoint exists to test against. This instead runs the patched
// handleVote/loadData code verbatim with ONLY the APP_ORIGIN constant
// swapped to a stub origin, and a fetch stub playing the app's real
// signalCounts / toggleVote shapes — proving the live branch (optimistic
// toggle -> POST -> reconcile from vote_count; revert + message on failure)
// works as written, pending a real origin + CORS.
const fs = require('fs');
const vm = require('vm');
const assert = require('assert');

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
let toggleVoteShouldFail = false;
let toggleVoteCalls = [];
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
  fetch: async (url, opts) => {
    const body = JSON.parse(opts.body);
    if (String(url).endsWith('/actions') && body.action === 'signalCounts') {
      return { ok: true, json: async () => ({ data: {
        counts: [
          { url: 'https://exceltool1.example/', slug: 'exceltool1', votes: 3, saves: 0, id: 101 },
          { url: 'https://exceltool2.example/', slug: 'exceltool2', votes: 0, saves: 0, id: 102 },
        ],
        totalVotes: 3, totalSaves: 0, generatedAt: '2026-12-26T00:00:00.000Z',
      } }) };
    }
    if (String(url).endsWith('/actions') && body.action === 'toggleVote') {
      toggleVoteCalls.push(body.args);
      if (toggleVoteShouldFail) throw new Error('stub: endpoint down');
      // Server toggles its own row: vote_count reflects the post-toggle total.
      const voted = body.args.toolId === 101 ? toggleVoteCalls.length % 2 === 1 : true;
      return { ok: true, json: async () => ({ data: {
        toolId: body.args.toolId, voted, vote_count: voted ? 4 : 3,
      } }) };
    }
    if (String(url).endsWith('votes.json')) {
      return { ok: true, json: async () => ({ generated: '2026-12-26', source: 'solvefind-app getCatalog', votes: {}, saves: {} }) };
    }
    throw new Error('fetch stub: unreachable ' + url);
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

const TOOLS = [];
for (let i = 1; i <= 3; i++) {
  TOOLS.push({
    name: 'ExcelTool' + i, url: 'https://exceltool' + i + '.example/', category: 'excel',
    sub: 'formula', free: true, desc: 'Excel formula helper number ' + i + '.',
    best: 'Best for Excel formulas.', limits: '', steps: ['Open it.'],
    source: 'flagship', checked: '2026-12-26', http: 200,
    checked_at: '2026-12-26T02:00:00+06:00', verified: true, verified_via: 'curl',
    pricingCheckedAt: '2026-12-26', pricingUrl: 'https://exceltool' + i + '.example/pricing',
  });
}
sandbox.window.SOLVEFIND_TOOLS = TOOLS;

const s1 = fs.readFileSync('/tmp/p04-script-1.js', 'utf8');
let s2 = fs.readFileSync('/tmp/p04-script-2.js', 'utf8');
const bootIdx = s2.indexOf('/* ---------- boot ---------- */');
s2 = s2.slice(0, bootIdx);
// ONLY change in this simulation: point the (null) origin at the stub.
assert.ok(s2.includes('const APP_ORIGIN=null;'), 'APP_ORIGIN anchor missing');
s2 = s2.replace('const APP_ORIGIN=null;', 'const APP_ORIGIN="https://app.test";');
vm.runInContext(s1, sandbox);
vm.runInContext(s2, sandbox);
vm.runInContext(
  `;globalThis.__live = { loadData, handleVote,
     get voteMode() { return voteMode; },
     get voteStore() { return voteStore; },
     get serverVotesByUrl() { return serverVotesByUrl; },
     get voteFlashMsg() { return voteFlashMsg; },
     getBrowserToken };`,
  sandbox);
const E = sandbox.__live;

let pass = 0, fail = 0;
const checks = [];
function check(name, fn) { checks.push([name, fn]); }

check('live-sim: loadData engages live mode when signalCounts answers with ids', async () => {
  const ok = await E.loadData();
  assert.strictEqual(ok, true);
  assert.strictEqual(E.voteMode, 'live');
  assert.strictEqual(E.voteStore.count('https://exceltool1.example/'), 3);
  const line = sandbox.document.getElementById('voteSourceLine').textContent;
  assert.strictEqual(line, 'Vote counts: live from the SolveFind app.');
  assert.ok(E.getBrowserToken(), 'browser token must be generated');
  assert.strictEqual(E.getBrowserToken(), E.getBrowserToken(), 'token must persist');
});

check('live-sim: vote POST reconciles from authoritative vote_count', async () => {
  await E.loadData();
  const url = 'https://exceltool1.example/';
  assert.strictEqual(E.voteStore.count(url), 3);
  await E.handleVote(url);
  assert.strictEqual(toggleVoteCalls.length, 1);
  assert.strictEqual(toggleVoteCalls[0].toolId, 101);
  assert.ok(toggleVoteCalls[0].browserToken && toggleVoteCalls[0].browserToken.length >= 32);
  assert.strictEqual(E.voteStore.count(url), 4, 'displayed count must equal server vote_count');
  assert.ok(E.voteStore.hasVoted(url));
});

check('live-sim: failed POST reverts the optimistic vote and flashes the message', async () => {
  await E.loadData();
  const url = 'https://exceltool2.example/';
  assert.strictEqual(E.voteStore.count(url), 0);
  toggleVoteShouldFail = true;
  await E.handleVote(url);
  toggleVoteShouldFail = false;
  assert.strictEqual(E.voteStore.count(url), 0, 'failed vote must not stay displayed');
  assert.ok(!E.voteStore.hasVoted(url));
  assert.ok(E.voteFlashMsg.includes("Vote didn't reach the server"), 'flash was: ' + E.voteFlashMsg);
});

(async () => {
  for (const [name, fn] of checks) {
    try { await fn(); console.log('PASS ' + name); pass++; }
    catch (e) { console.log('FAIL ' + name + ' — ' + e.message); fail++; }
  }
  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})();
