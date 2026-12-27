# P2-20 mobile bottom-sheet filters + published performance budget — DISPATCH

**Status:** Implemented + verified in simulation (website) and fixture tests
(app). **NOT yet live** — this session has no `artifact.edit` (only
`artifact.restore` exists here) and no live-browser tool. Apply the
website patch and the app edits below via `artifact.edit` (see §5 for
the exact request texts), then run the live browser checks in §6.

**Base verified:** the built copy at
`~/workspace/ts-spaces/solvefind/index.html` is current live v30 (P1-9
platform filters live, no typeDemo, placeholder "Type your problem…").
Currency markers asserted by the applier before any edit: `49ed3ce`
build comment, `platformHtml`, `loadJustLanded`, P1-7 rank padStart,
`state.platforms`, placeholder. If the live artifact has moved on
since this copy, the applier fails loudly instead of applying blindly
— re-export first, then re-run `--check-only`.

**Apply order:** the two surfaces are independent — either order
works. Recommend website first, then app. The only shared artifact is
`perf-measurement.json` in the repo (see §4): commit it to the repo's
main branch so the website's runtime refresh can fetch it; the app's
paragraph is static and does not need it.

**Do NOT touch:** `votes.json`, `just-landed.json`, the verification
ledger, the admin passphrase, Share links, the Verified-5 logic,
`typeDemo()` (not reintroduced), the P1-6 compare toggle, the P1-7
show-all button. No new filter system (the sheet presents the EXISTING
filters), no new network request when the sheet opens, no count
hardcoded, nothing copied from TAAFT.

## 1. Files produced by this round

- `~/workspace/solvefind/perf_budget.py` — the budget measurement +
  gate script (repo script, brief §5). Computes the projected homepage
  weight for BOTH surfaces from shipped bytes + background fetches and
  writes `perf-measurement.json`. `--check` exits non-zero only in
  block mode; `--mode warn|block` overrides the recorded mode;
  `--html PATH` measures a different HTML file (used to compute the
  record from the patched copy — see §4).
- `~/workspace/solvefind/perf-measurement.json` — the measurement
  record (2026-12-27, repo-script). The website paragraph reads it at
  runtime; the app paragraph carries its app numbers statically.
- `beat-taaft/p2-20-mobile-filters-live-patch.py` — website applier.
  Reads the live copy, asserts the v30 currency markers, checks each
  of the 16 anchors hits exactly once, writes the patched copy + the
  diff, runs `node --check` on all 3 script blocks.
  - `python3 beat-taaft/p2-20-mobile-filters-live-patch.py [--check-only]`
  - Writes `/tmp/solvefind-p2-20-patched.html` (758,775 bytes) +
    `beat-taaft/p2-20-mobile-filters-live.patch` (627,395 bytes,
    13 hunks — see the size note in §5)
- `beat-taaft/p2-20-mobile-filters-live.patch` — the exact diff.
- `beat-taaft/p2-20-mobile-filters-live-sim-test.js` — 12-check
  simulation against the patched copy (see §3). Run:
  `node beat-taaft/p2-20-mobile-filters-live-sim-test.js`
- `beat-taaft/p2-20-app-fixture.test.ts` — 11 app fixture tests
  (bun:test). Run: `bun test p2-20-app-fixture.test.ts`
- `~/workspace/ts-spaces/solvefind-app/client/src/App.tsx` — **edited
  directly** (app source, per the task): sheet alignment (§2.2) +
  budget paragraph. Uncommitted working-tree change; see the
  concurrent-edit flag in §7.

## 2. What was built

### 2.1 Website (`solvefind`) — new bottom sheet + budget publication
1. **CSS:** `.filter-sheet` (`position:fixed; inset:0; z-index:30`,
   `display:none` until `.open`), backdrop `.fs-scrim`, bottom panel
   `.fs-panel` (`left:0; right:0; bottom:0`, `max-height:88vh`,
   `padding-bottom: calc(16px + env(safe-area-inset-bottom))`),
   36×4px `.fs-handle`, header + X, `.fs-body` (flex-wrap; the
   platform row takes its own line), sheet-scoped `.pricechip` pills,
   full-width 48px `.fs-show`. `.filter-sheet-btn` is `display:none`
   above 640px and shows at ≤640px; the sheet is forced hidden above
   641px. The slide reuses the site's `.rise` timing; the existing
   `prefers-reduced-motion` rule disables it.
