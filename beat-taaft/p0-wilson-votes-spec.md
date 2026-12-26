# P0-4 — Wilson-score vote ranking + one vote system

**Goal:** rank by the Wilson lower bound, not the raw count, and make the
website and the app agree on one set of vote counts. Keep "votes re-order,
never select" structural. De-emphasise the leaderboard until real votes exist.

**Status:** SPEC ONLY. Queued behind the fix round. No artifact edited.
Evidence: benchmark §3c (Wilson, Bayesian prior, cheap anti-gaming layers);
code read 26 Dec 2026 of `~/workspace/solvefind/votes.js`,
`~/workspace/solvefind/search.js`, `~/workspace/solvefind/site/index.html`
(repo copy), and the app at `~/workspace/ts-spaces/solvefind-app`
(`server/src/actions.ts`, `server/src/schema.ts`, `client/src/search.ts`,
`client/src/App.tsx`, `client/src/api.ts`,
`node_modules/@hatch/space-sdk/dist/client.js`).

## 1. Current state (26 Dec 2026 — two systems that disagree by design)

| | Website (static) | App (full-stack) |
|---|---|---|
| Vote storage | `localStorage` key `solvefind-votes-v1` — one vote per tool per browser, toggleable | Server-side `votes` table: one row per (tool_id, voterHash), toggleable; hash is `sha256("solvefind-vote:" + browserToken)` |
| Base counts | `votes.json`, index-aligned with `tools.json` — **all zeros** at seed ("no invented counts") | `getCatalog` returns real `vote_count` / `save_count` per tool — **currently 0 votes, 0 saves** |
| Sort "Most voted" | Raw count (`votes.js` `sortMostVoted`; `search.js` `most-voted` branch; `site/index.html` inline port) | Raw count (`App.tsx` ~line 423: `[...results].sort((a,b) => b.vote_count - a.vote_count)`) |
| Community pick | Highest raw votes (`communityPick`); `null` when nobody voted | Top raw `vote_count` among the 5 (`App.tsx` ~line 426–428) |
| Leaderboard | Section 04, "Most voted by visitors", quiet empty state at 0 votes (`renderBoard`) | "Most voted" / "Most saved" lists; Community section **hidden until real votes/saves exist** (`App.tsx` ~line 1318–1321) |
| Rate limit | None server-side (no server). Client-side: one toggle per tool per browser | Server: max **30 vote/save actions per browser token per minute** (`rateLimitSignal`, `signalEvents` log, 24h retention) |
| Saves | `localStorage` | Server-side `saves` table, same design as votes |

The disagreement is structural, not a bug: the same tool can show different
counts on the two surfaces, and a vote cast on the website never reaches the
app (or vice versa). At 0 votes everywhere the leaderboard is quiet on both —
that part is already honest and must stay that way.

## 2. Wilson ranking — the formula (exact, implement in both codebases)

Votes are up-only. There are no downvotes, so the Wilson score is computed
with a **uniform Beta(1,1) prior — one imaginary up, one imaginary down**.
This is the prior that makes a new tool start in the middle, not at the top:
a tool with 1 vote can never outrank a tool with 95 votes, and a tool with
0 votes scores below any tool with real votes.

```
z = 1.96                              // 95% confidence
up = votes + 1                        // Beta(1,1) prior
n  = votes + 2
p  = up / n
wilson(votes) = (p + z²/(2n) − z·√( p(1−p)/n + z²/(4n²) )) / (1 + z²/n)
```

Worked values (the regression table — assert these in tests):

| Votes | Wilson lower bound |
|---|---|
| 0 | 0.095 |
| 1 | 0.208 |
| 5 | 0.487 |
| 10 | 0.646 |
| 95 | 0.944 |

Rules:
- **Rank by Wilson, display the raw count.** The Wilson number is a ranking
  input, never shown to visitors. Cards, leaderboard rows and the modal show
  "12 votes", never "0.646".
- **Ties keep Best-match order.** Equal Wilson scores sort by the existing
  relevance order (stable, deterministic — same rule as today).
- **Community pick = top Wilson score among the 5**, only when at least one
  vote exists; ties keep Best-match order. A pick with zero votes is still a
  lie — `communityPick` still returns `null` at 0 votes.
- **Leaderboard ranks by Wilson, displays raw counts.** Empty until somebody
  votes (existing rule, unchanged).
