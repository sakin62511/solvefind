# P1-12 — Performance: prebuilt MiniSearch index shards per niche + Web Worker search — IMPLEMENTATION BRIEF

**Spec:** `analysis-2026-12-26.md` §4 item 12. **Analysis context:** §2
(performance: `tools-extended.json` is 8.4 MB, fetched in background on
every homepage load; built page 568 KB; the <1.5 MB homepage budget is
exceeded when the extended file loads), §3 row 19 (TAAFT ahead on
weight), benchmark §3b. **Related:** P2-20 (mobile bottom-sheet filters
+ published performance budget) — the budget publication in this brief
is the P2-20 budget, landed early; the bottom sheet itself is not this
brief.
**Status:** SPEC ONLY before this brief. No artifact edited by this brief.
**Applies to:** website artifact `solvefind` first (the 8.4 MB problem
is the website's), then the app's client search path where it shares the
problem. This is the highest-risk brief in the P1 set: it touches the
search path itself. The probe suite is the arbiter — ranking must not
change.

---

## 1. Grounding — repo vs live (read before touching anything)

The builder sees the live code; live is the source of truth. The repo copies
below were read 26 Dec ~22:10 and may differ from live.

- **Website repo copy:** `~/workspace/solvefind/site/index.html` (HEAD
  `d45682d`, modified 26 Dec 14:28) — predates the fix round, trust-strip
  guard, placeholder fix, typeDemo removal. Anchors below are repo
  anchors; verify live. Do not reintroduce `typeDemo()`.
- **The weight problem (verified, analysis §2):** the built page is
  568 KB; `tools-extended.json` is **8.4 MB** and is fetched in the
  background on every homepage load (`loadExtended()` — `fetchJson`
  with the raw-GitHub fallback). The inlined `TOOLS` array (the
  692/733 verified tools) renders the Verified-5; the extended file
  supplies the 35,111-tool pool for the "More tools (not yet verified)"
  section and for name lookups. Every visitor pays 8.4 MB whether they
  ever need the extended pool or not.
- **Current search (repo `search.js` + inline port):** synchronous
  scoring over the in-memory catalog on the main thread, inside
  `runSearch()`. No index, no worker, no debounce problem noted — the
  cost is the *download*, not the scoring. That distinction drives the
  design: the fix is sharded *delivery* + off-thread *search*, not a
  new ranking algorithm.
- **App today:** the app loads its catalog from the server
  (`getCatalog`, IndexedDB cache, `catalogVersion` freshness check —
  "Perf P6" in `actions.ts`). It does not fetch `tools-extended.json`.
  The app's weight problem, if any, is the full-catalog download on
  first load — the sharding in §3 applies to the website first; the
  app adopts the worker (§4) and the budget (§6) and reuses the shard
  format only if its catalog delivery changes. Do not force the app
  onto the website's shard files.
- **Counts (26 Dec 2026, do NOT hardcode):** 35,111 unique tools on the
  website; 733 verified alive after the P0-1 promotion (commit
  `91a350a`); 8.4 MB extended file; 568 KB built page. Shard sizes and
  the budget are measured after the build (§6), not asserted here.

## 2. Design decision (read first — it constrains everything below)

**MiniSearch is the index, the Verified-5 ranking is untouched.**
MiniSearch (or an equivalent small client-side full-text index — the
brief names MiniSearch because the analysis does; if the builder finds
a smaller equivalent with the same API shape, record the swap, do not
silently substitute a different ranking) is used **only** to find
*candidate* tools fast. The existing scoring (`search.js` /
`search.ts` — relevance, `isGenuine`, category/sub match, alive check,
host dedupe, fill rules) still decides the answer, in the same order,
over the candidates MiniSearch returns **plus** the verified pool.

That "plus" is load-bearing: the Verified-5 must be computable from
the verified pool alone, exactly as today, even if the index is
missing, stale, or wrong. The index is an accelerator, never the
authority. If MiniSearch returns zero candidates for a query that the
current search answers, the current search's answer wins (fallback,
§5). **Any change to the top 5 or their order is a failed build.**

Concretely, the search path becomes:

1. **Verified pool (inlined, always present):** the 733 verified tools
   ship inlined in the page (as today) and are searched synchronously
   on the main thread exactly as today — or in the worker, see §4.
   This path alone produces the Verified-5. It never waits for a shard.
