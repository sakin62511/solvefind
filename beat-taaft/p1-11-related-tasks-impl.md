# P1-11 — Related-tasks links under results — IMPLEMENTATION BRIEF

**Spec:** `analysis-2026-12-26.md` §4 item 11. **Analysis context:** §1
(TAAFT "Related Tasks" under results: "📊 Excel formulas 16",
"📊 Excel 32"), §3 row 29 (SolveFind: 20 niche tiles, no per-answer
related-problem links), §1 (TAAFT strength 3: task graph — 10,629 tasks
+ related-task links, one-tap pivot to a neighbouring problem).
**Status:** SPEC ONLY before this brief. No artifact edited by this brief.
**Applies to:** website `renderResults()` + `search.js` (related-problem
derivation), app `ResultsSection` + `search.ts`. Pure client-side render
from the niche/category graph — no new fetch, no new data file.

---

## 1. Grounding — repo vs live (read before touching anything)

The builder sees the live code; live is the source of truth. The repo copies
below were read 26 Dec ~22:10 and may differ from live.

- **Website repo copy:** `~/workspace/solvefind/site/index.html` (HEAD
  `d45682d`, modified 26 Dec 14:28) — predates the fix round, trust-strip
  guard, placeholder fix, typeDemo removal. Anchors below are repo
  anchors; verify live. Do not reintroduce `typeDemo()`.
- **The 20 niches (verified in the repo `NICHE_TILES`, `site/index.html`
  ~line 475):** each has `{cat, q, t, d}` — category, search query,
  tile title, one-line desc. They are the task graph's nodes. The full
  list (query → title):
  - excel: `Excel formula problem` → Excel formulas; `Clean messy data`
    → Clean messy data; `Excel dashboard chart` → Charts & dashboards;
    `automate repetitive Excel work` → Automate Excel work.
  - website: `build a website` → Build a website; `website SEO ranking`
    → SEO & ranking; `fix my broken website` → Fix my website;
    `redesign my website` → Redesign my website.
  - video: `edit a video` → Edit a video; `add captions to video` →
    Captions & subtitles; `generate video from text` → Generate a video;
    `repurpose video into clips` → Repurpose into clips.
  - design: `make a logo` → Make a logo; `remove background from photo`
    → Edit a photo; `design social media post` → Social media design;
    `generate an image` → Generate an image.
  - research: `find research papers` → Find research papers;
    `summarise a pdf` → Summarise a document; `organise my notes` →
    Organise my notes; `search for answers` → Search with sources.
- **P0-1 coverage expansion adds intents** (7 new intents in commit
  `91a350a`: trip, language, CRM, email automation, background-removal,
  CV/resume, PDF tools). Those intents are **not** niche tiles yet.
  Related links for a P0-1 answer come from the mapping in §3, which
  covers the 5 categories + the new intents by category affinity — a
  new intent without a niche tile still gets related links from its
  category's niches. Do not invent a tile for a new intent inside this
  brief; tiles are a separate decision (P0-1 / P2-19 territory).
- **Current placement of related content:** the niche bento sits on the
  homepage under the demo/results section; the example chips sit above
  the search box. Nothing links *from* an answer *to* a neighbouring
  problem. That is the gap.
- **Counts (26 Dec 2026, do NOT hardcode):** 20 niche tiles, 5
  categories. Related-link counts (how many verified tools match a
  related problem) are computed at runtime, never hardcoded — TAAFT
  shows "Excel formulas 16" / "Excel 32" as counts; SolveFind shows
  its own real counts or no count at all (§4).

## 2. The mapping — which related problems link from which answers

The graph is **derived, not hand-written per query**. Two rules, in
priority order:

### Rule 1 — same category, different sub/problem (the primary links)
From an answer with category C (and sub S, when the answer has one),
link the other niche tiles in category C, excluding the tile whose
query is the current query (or whose `cat`+`sub` matches the answer's
— see §3 for the exclusion rule). Each category has exactly 4 tiles,
so Rule 1 yields **at most 3 links**.

| Answer category | Related links (Rule 1) |
|---|---|
| excel | The other 3 excel tiles (Clean messy data, Charts & dashboards, Automate Excel work — minus whichever one the current query is) |
| website | The other 3 website tiles |
| video | The other 3 video tiles |
| design | The other 3 design tiles |
| research | The other 3 research tiles |

### Rule 2 — cross-category neighbour (the one pivot out)
One link to the most adjacent category, so the visitor can leave the
category in one tap. Adjacency is fixed by workflow, not by an
algorithm:

| From | To (one tile) | Why this neighbour |
|---|---|---|
| excel | research — `summarise a pdf` | Spreadsheet work ends in a report/document. |
| website | design — `make a logo` | A site needs a mark. |
| video | design — `generate an image` | Video work needs thumbnails/stills. |
| design | video — `edit a video` | Design work extends to motion. |
| research | excel — `Excel formula problem` | Research ends in numbers. |

- Rule 2 yields **exactly 1 link**. Total per answer: **at most 4
  links** (3 same-category + 1 cross-category). That is the whole
  block — never more, never a scrolling list.
