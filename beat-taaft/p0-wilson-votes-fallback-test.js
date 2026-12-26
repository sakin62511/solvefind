// P0-4 end-to-end fallback test against the PATCHED live file copy.
// Runs the patched script blocks 1+2 (boot IIFE cut) in a Node vm with DOM
// stubs, a small injected catalog, and a fetch stub serving the new-format
// votes.json — then exercises loadData + handleVote exactly as the live
// site would in synced (fallback) mode.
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
const votesJsonNew = { generated: '2026-12-26', source: 'solvefind-app getCatalog', votes: {}, saves: {} };
const votesJsonOld = { generated: '2026-12-26', note: 'old array', tools: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] };
let serveVotes = votesJsonNew;
const fetchLog = [];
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
    fetchLog.push(String(url));
    if (String(url).endsWith('votes.json')) {
      return { ok: true, json: async () => serveVotes };
    }
    throw new Error('fetch stub: unreachable ' + url);
  },
  AbortController,
  navigator: { clipboard: { writeText: async () => {} } },
  location: { search: '', pathname: '/', hash: '' },
  history: { replaceState() {} },
  document: {
    getElementById: id => (els[id] = els[id] || makeEl()),
    // One cached element per selector; '#id' shares the getElementById cache,
    // so code writing via $('#board') and the test reading via
    // getElementById('board') see the same node.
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

// Small catalog: 12 genuine Excel/formula tools + 1 unverified 1,000-vote trap.
const TOOLS = [];
for (let i = 1; i <= 12; i++) {
  TOOLS.push({
    name: 'ExcelTool' + i, url: 'https://exceltool' + i + '.example/', category: 'excel',
    sub: 'formula', free: true, desc: 'Excel formula helper number ' + i + '.',
    best: 'Best for Excel formulas.', limits: '', steps: ['Open it.'],
    source: 'flagship', checked: '2026-12-26', http: 200,
    checked_at: '2026-12-26T02:00:00+06:00', verified: true, verified_via: 'curl',
    pricingCheckedAt: '2026-12-26', pricingUrl: 'https://exceltool' + i + '.example/pricing',
  });
}
TOOLS.push({
  name: 'UnverifiedTrap', url: 'https://trap.example/', category: 'excel', sub: 'formula',
  free: true, desc: 'Excel formula helper.', best: 'Best for Excel formulas.', limits: '',
  steps: ['Open it.'], source: 'flagship', checked: '2026-12-26', http: 403,
  checked_at: '2026-12-26T02:00:00+06:00', verified: false, verified_via: 'curl',
  pricingCheckedAt: null, pricingUrl: null,
});
sandbox.window.SOLVEFIND_TOOLS = TOOLS;

const s1 = fs.readFileSync('/tmp/p04-script-1.js', 'utf8');
let s2 = fs.readFileSync('/tmp/p04-script-2.js', 'utf8');
const bootIdx = s2.indexOf('/* ---------- boot ---------- */');
assert.ok(bootIdx > 0, 'boot block not found');
s2 = s2.slice(0, bootIdx);
vm.runInContext(s1, sandbox);
vm.runInContext(s2, sandbox);
vm.runInContext(
  `;globalThis.__e2e = { loadData, handleVote, runSearch, search,
     get voteMode() { return voteMode; },
     get voteStore() { return voteStore; },
     get serverVotesByUrl() { return serverVotesByUrl; },
     get voteFlashMsg() { return voteFlashMsg; },
     get voteFlashUrl() { return voteFlashUrl; },
     get state() { return state; },
     leaderboard, communityPick, sortMostVoted, wilsonLower,
     get TOOLS() { return TOOLS; } };`,
  sandbox);
const E = sandbox.__e2e;

let pass = 0, fail = 0;
const checks = [];
function check(name, fn) { checks.push([name, fn]); }

check('fallback: loadData with unreachable app origin -> synced mode, votes.json counts', async () => {
  const ok = await E.loadData();
  assert.strictEqual(ok, true);
  assert.strictEqual(E.voteMode, 'synced');
  assert.strictEqual(E.voteStore.totalVotes(), 0);
  const line = sandbox.document.getElementById('voteSourceLine').textContent;
  assert.ok(line.includes('Vote counts: last synced 26 Dec 2026'), 'line was: ' + line);
  assert.ok(line.includes('votes cast here count on this browser until the next server sync'));
  // No server fetch was attempted (APP_ORIGIN is null); votes.json was read.
  assert.ok(!fetchLog.some(u => u.includes('/actions')), 'must not call /actions with no origin');
  assert.ok(fetchLog.some(u => u.endsWith('votes.json')), 'votes.json must be fetched');
});

check('fallback: leaderboard stays quiet/empty at 0 votes', async () => {
  await E.loadData();
  sandbox.document.getElementById('board').innerHTML = '';
  vm.runInContext('renderBoard();', sandbox);
  const html = sandbox.document.getElementById('board').innerHTML;
  assert.ok(html.includes('No community votes yet'), 'board html: ' + html.slice(0, 120));
});

check('fallback: handleVote toggles locally, 1 vote shows, toggle back to 0', async () => {
  await E.loadData();
  const url = 'https://exceltool1.example/';
  assert.strictEqual(E.voteStore.count(url), 0);
  await E.handleVote(url);
  assert.strictEqual(E.voteStore.count(url), 1);
  assert.ok(E.voteStore.hasVoted(url));
  await E.handleVote(url);
  assert.strictEqual(E.voteStore.count(url), 0);
  assert.ok(!E.voteStore.hasVoted(url));
});

check('fallback: Most voted ranks by Wilson in the rendered five; 1 never outranks 95', async () => {
  await E.loadData();
  // Give tool #5 (Best-match #5) 95 votes and tool #1 one vote, via base.
  const r0 = E.search('Excel formula problem', { voteStore: E.voteStore });
  assert.strictEqual(r0.count, 5);
  const urls = r0.results.map(r => r.url);
  const base = {};
  base[urls[0]] = 1;
  base[urls[4]] = 95;
  E.voteStore.setBase(base);
  E.state.sort = 'most-voted';
  E.runSearch('Excel formula problem', {});
  const html = sandbox.document.getElementById('resultsArea').innerHTML;
  const i95 = html.indexOf(urls[4]);
  const i1 = html.indexOf(urls[0]);
  assert.ok(i95 !== -1 && i1 !== -1 && i95 < i1, '95-vote tool must render before 1-vote tool');
  assert.ok(html.includes('Community pick'), 'community pick badge must render');
  assert.ok(html.includes('Most voted ranks by Wilson score'), 'whybox Wilson line must render');
  E.state.sort = 'best';
});

check('fallback: selection independence — 1,000-vote unverified tool never enters the five', async () => {
  await E.loadData();
  E.voteStore.setBase({ 'https://trap.example/': 1000 });
  const r = E.search('Excel formula problem', { voteStore: E.voteStore });
  assert.strictEqual(r.count, 5);
  assert.ok(!r.results.some(x => x.url === 'https://trap.example/'));
});

check('fallback: velocity cap — 11th rapid toggle flashes the cap message', async () => {
  await E.loadData();
  for (let i = 1; i <= 10; i++) await E.handleVote('https://exceltool' + i + '.example/');
  assert.strictEqual(E.voteFlashMsg, '');
  await E.handleVote('https://exceltool11.example/');
  assert.ok(E.voteFlashMsg.includes('Too many votes'), 'flash was: ' + E.voteFlashMsg);
  assert.strictEqual(E.voteStore.count('https://exceltool11.example/'), 0, 'capped toggle must not count');
});

check('fallback: old array-format votes.json still loads (back-compat)', async () => {
  // Earlier checks left local votes in storage; clear them so the base
  // count reads exactly.
  delete store['solvefind-votes-v1'];
  serveVotes = { generated: '2026-12-26', note: 'old array', tools: [0, 7, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] };
  const ok = await E.loadData();
  assert.strictEqual(ok, true);
  assert.strictEqual(E.voteStore.count('https://exceltool2.example/'), 7);
  serveVotes = votesJsonNew;
});

(async () => {
  for (const [name, fn] of checks) {
    try { await fn(); console.log('PASS ' + name); pass++; }
    catch (e) { console.log('FAIL ' + name + ' — ' + e.message); fail++; }
  }
  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})();
