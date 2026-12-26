// P0-4 verification against the PATCHED live file copy (/tmp/solvefind-p0-4-patched.html),
// not the repo mirrors: loads the patched <script> block 1 (search port +
// votes port) in a Node vm with browser stubs and re-runs the core asserts.
const fs = require('fs');
const vm = require('vm');
const assert = require('assert');

const src = fs.readFileSync('/tmp/p04-script-1.js', 'utf8');
const store = {};
const sandbox = {
  console,
  localStorage: {
    getItem: k => (k in store ? store[k] : null),
    setItem: (k, v) => { store[k] = String(v); },
    removeItem: k => { delete store[k]; },
  },
  fetch: async () => { throw new Error('network down (stub)'); },
  AbortController,
  setTimeout, clearTimeout,
  URL,
};
sandbox.window = sandbox;
sandbox.window.matchMedia = () => ({ matches: false, addEventListener: () => {} });
sandbox.globalThis = sandbox;
vm.createContext(sandbox);
vm.runInContext(
  src + '\n;globalThis.__p04 = { wilsonLower, createVoteStore, baseFromVotesJson, communityPick, sortMostVoted, leaderboard, fetchServerVotes, postServerVote, getBrowserToken };',
  sandbox);
const P04 = sandbox.__p04;

let pass = 0, fail = 0;
const checks = [];
function check(name, fn) { checks.push([name, fn]); }
const approx = (a, b, t) => Math.abs(a - b) <= t;

for (const [v, e] of [[0, 0.095], [1, 0.208], [5, 0.487], [10, 0.646], [95, 0.944]]) {
  check('patched wilsonLower(' + v + ') = ' + e, () => {
    assert.ok(approx(P04.wilsonLower(v), e, 0.001), 'got ' + P04.wilsonLower(v));
  });
}
check('patched: 1 never outranks 95; 0 never outranks 1', () => {
  assert.ok(P04.wilsonLower(1) < P04.wilsonLower(95));
  assert.ok(P04.wilsonLower(0) < P04.wilsonLower(1));
});
check('patched: sortMostVoted by Wilson, ties keep order', () => {
  const s = P04.createVoteStore(
    { 'https://a.example/': 1, 'https://b.example/': 95, 'https://c.example/': 1 });
  const tools = ['a', 'b', 'c', 'd'].map(n => ({ name: n.toUpperCase(), url: 'https://' + n + '.example/' }));
  assert.deepStrictEqual(P04.sortMostVoted(tools, s).map(t => t.name), ['B', 'A', 'C', 'D']);
});
check('patched: communityPick null at 0 votes, top Wilson otherwise', () => {
  const tools = ['a', 'b'].map(n => ({ name: n.toUpperCase(), url: 'https://' + n + '.example/' }));
  assert.strictEqual(P04.communityPick(tools, P04.createVoteStore({})), null);
  const s = P04.createVoteStore({ 'https://a.example/': 1, 'https://b.example/': 95 });
  assert.strictEqual(P04.communityPick(tools, s).name, 'B');
});
check('patched: leaderboard Wilson order, raw display, empty at 0', () => {
  const tools = ['a', 'b', 'c'].map(n => ({ name: n.toUpperCase(), url: 'https://' + n + '.example/', category: 'excel' }));
  assert.deepStrictEqual(P04.leaderboard(tools, P04.createVoteStore({}), 10), []);
  const s = P04.createVoteStore({ 'https://a.example/': 1, 'https://b.example/': 95, 'https://c.example/': 10 });
  const lb = P04.leaderboard(tools, s, 10);
  assert.deepStrictEqual(lb.map(x => x.name), ['B', 'C', 'A']);
  assert.deepStrictEqual(lb.map(x => x.votes), [95, 10, 1]);
});
check('patched: baseFromVotesJson map branch + array branch', () => {
  const tools = [{ url: 'https://a.example/' }, { url: 'https://b.example/' }];
  // JSON comparison: the patched code runs in a vm realm, so deepStrictEqual
  // rejects structurally identical cross-realm objects.
  const j = o => JSON.stringify(o);
  assert.strictEqual(j(
    P04.baseFromVotesJson(tools, { generated: '2026-12-26', source: 'solvefind-app getCatalog', votes: { 'https://b.example/': 3 }, saves: {} })),
    j({ 'https://b.example/': 3 }));
  assert.strictEqual(j(P04.baseFromVotesJson(tools, { tools: [0, 4] })),
    j({ 'https://b.example/': 4 }));
});
check('patched: velocity cap — 11th toggle returns null', () => {
  const s = P04.createVoteStore({});
  for (let i = 0; i < 10; i++) assert.notStrictEqual(s.toggle('https://a.example/'), null);
  assert.strictEqual(s.toggle('https://a.example/'), null);
});
check('patched: fetchServerVotes(null) is null (no origin configured)', async () => {
  assert.strictEqual(await P04.fetchServerVotes(null), null);
});
check('patched: fetchServerVotes returns null when endpoint unreachable', async () => {
  assert.strictEqual(await P04.fetchServerVotes('https://app.invalid'), null);
});
check('patched: postServerVote returns null on failure', async () => {
  assert.strictEqual(await P04.postServerVote('https://app.invalid', 42, 'tokentokentoken'), null);
});
check('patched: getBrowserToken persists one token', () => {
  const t1 = P04.getBrowserToken();
  const t2 = P04.getBrowserToken();
  assert.ok(t1 && t1.length === 48, 'token length ' + (t1 && t1.length));
  assert.strictEqual(t1, t2);
});

(async () => {
  for (const [name, fn] of checks) {
    try { await fn(); console.log('PASS ' + name); pass++; }
    catch (e) { console.log('FAIL ' + name + ' — ' + e.message); fail++; }
  }
  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})();