- **P0-1 intents (no tile of their own):** the answer's category is
  known (the intent maps to a category in the P0-1 promotion). Apply
  Rule 1 with that category's 4 tiles and Rule 2 with that category's
  neighbour. Example: a background-removal answer (design category)
  links the other design tiles + the video neighbour. A trip-planning
  answer (no category yet — P0-1 intents may be category-less) links
  **nothing** until its category is assigned; an uncategorised answer
  shows no Related block rather than a guessed one. Record the
  category assignment as a P0-1 follow-up if it is missing.
- **No link to the current problem.** The tile whose query matches the
  current query (case-insensitive, trimmed) is excluded. When the
  current query is not a tile query (e.g. a free-text search that
  resolved to a category/sub), exclude by `cat`+`sub`: the tile whose
  `cat` equals the answer category **and** whose query resolves to the
  same sub is excluded. If the exclusion cannot be determined (no sub
  on the answer), exclude only the exact-query match and show all 4
  same-category tiles — a related link to a *different* tile in the
  same category is never a self-link, even if the sub overlaps.
- **Never link to an honest-empty problem.** A related tile whose query
  currently returns an empty answer (0 genuine matches) is **excluded
  from the block** — linking to an empty answer is a dead end dressed
  as a pivot. The check is the same `search()` call the answer used:
  run the tile's query through the search function at render time and
  keep the tile only if it returns ≥1 genuine match. (Cost: up to 4
  extra in-memory searches per answer — the catalog is already loaded
  and the search is synchronous and fast; no network. If the builder
  measures a real cost, cache the per-tile genuine count in memory for
  the session — it only changes when the catalog reloads.)
- **Never link to TAAFT's tasks.** The graph is SolveFind's own 20
  niches + categories. TAAFT's "Excel formulas 16 / Excel 32" counts
  and task names are not copied; the counts SolveFind shows are its
  own genuine-match counts (§4).

## 3. Derivation — code, not a hand-written table

- **Website:** a function `relatedProblems(r)` in the inline search
  port (and mirrored in repo `search.js` if the builder touches it —
  the function is display logic, so the inline port is the primary
  home; mirror it in `search.js` only if `search.js` gains a related
  export the probes can assert on, see §6). Input: the search result
  object `r` (`r.category`, `r.sub`, the query string). Output: an
  array of at most 4 `{q, t, cat, count}` objects — `q` the tile query,
  `t` the tile title, `cat` the tile category, `count` the genuine-match
  count for that tile's query (computed by running the tile query
  through `search()`; see §2's empty-exclusion rule).
- **App:** a function `relatedProblems(result: SearchResult, query:
  string)` in `client/src/search.ts`, same inputs/outputs, using
  `searchTools()` for the genuine-count check. `ResultsSection` calls
  it with the current `SearchResult`.
- The adjacency table (Rule 2) is a **named constant** in both
  codebases (`RELATED_NEIGHBOUR: Record<Category, {q, t}>`), not
  literals scattered through render code. Changing a neighbour is one
  constant edit.
- The tile list is the **single source**: both functions read the same
  `NICHE_TILES` (website) / category-tile list (app — the app has its
  own tile/category data; verify live what it is called and reuse it,
  do not duplicate the 20 tiles into a second list). If the homepage
  bento and the related block ever disagree about what the 20 niches
  are, that is a bug — one list, two renderers.

## 4. Placement + rendering

### Website — `renderResults()`
- **Location:** after the "More tools (not yet verified)" section
  (`moreToolsHtml(query)`) and **before** the page footer / next
  homepage section — i.e. at the bottom of the answer, exactly where
  TAAFT puts "Related Tasks" (after the list, before the footer).
  Order inside the answer: rows → whybox → compare toggle (P1-6) →
  show-all (P1-7) → More tools (unverified) → **Related problems** →
  end. If P1-6/P1-7 have not landed, the block still sits after More
  tools — its position does not depend on them.
- **Block:** `<section class="related" aria-label="Related problems">`
  with a mono eyebrow `RELATED PROBLEMS` and a heading `Not quite it?
  Try a neighbouring problem.` (One line, no emoji — the site's voice
  is plain; TAAFT uses 📊, SolveFind does not.)
- **Links:** each link is a tile-style button (reuse the `.tile`
  styling at compact size, or a simple pill row — builder's call,
  record which shipped): the tile title + the category tag
  (`excel → formula` mono, same as rows) + the genuine-match count
  when it is meaningful: `Excel formulas — 12 verified tools`. The
  count is the tile query's genuine-match count from §3 (real, never
  TAAFT's number). When the count is 1, the copy reads "1 verified
  tool". When the count cannot be computed (search error), the link
  shows no count — never a wrong count.
- **Behaviour:** tapping a link runs the tile's query exactly as a
  niche-tile tap does today (`qInput.value = q; runSearch(q, {});
  scroll to #demo`). It is a new search, not a filter on the current
  answer — so `state.compareOpen` / `state.showAllOpen` reset (same
  reset rule as a query change), the URL updates via the existing
  `history.replaceState`, and the Related block re-derives for the new
  answer.
