// SolveFind community votes — one vote per tool per browser, toggleable.
// Honest by construction (SF-13): base counts come from votes.json, which
// starts at 0 for every tool — no invented counts. A visitor's own votes
// live in localStorage ('solvefind-votes-v1') in the browser, or in memory
// under Node (tests). Votes NEVER change which 5 tools a search shows:
// 'most-voted' only re-ranks the same Verified-5, and the Community pick
// badge goes to the top-voted result when any votes exist at all.
//
// P0-4 (26 Dec 2026): "Most voted" ranks by the Wilson lower bound with a
// Beta(1,1) prior, not the raw count — one vote can never crown a tool.
// The Wilson number is a ranking input only; every surface displays the
// raw count. One vote system: the website tries the app's public
// signalCounts action first (live mode) and falls back to votes.json
// (synced mode). In synced mode votes cast here stay on this browser until
// the next server sync — the methodology line says so, never silently.
//
// Usage (browser):
//   const store = createVoteStore(baseFromVotesJson(TOOLS, VOTES_JSON));
//   store.toggle(tool.url);            // 0 -> 1 -> 0
//   store.count(tool.url);             // base + (voted ? 1 : 0)
//   store.wilson(tool.url);            // Wilson lower bound for ranking
//   leaderboard(TOOLS, store, 10);     // [] until somebody votes
// Usage (search.js): pass { voteStore: store, sort: 'most-voted' } to search().
const STORAGE_KEY = 'solvefind-votes-v1';
const SERVER_VOTES_KEY = 'sf-server-votes';
const BROWSER_TOKEN_KEY = 'sf-browser-token';
// Live refresh at most every 5 minutes; the cached copy carries its time.
const SERVER_VOTES_TTL_MS = 5 * 60 * 1000;
// Client-side velocity cap (local mode): max 10 vote toggles per minute
// per browser, so a scripted loop cannot hammer the button even before
// the server sees it. The app server caps at 30/min per browser token.
const LOCAL_TOGGLE_CAP = 10;
const LOCAL_TOGGLE_WINDOW_MS = 60 * 1000;

function baseFromVotesJson(tools, votesJson) {
  // New format (P0-4 fallback B): URL-keyed map, so the app's 35,171 rows
  // can never be misaligned against the website's 35,111:
  //   { generated, source: "solvefind-app getCatalog",
  //     votes: {url: count}, saves: {url: count} }
  // Old format: index-aligned array { generated, note, tools: [0, ...] } —
  // kept until the first regenerated file ships.
  const base = {};
  if (votesJson && votesJson.votes && typeof votesJson.votes === 'object') {
    for (const [url, n] of Object.entries(votesJson.votes)) {
      if (n) base[url] = n;
    }
    return base;
  }
  const arr = (votesJson && votesJson.tools) || [];
  arr.forEach((n, i) => { if (tools[i] && n) base[tools[i].url] = n; });
  return base;
}

// Wilson lower bound, 95% confidence, with a uniform Beta(1,1) prior —
// one imaginary up, one imaginary down — so a new tool starts in the
// middle, not at the top. Regression table (assert in tests, ±0.001):
//   0 -> 0.095, 1 -> 0.208, 5 -> 0.487, 10 -> 0.646, 95 -> 0.944
// Ranking input only: never display this number to visitors.
function wilsonLower(votes, z) {
  z = z || 1.96;
  const up = votes + 1, n = votes + 2, p = up / n, z2 = z * z;
  return (p + z2 / (2 * n) - z * Math.sqrt((p * (1 - p)) / n + z2 / (4 * n * n))) / (1 + z2 / n);
}

function defaultStorage() {
  if (typeof localStorage !== 'undefined') {
    return {
      get() {
        try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]'); }
        catch (e) { return []; }
      },
      set(urls) {
        try { localStorage.setItem(STORAGE_KEY, JSON.stringify(urls)); }
        catch (e) { /* private mode / full storage: votes stay in memory */ }
      },
    };
  }
  let mem = [];
  return { get: () => mem.slice(), set: urls => { mem = urls.slice(); } };
}

