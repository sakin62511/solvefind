// P0-4 verification: Wilson table, ordering rules, selection independence,
// fallback branches, velocity cap. Run: node beat-taaft/p0-wilson-votes-test.js
// Exits non-zero on any failure; prints PASS/FAIL per check.
const assert = require('assert');
const V = require('../votes.js');
const { search } = require('../search.js');

let pass = 0, fail = 0;
const checks = [];
function check(name, fn) { checks.push([name, fn]); }
function approx(a, b, tol) { return Math.abs(a - b) <= tol; }

// --- Wilson regression table (spec §2, ±0.001) ---
const TABLE = [[0, 0.095], [1, 0.208], [5, 0.487], [10, 0.646], [95, 0.944]];
for (const [votes, expected] of TABLE) {
  check('wilson(' + votes + ') = ' + expected, () => {
    assert.ok(approx(V.wilsonLower(votes), expected, 0.001),
      'got ' + V.wilsonLower(votes).toFixed(4));
  });
}

// --- Ordering: 1 never outranks 95; 0 never outranks 1 ---
check('1 vote never outranks 95 votes', () => {
  assert.ok(V.wilsonLower(1) < V.wilsonLower(95));
});
check('0 votes never outranks 1 vote', () => {
  assert.ok(V.wilsonLower(0) < V.wilsonLower(1));
});
check('Wilson is strictly increasing in votes (0..200)', () => {
  let prev = -1;
  for (let i = 0; i <= 200; i++) {
    const w = V.wilsonLower(i);
    assert.ok(w > prev, 'not increasing at ' + i);
    prev = w;
  }
});

// --- Store-level ranking ---
function memStorage() { let m = []; return { get: () => m.slice(), set: u => { m = u.slice(); } }; }
const TOOLS = [
  { name: 'Alpha', url: 'https://alpha.example/', category: 'excel' },
  { name: 'Beta', url: 'https://beta.example/', category: 'excel' },
  { name: 'Gamma', url: 'https://gamma.example/', category: 'excel' },
  { name: 'Delta', url: 'https://delta.example/', category: 'excel' },
];

check('sortMostVoted ranks by Wilson, ties keep input order', () => {
  const s = V.createVoteStore(
    { 'https://alpha.example/': 1, 'https://beta.example/': 95, 'https://gamma.example/': 1 },
    memStorage());
  const out = V.sortMostVoted(TOOLS, s).map(t => t.name);
  assert.deepStrictEqual(out, ['Beta', 'Alpha', 'Gamma', 'Delta']);
});

check('communityPick is top Wilson; null at 0 votes', () => {
  const s0 = V.createVoteStore({}, memStorage());
  assert.strictEqual(V.communityPick(TOOLS, s0), null);
  const s = V.createVoteStore(
    { 'https://alpha.example/': 1, 'https://beta.example/': 95 }, memStorage());
  assert.strictEqual(V.communityPick(TOOLS, s).name, 'Beta');
  // Tie: first in Best-match order wins.
  const s2 = V.createVoteStore(
    { 'https://alpha.example/': 5, 'https://beta.example/': 5 }, memStorage());
  assert.strictEqual(V.communityPick(TOOLS, s2).name, 'Alpha');
});

check('leaderboard ranks by Wilson, displays raw counts, empty at 0', () => {
  const s0 = V.createVoteStore({}, memStorage());
  assert.deepStrictEqual(V.leaderboard(TOOLS, s0, 10), []);
  const s = V.createVoteStore(
    { 'https://alpha.example/': 1, 'https://beta.example/': 95, 'https://gamma.example/': 10 },
    memStorage());
  const lb = V.leaderboard(TOOLS, s, 10);
  assert.deepStrictEqual(lb.map(x => x.name), ['Beta', 'Gamma', 'Alpha']);
  assert.deepStrictEqual(lb.map(x => x.votes), [95, 10, 1]);
});

// --- baseFromVotesJson: new map branch + old array branch ---
check('baseFromVotesJson reads the new URL-keyed map', () => {
  const base = V.baseFromVotesJson(TOOLS, {
    generated: '2026-12-26', source: 'solvefind-app getCatalog',
    votes: { 'https://beta.example/': 3, 'https://alpha.example/': 0 },
    saves: {},
  });
  assert.deepStrictEqual(base, { 'https://beta.example/': 3 });
});
check('baseFromVotesJson keeps the old array branch', () => {
  const base = V.baseFromVotesJson(TOOLS, { generated: '2026-12-26', tools: [0, 4, 0, 0] });
  assert.deepStrictEqual(base, { 'https://beta.example/': 4 });
});
check('baseFromVotesJson: new-format file in the repo parses to empty base', () => {
  const fs = require('fs');
  const f = JSON.parse(fs.readFileSync(__dirname + '/../votes.json', 'utf8'));
  assert.strictEqual(f.generated, '2026-12-26');
  assert.strictEqual(f.source, 'solvefind-app getCatalog');
  assert.deepStrictEqual(f.votes, {});
  assert.deepStrictEqual(f.saves, {});
  assert.deepStrictEqual(V.baseFromVotesJson(TOOLS, f), {});
});

// --- Velocity cap: max 10 toggles/min, 11th returns null, state unchanged ---
check('local velocity cap: 11th toggle in a minute returns null', () => {
  const s = V.createVoteStore({}, memStorage());
  for (let i = 0; i < 10; i++) assert.notStrictEqual(s.toggle('https://alpha.example/'), null, 'toggle ' + i);
  assert.strictEqual(s.toggle('https://alpha.example/'), null);
  assert.ok(s.capHitRecently());
});

