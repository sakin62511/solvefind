# P1-12 Performance — build report, 27 Dec 2026

SolveFind Beat-TAAFT Phase 2, item 12. Both surfaces. The 8.4 MB
`tools-extended.json` background fetch on every homepage load is gone;
the homepage is under the 1.5 MB budget on both surfaces; ranking and
the Verified-5 are byte-identical in behaviour (probe suite + sim
parity, below).

## 1. Measurements

### Website (`solvefind`, live v30 → patched copy)

| | BEFORE (live v30) | AFTER (patched copy) | |
|---|---|---|---|
| Page `index.html` | 748,254 B | 799,230 B (+50,976 B: vendored MiniSearch 19,014 B + worker + shard machinery + §6 paragraph) | |
| Background JSON on homepage load | `tools-extended.json` 8,495,075 B + `just-landed.json` 92 B + `verification-ledger.json` 24,669 B | `just-landed.json` 92 B + `verification-ledger.json` 24,669 B + manifest (few KB, fire-and-forget) | |
| **Homepage total** | **9,268,090 B = 8.84 MiB — FAIL** (7,768,090 B over) | **823,991 B = 0.79 MB — PASS** | 11.25× smaller |
| Extended parse + merge, main thread | 207 ms parse + 297 ms merge ≈ 504 ms per cold load | 0 ms (file never fetched) | |
| More-tools compute | synchronous full scan over the merged pool, ~200 ms/query on the main thread | Web Worker, off-thread; Verified-5 renders synchronously from the inlined pool regardless | |
| Cold search, first More-tools resolution (Node sim) | n/a (extended arrival re-rendered) | ~0.6–1.0 s first search in a session (worker spawn + shard fetch from disk + deferred index builds, all off-thread); warm second search in the same category makes no new shard fetch | |

Method: same Node harness before and after (`beat-taaft/p1-12/before-measure.mjs`
for BEFORE; `beat-taaft/p1-12-sim-test.js` + `beat-taaft/p1-12-timing-probe.js`
for AFTER). Network transfer time is not measurable from Node/local
files — the byte sums above are the same inputs a browser network panel
would sum; a live-browser cold-load re-measurement is owed after the
coordinator applies the patch (dispatch §5).

### App (`solvefind-app`, live v30, catalog v14)

The app is unpublished — no public origin, so the home-load number is a
MEASURED simulation, not a live network capture (method in
`beat-taaft/p1-12-app-measure.json` + `beat-taaft/p1-12-app-measure.ts`):

| | Value |
|---|---|
| Active tools (derived set) | 723 (tools.json verified 733 − 10 still-failed app-demoted: Julius AI, Lovable, Replit, Midjourney, Leonardo AI, Looka, Remove.bg, Scholarcy, Claude, SciSpace) |
| Catalog payload (`getCatalog` → `toOut` shape, verbatim field list) | 734,171 B raw, 51,413 B gz, mean 1,015.5 B/tool |
| Shell (exact `.space-build` bytes) | 430,488 B (index.html 1,731 + JS 374,469 + CSS 45,721 + manifest.webmanifest 671 + icon-192 1,888 + icon-512 6,008) |
| **Homepage cold (shell + catalog)** | **1,164,659 B = 1.11 MB — PASS** (335,341 B headroom) |
| Homepage cold with catalog gzipped | ~481,901 B = 0.46 MB |
| `searchTools` latency, 35 queries × 3 runs | 246.9 / 104.6 / 103.2 ms (run 1 = JIT warm-up); steady-state mean 4.33 ms/query; slowest single query 46.8 ms (warm-up run) |
| **Worker decision** | **No app worker** (impl §4): 4.33 ms/query on the main thread over 723 tools is far below any jank threshold; a worker would add IPC + serialisation for no gain. |