- **Shown only when** the answer has ≥1 genuine match **and** at least
  1 related link survives the §2 exclusions. In the empty state
  (`count === 0`) there is no Related block — an empty answer's
  neighbours are the homepage bento, not a block under an empty
  result. In the Saved view, no Related block.

### App — `ResultsSection`
- **Location:** after the rows container and after the compare
  toggle / show-all button (if landed), before the "Questions,
  answered straight" box. Same bottom-of-answer position as the
  website, adapted to the app's section order.
- **Rendering:** same block (eyebrow, heading, link buttons with
  title + category tag + genuine count), using app idioms
  (Tailwind pills, `onPickSub`-style navigation — tapping a related
  link runs the tile query through the app's normal search path, so
  the route/state updates exactly as a homepage tile tap does).
- **Shown only when** the answer has ≥1 genuine match and ≥1 related
  link survives exclusions. Not in the empty state, not in saved /
  collections views.

### What the block never does
- It never links to a tool, a collection, or an external site. It
  links to SolveFind problems only.
- It never shows a count for a problem it did not compute in this
  session (no cached counts from a previous day, no hardcoded counts).
- It never appears above the answer. It is a bottom-of-answer pivot,
  not a second search box.

## 5. Code changes (exact)

### Website (`site/index.html` — live artifact)
1. Add `RELATED_NEIGHBOUR` constant + `relatedProblems(r)` function
   (next to `NICHE_TILES`); the function runs the tile queries through
   the inline `search()` for the genuine-count / empty-exclusion check.
2. `renderResults()`: append the Related block after
   `moreToolsHtml(query)` when the block is non-empty.
3. Delegated click handler: the existing `[data-niche]` branch already
   handles tile taps — give the related links the same `data-niche`
   attribute with the tile query, so no new handler is needed. (Verify
   live that the `[data-niche]` branch exists and behaves as in the
   repo ~line 714; if live changed it, wire the related links to
   whatever live uses.)
4. CSS: `.related` block + compact link style (reuse `.tile` where it
   fits; add only what it doesn't cover).
5. No change to `search()` ranking, `rowHtml()`, the whybox, or any
   data file.

### App (`client/src/search.ts` + `client/src/App.tsx`)
1. `search.ts`: add `RELATED_NEIGHBOUR` + `relatedProblems(result,
   query)` (uses `searchTools()` for the genuine-count check).
2. `App.tsx` `ResultsSection`: render the block after the rows /
   compare / show-all, before the FAQ box; related-link taps go
   through the app's normal query path.
3. No new route, no new server action, no schema change, no new fetch.

## 6. Acceptance criteria

1. "Excel formula problem" shows up to 4 related links: the other 3
   excel tiles + the research neighbour (`summarise a pdf`); the
   current problem is never among them.
2. Each link's count equals the genuine-match count of running that
   tile's query (verified by running the tile query and comparing);
   no count is copied from TAAFT or hardcoded.
3. A related tile whose query returns an empty answer is excluded
   from the block (test with one of the 4 honest-empty problems as a
   would-be neighbour — it must not appear).
4. Tapping a related link runs a new search for that problem, updates
   the URL, resets compare/show-all state, and re-derives the Related
   block for the new answer.
5. Empty answer: no Related block. Saved view: no Related block.
6. The block shows at most 4 links on every answer, on both surfaces.
7. The homepage bento and the Related block agree on the 20 niches
   (same source list — verified by inspection, not by two lists).
8. New probes (website `probe-verify.js`, if `relatedProblems` is
   mirrored in `search.js`): the Excel answer's related set is the 3
   other excel tiles + the research neighbour; the current query is
   excluded; an empty-answer tile is excluded. If the builder keeps
   `relatedProblems` inline-only, the same assertions run as live
   browser checks instead — record which one shipped.
9. Probe suite `node probe-verify.js` still passes (ranking untouched).
   `bun run typecheck` passes.
10. 390px audit clean with the block rendered (links wrap, 0px
    overflow).

## 7. Open questions / risks for the parent

- **P0-1 intents without a category** get no Related block (§2). If
  the owner wants trip/language/CRM/email answers to have related
  links, their category assignment (P0-1 follow-up) has to land first.
- **Neighbour choice (Rule 2)** is the brief's judgement call
  (workflow adjacency). If the owner wants different neighbours, it is
  one constant — but the current table should be confirmed, not
  silently re-picked at build time.
- **Per-tile genuine-count cost:** up to 4 extra in-memory searches
  per answer. The brief assumes this is negligible (synchronous,
  catalog already loaded). If the builder measures otherwise, session
  caching is the fallback — record the measurement in the build report.
- **Counts on links:** TAAFT shows counts ("Excel formulas 16").
  This brief shows SolveFind's own genuine counts. If the owner
  prefers no counts on the links (cleaner), removing them is one line
  — but the honest count is the default.