- **Wilson applies only where votes already rank.** It never touches
  selection: the Verified-5 slice (`isGenuine`, category/sub match, alive
  check) never reads a vote. Regression test: a tool with 1,000 votes that
  fails verification still never enters a Verified-5; a tool with 0 votes
  that genuinely matches still can.
- **No separate "Trending" number in this change.** Trending (log-scale +
  time decay) is a different job for later; this spec is Wilson for "Most
  voted" only. Do not mix them into one score.

## 3. One vote system — recommended unification

### Recommended: (A) website reads the app's server counts live, with (B) as fallback

**Why (A) is feasible — evidence from the app's own code:**
1. `getCatalog` is a **public, no-auth** server action
   (`server/src/actions.ts`, `getCatalog`): "Returns the public catalog:
   every active (verified-alive) tool, catalog version, and last liveness
   run summary." Its response includes, per tool, `vote_count` and
   `save_count`, plus `counts.totalVotes` / `counts.totalSaves`.
2. The counts are real, straight from the `votes`/`saves` tables
   (`signalCounts()` groups by `toolId`); no invented numbers anywhere.
3. Transport is a plain JSON POST: the SDK client
   (`@hatch/space-sdk/dist/client.js`, `createActionClient`) POSTs to
   `./actions` (resolved against the app origin) with
   `Content-Type: application/json` and body
   `{"action": "getCatalog", "args": {}, "actionCallId": "<uuid>"}`,
   returning `{"data": {...}}`. The static website can issue the identical
   POST from `fetch()` — no SDK needed, no app code to import.
4. The app already consumes these counts the same way (`App.tsx` renders
   `tool.vote_count`); the website would be a second reader of the same
   numbers, not a new system.

**Two open items the builder must resolve before wiring (A) — both are
unknown from the repo and neither may be guessed:**
1. **The app's public origin URL.** No public URL for the live app is
   recorded anywhere in the repo (searched `app-rebuild-2026-12-26.md`,
   `DATA-PLAN.md`, audits). The builder (which sees the live artifacts)
   must supply the origin that `https://<app-origin>/actions` lives at,
   and record it in the repo (e.g. in this spec's §6 or `BUILD_SPEC.md`).
2. **CORS on the app's `/actions` endpoint.** The endpoint is served by
   the platform runtime; nothing in the repo states whether it sends
   `Access-Control-Allow-Origin` for the website's origin. The builder must
   run a one-line test from the live website origin:
   `fetch("<app-origin>/actions", {method:"POST", headers:{"Content-Type":"application/json"}, body: JSON.stringify({action:"getCatalog",args:{}})})`
   and record pass/fail. A preflight failure is a fact, not a blocker to
   hack around — it selects fallback (B).

**Fallback (B) — static export, zero CORS risk, implement regardless:**
A scheduled job (same owner as the daily liveness batch) calls `getCatalog`
server-side (no browser, no CORS), and regenerates the website's `votes.json`
from the response. The website keeps its existing `baseFromVotesJson` read
path — **but the format must change**: today's `votes.json` is an array
index-aligned with `tools.json`. The app has 35,171 rows vs the website's
35,111 and a different row order, so index alignment would silently
misattribute counts. The new format is a map keyed by tool URL:
`{"generated": "2026-12-27", "source": "solvefind-app getCatalog",
"votes": {"https://gptexcel.uk/": 3, ...}, "saves": {...}}`.
`baseFromVotesJson` gains a map branch (keep the array branch for
back-compat until the first regenerated file ships). Regenerate at least
daily; stamp `generated` so staleness is visible.

**Website vote writes under each mode (the part that decides whether votes
are truly one system):**
- Under (A): the Vote button POSTs the app's `vote` action (same
  `/actions` endpoint, `{action:"vote", args:{toolId, browserToken}}`).
  The website generates a persistent random `browserToken` once and stores
  it in `localStorage` (key `sf-browser-token`) — the same design the app's
  own client uses; the server stores only its hash, never the token. The
  response returns the authoritative `vote_count`; the UI updates from it,
  not from a local guess. `localStorage` keeps only "has this browser voted"
  (the pressed state), not the count.