Reconciliation with P2-20's estimate (`perf-measurement.json`, same file):
their estimate was 670,237 B catalog (723 × 927 B/record) → 1,111,394 B cold.
Measured: 734,171 B catalog (real `toOut` records average 1,015.5 B — the
steps arrays are heavier than the estimate allowed) → 1,164,659 B cold.
Same 1.11 MB at 2dp, still under budget. The `app` section of
`perf-measurement.json` now carries the measured numbers alongside the
estimate, and the App.tsx paragraph now cites the measurement instead of
the estimate.

## 2. What was built

### Website — shards + worker (repo, to be committed before the patch lands)

`~/workspace/solvefind/build-index.mjs` (new) reads `tools.json` +
`tools-extended.json`, merges with the live page's exact dedupe, and writes:

- 9 shard files under `~/workspace/solvefind/shards/` (6,279,821 B total):
  research-papers 16,837 tools / 2,682,521 B (576,060 B gz),
  names 34,369 / 1,247,629 B (354,085 B gz),
  website 5,862 / 705,287 B (144,399 B gz),
  design 4,131 / 513,586 B (95,988 B gz),
  excel 2,348 / 312,084 B (60,026 B gz),
  video 2,016 / 270,421 B (55,210 B gz),
  research-search 1,397 / 229,546 B (51,031 B gz),
  research-summarize 1,261 / 217,297 B (45,169 B gz),
  research-notes 517 / 81,547 B (18,596 B gz).
  Compact records `[idx, name, url, sub, desc, source]`; research split by
  sub; no shards for business/language/travel/email (all extended rows
  there were already promoted into the inlined pool — manifest-absent
  keys are treated as an empty pool, never a 404).
- 13 intent lists (519 records total, 13,694 B): `intent-cv-resume.json`
  (334), `intent-background-removal.json` (149), and one per PDF action
  (`intent-pdf-compress/merge/convert/split/rotat/sign/extract/unlock/
  protect/watermark/resize.json`). See §4 for why these exist.
- `shards/manifest.json`: per-shard/intent sha256 + sizes, trust-strip
  totals (total 35,107 · alive 733 · pending 34,374 = sharded 34,369 +
  inlined 5 · free 86 · paid 21 · unverified-pricing 625 · overdue 6,
  as of 2026-12-26 — reproduces the static logline exactly), MiniSearch
  7.3.0 note, largest shard, and the measured homepage
  (page 799,230 B + just-landed 92 + ledger 24,669 = 823,991 B, budget
  1,500,000 B).
- `node build-index.mjs --verify` → `VERIFY OK: 9 shards + 13 intent
  lists + totals match the catalog`.

`~/workspace/solvefind/beat-taaft/p1-12/search-worker.js` (new): the
canonical worker source — verbatim-ported More-tools qualification and
scoring, candidate sources (a) category shard records, (b) names-shard
name/tag matches, (c) MiniSearch token matches, (d) intent records;
returns top-50 post-dedupe candidates; main thread re-scores with the
page's own loop and takes the top 10.

`~/workspace/solvefind/beat-taaft/p1-12/vendor/minisearch-7.3.0.min.js`
(19,014 B, gz 6,290 B, sha256
`75e3cd59d1f3a3585af520a943032db93c38c71932c5614a37105dd0b8137623`).

### Website — patch

- Applier: `~/workspace/solvefind/beat-taaft/p1-12-performance-live-patch.py`
  (`--check-only` mode; 16 anchors, each must hit the live export exactly
  once). `--check-only` passes. Full run writes the patched copy +
  unified diff and re-runs `build-index.mjs --page`.
- Patch: `~/workspace/solvefind/beat-taaft/p1-12-performance-live.patch`
  (73,714 B, 13 hunks). Patched copy: `/tmp/solvefind-p1-12-patched.html`
  (799,230 B).
