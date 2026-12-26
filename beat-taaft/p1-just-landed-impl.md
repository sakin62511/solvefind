# P1-5 — "Just Landed" feed — IMPLEMENTATION BRIEF

**Spec:** `p1-just-landed-spec.md` (this folder). **Analysis context:**
`analysis-2026-12-26.md` §2 (current website/app state), §4 item 5.
**Status:** SPEC ONLY before this brief. No artifact edited by this brief.
**Applies to:** website artifact `solvefind` first, then app artifact `solvefind-app`
(home view). Repo file `just-landed.json` is shared by both surfaces.

---

## 1. Grounding — repo vs live (read before touching anything)

The builder sees the live code; live is the source of truth. The repo copies
below were read 26 Dec ~21:31 and may differ from live.

- **Website repo copy:** `~/workspace/solvefind/site/index.html` (HEAD `d45682d`,
  modified 26 Dec 14:28). It **predates** the fix round (26 Dec 20:56–21:03
  website / 21:29 app), which changed search routing/intents and cosmetics on
  both live artifacts. It also reportedly predates the trust-strip guard,
  the placeholder fix and the typeDemo removal — **but the repo file as read
  already contains** `refreshTrustStats()` / the count-up fresh `data-count`
  read, the placeholder `Type your problem… e.g. Excel formula problem`, and
  the full `typeDemo()` + boot call. Reconcile, do not re-add: if live removed
  typeDemo, do **not** reintroduce it; if live changed the placeholder, keep
  the live text. Section anchors below are repo anchors — verify each one
  exists live with the same id before editing.
- **Website counts (26 Dec 2026, do NOT hardcode into the UI):** 35,111 unique
  tools · 687 verified alive · 34,424 not yet verified · 79 actually free.
  The trust strip computes these from the catalog; the feed must not hardcode
  any count.
- **App repo source:** `~/workspace/ts-spaces/solvefind-app/client/src/App.tsx`
  (modified 26 Dec 15:01) and `client/src/search.ts` (15:00). Live app state
  per parent context: 35,171 rows, **676 active** after fix-round migration
  0011 (the website has 687 verified alive — the app is 11 rows behind).
  Anchor names below (`ResultsSection`, `ToolCard`, `TrustStrip`, home branch)
  are repo names; verify live before editing.
- **First liveness run:** 27 Dec ~04:10 (app `refreshLiveness` daily batch).
  Until it runs, there is no flip event anywhere — the feed ships with the
  honest empty state (see §4).

## 2. Placement

### Website
New section **directly under the demo/results section, above the niches
section**, inside `<main class="wrap">`:

- Repo anchor: `</section>` closing `<section class="demo" id="demo">`
  (which contains `#resultsArea`), followed by
  `<section class="block" id="niches">`.
- Insert `<section class="block" id="just-landed">` between them.
- It is a **homepage section, not part of `#resultsArea`**: `renderResults()`
  replaces only `#resultsArea` innerHTML, so searches, votes, filters and
  sorts never touch the feed. It renders on every load, including `?q=`
  deep links.
- **Renumber the guided sequence.** Repo numbering today: niches `01`,
  why `02`, methodology `03`, community `04`. With Just Landed inserted,
  the sequence becomes: Just Landed `01`, niches `02`, why `03`,
  methodology `04`, community `05`. Update the `<span class="num">` in all
  four existing sections. The `#methodology` anchor id stays unchanged
  (the topbar "How we verify" link still works). If live renumbered or
  reordered sections in the fix round, follow live and renumber from
  whatever live shows.

### App (home view only)
- In `App.tsx`, home branch (`else` at the end of the route chain): after the
  `{submitted ? <ResultsSection …/> : <section aria-label="Live demo …">…}`
  block and **before** `<TrustStrip counts={counts} />`. That mirrors the
  website order (feed under demo/results, above Categories `01`).
- Home view only. Do **not** add the feed to solve / search / category /
  tool / collections / saved views.

## 3. Data — `just-landed.json` (flip events, never a date sort)

### File
New repo file: `~/workspace/solvefind/just-landed.json` (repo root, next to
`tools.json` / `tools-extended.json`). It is deployed with the site and
fetched like `tools-extended.json` (see §5). Ship it from day one with an
empty entries array so the fetch succeeds before the first flip:

```json
{
  "generated": "2026-12-26T21:30:00+06:00",
  "nextRun": "2026-12-27T04:10:00+06:00",
  "entries": []
}
```

### Entry format (one entry per verification flip)

```json
{
  "name": "Example Tool",
  "url": "https://example.com/",
  "category": "excel",
  "sub": "formula",
  "desc": "Original one-line description, copied from the catalog record — never rewritten for the feed.",
  "flippedDate": "2026-12-27",
  "checkedDate": "2026-12-27"
}
```

