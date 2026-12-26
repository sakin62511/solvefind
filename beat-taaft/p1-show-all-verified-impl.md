# P1-7 — "Show all verified matches" — IMPLEMENTATION BRIEF

**Spec:** `p1-show-all-verified-spec.md` (this folder). **Analysis context:**
`analysis-2026-12-26.md` §2 (current website/app state), §4 item 7.
**Status:** SPEC ONLY before this brief. No artifact edited by this brief.
**Applies to:** website `search` port + repo `search.js` first, then app
`client/src/search.ts` + results views on both surfaces. This is the honest
answer to TAAFT's 21 tools per problem: breadth on demand, never a dump.

---

## 1. Grounding — repo vs live (read before touching anything)

The builder sees the live code; live is the source of truth. The repo copies
below were read 26 Dec ~21:31 and may differ from live.

- **Website repo copy:** `~/workspace/solvefind/site/index.html` (HEAD `d45682d`,
  modified 26 Dec 14:28) and `~/workspace/solvefind/search.js` (the reference
  search; the probe suite `probe-verify.js` runs against it with
  `node probe-verify.js`). Both **predate** the fix round (26 Dec 20:56–21:03
  website / 21:29 app), which changed search routing/intents and cosmetics
  on both live artifacts. Repo `search.js` has **no** special-intent gates;
  the app `search.ts` gained them in the evening fix round
  (background-removal / pdf-tools / cv-resume, with `detectSpecialIntent` +
  `intentMatches`). The live website search port may now have them too.
  **Do not regress the fix-round routing:** `allGenuine` must be built from
  the *live* search's genuine set, whatever its current qualification rules
  are. If the live port and repo `search.js` have diverged, port the change
  to both and re-sync them — the probe suite is the arbiter for `search.js`.
- **App repo source:** `~/workspace/ts-spaces/solvefind-app/client/src/search.ts`
  (modified 26 Dec 15:00) and `client/src/App.tsx` (15:01). Live app state
  per parent context: 35,171 rows, **676 active** after fix-round migration
  0011. Names below (`searchTools`, `SearchResult`, `ResultsSection`,
  `ToolCard`, `isExact`) are repo names; verify live before editing.
- **Counts (26 Dec 2026, do NOT hardcode):** website 35,111 unique / 687
  verified alive; app 35,171 rows / 676 active. The genuine-match counts
  in this feature are computed per query at runtime, never hardcoded.
- **"Excel formula problem" reference answer (analysis §1):** website
  Verified-5 = GPTExcel, Formula Bot, ChatGPT, Claude, AI Excel Translator
  (+ 1 unverified below). The probe suite's S01 expects exactly 5 with
  category `excel`, sub `formula`. That answer is the regression baseline
  for §3: the top 5 and their order must be byte-identical before/after
  this change.

## 2. The decision, parameterised (owner's 5-vs-10 widget still unanswered)

The spec's decision dependency says: assume "show all verified"; if the
owner picks 10, cap the expanded list at 10 instead. The owner has still
not answered (widget-182acc12). This brief resolves it as a **parameter,
default 5** — do not hardcode either number:

- **Website:** a named constant `VERIFIED_COUNT = 5` at the top of the
  inline search port (next to the other search constants), used everywhere
  the answer size is currently a literal `5`: the genuine slice, the fill
  slice, the dedupe backfill target, `total: 5` in the return object, and
  the "of 5" strings the UI builds from `r.total`. Repo `search.js` gets
  the same constant. Default `5`.