// --- fetchServerVotes: null on no origin / on fetch failure; parses live shape ---
check('fetchServerVotes returns null with no origin configured', async () => {
  assert.strictEqual(await V.fetchServerVotes(null), null);
  assert.strictEqual(await V.fetchServerVotes(''), null);
});
check('fetchServerVotes returns null when the endpoint is unreachable', async () => {
  const boom = async () => { throw new Error('network down'); };
  assert.strictEqual(await V.fetchServerVotes('https://app.invalid', boom), null);
});
check('fetchServerVotes parses a signalCounts payload', async () => {
  V.resetServerVotesCache();
  const fake = async () => ({
    ok: true,
    json: async () => ({
      data: {
        counts: [
          { url: 'https://beta.example/', slug: 'beta', votes: 3, saves: 1, id: 42 },
          { url: 'https://alpha.example/', slug: 'alpha', votes: 0, saves: 0 },
        ],
        totalVotes: 3, totalSaves: 1, generatedAt: '2026-12-26T00:00:00.000Z',
      },
    }),
  });
  const out = await V.fetchServerVotes('https://app.invalid', fake);
  assert.strictEqual(out.totalVotes, 3);
  assert.strictEqual(out.hasToolId, true);
  assert.strictEqual(out.byUrl['https://beta.example/'].votes, 3);
  assert.strictEqual(out.byUrl['https://beta.example/'].toolId, 42);
});
check('fetchServerVotes reports hasToolId=false when the app omits ids', async () => {
  V.resetServerVotesCache();
  const fake = async () => ({
    ok: true,
    json: async () => ({
      data: {
        counts: [{ url: 'https://beta.example/', slug: 'beta', votes: 3, saves: 0 }],
        totalVotes: 3, totalSaves: 0, generatedAt: '2026-12-26T00:00:00.000Z',
      },
    }),
  });
  const out = await V.fetchServerVotes('https://app.invalid', fake);
  assert.strictEqual(out.hasToolId, false);
  assert.strictEqual(out.byUrl['https://beta.example/'].toolId, null);
});
check('postServerVote returns null on failure, parses toggleVote success', async () => {
  const boom = async () => { throw new Error('down'); };
  assert.strictEqual(await V.postServerVote('https://app.invalid', 42, 'tokentokentoken', boom), null);
  assert.strictEqual(await V.postServerVote(null, 42, 'tokentokentoken'), null);
  assert.strictEqual(await V.postServerVote('https://app.invalid', null, 'tokentokentoken'), null);
  const ok = async () => ({ ok: true, json: async () => ({ data: { toolId: 42, voted: true, vote_count: 4 } }) });
  assert.deepStrictEqual(
    await V.postServerVote('https://app.invalid', 42, 'tokentokentoken', ok),
    { voted: true, vote_count: 4 });
});

// --- Selection independence: votes never pick the Verified-5 ---
check('selection independence: a 1,000-vote unverified tool never enters a Verified-5', () => {
  // GPTExcel is a genuine Excel/formula tool in the catalog. Give an
  // UNVERIFIED tool 1,000 votes by stuffing the base — the search must
  // still exclude it because verified===false, and the Verified-5 must
  // be identical with and without the vote store.
  const plain = search('Excel formula problem');
  assert.strictEqual(plain.count, 5);
  const tools = JSON.parse(require('fs').readFileSync(__dirname + '/../tools.json', 'utf8'));
  const unverified = tools.find(t => t.verified === false);
  assert.ok(unverified, 'no unverified tool in catalog to test with');
  const base = {};
  base[unverified.url] = 1000;
  const store = V.createVoteStore(base, memStorage());
  const voted = search('Excel formula problem', { voteStore: store });
  assert.strictEqual(voted.count, 5);
  assert.ok(!voted.results.some(r => r.url === unverified.url), 'unverified tool entered the Verified-5');
  assert.deepStrictEqual(voted.results.map(r => r.url), plain.results.map(r => r.url),
    'vote store changed WHICH tools appear');
});
check('search most-voted sort uses Wilson: 1 vote never outranks 95 in the five', () => {
  const tools = JSON.parse(require('fs').readFileSync(__dirname + '/../tools.json', 'utf8'));
  const r0 = search('Excel formula problem');
  const urls = r0.results.map(r => r.url);
  const base = {};
  base[urls[0]] = 1;    // Best-match #1 gets 1 vote
  base[urls[4]] = 95;   // Best-match #5 gets 95 votes
  const store = V.createVoteStore(base, memStorage());
  const r = search('Excel formula problem', { voteStore: store, sort: 'most-voted' });
  assert.strictEqual(r.results[0].url, urls[4], '95-vote tool must lead Most voted');
  assert.strictEqual(r.results[1].url, urls[0], '1-vote tool must be second (Wilson 0.208 > 0.095)');
  // The three 0-vote tools keep Best-match order behind it.
  assert.deepStrictEqual(r.results.slice(2).map(x => x.url), [urls[1], urls[2], urls[3]]);
  assert.ok(r.results[0].communityPick, 'community pick goes to the 95-vote tool');
  // Same five tools, only re-ordered.
  assert.deepStrictEqual(r.results.map(x => x.url).sort(), urls.slice().sort());
});
check('search community pick is null-equivalent at 0 votes (no badge)', () => {
  const r = search('Excel formula problem', { voteStore: V.createVoteStore({}, memStorage()) });
  assert.ok(!r.results.some(x => x.communityPick));
});

(async () => {
  for (const [name, fn] of checks) {
    try { await fn(); console.log('PASS ' + name); pass++; }
    catch (e) { console.log('FAIL ' + name + ' — ' + e.message); fail++; }
  }
  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})();