| Field | Meaning |
|---|---|
| `name`, `url`, `category`, `sub`, `desc` | Copied verbatim from the catalog record at flip time. `desc` is the tool's existing original one-liner — no new copy is written for the feed. |
| `flippedDate` | `YYYY-MM-DD` — the date the tool's `verified` flag changed false→true (liveness-run date or promotion-commit date). This is the date shown as the flip date. |
| `checkedDate` | `YYYY-MM-DD` — the date of the successful alive check that caused the flip. Usually the same as `flippedDate`; kept separate because a hand promotion can flip a tool whose check date is earlier. This is the date shown in the "✓ Verified alive" line. |
| `generated` | Timestamp the file was last written (informational only). |
| `nextRun` | ISO timestamp of the next scheduled liveness run. Drives the empty-state copy (§4). Updated by each run. |

### Rules
- **Max 5 entries, newest first** (by `flippedDate`; ties keep insertion
  order, newest first). When a 6th flip arrives, drop the oldest entry —
  it stays verified in the catalog, it just leaves the feed.
- **Never backfill.** Entries are only flips that happened after this feed
  shipped. The 687 currently-verified tools share one checked date
  (26 Dec 2026) and none of them is a flip — none appears in the feed.
- **Dates are ISO `YYYY-MM-DD` in the file; render as "27 Dec 2026".**
  Add a small formatter (`fmtDate("2026-12-27") → "27 Dec 2026"`) at the
  render site. Repo check: `site/index.html` `rowHtml()` renders
  `t.checked` raw — verify live whether `checked` is stored/displayed as
  `2026-12-26` or `26 Dec 2026` and make the feed's dates match the rows'
  format exactly.

### Who writes it (update mechanism)
The file is **never written by the live site or the live app at runtime**.
It is a repo file, updated by the same commit that flips the flag:

1. **Liveness runs.** Each run (app `refreshLiveness` daily batch, first run
   27 Dec ~04:10; website verification runs — `verify.py` /
   `reverify_unverified.py` in the repo root) records which tools flipped
   false→true in its run output/summary. The run's commit step then updates
   `just-landed.json`: prepend the new flips (newest first), trim to 5,
   update `generated` and `nextRun`. The flip entries and the catalog
   change land in the **same commit**.
2. **Promotion commits.** Any commit that flips a tool's `verified` flag
   false→true by hand (P0-1 coverage promotions, admin "Restore to
   catalog" / add-tool actions) **must** add that tool's entry to
   `just-landed.json` in the same commit. No promotion commit without its
   feed entry.
3. **The app cannot write to the repo.** The app's liveness run surfaces
   its flips in the admin overview summary (`lastLivenessSummary`); the
   coordinator/agent applies the repo commit from that summary. Do not add
   a server action that writes `just-landed.json` — there is no repo write
   path from the app.
4. **Demotions do not create entries.** A tool flipping true→false (dead
   link) is a P0-2 ledger event, not a Just Landed event. Never add a
   demoted tool to this file.

## 4. Card contents + empty state

### Card (same honesty as Verified-5 rows, smaller)
Each entry renders as one compact card:

- **Name** — website: a `<button data-detail="<url>">` opening the existing
  detail modal, exactly like `rowHtml()` names; app: a button going to
  `#/tools/<slug>` when the tool is found in the catalog (see §6 fallback),
  otherwise a plain link to the tool URL. Never a dead modal button.
- **Category tag** — website: the same mono `category → sub` tag the rows
  show (`<span class="mono">excel → formula</span>`); app: the
  `CATEGORIES[category].label · sub` label the cards show.
- **Original one-line desc** — from the entry's `desc` field, escaped
  (`esc()` on the website).
- **Flip date** — a mono eyebrow per card, e.g. `NEW — VERIFIED 27 DEC 2026`
  (from `flippedDate`).
- **Alive line** — `✓ Verified alive — checked 27 Dec 2026` (from
  `checkedDate`, same badge treatment as the rows: website
  `<span class="badge alive">`, app the `TrustLines` one-line form /
  `prettyDate()`).
- **Visit tool** — direct link to the entry URL (`target="_blank"`,
  `rel="noopener"` on the website; same on the app). No redirect, no
  tracking.
- **No votes on feed cards.** Votes live on results only (per spec).
- Reuse the existing row/card CSS where it fits; add a compact
  `.landed` / `.landed-card` style only for what the rows don't cover
  (no rank number, tighter padding). Do not restyle the Verified-5 rows
  to match the feed — the feed matches the rows, not the other way round.

### Empty state (honest, not fabricated) — exact copy
Until the first flip, the section shows:

> **No new verifications yet — the next daily batch lands 27 Dec ~04:10.
> Newly verified tools appear here first.**

- The date/time in that sentence comes from the file's `nextRun` field,
  formatted the same way ("27 Dec ~04:10"), so the copy stays true after
  the first run passes with zero flips: it then reads "…lands tomorrow
  ~04:10" (compute "tomorrow" from `nextRun` when `nextRun` is in the
  past — do not leave "27 Dec" on screen on 28 Dec).
- Never fill the empty state with old tools, "coming soon" tools, or
  unverified tools to make the feed look full.

## 5. Website implementation