function createVoteStore(baseByUrl, storage) {
  let base = baseByUrl || {};
  const store = storage || defaultStorage();
  let voted = new Set(store.get().filter(u => typeof u === 'string'));
  let toggleTimes = [];
  let capHitAt = 0;
  function save() { store.set([...voted]); }
  return {
    count(url) { return (base[url] || 0) + (voted.has(url) ? 1 : 0); },
    wilson(url) { return wilsonLower(this.count(url)); },
    hasVoted(url) { return voted.has(url); },
    // Replace the server base (e.g. after a live signalCounts refresh)
    // without touching the browser's own votes.
    setBase(newBase) { base = newBase || {}; },
    setBaseUrl(url, n) { base[url] = n; },
    // Set the pressed state directly (revert / server sync) — bypasses
    // the velocity cap, which only guards user toggles.
    setVoted(url, on) {
      if (on) voted.add(url);
      else voted.delete(url);
      save();
      return this.count(url);
    },
    baseByUrl() { return Object.assign({}, base); },
    // Local toggle. Returns the new count, or null when the velocity cap
    // hit (state unchanged). The UI reads capHitRecently() to explain why.
    toggle(url) {
      const now = Date.now();
      toggleTimes = toggleTimes.filter(t => now - t < LOCAL_TOGGLE_WINDOW_MS);
      if (toggleTimes.length >= LOCAL_TOGGLE_CAP) { capHitAt = now; return null; }
      toggleTimes.push(now);
      if (voted.has(url)) voted.delete(url);
      else voted.add(url);
      save();
      return this.count(url);
    },
    capHitRecently() { return Date.now() - capHitAt < 10 * 1000; },
    votedUrls() { return [...voted]; },
    totalVotes() {
      return Object.values(base).reduce((a, b) => a + b, 0) + voted.size;
    },
  };
}

// The Community pick: highest Wilson score among the results, ties keep
// Best-match order. Returns null when nobody has voted — a badge with
// zero votes is a lie.
function communityPick(results, voteStore) {
  let pick = null, best = -1;
  for (const r of results) {
    const v = voteStore.count(r.url);
    if (v === 0) continue;
    const w = voteStore.wilson ? voteStore.wilson(r.url) : wilsonLower(v);
    if (w > best) { best = w; pick = r; }
  }
  return pick;
}

// Re-rank the SAME results by Wilson score (never add/remove tools).
function sortMostVoted(results, voteStore) {
  const w = voteStore.wilson
    ? (u => voteStore.wilson(u))
    : (u => wilsonLower(voteStore.count(u)));
  return results
    .map((r, i) => ({ r, i }))
    .sort((a, b) => w(b.r.url) - w(a.r.url) || a.i - b.i)
    .map(x => x.r);
}

// Top-n most-voted tools across the catalog, ranked by Wilson, displaying
// raw counts. Empty array until somebody votes — the leaderboard must
// never manufacture entries (SF-13).
function leaderboard(tools, voteStore, n) {
  n = n || 10;
  const w = voteStore.wilson
    ? (u => voteStore.wilson(u))
    : (u => wilsonLower(voteStore.count(u)));
  return tools
    .map(t => ({ name: t.name, url: t.url, category: t.category, votes: voteStore.count(t.url) }))
    .filter(x => x.votes > 0)
    .sort((a, b) => w(b.url) - w(a.url) || a.name.localeCompare(b.name))
    .slice(0, n);
}

// --- One vote system: live read from the app (mode A) --------------------
// The app's public origin is NOT recorded anywhere in the repo (spec §6
// Q1, still open 26 Dec 2026) and its deployed worker sends no
// Access-Control-Allow-Origin headers, so a cross-origin fetch from the
// website cannot read the response today. fetchServerVotes therefore
// returns null whenever no origin is configured (or the fetch fails), and
// the site falls back to votes.json (mode B) — honestly labelled, never
// silent. When the origin is recorded AND the app's signalCounts action
// is live, this engages automatically. The action name in the spec's §3
// ("vote") is corrected here: the app's real action is "toggleVote"
// (args {toolId, browserToken}, response {toolId, voted, vote_count}).
// signalCounts as landed returns {url, slug, votes, saves} with NO tool
// id, so a live vote POST also needs the app builder to add `id` to each
// entry; until then live mode stays read-only for the website and votes
// stay local-only. Live mode engages only when entries carry toolId.
function serverVotesCache() {
  if (typeof localStorage === 'undefined') return { get: () => null, set: () => {} };
  return {
    get() {
      try {
        const raw = JSON.parse(localStorage.getItem(SERVER_VOTES_KEY) || 'null');
        if (!raw || typeof raw !== 'object') return null;
        if (Date.now() - (raw.fetchedAt || 0) > SERVER_VOTES_TTL_MS) return null;
        return raw.data || null;
      } catch (e) { return null; }
    },
    set(data) {
      try { localStorage.setItem(SERVER_VOTES_KEY, JSON.stringify({ fetchedAt: Date.now(), data })); }
      catch (e) { /* cache is best-effort */ }
    },
  };
}