- `loadExtended()` is replaced by shard machinery: manifest fetch
  (background, fire-and-forget), sha-verified shard fetch with
  localStorage cache, Blob-URL worker (MiniSearch + worker sources
  embedded as JSON strings — the artifact ships no sibling files),
  worker request IDs + 10 s timeout, retry once on `needShards`,
  main-thread synchronous fallback when Worker is unavailable, interim
  inlined-only render while shards resolve, re-render on arrival,
  shard fingerprint in the More-tools cache, manifest-driven trust
  strip / logline / performance line. `search()` and the Verified-5
  path are untouched. No `tools-extended.json` reference remains as a
  fetch; no `loadExtended` / `extendedLoaded`; placeholder still
  `Type your problem…`; no `typeDemo`.
- Methodology article 5, "Light by design" (impl §6), with the measured
  numbers (0.79 MB, 799,230 B) and the honest over-budget branch if a
  future measurement ever exceeds 1.5 MB. Uses the real count 35,107,
  not the impl's stale 35,111.

### App — one file changed

- `client/src/App.tsx` (only file changed): the P2-20 "Performance
  budget." paragraph in "How verification works" now carries the
  MEASURED cold number (1.11 MB cold = 1,164,659 B — 430,488 B bundle +
  734,171 B catalog) instead of the ≈1.11 MB estimate, with a comment
  recording the measurement method, the simulated-number caveat, and
  the no-worker decision. No search-code change, no catalog-delivery
  change, no schema/migration change.
- Typecheck: `bun run typecheck` — clean (exit 0).
- Fixture: `bun test beat-taaft/p1-12-app-fixture.test.ts` — **4 pass,
  0 fail** (paragraph carries the measured numbers; measured JSON
  agrees and is under budget; 35-query latency mean < 10 ms/query,
  max < 100 ms; probe-query Verified-5 leaders unchanged).

## 3. Test evidence

