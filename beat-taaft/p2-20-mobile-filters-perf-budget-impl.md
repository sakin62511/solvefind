# P2-20 — Mobile bottom-sheet filters + published performance budget — IMPLEMENTATION BRIEF

**Analysis context:** `analysis-2026-12-26.md` §2 (performance: 8.4 MB
extended catalog fetched in background; built page 568 KB; homepage
< 1.5 MB budget exceeded), §3 rows 19–20, §4 items 12 + 20.
**Status:** SPEC ONLY before this brief. No artifact edited by this brief.
**Applies to:** website artifact `solvefind` (new bottom sheet + budget
publication) and app artifact `solvefind-app` (existing sheet alignment +
budget publication). P1-12 (MiniSearch shards + Web Worker search) is the
work that makes the budget achievable — this brief publishes the budget
and enforces it; it does not re-specify P1-12.

---

## 1. Grounding — repo vs live (read before touching anything)

The builder sees the live code; live is the source of truth. The repo copies
below were read 26 Dec 2026 and may differ from live.

- **Website repo copy:** `~/workspace/solvefind/site/index.html` (HEAD
  `d45682d`, modified 26 Dec 14:28). It **predates** the fix round (26 Dec
  20:56–21:03 website / 21:29 app) and the P0-1 promotion (commit `91a350a`).
  The website toolbar today (repo): count + sort + Copy answer link +
  price chips + honesty line + intent crumb, all inline. **There is no
  bottom sheet on the website** — the chips wrap inline on mobile. The
  mobile breakpoint for rows is `@media(max-width:640px)` (rank narrows
  to 44px, `.actions` moves under content) — the sheet uses the same
  breakpoint.
- **App repo source:** `~/workspace/ts-spaces/solvefind-app/client/src/App.tsx`
  (modified 26 Dec 15:01). **The app ALREADY HAS a bottom-sheet filter**
  (repo `ResultsSection`, ~line 470–490): a `sm:hidden` "Filters & sort"
  button opening a `role="dialog"` sheet with backdrop, close button,
  and a "Show results" button, rendering the same `toolbarInner` as
  desktop. P2-20 on the app is therefore **verify + align**, not build
  from scratch — see §3.
- **Counts (26 Dec 2026, do NOT hardcode):** website 35,111 unique tools ·
  **733 verified alive** after the P0-1 promotion; app 35,171 rows · **722
  active** expected after migration 0012.
- **Performance today (analysis §2):** built page 568 KB;
  `tools-extended.json` is **8.4 MB, fetched in background on every
  homepage load**. The < 1.5 MB homepage budget is exceeded whenever the
  extended file loads. P1-12's MiniSearch shards + Web Worker search is
  the fix; this brief's budget is the enforcement around it.

## 2. The bottom sheet — website (new)

### Trigger + placement
- In `renderResults()`, next to the toolbar: a button
  `<button type="button" class="filter-sheet-btn" data-filter-sheet aria-haspopup="dialog">Filters & sort</button>`, rendered **only at
  ≤640px** (CSS `display:none` above 640px, same breakpoint as the rows).
  Desktop keeps the inline toolbar unchanged — one state, two
  presentations.
