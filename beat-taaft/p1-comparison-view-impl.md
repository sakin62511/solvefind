# P1-6 — Comparison view — IMPLEMENTATION BRIEF

**Spec:** `p1-comparison-view-spec.md` (this folder). **Analysis context:**
`analysis-2026-12-26.md` §2 (current website/app state), §4 item 6.
**Status:** SPEC ONLY before this brief. No artifact edited by this brief.
**Applies to:** website artifact `solvefind` first, then app artifact
`solvefind-app` (results view). No data change, no new fetch, no new
endpoint — pure client-side render from the result set already on screen.

---

## 1. Grounding — repo vs live (read before touching anything)

The builder sees the live code; live is the source of truth. The repo copies
below were read 26 Dec ~21:31 and may differ from live.

- **Website repo copy:** `~/workspace/solvefind/site/index.html` (HEAD `d45682d`,
  modified 26 Dec 14:28). It **predates** the fix round (26 Dec 20:56–21:03
  website / 21:29 app), which changed search routing/intents and cosmetics
  on both live artifacts. It also reportedly predates the trust-strip guard,
  the placeholder fix and the typeDemo removal — **but the repo file as read
  already contains** `refreshTrustStats()` / the count-up fresh `data-count`
  read, the placeholder `Type your problem… e.g. Excel formula problem`, and
  the full `typeDemo()` + boot call. Reconcile, do not re-add: if live removed
  typeDemo, do **not** reintroduce it. Section/row anchors below are repo
  anchors — verify each one exists live with the same id/class before editing.
- **Website results rendering (repo):** `renderResults(r, mode)` builds, in
  order: toolbar (count + sort + Copy answer link + price chips + honesty
  line + intent crumb) → `<ol class="rows">` via `rowHtml(t, i)` →
  `<div class="whybox">` ("Why these 5?") → `moreToolsHtml(query)`
  ("More tools (not yet verified)"). `rowHtml` gives rank `0${i+1}`, the
  first row the `.first` ink panel, badges via `badgeFor(t)`, limits as
  `<p class="limits">Watch out: …</p>`, steps as `<details class="steps">`.
  The mobile breakpoint for rows is `@media(max-width:640px)` (rank column
  narrows to 44px, `.actions` moves under the content).
- **App repo source:** `~/workspace/ts-spaces/solvefind-app/client/src/App.tsx`
  (modified 26 Dec 15:01) and `client/src/search.ts` (15:00). Live app state
  per parent context: 35,171 rows, **676 active** after fix-round migration
  0011. Component names below (`ResultsSection`, `ToolCard`, `FreeBadge`,
  `TrustLines`, `ComparePage`) are repo names; verify live before editing.
- **Do not confuse with the app's existing compare.** The app already has a
  **2-tool** `ComparePage` at route `#/compare/<a>-vs-<b>` (linked from tool
  pages as "Compare X vs Y"). P1-6 is a **different thing**: an inline
  **5-way table inside `ResultsSection`**. `ComparePage` stays untouched;
  do not route to it, do not reuse its layout.

## 2. Placement + behavior

### Website
- **Toggle location:** a control row directly under `</ol>` (the Verified-5
  rows) and above the `<div class="whybox">` — i.e. between the rows and
  the "Why these 5?" box, per the spec ("under the Verified-5 rows, next
  to the 'Why these 5?' box"). In `renderResults()`, insert between the
  `'<ol class="rows demo-swap">…</ol>'` string and the whybox string.
- **Toggle control:**
  `<button type="button" class="compare-toggle" data-compare-toggle aria-expanded="false" aria-controls="compareTable">Compare all 5</button>`
  — a plain button in the site's button idiom (44px min-height, pill
  border like `.copybtn` / `.pricechip`). Closed label: `Compare all N`
  where N is the number of rows currently displayed (see §3). Open label:
  `Hide comparison`.
- **Table location:** renders between the toggle row and the whybox when
  open; collapses back to just the toggle when closed. Pure view state —
  toggling must **not** re-run the search, change the URL
  (`history.replaceState` stays as `runSearch` leaves it), or refetch
  anything.
- **State (website):** `state.compareOpen` (boolean, default `false`),
  added to the `state` object next to `sort`/`price`/`freeOnly`. Rules:
  - Reset to `false` when the **query** changes (a new answer starts
    closed) — add the reset in `runSearch()` next to the existing
    price reset.
  - **Preserved** across sort changes, price-filter changes, and vote/save
    taps. This matters: voting today calls `runSearch()` which re-renders
    `renderResults()`; if the flag is not in `state`, the table collapses
    on every vote. `renderResults()` must read `state.compareOpen` and
    render the table open when it is set.
  - If a price filter leaves fewer than 2 rows, the toggle is hidden
    (nothing meaningful to compare) and the table is closed.
- **Event wiring:** use the existing delegated document click handler
  (the one handling `[data-vote]`, `[data-save]`, `[data-detail]`,
  `[data-sort]`, `[data-price]`) — add a `[data-compare-toggle]` branch
  that flips `state.compareOpen` and re-renders via the same path
  `runSearch` uses, without changing the query. Do not add a second
  global click listener.

