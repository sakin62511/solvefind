# P1-12 Performance — app dispatch (`solvefind-app`)

## 1. What this is

The app adopts the same <1.5 MB homepage budget as the website, with
its own measured number, and the search-latency evidence for the
impl §4 worker decision. **One file changed:**
`client/src/App.tsx` — the "Performance budget." paragraph in "How
verification works" now carries the MEASURED cold number instead of
the P2-20 estimate. No search-code change, no catalog-delivery change,
no schema/migration change. Full detail:
`beat-taaft/p1-12/build-report-2026-12-27.md`.

## 2. Measurements (measured 27 Dec 2026)

- Active tools (derived set): 723 — `tools.json` verified 733 minus the
  10 still-failed app-demoted tools (Julius AI, Lovable, Replit,
  Midjourney, Leonardo AI, Looka, Remove.bg, Scholarcy, Claude,
  SciSpace). Platforms from `platform-reads-2026-12-27.json`.
- Catalog payload (`getCatalog` → `toOut` shape, verbatim field list):
  **734,171 B raw, 51,413 B gz**, mean 1,015.5 B/tool.
- Shell (exact `.space-build` bytes): **430,488 B** (index.html 1,731 +
  JS 374,469 + CSS 45,721 + manifest.webmanifest 671 + icon-192 1,888 +
  icon-512 6,008).
- **Homepage cold: 1,164,659 B = 1.11 MB — PASS** (335,341 B headroom).
  With the catalog gzipped: ~481,901 B = 0.46 MB.
- `searchTools` latency, same 35 queries as the website parity set,
  3 runs: 246.9 / 104.6 / 103.2 ms (run 1 = JIT warm-up);
  steady-state mean **4.33 ms/query**; slowest single query 46.8 ms
  (warm-up run).
- **Worker decision: no app worker** (impl §4). 4.33 ms/query on the
  main thread over 723 tools is far below any jank threshold; a worker
  would add IPC + serialisation for no gain.
- The app is unpublished — no public origin — so the home-load number
  is a MEASURED simulation (method in
  `beat-taaft/p1-12-app-measure.json` / `p1-12-app-measure.ts`), not a
  live network capture. A live browser re-measurement is owed once the
  app is published. The paragraph says so.
- Reconciliation with P2-20's estimate (`perf-measurement.json`):
  estimate 670,237 B catalog → 1,111,394 B cold; measured 734,171 B →
  1,164,659 B cold. Same 1.11 MB at 2dp, still under budget. The `app`
  section of `perf-measurement.json` now carries the measured numbers
  alongside the estimate (updated by this round).

## 3. Test evidence

- Typecheck: `bun run typecheck` (client + server) — **clean, exit 0**.
- Fixture: `bun test beat-taaft/p1-12-app-fixture.test.ts` — **4 pass,
  0 fail** (paragraph carries the measured numbers 1,164,659 B /
  430,488 B / 734,171 B / "1.11 MB cold"; measured JSON agrees and is
  under budget; 35-query latency mean < 10 ms/query, max < 100 ms
  after warm-up; probe-query Verified-5 leaders unchanged — GPTExcel,
  LogoAI, Connected Papers, Framer, CapCut).
- The edit is already in the repo copy:
  `~/workspace/ts-spaces/solvefind-app/client/src/App.tsx`
  ("Performance budget." paragraph + comment, "How verification works"
  section). Nothing else in the app was touched.

## 4. Exact artifact.edit request (parent: apply this)

> Apply P1-12 performance to live artifact `solvefind-app` (currently
> v30, catalog v14), per dispatch
> `~/workspace/solvefind/beat-taaft/p1-12-app-dispatch.md`. The edit is
> already made in the repo copy — verify each anchor exists live with
> the same text before applying:
>
> `client/src/App.tsx`, "How verification works" section, the
> "Performance budget." paragraph and its comment: replace the P2-20
> estimated cold number ("≈1.11 MB cold (estimated from the shipped
> client bundle plus the catalog size — live browser re-measurement
> pending)") with the P1-12 measured number ("1.11 MB cold (1,164,659 B
> — 430,488 B shipped client bundle plus the 734,171 B tool catalog;
> live browser re-measurement pending)"), and replace the comment with
> the P1-12 comment recording the measurement method (exact
> `.space-build` bytes + `getCatalog` `toOut` shape over the derived
> 723-tool active set; app unpublished so the number is simulated;
> repeat number still P2-20's estimate; search 4.33 ms/query, no
> worker per impl §4).
>
> Do NOT touch: search code (`client/src/search.ts`), catalog delivery,
> schema/migrations, admin passphrase, Share links, votes/saves, the
> Verified-5 selection/order, or any other paragraph. No new
> route/action/fetch. After rebuild, run `bun run typecheck` (expect
> clean) and `bun test ~/workspace/solvefind/beat-taaft/p1-12-app-fixture.test.ts`
> (expect 4/4), and the live checks in dispatch §5. Report: new build
> id, typecheck + fixture results, live audit results, and anything
> that could not be verified live.

## 5. Live checks still needed after publish (browser required)

1. **Budget paragraph renders** in "How verification works" with the
   measured numbers: "1.11 MB cold (1,164,659 B — 430,488 B shipped
   client bundle plus the 734,171 B tool catalog; live browser
   re-measurement pending)".
2. **Cold homepage network panel (once published):** shell + `getCatalog`
   totals ≈ 1.11 MB raw. If the live number differs materially from
   the simulated 1,164,659 B, update the paragraph with the live number
   (and `beat-taaft/p1-12-app-measure.json`).
3. **No regression:** "Excel formula problem" still returns GPTExcel
   first (Verified-5 leaders unchanged); trust strip, Just Landed,
   compare, show-all, votes/saves unchanged; no new network request.
4. **390px audit, 0px overflow**, with the paragraph rendered. This was
   NOT verifiable from this session (no live browser).

## 6. Open questions / risks for the parent

- The cold number is a measured simulation (derived active set +
  exact shell bytes), not a browser capture — the app has no public
  origin yet. The paragraph says so; P2-20's "later budget publication"
  should replace it with the live number, not re-estimate it.
- P2-20 owns the mobile bottom sheet and later budget publication: if
  P2-20 re-publishes this paragraph, keep the measured cold number
  (1,164,659 B) and the simulated-number caveat.
- Independent of the website patch — no shared dependency; either
  order works. The website shards are NOT used by the app.