2. **Markup:** static sheet after the detail modal (`role="dialog"`,
   `aria-modal="true"`, `aria-label="Filters and sort"`; backdrop
   button, handle, `Filters & sort` heading with `tabindex="-1"`, X
   with `aria-label="Close filters panel"`, `#filterSheetBody`,
   "Show results"). The sheet is `display:none` until `.open`, so it
   is inert when closed.
3. **State:** `state.sheetOpen:false`; reset on query change in
   `runSearch` (same rule as `compareOpen`/`showAllOpen`) and in
   `renderSaved`. No other new state.
4. **`renderResults`:** shared `sortSeg` / `sheetBtn` / `sheetFilters`
   strings — the sheet body is filled from the SAME strings the
   toolbar uses, so the sheet can never lag desktop by a filter. The
   trigger renders inside the toolbar in the results view only (never
   the empty state, never Saved view); the platform-empty branch keeps
   the trigger + sheet (the user needs it to clear the filter). Label
   mirrors the app: `Filters & sort` + ` · Actually free` + ` · Most
   voted` + ` · N platform(s)`. The sheet holds exactly the desktop
   filters — price chips + sort + platform chips. The copy button and
   the honesty line are not filters and are NOT in the sheet. The
   empty state and Saved view clear the sheet body.
5. **Behaviour:** `openFilterSheet` / `closeFilterSheet` /
   `syncFilterSheet` / `refillSheetBody`. Open moves focus to the
   panel heading; all close paths (backdrop tap, X, "Show results",
   Escape) return focus to the trigger (re-queried fresh — the trigger
   is re-created by every render); background scroll locks while open
   (`body{overflow:hidden}`); Tab is trapped inside the sheet; the
   handle drags down > 60px to close (a tap does nothing);
   `refillSheetBody` preserves focus on the equivalent control across
   re-renders. Filter taps inside the sheet hit the EXISTING
   `[data-sort]` / `[data-price]` / `[data-platform]` branches — one
   delegated listener, no second handler, no new fetch.
6. **Methodology:** the Performance budget paragraph (brief §4 exact
   copy) in `#methodology`, before the ledger, as static last-known
   copy + `loadPerfBudget()` / `renderPerfBudget()` background refresh
   from `perf-measurement.json` (relative + `REPO_RAW` fallback,
   `localStorage` last-known cache — the ledger pattern). A failed
   fetch leaves the static copy; an under-budget record drops the
   overage clause, so a stale "over budget" claim is impossible.

### 2.2 App (`solvefind-app`) — verify + align (the sheet already existed)
The repo sheet was verified present and correct (trigger, dialog,
backdrop, X, "Show results", `toolbarInner` reuse, `z-30` above the
`z-10` bottom nav, `pb-safe` panel). Added the three missing pieces:
1. **Escape close + focus return + scroll lock:** a `sheetOpen`
   effect focuses the close button on open, registers an Escape
   keydown listener, locks `body` scroll, and on cleanup removes the
   listener, restores scroll, and focuses the trigger
   (`sheetTriggerRef` / `sheetCloseRef`).
2. **Drag handle:** a 36×4px bar (64px-wide touch target) with
   touch start/move/end handlers; > 60px down closes, a tap does
   nothing.