- **App:** a named constant `VERIFIED_ANSWER_SIZE = 5` in `search.ts`,
  used everywhere the answer size is currently a literal `5` (the
  domain-deduped collection loop's break, the fill slice). Default `5`.
- **Expanded-render cap (separate, fixed):** `EXPANDED_RENDER_CAP = 20`
  on both surfaces. The expanded list renders at most 20 genuine matches
  total (top 5 + up to 15 more), with the "Showing X of Y" count line when
  Y > 20 (see §4). This cap is a render guard, not the answer size, and
  does not change with the 5-vs-10 decision.
- **Deliberate deviation from the spec's fallback line, flagged for the
  parent:** the spec says "if he picks 10, cap the expanded list at 10
  instead". This brief does **not** do that: if the owner picks 10, only
  `VERIFIED_COUNT` / `VERIFIED_ANSWER_SIZE` changes to 10 — the answer
  becomes the Verified-10, the show-all button appears only when genuine
  > 10, and the expansion still renders up to 20 genuine matches.
  Capping the expansion at the answer size would make the button a
  no-op (expanding from 10 to 10), which cannot be the intent. If the
  parent disagrees, the change is one constant — but the brief as written
  is the coherent reading. **Confirm this in the build report.**

## 3. Data / code — `allGenuine`

### Website: repo `search.js` + inline port in `site/index.html`
In `search(query, opts)` today, the flow is: score → `genuine` (scored,
filtered by `isGenuine`) → `top = genuine.slice(0, 5)` → fill from the
same category → S-P4 empty guard (`genuine.length === 0` → empty result)
→ S-P11 host dedupe on `top` (one host, one slot; backfill from the same
category) → `results` mapped from `top`.

Change, in this order, in **both** `search.js` and the inline port:

1. After the S-P11 dedupe pass, build the deduped genuine list in rank
   order — the same host-dedupe rule as the top 5, **without** the fill
   backfill:
   - Take `genuine` (the scored genuine array, best-match order).
   - Apply the same `hostOf` / `seenHosts` dedupe used for `top`
     (normalise `www.`, one host one slot, rank order preserved).
   - The result is `genuineDeduped`. **Do not** backfill it with fill
     tools and **do not** include the S-P11 backfill tools (those are
     fill, not genuine).
2. `top` is computed from `genuineDeduped` exactly as today
   (`slice(0, VERIFIED_COUNT)` + same-category fill + S-P11 backfill).
   **The top 5 and their order must be byte-identical to before this
   change** — verify with the probe suite + a before/after diff on the
   20 niche problems (see §6).
3. Return value gains one field:
   `allGenuine: genuineDeduped.map(x => ({…same shape as results…}))`
   — same object shape as `results` (website port: `name, url, category,
   sub, free, score, desc, best, limits, steps, checked, http, verified`;
   repo `search.js`: its existing result shape). In the S-P4 empty branch
   (`genuine.length === 0`), return `allGenuine: []`.
4. Keep `genuineCount` / `filledCount` exactly as today (genuine within
   the top 5 after dedupe/backfill — the honesty line depends on them).
   The button count N is `allGenuine.length`, **not** `genuineCount`.
5. Votes: the existing vote block (`voteStore`, `communityPick`,
   most-voted re-rank) applies to `results` only, exactly as today.
   **Do not** apply the most-voted sort to `allGenuine` — it stays in
   best-match rank order (see §4 for why).

### App: `client/src/search.ts`
In `searchTools(tools, query, opts)` today: score → `genuine` (filtered by
`isGenuine`, incl. special-intent gating) → domain-deduped collection loop
into `results` (breaks at 5) → fill (same category, only if `!intent` and
`results.length > 0`) → `bestFree` from `results` only (F6) → return
`{query, category, sub, intent, results, bestFree, genuineCount,
filledCount}`.

Change:

1. Run the same domain-dedupe loop a second time over `genuine` **without
   the length break** to produce `allGenuine: Scored[]` in best-match rank
   order. Same `Scored` shape (`{tool, score, why}` — the `why` strings
   are already computed per tool; keep them).
2. `results` (top 5 + fill) is computed exactly as today — same loop,
   same break at `VERIFIED_ANSWER_SIZE`, same fill rule. **Top 5 and
   their order unchanged.**
3. Return type `SearchResult` gains `allGenuine: Scored[]`. Keep
   `genuineCount` (genuine within the 5) and `filledCount` as today.
   `bestFree` stays computed from `results` only (F6 — never a free tool
   from outside the five).
4. Typecheck must still pass (`bun run typecheck`, client + server).
   Grep for other `searchTools` callers before changing the return type —
   repo-known consumer is `ResultsSection` only; if live added another,
   update it to ignore the new field (it is additive, so callers that
   destructure only what they need are unaffected).

### Filter interaction (both surfaces — the asymmetry matters)
- **Website:** price chips are a **post-filter** — `applyPriceFilter(r)`
  filters `r.results` after `search()` returns. It **must also filter
  `r.allGenuine` by the same rule** (`free` → `free===true`, `paid` →
  `free===false`, `unverified` → `free` neither true nor false) and return
  the filtered `allGenuine` with `count` recomputed. The button count N is
  the **post-filter** genuine count — under "Actually free", N is the
  number of genuinely-matching actually-free tools, not the unfiltered
  total. (`freeOnly` from the hero toggle is a pool-level filter inside
  `search()`, so it already restricts `allGenuine` — no extra work.)
- **App:** `pricing` is a **pool-level** filter inside `searchTools`
  (the `pool` filter), so `allGenuine` is automatically restricted by the
  active pricing chip, and `subOverride` / `categoryOverride` flow through
  the same call — `allGenuine` always reflects the current sub selection.
  No extra filter code needed on the app; note the asymmetry in the build
  report so a future reader doesn't "fix" it.

## 4. Behavior + rendering

### Button
- **Location (website):** in `renderResults()`, after the whybox
  (`<div class="whybox">…</div>`) and **before** `moreToolsHtml(query)`
  — i.e. under the Verified-5 rows (and the whybox) and above "More tools
  (not yet verified)". (Spec wording: "under the Verified-5 rows (and
  above 'More tools…')".)
- **Location (app):** in `ResultsSection`, after the rows container and
  after the compare toggle if P1-6 landed first (order under the rows:
  compare toggle, then show-all button), and before the "Questions,
  answered straight" box. The app has no "More tools (not yet verified)"
  section in `ResultsSection` — nothing to stay separate there; note it.
- **Label:** `Show all verified matches (N)` where N =
  `allGenuine.length` (post-filter). Button in the site's pill idiom
  (website: like `.copybtn`; app: like the other `min-h-11 rounded-full`
  buttons), `aria-expanded`, `aria-controls` pointing at the expanded
  list container.
- **Shown only when** `allGenuine.length > VERIFIED_COUNT` (5 by default).
  When the query has ≤5 genuine matches, **no button appears at all**.
  Also never in the empty state (`count === 0`) and never in the Saved
  view.
- **Expanded label:** `Show only the Verified 5` (or `Show only the
  Verified 10` if the parameter ever becomes 10 — derive the number from
  the parameter, don't hardcode "5" in the label).

### Expanded list
- Renders the genuine matches **after** the top 5, in best-match rank
  order, **same card style** as the Verified-5 — website: `rowHtml(t, i)`
  with `i` continuing 5, 6, … so ranks read `06`, `07`, …; app:
  `ToolCard` with `rank={i + 1}` where `i` is the index in `allGenuine`.
- **Rank-number bug to fix on the website (required):** `rowHtml` today
  renders the rank as `'0'+(i+1)` — for rank 10 that produces `010`.
  Change it to `String(i+1).padStart(2,'0')` (the app's `ToolCard`
  already uses `padStart` — no fix needed there). Ranks 06–09 render
  correctly today; 10+ is the bug.
- **Order is best-match rank order, always** — even when the Most-voted
  sort is active. Rationale: rank numbers 06, 07, … are best-match ranks;
  re-sorting the expansion by votes would make "rank 06" mean two
  different things. The sort toggle keeps working on the top 5 exactly as
  today; the expanded rows below stay in rank order. (Same rule as the
  P1-6 comparison table's order decision — the two briefs agree.)
- **Cap:** at most `EXPANDED_RENDER_CAP` (20) genuine matches rendered
  in total — the top 5 already on screen + up to 15 more. If
  `allGenuine.length > 20`, render rows 06–20 and show the count line
  directly under the last expanded row:
  `Showing 20 of Y verified matches` (X = rendered count, Y =
  `allGenuine.length`). If Y ≤ 20, no count line is needed (the button
  label already stated N).
- **Collapse:** collapsing returns to the Verified-5 (expanded rows
  removed). The same button toggles back (label `Show only the
  Verified 5`). Because the expanded list can be long, also render a
  second collapse affordance at the bottom of the expanded list
  (`Show only the Verified 5 ↑`, same handler/state) so the visitor
  doesn't have to scroll back up to collapse. Both buttons share one
  state flag.
- **State:** website — `state.showAllOpen` (boolean, default `false`) in
  the `state` object, next to `state.compareOpen` (P1-6); app —
  `useState(false)` inside `ResultsSection`. Rules, both surfaces:
  - Reset to `false` on query change (new answer starts collapsed).
  - Reset to `false` on sub-intent change (app `onPickSub` / any
    `subOverride` change — a new sub is a new answer).
  - Preserved across sort changes, price-filter changes, and vote/save
    taps (website: voting re-runs `runSearch()` → `renderResults()` must
    read the flag; app: votes patch the query cache, component stays
    mounted).
  - Auto-collapse: if a filter change drops `allGenuine.length` to ≤
    `VERIFIED_COUNT`, the expanded list must close (no orphan expanded
    rows under a button that no longer exists).

### "More tools (not yet verified)" stays separate (website)
`moreToolsHtml()` is unchanged and stays below the expanded list. The
expanded list contains **only** genuine verified matches — it never
absorbs, reorders, or duplicates the unverified section.

## 5. Guardrails (honesty constraints — non-negotiable)

- **Expanded list = genuine matches ONLY.** Filled (non-genuine
  same-category) tools are never in `allGenuine` — they are not genuine,
  and the dedupe in §3 excludes them by construction. If a fill tool is
  ever included, it is a bug, not a feature.
- **Never an unverified tool** in the expanded list. The search pool is
  verified-only (`verified !== false` on the website,
  `status === "active"` on the app) before `allGenuine` is built.
- **Never invent a match** to reach a round number. If a query has 7
  genuine matches, the expansion shows 7, not 10. If it has 6, it shows
  6. The count line and button label always state the real number.
- **No button when ≤5 genuine matches.** Nothing to expand is not a
  missing feature — it is the correct state.
- **Top 5 unchanged.** This is the headline regression risk. Any change
  to the top 5 or their order is a failed build, even if the expansion
  itself works.

## 6. Verification (must all pass before the build is reported done)

1. **Probe suite:** `node probe-verify.js` in `~/workspace/solvefind/` —
   0 failures. The suite runs against repo `search.js`; it must still
   pass with the `allGenuine` addition (it asserts on `results`/`count`/
   `category`/`sub`, which are unchanged).
2. **New probes in `probe-verify.js`** (add alongside S01–S12/BN01–BN14):
   - `SA1` — `'Excel formula problem'`: `r.allGenuine` is an array;
     `r.allGenuine.length` equals the true genuine count for the query;
     the first 5 names of `allGenuine` equal the top-5 `results` names
     minus any fill tools, in the same order; `r.results` is identical
     to the pre-change run.
   - `SA2` — a query with ≤5 genuine matches (e.g. one of the niche
     problems with a thin genuine pool, or a name lookup such as
     `'canva'`): `r.allGenuine.length <= 5` — the button condition is
     false.
   - `SA3` — `'Excel formula problem'` (or any query with fill):
     every entry in `allGenuine` is genuine (`isGenuine` holds for each)
     and verified (`verified !== false`); no fill tool appears in
     `allGenuine`; no unverified tool appears.
   - `SA4` — top-5 regression: for all 20 niche problems, `results`
     names + order are identical to the pre-change run (capture the
     before-output first, diff after).
3. **App typecheck:** `bun run typecheck` (client + server) passes with
   the `SearchResult` change.
4. **Live checks (browser agent):** "Excel formula problem" → button
   shows the real genuine count; expanding lists exactly the genuine
   verified matches in rank order (06, 07, …; rank 10 renders as `10`,
   not `010`); top 5 unchanged; collapsing returns to the Verified-5;
   a query with ≤5 genuine matches shows no button; "More tools (not
   yet verified)" still sits below, unchanged; 390px audit clean with
   the list expanded.
5. **Filter checks:** with the Actually-Free chip on, N drops to the
   filtered genuine count and the expanded rows are all actually free;
   with Most-voted sort on, the top 5 re-order but the expanded rows
   stay in best-match rank order.

## 7. Open questions / risks for the parent

- **§2 deviation (cap-at-10 fallback):** the spec's "if he picks 10, cap
  the expanded list at 10 instead" is not implemented as written, for
  the reason given — the parameterised reading (answer size = 5, default;
  expansion renders up to 20) is coherent with or without his answer.
  Needs a parent confirm, not a builder guess.
- **Genuine-count visibility:** today the site never shows how many
  genuine matches exist beyond the top 5 (the honesty line only says
  "N exact matches" within the 5). This feature makes that number public
  via the button label — e.g. a problem with 38 genuine excel tools
  would show "Show all verified matches (38)". That is honest and is the
  point of the feature, but it is a new public number; flagging in case
  the owner wants it softened (it should not be softened — the number is
  real).
- **Performance:** `allGenuine` is computed from the already-scored array
  — no extra scoring pass, no extra fetch. The only new cost is rendering
  up to 15 extra rows on demand. No perf risk identified.
- **Landing order with P1-6:** the compare toggle and the show-all button
  both live under the rows and both read the same result set. Land P1-6
  first (or together) so the `genuine` flag / `allGenuine` work is done
  once — P1-6's table needs per-result genuine flags, P1-7 needs the
  full genuine list, and they share the dedupe logic.