let _serverVotesMem = null;
let _serverVotesMemAt = 0;
// Test-only: drop the in-memory + localStorage server-votes cache.
function resetServerVotesCache() {
  _serverVotesMem = null; _serverVotesMemAt = 0;
  if (typeof localStorage !== 'undefined') {
    try { localStorage.removeItem(SERVER_VOTES_KEY); } catch (e) {}
  }
}

async function fetchServerVotes(appOrigin, fetchFn) {
  if (!appOrigin) return null;
  const now = Date.now();
  if (_serverVotesMem && now - _serverVotesMemAt < SERVER_VOTES_TTL_MS) return _serverVotesMem;
  const cached = serverVotesCache().get();
  if (cached) { _serverVotesMem = cached; _serverVotesMemAt = now; return cached; }
  const doFetch = fetchFn || (typeof fetch !== 'undefined' ? fetch : null);
  if (!doFetch) return null;
  try {
    const ctrl = (typeof AbortController !== 'undefined') ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), 5000) : null;
    let res;
    try {
      res = await doFetch(String(appOrigin).replace(/\/+$/, '') + '/actions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'signalCounts', args: {} }),
        signal: ctrl ? ctrl.signal : undefined,
      });
    } finally { if (timer) clearTimeout(timer); }
    if (!res || !res.ok) return null;
    const json = await res.json();
    const data = json && json.data ? json.data : json;
    if (!data || !Array.isArray(data.counts)) return null;
    const byUrl = {};
    let hasToolId = false;
    for (const c of data.counts) {
      if (!c || !c.url) continue;
      byUrl[c.url] = { votes: c.votes || 0, saves: c.saves || 0, slug: c.slug || null, toolId: c.id || null };
      if (c.id) hasToolId = true;
    }
    const out = {
      byUrl,
      totalVotes: data.totalVotes || 0,
      totalSaves: data.totalSaves || 0,
      generatedAt: data.generatedAt || null,
      hasToolId,
    };
    _serverVotesMem = out; _serverVotesMemAt = now;
    serverVotesCache().set(out);
    return out;
  } catch (e) { return null; }
}

// Persistent random browser token, generated once — the same design the
// app's own client uses. The server stores only its hash, never the token.
function getBrowserToken() {
  if (typeof localStorage === 'undefined') return null;
  try {
    let t = localStorage.getItem(BROWSER_TOKEN_KEY);
    if (!t) {
      const bytes = new Uint8Array(24);
      if (typeof crypto !== 'undefined' && crypto.getRandomValues) crypto.getRandomValues(bytes);
      else for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
      t = Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
      localStorage.setItem(BROWSER_TOKEN_KEY, t);
    }
    return t;
  } catch (e) { return null; }
}

// POST the app's toggleVote action. Returns {voted, vote_count} from the
// server, or null on ANY failure — the caller must revert the optimistic
// UI and show "Vote didn't reach the server — try again".
async function postServerVote(appOrigin, toolId, browserToken, fetchFn) {
  if (!appOrigin || !toolId || !browserToken) return null;
  const doFetch = fetchFn || (typeof fetch !== 'undefined' ? fetch : null);
  if (!doFetch) return null;
  try {
    const ctrl = (typeof AbortController !== 'undefined') ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), 5000) : null;
    let res;
    try {
      res = await doFetch(String(appOrigin).replace(/\/+$/, '') + '/actions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'toggleVote', args: { toolId, browserToken } }),
        signal: ctrl ? ctrl.signal : undefined,
      });
    } finally { if (timer) clearTimeout(timer); }
    if (!res || !res.ok) return null;
    const json = await res.json();
    const data = json && json.data ? json.data : json;
    if (!data || typeof data.vote_count !== 'number' || typeof data.voted !== 'boolean') return null;
    return { voted: data.voted, vote_count: data.vote_count };
  } catch (e) { return null; }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    createVoteStore, baseFromVotesJson, communityPick, sortMostVoted, leaderboard,
    wilsonLower, fetchServerVotes, postServerVote, getBrowserToken,
    resetServerVotesCache,
    STORAGE_KEY, SERVER_VOTES_KEY, BROWSER_TOKEN_KEY, LOCAL_TOGGLE_CAP,
  };
}
if (typeof window !== 'undefined') {
  window.SolveFindVotes = {
    createVoteStore, baseFromVotesJson, communityPick, sortMostVoted, leaderboard,
    wilsonLower, fetchServerVotes, postServerVote, getBrowserToken,
    resetServerVotesCache,
    STORAGE_KEY, SERVER_VOTES_KEY, BROWSER_TOKEN_KEY, LOCAL_TOGGLE_CAP,
  };
}