### App
- **Toggle location:** inside `ResultsSection`, between the rows container
  (`<div className="mt-2 border-t …">` that maps `displayed` to `ToolCard`)
  and the "Questions, answered straight" box. (Note the asymmetry with the
  website: on the app the "Why these N?" box sits **above** the rows, so
  the toggle's neighbour below the rows is the FAQ box.)
- **State (app):** `const [compareOpen, setCompareOpen] = useState(false)`
  inside `ResultsSection`. `ResultsSection` remounts when the demo query
  changes (home demo wraps it in `<div key={demoQuery}>`) and when the
  route changes, which resets the toggle — correct. Within one answer,
  sort/price/vote re-renders keep the component mounted, so the state is
  preserved. Do not lift the state to `App()` — it belongs to the results
  view.
- **Control:** a button in the app's pill-button idiom (`min-h-11
  rounded-full border … px-4 text-sm font-semibold`), `aria-expanded`,
  `aria-controls`. Closed label `Compare all N`, open label
  `Hide comparison`. Hidden when fewer than 2 rows are displayed.

## 3. The table — columns, rows, honesty

Build the table from **the same result array the rows just rendered**
— website: `r.results` as passed to `renderResults()` (after
`applyPriceFilter` and after the most-voted sort); app: `displayed` (the
sort-applied array in `ResultsSection`). No new fetch, no new data.

| Column | Contents |
|---|---|
| **Tool** | Rank number (`01`–`05`, same as the row) + name. Website: name is a `<button data-detail="<url>">` opening the existing detail modal, exactly like `rowHtml()`; app: name is a button going to `#/tools/<slug>`, exactly like `ToolCard`. Under the name, where the tool has limits, a sub-line `Watch out: <limits>` (same text as the rows' `.limits` line). Filled slots get a `related` mark (see below). |
| **Free tier** | The **same badge the row shows** — website: `badgeFor(t)` output verbatim (`Free — actually free, no card` / `Paid` / `Pricing not verified`); app: `<FreeBadge tool={t} />`. The spec's shorthand ("Actually free — no card / Paid / Pricing not verified") maps to these badges; do not invent new wording. |
| **Best for** | The tool's `best` text with a leading `Best for` stripped — website: the same `(t.best||'').replace(/^best for\s+/i,'')` the rows use; app: the same `t.best.replace(/^best for\s+/i, "")` `ToolCard` uses. One line, no steps, no desc. |
| **Verified** | `✓ checked <date>` — website: `t.checked` (same value/format as the rows' alive badge); app: `prettyDate(t.aliveCheckedAt)` (same value `TrustLines` shows). |

- **Row order = displayed row order, always.** If the visitor switched to
  Most voted, the table follows the vote order, because the acceptance is
  "the table matches the 5 rows exactly (same order, same badges, same
  dates)". Rank numbers follow the displayed order too — the table is a
  second view of the rows on screen, not a second ranking.
- **#1 highlighted.** The first row gets the ink treatment mirroring
  `.row.first` (website: `background:var(--ink); color:#F5F1E8`, with the
  light badge variants the `.row.first .badge.*` rules already define —
  reuse those rules via a shared class, e.g. give the first table row
  `class="cmp-first"` and write `.cmp-first` to mirror `.row.first`
  including its badge overrides). App: mirror the `.rank-one` treatment
  (`ToolCard` rank 1) — ink background, light text, and the `★ #1 top
  pick` eyebrow is **not** repeated (the row highlight is enough; do not
  add a second "#1" claim in the table).
- **Filled slots (non-genuine same-category fill) marked "related".**
  Website: a tool is a fill when it is in `r.results` but not in the
  genuine set — `renderResults` receives `r.genuineCount` /
  `r.filledCount`, and the whybox already says "N slot(s) are a related
  tool…". Mark the fill row(s) in the Tool cell with a small tag:
  `<span class="badge related">Related</span>` — new class, neutral
  outline (dashed border, muted text), **deliberately not** the amber
  `badge.unverified` style, so "related" is never confused with
  "not yet verified". Which rows are fills: the last `filledCount` rows
  of the displayed list are fills **only in best-match order**; under
  Most-voted sort the fill rows move. Correct rule: a row is a fill iff
  its URL is not in the genuine set — the website `search()` port returns
  no per-result genuine flag, so add one: include `genuine: true/false`
  on each result object in the port (and in repo `search.js` — see §5),
  and read it in the table builder. Do not infer fill-ness from position.
  App: reuse the existing `isExact(r)` helper in `ResultsSection` — a row
  is "related" iff `!isExact(r)` (the app already draws the "Related …
  tools" divider on exactly that condition).
- **No "winner" declaration.** The table shows facts; rank #1 is already
  the best-match winner. No "Best" column, no trophy, no summary verdict
  row.
- **Never an unverified tool in the table.** The table renders only the
  displayed Verified-5 rows, which are verified-only by construction.
- **No price amounts.** Until P1-10 lands, the Free tier column uses only
  the existing free-badge values — never a price amount without a dated
  vendor-page read.

## 4. Mobile — 0px overflow at 390px with the table open

- **Primary implementation: horizontal scroll inside the card.**
  Wrap the table in `<div class="compare-wrap">` (website) /
  `<div className="overflow-x-auto">` (app) with `overflow-x:auto` and
  `-webkit-overflow-scrolling:touch`; the table itself gets
  `min-width:620px` (website CSS) / `min-w-[620px]` (app Tailwind) so
  columns keep readable widths. The scroll is contained inside the card —
  it must never widen the page. The website already sets
  `html,body{overflow-x:hidden}`; the app sets `overflow-x: clip` on the
  body — neither is a substitute for containing the table's own scroll.
- **Alternative (only if the scroll wrapper fails the audit):** below
  640px — the same breakpoint the rows already use
  (`@media(max-width:640px)` on the website; `sm:` on the app) — render
  one stacked card per tool with the four fields as labelled rows
  (Tool / Free tier / Best for / Verified). Do not ship both: pick scroll
  first, switch to stacked only on a failed 390px audit, and record which
  one shipped.
- **Acceptance (hard):** the existing 390px 0px-overflow audit must pass
  with the table **open** — on the website and on the app, in demo and in
  a real search. Test with the longest real values (a long tool name,
  a long "Best for" line, a long limits sub-line) — table cells wrap
  (`overflow-wrap:anywhere` on the Best-for and Tool cells if needed);
  the scroll wrapper is the overflow mechanism, not the page.

## 5. Code changes (exact)

### Website (`site/index.html` — live artifact; mirror in repo where noted)
1. `renderResults()`: insert the toggle row + conditional table between
   the rows `<ol>` and the whybox. The table builder takes the same `r`
   object `renderResults` already has.
2. `state`: add `compareOpen:false`; reset in `runSearch()` on query
   change; preserve on sort/price/vote re-renders.
3. Delegated click handler: add the `[data-compare-toggle]` branch.
4. CSS: `.compare-toggle`, `.compare-wrap`, `.compare-table`
   (incl. `th` mono uppercase labels, row borders matching `.row`,
   `.cmp-first` ink treatment + badge overrides, `.badge.related`).
5. `search()` port **and** repo `~/workspace/solvefind/search.js`: add a
   `genuine` boolean to each result object so the table can mark fills
   without positional guessing. Keep `search.js` and the inline port in
   sync (the probe suite runs against `search.js`). This field is
   additive only — it must not change `results`, `count`, `genuineCount`,
   `filledCount`, or the ranking.
6. Do **not** touch: `rowHtml()`, the toolbar, the whybox copy,
   `moreToolsHtml()`, `renderSaved()`, the modal, the trust strip, any
   data file. The toggle/table appear only in `renderResults()` when
   `r.count > 0` — never in the empty state, never in the Saved view.

### App (`client/src/App.tsx`)
1. `ResultsSection`: add `compareOpen` state, the toggle button, and the
   conditional table between the rows container and the FAQ box.
   Build rows from `displayed`; mark related with `!isExact(r)`;
   Free tier via `<FreeBadge>`; Verified via `prettyDate`; Best-for via
   the same strip as `ToolCard`; limits sub-line from `t.limits`.
2. `ToolCard`, `ComparePage`, `ToolPage`, the bottom-sheet filter, the
   Quick Answer box: untouched.
3. No new route, no new server action, no schema change, no new fetch.
   The table is a view over `displayed`, which `ResultsSection` already
   computes with `useMemo`.

## 6. Acceptance criteria (from the spec + this brief)

1. Toggle opens and closes; the button label and `aria-expanded` track
   the state.
2. The table matches the 5 rows exactly: same order (including Most-voted
   order), same badges, same dates, same limits sub-lines.
3. Filled slots are marked "related" (website: `genuine:false` flag;
   app: `!isExact(r)`); a filled slot is never presented as an exact
   match.
4. #1 row is highlighted; no "winner" text anywhere in the table.
5. 390px audit clean (0px overflow) with the table open, website and app,
   demo and real search.
6. Voting / saving / sorting / price-filtering with the table open keeps
   it open and re-renders it from the new row set; changing the query
   closes it.
7. No new network request is made when the table opens (verify in the
   network panel — the toggle is pure client-side).
8. The existing probe suite still passes (the `genuine` field addition
   changes no ranking or count).

## 7. Open questions / risks for the parent

- **Scroll vs stacked on mobile:** this brief picks horizontal scroll
  first (one code path, keeps table semantics). If the owner prefers the
  stacked-cards reading experience, that is a one-decision swap at build
  time — the table data builder is identical either way.
- **Button label under a price filter:** the label reads `Compare all N`
  with N = rows on screen (5 normally, fewer under a filter). If the
  owner wants the literal "Compare all 5" always, the table would then
  disagree with the rows under a filter — the brief keeps the honest
  count; flag if he wants the literal label.
- **`genuine` flag on results:** additive and safe, but it is a second
  place the genuine/fill distinction lives (alongside
  `genuineCount`/`filledCount`). P1-7's `allGenuine` (separate brief)
  builds on the same distinction — the two briefs should land in the
  order P1-6 then P1-7, or be applied together, so the flag is added
  once.