- Under (B): the website cannot write to the server. Vote buttons stay
  local-only (today's `localStorage` toggle) and the count shown is
  `server base + your vote`. The UI must label this honestly — the vote
  button's pressed state is "your vote on this browser", and the
  leaderboard/methodology notes "votes cast here count on this browser
  until the next server sync". One-way flow (app votes → website) is the
  honest description of (B); do not present (B) as full unification.
- **Mode selection at runtime, automatic:** the website tries (A) on load
  (fetch with a 5s timeout, result cached in memory and in `localStorage`
  with a timestamp, refreshed at most every 5 minutes). On any failure it
  uses (B) (`votes.json`). The mode is visible in the methodology section
  ("Vote counts: live from the SolveFind app" vs "Vote counts: last synced
  <date>") — never silent.

**New lightweight action (app server change, small):** `getCatalog` returns
the whole 35k-tool catalog — far too heavy for a vote refresh. Add a public,
no-auth `signalCounts` action to `server/src/actions.ts` returning only
`[{url, slug, votes, saves}]` for tools with any votes/saves, plus
`totalVotes` / `totalSaves` / `generatedAt`. The website's live fetch calls
this, not `getCatalog`. Join key is the **tool URL** (exact string match
against `tools.json` URLs); tools whose URL differs between the catalogs
(known today: the 1-row gap; Sora/Freepik AI liveness drift) simply get no
server count and show local-only — flagged in the console, never invented.
No schema change is needed: the `votes`/`saves` tables already store
everything.

**Rate limits and anti-gaming (keep, extend slightly):**
- App server limit stays: 30 vote/save actions per browser token per minute.
- Website local mode: keep one vote per tool per browser; add a client-side
  velocity cap (max 10 vote toggles per minute per browser) so a scripted
  loop cannot hammer the button even before the server sees it.
- The public vote log is the counts themselves (`signalCounts` /
  `getCatalog` already expose per-tool counts and totals). Do **not**
  publish voter hashes or timestamps — there is nothing to audit there
  without de-anonymising voters.
- Rejected, not missing: proof-of-personhood (Worldcoin/BrightID/Gitcoin
  Passport) and quadratic voting — correct in theory, absurd cost and
  friction for a free directory (benchmark §3c). The honest statement stays
  on the site: "Votes are a community signal, not a verified fact — ranking
  uses Wilson scoring so a burst of new votes cannot crown a tool."

**Leaderboard de-emphasis (keep the current honesty, gate the next step):**
- Both surfaces already hide/quiet the leaderboard at 0 votes — keep that
  exactly. Do not move the leaderboard up the page and do not build the
  P1 Top-100 page until there are real votes to rank: gate is
  `totalVotes ≥ 50` across at least 10 tools. Below the gate the quiet
  empty state is the correct design, not a placeholder to fill.

## 4. Exact code-level changes

### Website — `votes.js` (reference implementation; the live site inlines a port)
- Add:
  ```js
  function wilsonLower(votes, z) {
    z = z || 1.96;
    const up = votes + 1, n = votes + 2, p = up / n, z2 = z * z;
    return (p + z2 / (2 * n) - z * Math.sqrt((p * (1 - p)) / n + z2 / (4 * n * n))) / (1 + z2 / n);
  }
  // In createVoteStore: add wilson(url) { return wilsonLower(this.count(url)); }
  ```
- `sortMostVoted`: sort by `wilson()` desc, ties by original index.
- `leaderboard`: sort by `wilson()` desc, ties by name; display `votes`
  (raw) unchanged.
- `communityPick`: pick the highest `wilson()`; unchanged `null` at 0 votes.
- `count()` stays raw — display only.
- `baseFromVotesJson`: add the URL-map branch for the new `votes.json`
  format (§3B); keep the array branch until the first regenerated file.
- New: `fetchServerVotes(appOrigin)` — POSTs `signalCounts` to
  `<appOrigin>/actions` (5s timeout), returns `{byUrl, totalVotes,
  generatedAt}` or `null` on any failure; `loadData` tries it first and
  falls back to `votes.json`. Cache in memory + `localStorage`
  (`sf-server-votes`, with timestamp; refresh at most every 5 min).

### Website — `site/index.html` (live file; the repo copy is the reference)
- Inline port of `votes.js` (~lines 455–462 in the repo copy): apply the
  same Wilson changes as `votes.js`.
- `loadData` (~lines 529–532): fetch server votes first (new), fall back
  to `votes.json`.
- Vote click handler (~line 704): in live mode POST the app's `vote`
  action with the persisted `browserToken` and update from the returned
  `vote_count`; in fallback mode keep the local toggle. On POST failure,
  revert the optimistic UI and show "Vote didn't reach the server — try
  again" (never leave a vote displayed that the server didn't record).
- Sort segment (~line 590): label stays "Most voted"; the "Why these 5?"
  box and methodology copy gain one line: "Most voted ranks by Wilson
  score, so one vote can't crown a tool."
- Leaderboard `renderBoard` (~lines 657–663): rank by Wilson; empty state
  unchanged.
- Methodology: add the vote-counts source line from §3 (live vs last
  synced, with date).

### App — `client/src/search.ts` + `client/src/App.tsx`
- `search.ts`: add the same `wilsonLower(votes)` helper; export it for
  `App.tsx`.
- `App.tsx` sort `"voted"` (~line 423): sort by `wilsonLower(vote_count)`
  desc, ties by Best-match order (current code sorts raw `vote_count`).
- Community pick (~line 426–428): top Wilson score among the 5.
- Leaderboard (`countOf`, ~line 820; list at ~line 875): order by Wilson,
  display raw counts.
- Vote button (`VoteButton`, ~line 313–326): no change to the toggle
  behaviour; it already posts the server `vote` action and updates from
  the returned count. The `sf-voted` localStorage set stays as the pressed
  state only.
- No change to the server rate limit (30/min) or the `votes`/`saves`
  schema.

### App — `server/src/actions.ts`
- Add public no-auth `signalCounts` action:
  request `{}`, response
  `{counts: [{url, slug, votes, saves}], totalVotes, totalSaves,
  generatedAt}`. Implementation reuses the existing `signalCounts(ctx)`
  helper; map tool ids to `url`/`slug` via the `tools` table. Only tools
  with votes > 0 or saves > 0 are returned (payload stays small at 0
  votes: an empty array + totals).
- No change to `getCatalog`, `vote`, `save`, or the rate limiter.

### Tests (both surfaces)
- Wilson table from §2 (0 → 0.095, 1 → 0.208, 5 → 0.487, 10 → 0.646,
  95 → 0.944) as unit asserts, ±0.001.
- 1 vote never outranks 95 votes; 0 votes never outranks 1 vote; ties keep
  Best-match order.
- Selection independence: a 1,000-vote tool failing verification never
  enters a Verified-5 (website `search.js` probe + app ranking check).
- Website fallback: with the app endpoint unreachable, counts come from
  `votes.json` and the methodology line says "last synced <date>".
- Website live mode: with the endpoint reachable, a vote POST returns the
  server count and the UI matches it; a failed POST reverts the UI.

## 5. Repo-vs-live flags (builder: verify live before editing)

- The repo `site/index.html` predates the live artifact edits (trust-strip
  guard, placeholder fix, typeDemo removal, fix round). Line numbers above
  are repo-copy references only. The live file's inlined search/votes code
  (~lines 416–803 in the repo) is a minified port — apply the Wilson and
  fetch changes to the **live** file, and mirror the logic in the repo
  `votes.js` / `search.js` reference implementations so the two never drift
  silently again.
- The repo copy still contains a `typeDemo()` function the live artifact
  reportedly removed; do not reintroduce it while editing the boot block.
- `App.tsx` / `search.ts` / `actions.ts` line numbers are from the 26 Dec
  2026 read; the fix round may shift them — match by function name
  (`wilsonLower` is new; sort site is the `"voted"` branch; pick site is
  the `topVotes` computation), not by line number.
- The app's `catalog.json` seed and the website's `tools.json` disagree on
  row counts (35,171 vs 35,111) and on 2 tools' liveness (Sora, Freepik AI
  — see `app-sync-patch-2026-12-26.md` §1d). The URL-join in §3 must not
  paper over that: unmatched tools get no server count, period.

## 6. Open questions (for the parent/owner, not the builder to guess)

1. **App public origin URL** — not in the repo; needed for (A). Builder to
   supply and record.
2. **CORS on `/actions`** — untested from the repo; the builder's one-line
   fetch test decides (A) vs (B). If the platform cannot allow the
   website's origin, (B) is the standing design and (A) is closed, not
   retried.
3. **Vote-button behaviour under (B)** — the spec keeps website votes
   local-only with honest labelling. If the owner wants website votes to
   count server-side even without CORS, the remaining routes are a
   same-origin proxy (needs hosting work) or a "vote on the app" deep link
   — both are new scope, not part of this spec.
4. **Top-100 gate** — `totalVotes ≥ 50` across ≥ 10 tools is the spec's
   number; the parent may raise/lower it. It gates P1-8 only, not this spec.

### Findings — P0-4 website build, 26 Dec 2026 ~23:50 Dhaka (builder report)

1. **App origin: STILL UNKNOWN — searched and not found.** No public URL
   for `solvefind-app` exists in the repo, in `spaces.spaces` /
   `spaces.shares` (no share row at all for either slug), in
   `space.json`, in the deploy manifests, or in the probe-ui sessions.
   A prior search (memory, 26 Dec) already recorded the same result.
   The live-mode fetch test in Q2 could therefore NOT be run from a
   browser — there is no origin to POST to. The website patch ships
   with `APP_ORIGIN = null` (live mode dormant, fallback (B) active,
   honestly labelled); setting the constant engages live mode with no
   other change. **Parent must supply the origin.**
2. **CORS: FAIL by worker source (stronger than a live test).** The
   deployed app worker (`.space-build-cloudflare/worker.js`, built
   26 Dec 17:25 UTC) contains zero occurrences of `Access-Control-*`
   and no `OPTIONS` handling — it never sends
   `Access-Control-Allow-Origin`. The app's own client POSTs to
   `./actions` same-origin, so it never needed CORS. A cross-origin
   `fetch` with `Content-Type: application/json` from the website
   origin will fail the preflight. Per Q2, **fallback (B) is the
   standing design and (A) is closed until the platform allows the
   website's origin** — do not hack around it.
3. **signalCounts HAS landed in the app source** (`server/src/actions.ts`,
   public no-auth, returns `{counts: [{url, slug, votes, saves}],
   totalVotes, totalSaves, generatedAt}`) — but the deployed build
   (17:25 UTC) predates the source edit (17:49 UTC), so it is NOT
   confirmed live yet. The website's `fetchServerVotes` is written
   against this exact shape.
4. **Two spec corrections from the real app code** (the website patch
   already uses the real shapes):
   - The vote action is named **`toggleVote`**, not `vote`
     (args `{toolId, browserToken}`, response `{toolId, voted,
     vote_count}`).
   - `signalCounts` entries carry **no tool id** — only `{url, slug,
     votes, saves}`. The website cannot POST a vote by URL alone, so
     live mode engages only when entries carry `id`. **App builder:
     add `id` to each signalCounts entry (one line); until then the
     website stays read-live / write-local even with an origin.**
5. **Website patch status:** the live artifact could NOT be edited in
   this session — the subagent's artifact toolset exposed only
   `artifact.restore` (no edit/status/get). The complete, verified
   patch is ready at `beat-taaft/p0-wilson-votes-live.patch`
   (applier: `beat-taaft/p0-wilson-votes-live-patch.py`, all 12 anchors
   match the live file exactly once) and must be applied through the
   artifact tools by the parent. Repo mirrors (`votes.js`,
   `search.js`) are updated and tested; `votes.json` is rewritten in
   the new URL-keyed format (empty votes/saves, generated 2026-12-26).
   Verification: 23 repo tests + 15 patched-copy tests + 7 fallback
   end-to-end tests + 3 live-mode simulation tests, all passing
   (see `beat-taaft/p0-wilson-votes-test.js`,
   `p0-wilson-votes-patched-test.js`,
   `p0-wilson-votes-fallback-test.js`,
   `p0-wilson-votes-live-sim-test.js`).

### P0-4 record — app builder, 26 Dec 2026 (app side done in source, live publish pending)

- **App public origin URL: NONE — the app is unpublished.** A repo-wide
  search (26 Dec 2026) found no public origin for `solvefind-app`
  anywhere; `qa-report-2026-12-26.md` already recorded "No public URL
  exists for either Space (unpublished; publishing needs the owner's
  Share-link tap)". Do NOT invent an origin. The website builder therefore
  **cannot** call `<app-origin>/actions` yet, and the CORS test in §3
  cannot be run until the app is published. Until then mode (A) is
  unwireable and fallback (B) is the standing design: a scheduled job
  calls the new public `signalCounts` action (below) server-side and
  regenerates `votes.json` in the URL-map format. The app-side P0-4 work
  is complete in source (`~/workspace/ts-spaces/solvefind-app/`):
  `signalCounts` action added to `server/src/actions.ts`, `wilsonLower`
  in `client/src/search.ts`, Wilson sort/pick/leaderboard + honest copy
  in `client/src/App.tsx`; typecheck passes; Wilson regression table
  asserted (0→0.095, 1→0.208, 5→0.487, 10→0.646, 95→0.944); Excel
  Verified-5 unchanged. Live publish needs `artifact.edit` on slug
  `solvefind-app` from a session that has the artifact tools (subagents
  only have `artifact.restore`) — the exact dispatch is in the P0-4
  builder's report to the parent. After publish, re-run the §3 CORS
  one-line fetch test and record the origin here.