| Check | Result |
|---|---|
| Applier `--check-only` | 16/16 anchors match the live file exactly once |
| Sim test `beat-taaft/p1-12-sim-test.js` (patched copy, real worker via `worker_threads`, exact embedded MiniSearch + worker sources) | **12 pass, 0 fail** — no `tools-extended.json` fetch; Verified-5 identical to the ORIGINAL live file on all 35 queries; More-tools top-10 identical to BEFORE on all 35 queries via worker path, via Worker-disabled fallback, and with MiniSearch missing in the worker; manifest-fail → Verified-5 renders, More-tools hidden, no error box; shard-fail (excel) → hidden for that query, other categories still work; stale localStorage cache (wrong sha) discarded + refetched; second search in same category makes no second shard fetch; methodology numbers match the manifest; manifest totals reproduce the static trust-strip numbers |
| Worker parity `beat-taaft/p1-12/worker-parity-check.mjs` | **35 pass, 0 fail** (worker top-50 + inlined-5 re-scored through the page's loop vs BEFORE top-10) |
| Repo probe suite `node probe-verify.js` | **90 PASS, 0 FAIL, then a pre-existing crash at SF13a** — `votes.json` is the P0-4 shape `{generated, saves:{}, votes:{}}` (no `tools` array) while the suite expects the old 738-entry `tools` array. Reproduces at git HEAD with the committed `votes.json`; this round touches neither file. All ranking probes before the crash pass (S01–S12, BN01–BN10, niche problems, SF19). The crash blocks the later votes checks (SF13b–f, leaderboard, SF16) — votes-lane drift, not a P1-12 failure. No probe changed result. |
| `node build-index.mjs --verify` | VERIFY OK: 9 shards + 13 intent lists + totals match the catalog |
| App typecheck + fixture | clean + 4/4 pass (above) |
| App measure `beat-taaft/p1-12-app-measure.ts` | 723 tools, 1,164,659 B cold (PASS), 4.33 ms/query |

## 4. Design decisions (all flagged, none silent)

1. **Runtime-built MiniSearch index, not prebuilt index JSON** (impl
   §2/§3 swap allowance). Measured: research prebuilt index 3,758,215 B
   raw / 1,026,624 B gz (no stored fields) and 8,140,512 B / 1,752,213 B
   gz (stored fields) vs compact records 3,201,591 B / 689,070 B gz.
   Shipping prebuilt JSON is 1.5–2.5× larger and, with stored fields,
   nearly recreates the 8.4 MB problem. The worker builds the same
   MiniSearch index at runtime from the records (one-time per shard per
   session, off-thread, cached).
2. **MiniSearch index builds deferred (setTimeout 0 in `loadShard`).**
   Eager `addAll` costs ~430 ms for the 16,837-doc research-papers shard
   and would delay the first search that loads it; deferred, the first
   search pays only parse + byIdx (~75 ms for research-papers) and later
   searches get the index as a bonus. MiniSearch is insurance only —
   candidates (a)+(b)+(d) are exact without it (proven by the
   no-MiniSearch sim check) — so a search that runs before the timer
   fires is still exact. Measured: first-load total 875 ms → 102 ms in
   the timing probe.
3. **Blob-URL worker, not a sibling `search-worker.js`.** The website
   artifact ships only `index.html`; there is no deployed sibling file
   and classic workers cannot load cross-origin from `REPO_RAW`. The
   MiniSearch + worker sources are embedded as JSON strings and the
   worker is constructed from a Blob URL. Canonical worker source stays
   in the repo (`beat-taaft/p1-12/search-worker.js`). Live-browser Blob
   construction is NOT provable from Node — flagged for the live checks.
4. **Intent lists (new in this round — the one real correctness fix
   found by testing).** `moreToolsHtml` admits an intent query SOLELY
   by `intent.test(tool)` over name+desc+best, across ALL categories.
   Category shards + name matches cannot find a tool that matches only
   in its description (e.g. `Mycvcreator`, filed under design, whose
   name never says "cv"). The first sim run caught this: the fallback
   and no-MiniSearch paths missed the CV top-10 (`Cvtoblind`,
   `Mycvcreator`, `Cvroasted`, `Cvscoring`, `Cvnow AI`, `Oneclickcv`).
   The build now precomputes the verbatim intent tests into 13 small
   lists (519 records); the client loads the list + the shards it
   points at, and the worker/sync adds exactly those records. Exact by
   construction. The worker-path parity check had passed 35/35 before
   this fix only because MiniSearch (source c) happened to catch the
   desc matches inside the already-loaded shards — that was luck of
   routing, not a proof.
5. **Failure mode is HIDE, not partial (impl §5).** If the manifest
   fails, or a needed category/intent/name-matched shard fails after
   one retry, "More tools" is hidden for that query (the interim
   inlined-only list is replaced by nothing on failure) — never a
   partial top-10. Verified-5 is never affected. No error box.
6. **Merged-catalog order is the ranking.** Worker candidates carry
   their global `idx`; the main thread sorts the union pool (worker
   candidates + the 5 inlined unverified tools) by `idx` before
   re-scoring, because the scoring loop breaks ties by array position.
   (Caught by the parity pre-check: 3/35 failed before the fix.)
7. **Trust strip / logline are manifest-driven.** After removing
   `loadExtended()`, `TOOLS` stays the 738 inlined tools, so the old
   `refreshTrustStats()` would have painted 738/5. The manifest carries
   the totals computed with the same formulas as of 2026-12-26; the
   client updates only on a sane manifest; failure leaves the static
   values in place.
8. **research-papers shard misses the <400 KB target: 576,060 B gz**
   (2,682,521 B raw, 16,837 tools) even after splitting research by
   sub. It is fetched only on demand and cached; it is NOT part of
   homepage load. Splitting it further (e.g. by first letter) would
   multiply the fetch count for research queries; flagged, not fixed.
9. **App: no worker, no shard reuse.** The app's pool is 723 tools
   (not 35k) and `searchTools` costs 4.33 ms/query; forcing the app
   onto the website shard files would add fetch + IPC for no gain.

## 5. Caveats / still owed (live browser required)

- Blob-URL worker construction in a real browser (Node proves the
  worker LOGIC, not the Blob/import mechanics).
- Cold homepage network panel: confirm no `tools-extended.json`
  request, manifest + just-landed + ledger only, total ≈ 0.79 MB.
- 390px overflow audit with the new methodology paragraph rendered.
- App: live network re-measurement once the app is published (the
  1.11 MB is a measured simulation, not a browser capture).
- Probe suite SF13a crash (pre-existing votes.json shape drift) blocks
  the later votes checks — votes lane owns it.
- P2-20 owns the mobile bottom sheet and later budget publication;
  this round's paragraph edit is the P1-12 measurement only — if P2-20
  re-publishes the paragraph, keep the measured cold number
  (1,164,659 B) and the simulated-number caveat.

## 6. Apply order

1. **Commit + push the repo files first** (or deploy them where the
   artifact can serve them): `build-index.mjs`, `shards/*.json`
   (9 shards + 13 intent lists + `manifest.json`),
   `perf-measurement.json` (app section updated), and the
   `beat-taaft/p1-12/` evidence. The website patch fetches shards from
   `shards/<key>.json` relative-first with the `REPO_RAW` fallback —
   **the patch must NOT land before the shards resolve at
   `https://raw.githubusercontent.com/sakin62511/solvefind/main/shards/manifest.json`**
   (verify with curl first). If the shards are not live, the page
   degrades gracefully (Verified-5 renders, More-tools hidden), but
   that is not a launch state.
2. Apply the website patch via `artifact.edit` (dispatch
   `p1-12-website-dispatch.md`).
3. Apply the app edit via `artifact.edit` (dispatch
   `p1-12-app-dispatch.md`). Independent of the website — no shared
   dependency; either order works.
4. Live-browser checks (both dispatches §5).

## 7. Files

- `~/workspace/solvefind/build-index.mjs` (new)
- `~/workspace/solvefind/shards/` — 9 shards + 13 intent lists + `manifest.json` (new)
- `~/workspace/solvefind/beat-taaft/p1-12/` — `search-worker.js`, `vendor/minisearch-7.3.0.min.js`, `worker-parity-check.mjs`, `before-measure.mjs`, `before-more-tools.json`, `timing-probe.js`
- `~/workspace/solvefind/beat-taaft/p1-12-performance-live-patch.py` (applier, `--check-only`)
- `~/workspace/solvefind/beat-taaft/p1-12-performance-live.patch` (73,714 B, 13 hunks)
- `~/workspace/solvefind/beat-taaft/p1-12-sim-test.js` (12/12 pass)
- `~/workspace/solvefind/beat-taaft/p1-12-app-measure.ts` + `p1-12-app-measure.json`
- `~/workspace/solvefind/beat-taaft/p1-12-app-fixture.test.ts` (4/4 pass)
- `~/workspace/solvefind/beat-taaft/p1-12-debug.js`, `p1-12-debug-cv.js` (scratch debug scripts)
- `~/workspace/solvefind/perf-measurement.json` (app section updated to measured numbers)
- `~/workspace/ts-spaces/solvefind-app/client/src/App.tsx` (edited directly — the only app source change)
- Nothing else was touched. No artifact was edited by this round.
  `votes.json`, `just-landed.json`, the verification ledger, the admin
  passphrase, Share links, and the Verified-5 logic are untouched.
  Nothing was committed or pushed.

## 8. Commit checklist (for the coordinator)

- Any catalog commit that moves tools between verified/unverified MUST
  rerun `node build-index.mjs` and commit the rebuilt shards/manifest
  in the same commit (manifest sha256 is the freshness record).
- After any page-size-changing website edit, rerun
  `node build-index.mjs --page <patched/live index.html>` to refresh
  the manifest measurement (the methodology paragraph is filled from
  the measured patched file by the applier).