- **Fetch — background, never blocking first paint.** Reuse the exact
  pattern `loadExtended()` uses:
  `fetchJson(['just-landed.json', REPO_RAW+'just-landed.json'])` where
  `REPO_RAW = "https://raw.githubusercontent.com/sakin62511/solvefind/main/"`.
  New `loadJustLanded()`, called fire-and-forget from `loadData()` next to
  `loadExtended()` — never awaited before the Verified-5 renders.
- **Last-known guard (same pattern as the trust strip).** Cache the last
  successful fetch in `localStorage` under `solvefind-just-landed-v1`
  (the parsed JSON + a fetched-at timestamp). On fetch failure, render
  from the cache. If there is no cache and the fetch fails, show the
  empty state — never an error box, never a broken section. A 404 (file
  missing) is treated the same as an empty entries array.
- **No catalog-membership guard.** Render cards from the JSON entry fields
  alone. Do **not** skip an entry because its URL is not (yet) in the
  inlined `TOOLS` array: the artifact inlines `tools.json` at build time
  while `just-landed.json` is fetched live, so a flip can legitimately
  reach the feed before the next artifact rebuild. The only catalog lookup
  is for the modal link (name button): look the tool up by canonical URL
  (the existing `canonicalUrl()` rule — lowercase host+path, no `www`, no
  trailing slash, no query/fragment); if found, the name opens the modal;
  if not found, the name is a plain link to the tool URL.
- **Section header.** Repo `.sec-head` pattern:
  `<span class="num">01</span><h2>Just landed — newly verified</h2>`
  with the right-aligned sub `Newly verified tools appear here first.`
- **Reduced motion / perf:** no animation beyond the existing `.rise` /
  `.fadein` utilities if used; the fetch adds one small JSON request
  (a few KB) in the background — it must not regress the homepage weight
  budget discussion in P1-12.

## 6. App implementation (home view)

- New component `JustLanded({ tools }: { tools: Tool[] })` in `App.tsx`,
  placed per §2 (home branch, after demo/results, before `TrustStrip`).
- **Fetch:** on home mount, background-fetch the same file from the raw
  repo URL
  `https://raw.githubusercontent.com/sakin62511/solvefind/main/just-landed.json`
  (the app has no relative copy). Cache the last successful fetch in
  `localStorage` under `sf-just-landed-v1`; render from cache when offline
  (the app already has an `offline` flag + IndexedDB catalog cache — the
  feed follows the same best-effort pattern) or when the fetch fails. No
  cache + failed fetch → empty state.
- **Tool lookup + the catalog-lag fallback (required, not optional).**
  Match each entry URL against the loaded catalog by canonical URL
  (same rule as the website: lowercase host+path, strip `www`, trailing
  slash, query/fragment). The app catalog is behind the website's (676
  active vs 687 verified alive), so a flipped tool may not be in the app
  catalog yet: in that case render the card from the JSON fields alone
  with a direct Visit link and **no** tool-page link. Never hide the card
  because the lookup missed.
- **Card contents:** same as §4, using app idioms: name → `#/tools/<slug>`
  when found; category label from `CATEGORIES`; desc; flip-date eyebrow;
  alive line `✓ Verified alive — checked {prettyDate(entry.checkedDate)}`
  (reuse `prettyDate()` from `search.ts` — it takes `YYYY-MM-DD`);
  Visit button (direct URL). Same empty-state copy as §4, with `nextRun`
  from the file.
- **No new server action, no schema change, no migration.** The feed is a
  client-side fetch of a static file, like the website.

## 7. Acceptance criteria (from the spec + this brief)

1. After the first liveness run with ≥1 newly-verified tool, the feed shows
   it with the correct flip date (`flippedDate`) and checked date.
2. With 0 flips, the feed shows the empty state with the exact copy in §4
   (date from `nextRun`, never a stale date).
3. With the JSON fetch blocked, the feed shows the last-known entries
   (localStorage cache) — same guard pattern as the trust strip.
4. With 6 flips in the file, only the 5 newest render (oldest dropped).
5. No entry ever appears for a tool that was already verified before this
   feed shipped (no backfill — verified by inspection: the file contains
   only post-ship flips).
6. Section sits directly under demo/results and above niches/Categories on
   both surfaces; the guided-sequence numbers run 01–05 on the website
   with no duplicate or skipped number.
7. 390px audit: 0px horizontal overflow with the feed rendered (empty and
   filled states).
8. First paint is not blocked by the feed fetch (Verified-5 renders from
   the inlined catalog / cached catalog before the feed arrives).

## 8. Open questions / risks for the parent

- **Who commits `just-landed.json` after each liveness run?** This brief
  assumes the coordinator/agent applies the repo commit from the run
  output. If the owner wants it fully automatic, that needs a repo-write
  mechanism that does not exist today — flag, do not build it silently.
- **Empty-state date after 27 Dec:** §4 makes the date data-driven via
  `nextRun`. If the liveness run stops updating `nextRun`, the copy goes
  stale — the run's commit checklist should include it.
- **App catalog lag (676 vs 687):** the §6 fallback covers it for the feed,
  but the same lag affects the app's Verified-5s generally — out of scope
  here, noted only.