- The button label carries the active filter state, mirroring the app:
  `Filters & sort` + ` · Actually free` when the free filter is on +
  ` · Most voted` when the vote sort is on. (If live renamed the
  website's price chips in the fix round, follow live labels.)
- The sheet opens over the results view only — never in the empty state
  (`count === 0`, nothing to filter) and never in the Saved view.

### Sheet behaviour (locked)
- **Container:** `position:fixed; inset:0; z-index:30` overlay, `role="dialog"`,
  `aria-modal="true"`, `aria-label="Filters and sort"`. Backdrop: a
  full-screen button (like the app's `bg-black/40` layer) that closes on
  tap. Panel: `position:absolute; left:0; right:0; bottom:0`, site
  surface background, top border, `padding-bottom: env(safe-area-inset-bottom)`
  (the `pb-safe` equivalent — the app already uses it; the website must
  too, or the "Show results" button sits under the iPhone home indicator).
- **Drag handle:** a centred 36×4px handle bar at the top of the panel.
  Drag-down (touch, > 60px) closes the sheet; a tap on the handle does
  nothing. Drag is a convenience, not the only close path.
- **Close paths (all three must work):** (1) backdrop tap, (2) the X
  button in the panel header (`aria-label="Close filters panel"`),
  (3) Escape key. All three return focus to the trigger button.
- **"Show results" button:** full-width, min-height 48px, ink style,
  at the panel bottom. It closes the sheet. It does NOT apply filters —
  filters apply the moment they are tapped inside the sheet (same as the
  app's `toolbarInner`, which calls the same handlers as desktop), so
  the results behind the sheet are already filtered when it closes.
  "Show results" is a close affordance, not an apply step — never label
  it "Apply".
- **Focus:** on open, focus moves to the panel heading (or the close
  button); focus is trapped inside the sheet while open; on close,
  focus returns to the trigger. Background page scroll is locked while
  the sheet is open (`body{overflow:hidden}` for the duration, restored
  on close).
- **State:** no new state. The sheet reads and writes the existing
  `state` (`sort`, `price`, `freeOnly`) through the existing delegated
  click handler — add no second handler. Opening/closing is pure view
  state (`state.sheetOpen`, default `false`, reset on query change like
  `state.compareOpen` in P1-6).
- **Reduced motion:** the sheet slides up with the site's existing
  `.rise`/`.fadein` timing or no animation; `prefers-reduced-motion`
  disables the slide (appears instantly).

### Filters the sheet holds (website)
Exactly the filters the desktop toolbar holds — no more, no fewer:
1. **Price chips:** All / Actually free / Paid / Pricing not verified
   (same `data-price` values as desktop).
2. **Actually-free toggle** (hero toggle state, if live shows it in the
   toolbar — follow live; if the toggle is hero-only, the sheet carries
   the price chips only and the toggle stays hero-only).
3. **Sort:** Best match / Most voted (same `data-sort` values).
4. **When P1-9 lands (integration filters):** "Works with Gmail / Slack
   / Chrome / API" facets are added to the sheet in the same pass as
   desktop — the sheet is never allowed to lag desktop by a filter.
   Until P1-9 lands, the sheet holds only 1–3 above; do not invent an
   integration filter early.

## 3. The bottom sheet — app (verify + align)

The app sheet already exists (repo `App.tsx` ~line 470–490). The work is
alignment, not a rebuild:

1. **Verify live it still exists and works** after the fix round — the
   repo copy predates it. Check: trigger button (`sm:hidden`), dialog
   with backdrop, "Show results" button, `toolbarInner` reuse.
2. **Close paths:** the repo sheet has backdrop tap + X + "Show results".
   **Add Escape-key close + focus return to the trigger** if live lacks
   them (the repo copy shows neither). Add the drag handle (touch,
   > 60px down closes) if live lacks it.
3. **Filter parity:** the sheet renders `toolbarInner`, so it already
   matches desktop. When P1-9 integration filters land, they go into
   `toolbarInner` once and reach both presentations — verify at that
   time, do not pre-build.
4. **Active-filter label:** the repo trigger already shows
   `Filters & sort · <price chip> · Most voted`. Keep it; if the
   Actually-free toggle is added to the toolbar later, add it to the
   label the same way.
5. **Do NOT touch:** the bottom nav (`fixed inset-x-0 bottom-0` nav,
   ~line 1830) — the sheet's `z-30` sits above it while open; verify the
   sheet is not hidden behind the nav at 390px.

## 4. The published performance budget

### The budget (locked numbers)
| Surface | Budget | Measured as |
|---|---|---|
| Homepage, first load | **< 1.5 MB total transferred** | All resources, cold load, no cache (see §4 method) |
| Homepage, repeat load | < 500 KB transferred | Same method, warm cache |
| Results view (`?q=` / `#/solve`) | < 1.5 MB total transferred | Same method, measured on the Excel formula problem answer |
| A guide / task page | < 1.5 MB total transferred | Same method |

- **"Total transferred"** = the sum of transferred bytes of every
  request the page makes before `load` + the background catalog fetch
  (`tools-extended.json` today; MiniSearch shards after P1-12). A
  budget that ignores the background fetch is a lie — the 8.4 MB file
  is the reason the budget is exceeded today, and it counts.
- **What the budget excludes:** the tool-site pages the visitor leaves
  to (vendor sites are not ours), and user-initiated downloads. It
  includes every font, image, JSON, and script the page itself loads.

### Measurement method (published alongside the budget)
- **Tool:** Lighthouse (Chrome DevTools, "total byte weight" /
  `network-requests` audit) **and** a repo script (§5) that sums the
  built artifact + its background fetches. Both numbers are recorded;
  if they disagree, the larger one is the published number.
- **Conditions:** Moto G Power viewport (390×844), Slow 4G throttling,
  cold load (empty cache, fresh profile), homepage with no query string.
  Recorded alongside every published number: date, tool, conditions.
- **Cadence:** measured on every artifact build that changes shipped
  assets (the script runs in the build), and re-measured by hand at
  least monthly; the published "last measured" date is the build date
  of the last passing measurement.

### Where the budget is published (methodology section)
In the methodology article (website repo `site/index.html` `#methodology`;
app: the methodology/how-we-verify view), add a **"Performance budget"**
paragraph, exact copy (dates/numbers filled by the build):

> **Performance budget.** Our homepage must load in under 1.5 MB total,
> measured cold on a Moto G Power over Slow 4G. Last measured <date>:
> <homepage MB> cold, <repeat MB> repeat. We count everything the page
> fetches, including the tool catalog in the background — a budget that
> ignored it would be a lie. If a change would push the homepage over
> budget, it doesn't ship until something else gets smaller.

- The numbers in that paragraph are **data, not copy**: they are filled
  from the latest measurement record (see §5), never hand-typed, and
  the "last measured" date is the measurement's date. A paragraph with a
  stale date is itself a staleness bug — the same rule as P0-3 badges.
- The app carries the same paragraph (its numbers are the app's own
  measurement, not the website's).

### Enforcement — what happens when a change would exceed it
1. **Build gate (repo script, §5).** The check runs on every commit
   that touches shipped assets or data files: if the projected homepage
   weight exceeds 1.5 MB, the check **fails** and the commit is blocked
   until the change is shrunk or split. "Projected" = built artifact
   bytes + the background fetch the page will make (the extended file
   or the shards, whichever the current code fetches).
2. **The shrink-or-split rule.** A change that would exceed the budget
   has exactly three legal moves, in order: (a) shrink it (compress,
   drop, lazy-load below the fold); (b) split the fetch (load on demand
   — the P1-12 shard pattern — never on homepage load); (c) move the
   feature behind a user tap. "Raise the budget" is not a move — the
   budget changes only by an owner decision, recorded in this brief's
   successor note, never silently in a commit.
3. **P1-12 is the precondition.** Until MiniSearch shards + the Web
   Worker land, the homepage cannot pass the gate (8.4 MB > 1.5 MB).
   The gate therefore ships in **warn mode** first (prints the overage,
   does not block) and flips to **block mode** in the same commit as
   P1-12. The methodology paragraph publishes the real measured number
   either way — including while it is over budget, with the overage
   stated plainly ("currently 8.9 MB — over budget; the fix is the
   search-index split, P1-12"). An over-budget number published honestly
   beats an under-budget number hidden.
4. **Regression test:** the probe/CI suite gains a budget assertion —
   the built homepage weight (artifact + background fetch) is asserted
   < 1.5 MB in block mode, and the methodology paragraph's numbers are
   asserted to match the latest measurement record.

## 5. Code changes (exact)

### Website (`site/index.html` — live artifact; mirror in repo)
1. `renderResults()`: add the `Filters & sort` trigger button (≤640px
   only) next to the toolbar.
2. New sheet markup + CSS (`.sheet-overlay`, `.sheet-panel`,
   `.sheet-handle`, `.sheet-close`, `.sheet-show`), following the app's
   structure (backdrop button + bottom panel + "Show results").
3. `state`: add `sheetOpen:false`; reset on query change.
4. Delegated click handler: `[data-filter-sheet]` opens; backdrop /
   X / "Show results" close; Escape key handler (document-level,
   only while open).
5. Drag-down-to-close: minimal touch handler on the panel handle
   (touchstart/touchmove/touchend, > 60px down closes). No library.
6. Methodology article: add the Performance budget paragraph (§4) with
   data-filled numbers (see §5 repo script).
7. Do NOT touch: the desktop toolbar, `rowHtml()`, the trust strip, the
   search port, any data file.

### App (`client/src/App.tsx`)
1. Verify the existing sheet live; add Escape close + focus return +
   drag handle if missing (§3 items 2–3).
2. Methodology view: add the Performance budget paragraph with the
   app's own measured numbers.
3. No new route, no schema change, no new fetch.

### Repo — new script `perf_budget.py` (or node; pick one, note it)
- Computes the projected homepage weight: sum of built artifact bytes
  (the shipped `site/` files) + the background fetch size
  (`tools-extended.json` today; the shard manifest after P1-12).
- Writes `perf-measurement.json` in the repo:
  `{"measured": "2026-12-26", "tool": "lighthouse", "conditions":
  "Moto G Power, Slow 4G, cold", "homepage_cold_mb": 8.9,
  "homepage_repeat_mb": 0.6, "results_mb": 8.9, "budget_mb": 1.5,
  "mode": "warn"}` — the methodology paragraph reads this file.
- `--check` mode: exits non-zero when `homepage_cold_mb > budget_mb`
  AND `mode == "block"`; exits zero with a warning otherwise (warn
  mode until P1-12 lands).
- Runs in the same commit flow as the other derived files (catalog +
  derived files together).

## 6. Acceptance criteria

1. **Website, 390px:** the `Filters & sort` button appears in the
   results view; tapping it opens the sheet; the sheet holds exactly
   the desktop filters (price chips + sort); tapping a filter inside
   the sheet filters the results behind it; "Show results" closes it.
2. **Close paths:** backdrop tap, X button, and Escape all close the
   sheet and return focus to the trigger, website and app.
3. **Drag:** dragging the handle down > 60px closes the sheet
   (website and app, touch).
4. **State parity:** a filter set in the sheet is reflected in the
   desktop toolbar state and vice versa (one state — change it in the
   sheet, reload the page at desktop width, the filter persists via
   the same state/URL the toolbar uses).
5. **390px audit clean (0px overflow)** with the sheet open and closed,
   website and app, demo and real search. The sheet never widens the
   page (`html,body{overflow-x:hidden}` is not the mechanism — the
   sheet is `fixed inset-0`, it cannot widen the page).
6. **Safe area:** the "Show results" button is fully visible above the
   iPhone home indicator (safe-area padding applied).
7. **Budget published:** the methodology section on both surfaces
   carries the Performance budget paragraph with a real measured number
   and a real date — including while over budget, with the overage
   stated.
8. **Gate:** `perf_budget.py --check` fails in block mode when the
   projected weight exceeds 1.5 MB (test by staging an oversized asset);
   in warn mode it prints the overage and exits zero.
9. **No new network request** is made when the sheet opens (verify in
   the network panel — the sheet is pure client-side).

## 7. Open questions / risks for the parent

- **Warn → block flip timing:** the gate flips to block mode in the
  P1-12 commit. If P1-12 slips, the budget stays published-but-over
  indefinitely — the honest state, but the parent should know the gate
  is not enforcing anything until then.
- **Budget scope:** the 1.5 MB number is the homepage. Results views,
  guide pages, and task pages share the same number in this brief, but
  they fetch the same catalog — a results view can only pass once the
  homepage does. If the owner wants a looser budget for results views,
  that is a one-line change in `perf-measurement.json` — flag, don't
  assume.
- **Lighthouse vs script disagreement:** the brief says publish the
  larger number when the two methods disagree. If the gap is large
  (> 0.5 MB), that itself is a measurement bug to investigate, not a
  number to average away.
- **App sheet verification:** the repo copy of the app sheet predates
  the fix round. If live removed or changed it, the §3 alignment list
  becomes a rebuild — the builder must report which one it was.