2. **Extended pool (sharded, on demand):** the 35,111-tool extended
   catalog is replaced by per-niche MiniSearch index shards (§3),
   fetched **only when needed** (a query whose category/niche needs
   the extended pool — the "More tools" section and name lookups), and
   searched in a Web Worker (§4).
3. **Fallback:** any shard failure → the behaviour degrades to
   today's inlined-verified-only answer + the "More tools" section
   hidden or served from the last-known cache (§5). The Verified-5
   never depends on a shard.

## 3. Sharding — prebuilt MiniSearch index shards per niche

### Shard set
One shard per **category** (5 shards: excel, website, video, design,
research) plus one shard per **P0-1 intent** that has a verified pool
(trip, language, CRM, email automation, background-removal, CV/resume,
PDF tools — added as intents land, not before). Plus one **names shard**
(a minimal index of tool names + URLs only, for name lookups — the
query that is a tool name, e.g. `'canva'`). That is the shard set; do
not shard per sub (too many files, no benefit) and do not ship one
monolith shard (that recreates the 8.4 MB problem in a different file).

### Shard contents (per shard)
- A MiniSearch index built over the tools in that category/intent:
  indexed fields `name`, `desc`, `best` (+ `sub` as a stored field for
  filtering). Stored fields per document: `name`, `url`, `category`,
  `sub`, `free`, `desc`, `best`, `limits`, `steps`, `checked`,
  `verified` — i.e. everything a result row and the "More tools"
  section need, so a shard hit never requires a second fetch for the
  tool record.
- **Verified tools are excluded from the shards.** The shards index
  the *not-yet-verified* pool only. The verified pool is already
  inlined and searched by path 1 (§2). This keeps shards smaller and
  makes the authority split explicit: inlined = verified, shard =
  unverified candidates. A tool that flips verified moves out of its
  shard and into the inlined pool at the next build — the shard build
  and the catalog build are the same job (§3, build step).
- **No MiniSearch at runtime for the verified pool.** The verified
  search keeps the current scoring code. MiniSearch ranks candidates;
  it does not rank the answer.

### Build step (repo, not runtime)
- New repo script (e.g. `build-index.py` or `build-index.mjs` — the
  builder picks the language that already exists in the repo; Node is
  present for the probe suite, Python is present for `verify.py` —
  either is fine, record the choice): reads `tools.json` +
  `tools-extended.json`, builds one MiniSearch index per shard,
  writes `site/shards/<category>.json` (+ `<intent>.json` +
  `names.json`), plus a manifest `site/shards/manifest.json`:
  `{generated, catalogVersion, shards: {excel: {file, bytes,
  tools, sha256}, …}}`. The manifest is the integrity + freshness
  record: the client fetches the manifest first (a few hundred bytes)
  and only then fetches the shard(s) it needs.
- The build runs in the **same commit** as any catalog change that
  moves tools between verified/unverified (P0-1 promotions, liveness
  demotions). A catalog commit without a rebuilt manifest is a broken
  commit — the coordinator's commit checklist gains one line.
- **Shard size target:** each shard < 400 KB (MiniSearch JSON for a
  few thousand short records). If a shard exceeds that, split it by
  sub — but measure first; the brief asserts the target, not the
  split. The manifest records real bytes; the budget (§6) is measured
  from the manifest, not guessed.

### Client fetch (website)
- On load: fetch `shards/manifest.json` in the background (same
  fire-and-forget pattern as `loadExtended()`), cache it in memory.
- On search: determine the query's category (the existing intent /
  category detection in `search()`). If the answer needs the extended
  pool (the "More tools" section, or a name lookup that missed the
  inlined pool), fetch **only that category's shard** (one file, ~hundreds
  of KB), cache it in memory + `localStorage` (key
  `solvefind-shard-<name>-v1`, with the manifest's `sha256` as the
  validity check — a cached shard whose hash differs from the manifest
  is discarded, never used).
- **Never fetch all shards on load.** Never fetch a shard for a query
  whose category is unknown (honest-empty answers fetch nothing).
  Never fetch a shard before the first search — the homepage loads
  with the inlined verified pool only.