3. **Reset:** `setSheetOpen(false)` in the answerKey render-phase
   reset block (same rule as the website's `runSearch` reset). The
   `sheetOpen` `useState` was moved three lines up (above the reset
   block) so the reset can call it without a TDZ error; hook order is
   unchanged (still after `prevAnswerKey`, before the `result`
   `useMemo`).
4. **Budget paragraph** in the home "03 · Trust / How verification
   works" section (the app's methodology equivalent), with the app's
   own numbers, flagged as estimated (see §4).

## 3. Verification already done (no browser)

- **Website applier:** `--check-only` passes — 6 currency markers +
  all 16 anchors hit exactly once. Full apply passes all post-apply
  asserts (no `typeDemo`, placeholder intact, one sheet container,
  one `#perfBudget`, scrim+X+Show+handler close branches, 7
  `state.sheetOpen` references + `sheetOpen:false` literal, 3
  `loadPerfBudget` refs, 4 `perf-measurement.json` refs, single
  delegated click listener, static paragraph carries 9.28/0.76 +
  "Last measured 27 Dec 2026"). All 3 script blocks pass
  `node --check`.
- **Website sim test (`p2-20-mobile-filters-live-sim-test.js`):
  12 passed, 0 failed.** Covers: demo is the real Excel Verified-5
  (GPTExcel, ChatGPT, Better Analyst, Claude, AI Excel Translator);
  the sheet body holds EXACTLY the desktop filters (price/sort/
  platform values + pressed state, same in both presentations; no
  copy button, no honesty line); **parity** — price free, sort
  most-voted, platform API, API+Chrome OR, and free+API AND tapped
  in the sheet return the same top-5 + toolbar count as the same taps
  on desktop (each tap from a clean baseline — a test bug that let
  one tap's leftover state pollute the next was found and fixed in
  the test, not the patch); the sheet stays open after a filter tap;
  toggle on/off in the sheet leaves the top 5 byte-identical;
  trigger label carries Actually free / Most voted / N platforms;
  all four close paths close + return focus to the trigger; Tab trap
  wraps first↔last; drag 30px keeps open, 61px closes, tap does
  nothing; focus survives a sheet-body re-render; query change
  resets the sheet; empty state + Saved view have no trigger and an
  empty sheet body; platform-empty state keeps the trigger + filters
  and Clear restores the top 5; sheet open + 4 filter taps = 0
  fetches; the budget paragraph carries the real numbers, re-renders
  from the record (over-budget and under-budget), fetches exactly
  once, and a failed fetch keeps the static copy; structural guards
  (fixed inset-0 overlay, safe-area padding, 48px Show, 36×4 handle,
  trigger hidden on desktop / shown ≤640px, sheet forced hidden
  above 641px, one `data-sort="best"` template, single listener).
  Two defects were found by this suite and fixed in the patch (not
  the test): the platform-empty branch's toolbar lacked the trigger,
  and the empty state / Saved view left a stale sheet body.
- **No-regression cross-checks against the patched file:** P1-9 sim
  **15/15**, P1-7 sim **14/14**. Probe suite (`probe-verify.js`,
  `/tmp/p20-probe` with the repo files + the old-shape 738-zero
  votes shim, real `votes.json` NOT touched): **150 passed, 0
  failed**. The first probe run scored 142/8 because my shim used
  the wrong shape (`{url, votes}` objects instead of the flat
  `[0×738]` array the suite expects) — a test-harness mistake, not
  a code regression; fixed shim, 150/0.
- **App fixture tests (`p2-20-app-fixture.test.ts`): 11 passed,
  0 failed.** Covers: sheet exists, renders the same `toolbarInner`
  once inside the dialog (twice in the toolbar const — desktop +
  sheet), `z-30` above the `z-10` nav, `pb-safe`, 48px Show, no
  "Apply"; Escape + focus return + scroll lock + refs; drag handle
  (> 60px, touch handlers, 36×4 bar); `setSheetOpen(false)` in the
  answerKey reset; trigger label; budget paragraph with the app's
  own numbers matching `perf-measurement.json` + the "live browser
  re-measurement pending" flag; **parity through `searchTools`** on
  the repo catalog (738 records, platforms populated): no filter,
  Actually free, API, API+Chrome OR, free+API AND return the exact
  expected top-5s (e.g. API → GPTExcel, QuickData.ai, Finsheet,
  Grist, Ajelix), and Most-voted (Wilson) only re-ranks the same 5.
  NOTE: the repo-catalog Excel order is Formula Bot first; the live
  site shows Better Analyst #3 — the known fix-round curation, a
  pre-existing divergence documented in the P1-9 dispatch, not a
  P2-20 change.
- **App typecheck:** `bun run typecheck` on the final file reports
  **5 errors, all in `server/src/actions.ts`, all from the sibling's
  in-progress work** (see §7) — 4 unused imports
  (`checkResultToKind`, `mapReportOutcome`, `ReportCheckKind`,
  `ReportStatus`) + `Cannot find name 'runReportsPass'` (an
  incomplete refactor). **No error references `App.tsx` or any
  P2-20 identifier.** (An earlier run during this round showed 3
  client errors — unused `Moon`/`Sun`/theme imports — which the
  sibling has since fixed by wiring them into a theme toggle at
  `App.tsx:53`.) The P2-20 client code typechecks clean.
- **App P1-7 fixture regression:** 47 pass, 1 fail — the failure is
  pre-existing (see §7), not caused by this round.

## 4. Performance budget — measurements (before / after)

Measured by `perf_budget.py` (repo-script method, brief §4: sums the
shipped bytes the page fetches on a cold homepage load, INCLUDING the
background catalog fetch). No browser/Lighthouse run exists in this
environment; when one exists, the LARGER number is published. Google
Fonts (fonts.googleapis.com CSS + fonts.gstatic.com woff2) cannot be
measured from the repo script — the website cold totals below are
LOWER BOUNDS; fonts only make them worse.

| Surface | Metric | Before (live v30) | After (P2-20 applied) | Budget | Verdict |
|---|---|---|---|---|---|
| Website | Homepage cold | 9.27 MB | **9.28 MB** | < 1.5 MB | **FAIL** (−7.78 MB over) |
| Website | Homepage repeat | 0.75 MB upper bound (0.01 lower) | **0.76 MB upper bound** (0.01 lower) | < 0.5 MB | **FAIL** on the upper bound |
| Website | Results view (`?q=`) | 9.27 MB | **9.28 MB** | < 1.5 MB | **FAIL** |
| Website | Guide / task page | n/a (single-page site) | n/a | < 1.5 MB | n/a until P2-19 lands |
| App | Homepage cold | — | **≈1.11 MB (ESTIMATED)** | < 1.5 MB | **PASS** (estimated) |
| App | Homepage repeat | — | **0.01 MB (estimated)** | < 0.5 MB | **PASS** (estimated) |

- **Website cold = 9,278,695 bytes after the patch** (758,775-byte
  HTML + 8,495,075-byte `tools-extended.json` + 84 + 92 + 24,669
  votes/just-landed/ledger). The patch itself adds 10,521 bytes.
  The cause is unchanged: the 8.4 MB extended catalog fetched in the
  background on every homepage load. **P1-12 (MiniSearch shards +
  Web Worker) is the fix; P2-20 publishes the honest over-budget
  number, it does not fix it.**
- **Repeat is an upper bound** (HTML re-downloaded in full + 1 KB
  304 revalidation per other resource); the lower bound (document
  cached) is 0.01 MB. Both bounds are recorded in
  `perf-measurement.json`; a browser re-measurement replaces them.
- **App cold ≈1.11 MB is an ESTIMATE:** 0.44 MB shipped client
  bundle (measured from `.space-build`: HTML 1,731 + CSS 45,721 +
  JS 374,469 + icons/manifests) + ~0.67 MB catalog payload estimated
  from 723 active tools (ledger `verifiedAlive.app`) × ~927
  B/record (814 B/record measured from the website's inlined
  verified catalog + ~113 B for the app's extra `toolOut` fields).
  The app paragraph says so in plain words ("estimated … live
  browser re-measurement pending"). After the app edit is applied
  and rebuilt, re-run `perf_budget.py` to refresh the bundle number
  (expected +~2 KB, still ≈1.11 MB).
- **Gate:** `python3 perf_budget.py --check` → warn mode, prints the
  overage, exits **0**. `python3 perf_budget.py --check --mode block`
  → exits **1** (`GATE FAIL: projected homepage weight 9.28 MB
  exceeds 1.50 MB budget`). The gate flips to block mode in the
  P1-12 commit — until then it enforces nothing, by design.
- **Record-vs-live note:** `perf-measurement.json` was computed from
  the PATCHED website copy (`--html /tmp/solvefind-p2-20-patched.html`),
  so its numbers describe the post-apply live state (9.28/0.76). A
  `--check` run against the still-unpatched live export reports
  9.27/0.75 — that is the pre-apply state, not a disagreement. The
  numbers are a fixed point: the paragraph's number strings are the
  same length before/after, so regenerating the record from the
  patched file returns the same 9.28/0.76.

## 5. Exact artifact.edit requests (parent: apply these)

### 5.1 Website — slug `solvefind`

> Apply `~/workspace/solvefind/beat-taaft/p2-20-mobile-filters-live.patch`
> (13 hunks) to live artifact `solvefind` with `artifact.edit`. The
> patch is 627,395 bytes because one hunk carries the single 605KB
> inlined-catalog line as diff context (it is UNCHANGED — only the 3
> context lines around the modal insertion pull it in); the other 12
> hunks are small code edits (sheet CSS, sheet markup, methodology
> paragraph, `state.sheetOpen`, `runSearch` reset, `renderSaved`
> reset, `renderResults` shared filter strings + trigger + sheet
> refill, sheet behaviour block, delegated open/close branches,
> `loadPerfBudget` + `renderPerfBudget`, `loadData` call). Do NOT
> touch `votes.json`, `just-landed.json`, the verification ledger,
> the admin passphrase, Share links, trust-strip numbers, or the
> Verified-5 selection/order. Do NOT reintroduce `typeDemo()`.
>
> If `artifact.edit` cannot apply the patch (or the 605KB context
> line is a problem), apply the patched file's contents wholesale
> instead: `/tmp/solvefind-p2-20-patched.html` (758,775 bytes — the
> applier's verified output; all 3 script blocks pass `node --check`,
> website sim 12/12, P1-9 sim 15/15, P1-7 sim 14/14 against it,
> probe suite 150/0).
>
> After applying, re-export the live artifact to
> `~/workspace/ts-spaces/solvefind/index.html` and verify: the
> methodology paragraph reads "Last measured 27 Dec 2026: 9.28 MB
> cold, 0.76 MB repeat — currently 9.28 MB, over budget; the fix is
> the search-index split (P1-12)"; `data-filter-sheet` is present;
> then re-run `node beat-taaft/p2-20-mobile-filters-live-sim-test.js`
> against the fresh export (it reads
> `/tmp/solvefind-p2-20-patched.html` — point it at the fresh export
> first) and `python3 perf_budget.py --check` (expect warn-mode
> exit 0).

### 5.2 App — slug `solvefind-app`

> Apply these four edits to live artifact `solvefind-app` with
> `artifact.edit`, verifying each anchor against a FRESH export of
> the live artifact first. (The disk source at
> `~/workspace/ts-spaces/solvefind-app/client/src/App.tsx` has moved
> past live v30 — a sibling agent's dark-mode edit landed there at
> 11:25 UTC 27 Dec, 2407 → 2960 lines — but the four anchor texts
> below are identical in live v30 and in the current disk file, so
> they should hit the live artifact exactly; if any anchor misses,
> stop and re-read the region instead of applying blindly.)
>
> **Edit A — sheet refs, Escape/focus/scroll effect, answerKey reset.**
> Old:
> ```
>   const answerKey = showAllAnswerKey(query, subOverride, categoryOverride);
>   const [prevAnswerKey, setPrevAnswerKey] = useState(answerKey);
>   if (prevAnswerKey !== answerKey) {
>     setPrevAnswerKey(answerKey);
>     setShowAllOpen(false);
>     setCompareOpen(false);
>     setPlatforms([]);
>   }
>   const [sheetOpen, setSheetOpen] = useState(false);
> ```
> New:
> ```
>   const answerKey = showAllAnswerKey(query, subOverride, categoryOverride);
>   const [prevAnswerKey, setPrevAnswerKey] = useState(answerKey);
>   const [sheetOpen, setSheetOpen] = useState(false);
>   const sheetTriggerRef = useRef<HTMLButtonElement>(null);
>   const sheetCloseRef = useRef<HTMLButtonElement>(null);
>   const sheetDragStartY = useRef<number | null>(null);
>   // P2-20: Escape closes the sheet, focus returns to the trigger, and
>   // background scroll locks while it is open. Focus moves to the close
>   // button on open. (The sheet already had backdrop tap + X + "Show
>   // results"; this adds the missing close paths + focus discipline.)
>   useEffect(() => {
>     if (!sheetOpen) return;
>     sheetCloseRef.current?.focus();
>     const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setSheetOpen(false); };
>     document.addEventListener("keydown", onKey);
>     const prevOverflow = document.body.style.overflow;
>     document.body.style.overflow = "hidden";
>     return () => {
>       document.removeEventListener("keydown", onKey);
>       document.body.style.overflow = prevOverflow;
>       sheetTriggerRef.current?.focus();
>     };
>   }, [sheetOpen]);
>   if (prevAnswerKey !== answerKey) {
>     setPrevAnswerKey(answerKey);
>     setShowAllOpen(false);
>     setCompareOpen(false);
>     setPlatforms([]);
>     setSheetOpen(false); // P2-20: a new answer closes the sheet (same reset rule as the website's runSearch)
>   }
> ```
> (The `useState` moves above the reset block so the reset can call it
> without a TDZ error; hook order is unchanged.)
>
> **Edit B — trigger ref.** Old:
> `      <button type="button" onClick={() => setSheetOpen(true)} aria-haspopup="dialog"`
> New:
> `      <button type="button" ref={sheetTriggerRef} onClick={() => setSheetOpen(true)} aria-haspopup="dialog"`
>
> **Edit C — drag handle + close-button ref.** Old:
> ```
>           <div className="pb-safe absolute inset-x-0 bottom-0 border-t border-[var(--border)] bg-[var(--bg)] p-4">
>             <div className="mb-3 flex items-center justify-between">
>               <p className="font-mono2 text-[11px] font-semibold uppercase tracking-[0.14em]">Filters & sort</p>
>               <button type="button" aria-label="Close filters panel" onClick={() => setSheetOpen(false)} className="p-2"><X size={20} /></button>
>             </div>
> ```
> New: the same block with a drag-handle div inserted after the
> `pb-safe` div and `ref={sheetCloseRef}` added to the X button.
> Exact new block (copy verbatim):
> ```
>           <div className="pb-safe absolute inset-x-0 bottom-0 border-t border-[var(--border)] bg-[var(--bg)] p-4">
>             {/* P2-20 drag handle: drag down > 60px closes the sheet; a tap
>                 on the handle does nothing. Convenience only — backdrop, X,
>                 Escape and "Show results" all close too. */}
>             <div aria-hidden="true" className="mx-auto -mt-1 mb-2 w-16 py-2"
>               onTouchStart={(e) => { sheetDragStartY.current = e.touches[0]?.clientY ?? null; }}
>               onTouchMove={(e) => {
>                 const y0 = sheetDragStartY.current;
>                 if (y0 === null) return;
>                 const y = e.touches[0]?.clientY;
>                 if (y !== undefined && y - y0 > 60) { sheetDragStartY.current = null; setSheetOpen(false); }
>               }}
>               onTouchEnd={() => { sheetDragStartY.current = null; }}>
>               <div className="mx-auto h-1 w-9 rounded-full bg-[var(--border)]" />
>             </div>
>             <div className="mb-3 flex items-center justify-between">
>               <p className="font-mono2 text-[11px] font-semibold uppercase tracking-[0.14em]">Filters & sort</p>
>               <button type="button" ref={sheetCloseRef} aria-label="Close filters panel" onClick={() => setSheetOpen(false)} className="p-2"><X size={20} /></button>
>             </div>
> ```
>
> **Edit D — Performance budget paragraph.** Old (end of the "How
> verification works" grid):
> ```
>             <p><span className="font-bold">3. Dates are real.</span><br /><span className="text-[var(--dim)]">The date on each row is its last successful check. A link check proves the site answered — it does not test the tool itself. If pricing was never verified, the card says so instead of guessing.</span></p>
>           </div>
>         </section>
> ```
> New: the same, with this paragraph inserted between `</div>` and
> `</section>` (comment `P2-20 Performance budget` above it in the
> disk source — copy verbatim from there):
> ```
>           <p className="mt-4 border-t border-[var(--hairline)] pt-4 text-sm leading-relaxed">
>             <span className="font-bold">Performance budget.</span> Our homepage must load in under 1.5 MB total,
>             measured cold on a Moto G Power over Slow 4G. Last measured 27 Dec 2026: ≈1.11 MB cold (estimated from
>             the shipped client bundle plus the catalog size — live browser re-measurement pending), 0.01 MB repeat
>             from cache (estimated). We count everything the page fetches, including the tool catalog in the
>             background — a budget that ignored it would be a lie. If a change would push the homepage over budget,
>             it doesn&apos;t ship until something else gets smaller.
>           </p>
> ```
>
> Do NOT touch anything else in the app (in particular, do not touch
> the sibling's dark-mode/theme code — see §7). After applying,
> re-export the live artifact and verify: `bun run typecheck` is
> re-checked at apply time (the sibling's server refactor is in
> progress — see §7, do not expect a clean run until it lands),
> `bun test
> p2-20-app-fixture.test.ts` is 11/11, and the sheet's Escape/drag/
> focus behaviour is live-checked per §6.

## 6. Live browser checks still needed (parent, browser required)

This subagent has no live-browser tool (`artifact.inspect` is not
available in this session — only `artifact.restore`), so the following
could NOT be done here and must be done after applying:

1. **390px audit (the one check this round could NOT do without a
   browser): 0px horizontal overflow with the sheet open AND closed,
   website and app, demo (`Excel formula problem`) AND a real search.**
   Structural evidence only so far: website sheet is
   `position:fixed; inset:0` (cannot widen the page), panel
   `left:0; right:0`, chips `flex-wrap`, page keeps its
   `overflow-x:hidden` guard; app sheet is `fixed inset-0 z-30`
   with `absolute inset-x-0 bottom-0` panel. If anything overflows,
   the fix is chip/panel sizing, not removing the sheet. Also check
   the "Show results" button sits fully above the iPhone home
   indicator (safe-area padding applied on both surfaces).
2. **Website interaction:** tap `Filters & sort` at 390px → sheet
   opens over the results; tap Actually free / Most voted / API
   inside the sheet → the rows behind filter immediately; "Show
   results" closes; backdrop tap, X, and Escape each close and
   return focus to the trigger; drag the handle down > 60px closes;
   a tap on the handle does nothing; change the query → sheet
   closed; Saved view shows no trigger.
3. **App interaction:** same as (2) on the app (Escape close, drag
   close, focus return, sheet above the bottom nav — not hidden
   behind it at 390px).
4. **Budget paragraph (both surfaces):** the methodology text reads
   with the real numbers + dates; the website's paragraph refreshes
   from `perf-measurement.json` (commit the file to the repo's main
   branch first, or the live site keeps the static copy — which is
   the same numbers, so nothing looks wrong either way).
5. No-regression spot-check: P0-3 badges, trust strip, P1-5 Just
   Landed, P1-6 compare toggle/table, P1-7 show-all button + count
   line, votes/saves, search placeholder `Type your problem…`. Live
   demo Verified-5 order: GPTExcel, ChatGPT, Better Analyst, Claude,
   AI Excel Translator.

## 7. Caveats, design decisions, and flags for the parent

- **Concurrent edit on the app source (flagged, not caused by this
  round):** while this round worked, another agent edited
  `~/workspace/ts-spaces/solvefind-app/client/src/App.tsx` (2407 →
  2960 lines, 11:25 UTC 27 Dec) and `search.ts` (11:24 UTC) — the
  P1-13 dark-mode work (theme.ts, Moon/Sun theme toggle) — and was
  STILL editing at 11:33 UTC (`server/src/actions.ts` saved
  11:33:31, 20 s before the last check; App.tsx touched again
  11:29:59). The four app anchors in §5.2 are identical in live
  v30 and in the current disk file (verified intact at 11:33:
  11 ref matches, 6 `setSheetOpen(false)`, 2 "Performance budget"),
  but **verify them against a fresh live export before applying** —
  if the live artifact has since absorbed the sibling's changes,
  re-check the regions.
- **Typecheck is NOT clean — sibling's errors, not P2-20's:**
  `bun run typecheck` currently reports 5 errors, all in
  `server/src/actions.ts` (4 unused imports + `Cannot find name
  'runReportsPass'` — an incomplete server refactor the sibling
  is mid-way through as of 11:33 UTC). No error references
  `App.tsx` or any P2-20 code; the P2-20 client code typechecks
  clean. Do not ship the app until the sibling's refactor lands
  and typecheck is clean; this round deliberately did not touch
  the server file or the sibling's theme code. Re-check typecheck
  at apply time — the sibling is actively editing.
- **P1-7 app fixture 1 failure is pre-existing:** the test "compareOpen
  is untouched — no reset was added for it" asserts
  `appSrc` does NOT contain `setCompareOpen(false)` — but the reset
  block already contained it before this round (the P1-6 defect fix
  added it; the block's own comment says so). My edits add only
  `setSheetOpen(false)` and do not touch `compareOpen`. The
  assertion is stale, not a P2-20 regression.
- **`perf-measurement.json` must be committed** to
  github.com/sakin62511/solvefind (main) for the website's runtime
  refresh (`REPO_RAW` fallback) to find it. Until then the live site
  shows the static last-known copy — the same numbers, so nothing
  looks wrong, but the paragraph will not self-update on the next
  measurement.
- **Warn → block flip timing:** the gate stays in warn mode until
  P1-12 lands; the published budget is over by 7.78 MB until the
  shard split ships. That is the honest state, but the gate enforces
  nothing until the flip.
- **App numbers are estimates** (bundle measured, catalog payload
  estimated — see §4). A live browser measurement replaces them;
  the paragraph says so. Re-run `perf_budget.py` after the app is
  rebuilt post-apply.
- **Repeat-load numbers are bounds, not browser measurements**
  (website upper 0.76 / lower 0.01 MB; app 0.01 MB estimated). A
  Lighthouse/browser run replaces them; publish the larger when the
  two methods disagree.
- **Google Fonts are excluded from the website cold total** (not
  measurable from the repo script) — 9.28 MB is a lower bound.
- **Probe-suite votes shim (pre-existing, NOT this round):** running
  `node probe-verify.js` in the repo needs the old-shape votes shim
  (flat `[0×738]` array); the real `votes.json` was NOT touched.
  The 150/0 run used `/tmp/p20-probe`.
- **Sheet focus detail (website):** the heading is focused on open
  (not the close button) — the brief allows either. The Tab trap
  covers the sheet's buttons only (every focusable element in the
  sheet is a button); the heading is `tabindex="-1"`, so it is
  programmatically focusable but not in the tab order.
- **The website sheet deliberately omits the copy button and the
  honesty line** ("exactly the filters the desktop toolbar holds —
  no more, no fewer"); the app's sheet keeps its honesty line
  inside `toolbarInner` (pre-existing app structure, untouched).
- **Repo files modified/added, uncommitted:** `perf_budget.py`
  (new), `perf-measurement.json` (new), `beat-taaft/p2-20-*`
  (new). `probe-verify.js` and `search.js` show as modified in
  `git status` — pre-existing from earlier rounds, NOT touched by
  this round. The live artifacts themselves were NOT edited by this
  round.
