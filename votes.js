// SolveFind community votes — one vote per tool per browser, toggleable.
// Honest by construction (SF-13): base counts come from votes.json, which
// starts at 0 for every tool — no invented counts. A visitor's own votes
// live in localStorage ('solvefind-votes-v1') in the browser, or in memory
// under Node (tests). Votes NEVER change which 5 tools a search shows:
// 'most-voted' only re-ranks the same Verified-5, and the Community pick
// badge goes to the top-voted result when any votes exist at all.
//
// Usage (browser):
//   const store = createVoteStore(baseFromVotesJson(TOOLS, VOTES_JSON));
//   store.toggle(tool.url);            // 0 -> 1 -> 0
//   store.count(tool.url);             // base + (voted ? 1 : 0)
//   leaderboard(TOOLS, store, 10);     // [] until somebody votes
// Usage (search.js): pass { voteStore: store, sort: 'most-voted' } to search().
const STORAGE_KEY = 'solvefind-votes-v1';

function baseFromVotesJson(tools, votesJson) {
  // votes.json is index-aligned with tools.json: { generated, note, tools: [0, ...] }
  const base = {};
  const arr = (votesJson && votesJson.tools) || [];
  arr.forEach((n, i) => { if (tools[i] && n) base[tools[i].url] = n; });
  return base;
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
  const base = baseByUrl || {};
  const store = storage || defaultStorage();
  let voted = new Set(store.get().filter(u => typeof u === 'string'));
  function save() { store.set([...voted]); }
  return {
    count(url) { return (base[url] || 0) + (voted.has(url) ? 1 : 0); },
    hasVoted(url) { return voted.has(url); },
    toggle(url) {
      if (voted.has(url)) voted.delete(url);
      else voted.add(url);
      save();
      return this.count(url);
    },
    votedUrls() { return [...voted]; },
    totalVotes() {
      return Object.values(base).reduce((a, b) => a + b, 0) + voted.size;
    },
  };
}

// The Community pick: highest-voted result, ties keep Best-match order.
// Returns null when nobody has voted — a badge with zero votes is a lie.
function communityPick(results, voteStore) {
  let pick = null, best = 0;
  for (const r of results) {
    const v = voteStore.count(r.url);
    if (v > best) { best = v; pick = r; }
  }
  return pick;
}

// Re-rank the SAME results by votes (never add/remove tools).
function sortMostVoted(results, voteStore) {
  return results
    .map((r, i) => ({ r, i }))
    .sort((a, b) => voteStore.count(b.r.url) - voteStore.count(a.r.url) || a.i - b.i)
    .map(x => x.r);
}

// Top-n most-voted tools across the catalog. Empty array until somebody
// votes — the leaderboard must never manufacture entries (SF-13).
function leaderboard(tools, voteStore, n) {
  n = n || 10;
  return tools
    .map(t => ({ name: t.name, url: t.url, category: t.category, votes: voteStore.count(t.url) }))
    .filter(x => x.votes > 0)
    .sort((a, b) => b.votes - a.votes || a.name.localeCompare(b.name))
    .slice(0, n);
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { createVoteStore, baseFromVotesJson, communityPick, sortMostVoted, leaderboard, STORAGE_KEY };
}
if (typeof window !== 'undefined') {
  window.SolveFindVotes = { createVoteStore, baseFromVotesJson, communityPick, sortMostVoted, leaderboard, STORAGE_KEY };
}