## 4. Web Worker search

- New file `site/search-worker.js` (website): a dedicated Worker that
  owns MiniSearch. The main thread sends `{type: "search", query,
  shard, opts}`; the worker loads the shard (from the main thread's
  fetch — workers can fetch, but the main thread owns the cache keys,
  so the main thread fetches and transfers the shard JSON to the
  worker), runs MiniSearch, and posts back candidate URLs + scores.
- The main thread then runs the **existing** scoring/selection over
  those candidates (verified pool first, candidates for the "More
  tools" section and for name lookups). The worker never decides the
  Verified-5 and never returns a ranked answer — it returns
  candidates. That split is what keeps the probe suite meaningful:
  the probes run the main-thread scoring, worker or no worker.
- **Worker failure fallback:** if `Worker` construction fails (old
  browser, CSP, file:// context), the main thread runs the same
  candidate search synchronously over the fetched shard JSON (parse
  + simple substring/score pass — slower, but correct). If the shard
  fetch fails, §5 applies. The page never shows a worker error to the
  visitor.
- **App:** the app's `searchTools` runs client-side over the
  IndexedDB-cached catalog. Move it into a worker (`client/src/
  search-worker.ts`, same candidate/authority split — the worker
  returns candidates, the main thread runs selection) **only if the
  builder measures main-thread jank on search**. If search is already
  fast on the app's catalog size, the worker is website-only and the
  app records that measurement instead of building a worker for
  symmetry. Do not build the app worker on principle.

## 5. Fallbacks (every failure mode, in order)

| Failure | Behaviour |
|---|---|
| Manifest fetch fails | Extended pool unavailable this session. Verified-5 renders normally from the inlined pool. "More tools" section hidden. No error box. Retry the manifest on the next search (not on a timer). |
| Shard fetch fails (network / 404) | Same as above for that category only; other categories' shards still fetchable. "More tools" for that query hidden. Log to console. |
| Cached shard hash mismatch | Discard the cache, fetch fresh; if the fresh fetch fails, previous row applies. |
| Worker fails to construct | Main-thread synchronous candidate search over the shard (§4). |
| Worker returns zero candidates for a query the verified pool answers | Verified-5 renders normally; "More tools" hidden. The index is an accelerator — its silence is not an answer. |
| MiniSearch library fails to load | The whole shard path is skipped; behaviour is today's inlined-verified-only answer + "More tools" hidden. The page must work with zero shard code — test this by blocking the MiniSearch script. |

- **The 8.4 MB file is deleted from the delivery path** once the
  shards ship: `loadExtended()` and the `tools-extended.json` fetch
  are removed from `site/index.html` (and the file itself stops being
  deployed with the site — it stays in the repo as the build input).
  The removal lands in the **same commit** as the shard build, so
  there is never a state where neither path exists. Keep the
  `REPO_RAW` fallback pattern for shards (same as `fetchJson` does
  today) — the artifact may serve shards from the repo raw URL when
  its own copy is stale.

## 6. Budget — homepage < 1.5 MB, published in the methodology section

- **Budget:** the homepage (HTML + CSS + JS + inlined verified pool +
  fonts, first load, before any search) must be **< 1.5 MB** total
  transferred (gzip/brotli as served). Shards are **excluded** from
  the homepage budget (they load on demand, per search) but each
  shard's size is published in the manifest and the methodology
  section states the largest shard size.
- **Measurement (how, not just what):** measure with the browser's
  network panel on a cold load (empty cache, throttled Fast 3G is
  nice-to-have, unthrottled is the minimum), record: total transferred,
  largest single asset, JS total, inlined-pool bytes. Record the
  numbers in the build report and in the methodology section. Re-measure
  after every catalog promotion that grows the inlined pool — the
  inlined pool is the budget's growth vector, and it grows with every
  P0-1 promotion. If the inlined pool alone threatens the budget, the
  next step is moving the verified pool into a shard too — flag it,
  do not silently exceed the budget.
- **Published copy (methodology section, new paragraph):**
  "This page loads in under 1.5 MB. The verified tools ship with the
  page; the full 35,111-tool directory is searched from small index
  files that load only when your search needs them. Last measured
  <date>: <total> transferred, largest file <name> (<bytes>)."
  The date and numbers are updated by the measuring run, not
  hand-edited per deploy — the build script writes them into the
  manifest, and the methodology paragraph reads the manifest (same
  pattern as the trust strip reading the catalog counts).
- **Regression guard:** if a later change pushes the homepage over
  1.5 MB, the methodology paragraph must say so (the number is real)
  — never leave a stale "under 1.5 MB" claim on a page that is over
  it. The honest failure is a published over-budget number with a fix
  queued, not a false under-budget claim.

## 7. Code changes (exact)

### Repo / build
1. New build script (`build-index.mjs` or `build-index.py`) + shard
   output `site/shards/<category>.json` + `names.json` +
   `manifest.json` (with `sha256` per shard).
2. Commit checklist: catalog changes rebuild shards in the same commit.
3. `tools-extended.json` stops being deployed with the site (stays in
   the repo as build input).

### Website (`site/index.html` + new `site/search-worker.js`)
1. Remove `loadExtended()` + the `tools-extended.json` fetch; add
   manifest fetch (background, fire-and-forget) + per-category shard
   fetch on demand + `localStorage` shard cache with hash validation.
2. Add `site/search-worker.js` (MiniSearch in worker, candidate-only
   contract, §4) + main-thread fallback when workers are unavailable.
3. `runSearch()`: verified pool searched as today (unchanged code
   path); extended candidates come from the worker/shard path for
   the "More tools" section and name lookups only.
4. Methodology section: add the performance paragraph (§6, data-driven
   from the manifest).
5. MiniSearch library: load from a vendored copy in the repo (preferred
   — no third-party CDN dependency at runtime) or a pinned CDN URL
   with SRI hash. Record the choice; a CDN without SRI is not
   acceptable. The library must be small (< 30 KB gzipped) or the
   budget math fails — verify before choosing.

### App (`client/src/search.ts` + `client/src/App.tsx`)
1. Adopt the budget (§6) for the app's home load and publish the
   app's measured number in its methodology/about copy (the app has
   no methodology section today — put the number where the trust strip
   / about copy lives, and record where in the build report).
2. Worker: only if measured jank justifies it (§4). No shard files,
   no `tools-extended.json` dependency — the app never had one.

## 8. Acceptance criteria

1. Cold homepage load (empty cache): total transferred < 1.5 MB,
   measured in the network panel; the 8.4 MB file is not requested.
2. "Excel formula problem": top 5 identical to the pre-change run
   (probe suite `node probe-verify.js` 0 failures + a before/after
   diff on all 20 niche problems).
3. "More tools (not yet verified)" still renders for a query with
   unverified matches — now served from the shard, not the 8.4 MB file.
4. With the shard fetch blocked (network panel / offline): Verified-5
   renders normally, "More tools" is hidden, no error box, no console
   error shown to the visitor.
5. With the MiniSearch script blocked: the page works (verified-only
   answer), same as (4).
6. With `Worker` disabled (browser flag / CSP test): the page works
   via the main-thread fallback, same answer.
7. Shard cache: a second search in the same category makes no second
   shard fetch; a manifest with a changed `sha256` discards the stale
   cache.
8. Methodology section publishes the real measured number + date;
   the number matches a fresh measurement within 10%.
9. 390px audit clean (no layout change is expected, but the worker +
   shard code must not regress it).
10. `bun run typecheck` passes (app, if touched).

## 9. Open questions / risks for the parent

- **This is the riskiest P1 brief** — it touches the search path.
  The probe suite + before/after diff on all 20 niches is the gate;
  if either fails, the shard path does not ship, and the 8.4 MB file
  stays until it passes. Do not ship a faster wrong answer.
- **MiniSearch vs equivalent:** the brief names MiniSearch per the
  analysis. If the builder measures a smaller library with the same
  candidate contract, the swap is fine — but the ranking code must
  not change either way.
- **Inlined-pool growth:** every P0-1 promotion grows the inlined
  verified pool and therefore the homepage. The budget will eventually
  force the verified pool into a shard too. That is a future brief,
  not this one — but the methodology paragraph's measured number is
  the tripwire that will show it coming.
- **App worker:** deliberately conditional on measured jank (§4). If
  the app's search is already fast, no worker is built there.
