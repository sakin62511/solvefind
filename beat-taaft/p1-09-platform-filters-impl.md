# P1-9 — Integration / platform filters — IMPLEMENTATION BRIEF

**Spec:** `analysis-2026-12-26.md` §4 item 9. **Analysis context:** §1
(TAAFT platform filters: Agents, GPT, iOS, Android, Chrome, APIs,
Telegram, Mini Tools), §3 row 12 (SolveFind: none).
**Status:** SPEC ONLY before this brief. No artifact edited by this brief.
**Applies to:** catalog schema first (`tools.json` + app `tools` table),
then website search/filter UI, then app `search.ts` + results UI.
**Ordering rule (from the analysis): add the field to the catalog schema
before further expansion, not after** — P0-1 coverage promotions must
populate it from day one, or the filter ships empty for every new tool.

---

## 1. Grounding — repo vs live (read before touching anything)

The builder sees the live code; live is the source of truth. The repo copies
below were read 26 Dec ~22:10 and may differ from live.

- **Website repo copy:** `~/workspace/solvefind/site/index.html` (HEAD
  `d45682d`, modified 26 Dec 14:28) — predates the fix round, trust-strip
  guard, placeholder fix, typeDemo removal. Anchors below are repo
  anchors; verify live. Do not reintroduce `typeDemo()`.
- **Catalog record today** (verified in `tools.json`, 26 Dec): fields
  are `name, url, category, sub, free, desc, best, limits, steps,
  source, checked, http, checked_at, verified, verified_via`. There is
  **no platform/integration field anywhere** — nothing to migrate, but
  also nothing to backfill from. Every value in the new field must be
  populated by evidence (§3), which means the filter starts sparse and
  fills as tools are (re-)read.
- **App schema today** (`server/src/schema.ts`): `tools` table has
  `slug, name, url, domain, category, sub, free, desc, best, limits,
  steps, source, status, httpStatus, aliveCheckedAt, pricingCheckedAt,
  pricingMonitoredAt, pricingHash, lastCheckAt, reviewReason,
  reviewSince, createdAt, updatedAt`. No platform field. The app's
  `CATEGORIES` enum is the 5 categories only.
- **Current filters:** website — Actually-free toggle, price chips
  (All / Actually free / Paid / Pricing not verified), sort Best match /
  Most voted. App — pricing chips, sort, bottom-sheet filters. Neither
  surface has any platform facet. The new facet is additive: it composes
  with the existing price chips and sort (AND logic, §5).
- **Counts (26 Dec 2026, do NOT hardcode):** 733 verified alive on the
  website after the P0-1 promotion (commit `91a350a`); 722 active
  expected in the app after migration 0012. The filter's per-value
  counts are computed at runtime from the catalog, never hardcoded.

## 2. Schema addition — the `platforms` field

### Website — `tools.json` (per tool, additive, nullable)
| Field | Type | Meaning |
|---|---|---|
| `platforms` | array of strings, or `null` | The platforms/integrations this tool **verifiably** works with. `null` = not yet checked (unknown). `[]` = checked, and no listed platform applies (e.g. a pure web app with no integration). Never omit the key silently — a missing key on a verified tool is treated as `null` (unknown), same as P0-3's "missing date = no evidence" rule. |
| `platformsCheckedAt` | `YYYY-MM-DD` or `null` | Date the platform evidence was last read. `null` iff `platforms === null`. Set only by a platform read (§3); never copied from liveness `checked`. |

### App — `server/src/schema.ts` (new columns + migration)
- `platforms`: `text("platforms")` — JSON array of strings, nullable.
  Same semantics as the website field.
- `platformsCheckedAt`: `text("platforms_checked_at")` — `YYYY-MM-DD`,
  nullable.
- New migration (next number after 0012). `seedCatalog` maps the new
  fields from the seed record (null when absent). `adminUpdateTool` /
  `adminAddTool` accept and stamp them alongside the other verdicts.
  `toOut()` in `actions.ts` includes both fields in the tool payload
  (so the client can filter without a second fetch).

### The value vocabulary — closed list, no free text
The facet values are a **closed enum**. Free-text platform names would
fragment the filter ("Gmail" vs "gmail" vs "Google Mail"). The initial
vocabulary (chosen to cover what TAAFT filters and what SolveFind's
tools actually do):

| Value | Label shown | Meaning |
|---|---|---|
| `web` | Web app | Runs in the browser, no install. (Most tools. Shown as a filter value only when it is meaningful — see §5 note.) |
| `chrome` | Chrome extension | A Chrome (or Chromium) extension exists on the vendor's site / Chrome Web Store. |
| `gmail` | Works with Gmail | A Gmail add-on / integration is documented by the vendor. |
| `slack` | Works with Slack | A Slack app / integration is documented by the vendor. |
| `api` | API available | The vendor documents a public API. |
| `ios` | iOS app | An iOS app exists (App Store link on the vendor's site). |
| `android` | Android app | An Android app exists (Google Play link on the vendor's site). |
| `zapier` | Works with Zapier | A Zapier integration is documented by the vendor. |
| `excel` | Excel add-in | An Excel / Microsoft 365 add-in is documented by the vendor. (Distinct from the `excel` *category* — a spreadsheet tool that ships as an add-in.) |

- **Do not copy TAAFT's list wholesale:** TAAFT has Agents, GPT,
  Telegram, Mini Tools. Those are TAAFT product lines, not platforms.
  SolveFind's list is platforms/integrations only. If a future category
  needs a value (e.g. `telegram`), it is added to the enum by a schema
  change with evidence for at least one tool — never added speculatively.
- A tool may carry **multiple** values (`["web", "api", "slack"]`).
  The filter is OR within the facet (a tool matching any selected
  platform passes) and AND across facets (platform AND price AND query).
- `web` is the default truth for almost every tool, so it is **not**
  a filter chip by default (filtering to "web app" would return nearly
  everything and teach the visitor nothing). It exists in the data so a
  future "no install needed" affordance can use it, and it is shown on
  the tool detail (see §6). The filter chips are the other eight values.
  If the builder disagrees, the change is one line in the chip list —
  flag it in the build report, do not silently add a near-useless chip.

## 3. Population — only from verifiable evidence, never guessed

This is the honesty core of the brief. A platform value is a **claim
about the vendor's product**. It may only be set from one of these
sources, in this order of strength:

1. **The vendor's own site** — a "Works with" / integrations page, a
   Chrome Web Store / App Store / Google Play badge linked from the
   vendor's site, an API docs link (`/docs`, `/developers`, `/api`),
   a Gmail/Slack/Zapier listing linked from the vendor's site.
   Record the evidence URL in the read log (see below).
2. **The vendor's listing on the integration's own directory** — e.g.
   the Slack App Directory, Zapier's app page, the Chrome Web Store —
   **only when reached from the vendor's site or when the listing names
   the vendor's exact product**. A same-named listing for a different
   product is not evidence.
3. **The tool's own page loading and showing the integration** (browser
   read) — e.g. the vendor homepage shows a "Get it for Slack" button.

**Forbidden sources (never):**
- Guessing from the tool's name or category ("it's a spreadsheet tool,
  so it must have an Excel add-in").
- Guessing from what competitors do.
- TAAFT's platform filter values for the same tool (do-not-copy list,
  analysis §5 — never copy TAAFT data).
- An LLM's prior knowledge of the tool. A read is a read: fetch the
  vendor page, in this run, and record what it shows.

### Read log (repo, audit trail — same pattern as P0-3 pricing reads)
- New repo file per run: `platform-reads-YYYY-MM-DD.json`. Entry:
  `{name, url, category, sub, platforms, platformsCheckedAt,
  evidenceUrl, method, note}`. `method` is `curl` or `browser` (same
  vocabulary as the pricing reads). `evidenceUrl` is the exact vendor
  page the value was read from.
- The first population run covers the **Verified-5 canonical tools
  first** (the tools visitors actually see), then the rest of the
  verified catalog in the same run. A tool not yet read keeps
  `platforms: null` — the filter simply has no evidence for it yet.
- **Staleness:** there is no 7-day rule like P0-3 pricing (a Chrome
  extension does not disappear weekly). A platform value stands until
  a re-read contradicts it or a liveness run finds the tool dead
  (demotion clears the row from results, which removes it from the
  filter counts automatically). Re-read on: a user "Report dead link"
  (P1-14) that mentions the integration, or a pricing re-read that
  happens to see the integrations page change. No separate cadence.

## 4. Filter UI — both surfaces

### Website
- **Placement:** a second chip row under the existing price chips in
  the results toolbar (`renderResults()`), labelled with a mono
  eyebrow `WORKS WITH`. It appears **only when the current result set
  has at least one tool with a non-null `platforms` value** — with
  0 populated tools the row is hidden entirely (no empty facet).
- **Chips:** one pill per value present in the current result set
  (not the whole catalog — a chip for a platform no result has is a
  dead end). Each chip shows the label + the count in the current
  result set, e.g. `API (3)`. Counts are real, computed from the
  result set after the price filter, before the platform filter.
- **Behaviour:** multi-select (toggle each chip). Selected chips are
  OR within the facet. Selecting a platform never changes the query,
  the sort, or the price chips. Clearing the query clears the platform
  selection (same reset rule as the price filter in `runSearch()`).
- **Empty result:** if the platform selection leaves 0 tools, the
  results area shows the honest empty copy (same pattern as the
  no-match state): "No verified tool in this answer works with
  <labels>. Try clearing the filter." — with a one-tap "Clear filter"
  button. Never silently fall back to unfiltered results.
- **The filter must not change the Verified-5 selection.** Like the
  price chips, it is a **post-filter** on `r.results` (and on
  `r.allGenuine` per P1-7 §3 — the same `applyPriceFilter` pattern:
  the platform filter applies to both, and the P1-7 button count N is
  the post-platform-filter genuine count). It never re-runs `search()`
  and never promotes a tool into the answer.

### App
- **Placement:** the same facet inside the bottom-sheet filters
  (where the pricing chips live) **and** as a chip row under the
  results toolbar on desktop widths — mirror whichever surface the
  builder can reach first, but both placements must exist before the
  build is reported done; a facet hidden in a bottom sheet only is
  half-shipped on desktop.
- **Behaviour:** identical semantics (multi-select, OR within facet,
  AND with pricing + query, empty-state copy with a clear button).
  The app's `searchTools` takes the platform filter as a **pool-level**
  option (same as the app's pricing filter — see P1-7 §3 asymmetry
  note): `opts.platforms?: string[]`, applied in the `pool` filter
  before scoring, so `allGenuine` is automatically restricted. The
  website's post-filter and the app's pool-level filter give the same
  visible result; note the asymmetry in the build report so a future
  reader doesn't "fix" it.
- **Counts on chips:** same rule — counts from the current result set
  (post-pricing, pre-platform).

### What a filter value never does
- It never adds a tool to the Verified-5. It never changes a tool's
  rank. It never changes a badge. It is a facet on the answer, not a
  second ranking.

## 5. Code changes (exact)

### Schema / data (do first)
1. `tools.json`: add `platforms` (array or `null`) +
   `platformsCheckedAt` (`YYYY-MM-DD` or `null`) to every verified
   tool record as they are read. Unread tools keep both `null`.
   Add the two fields to the repo's catalog documentation
   (`BUILD_SPEC.md` or the schema note the coordinator points to) so
   the next expansion run knows the fields exist.
2. App `server/src/schema.ts`: add `platforms` (JSON text, nullable)
   + `platformsCheckedAt` (text, nullable); new migration (next after
   0012); `seedCatalog` maps them; `adminUpdateTool`/`adminAddTool`
   accept them; `toOut()` exposes them.
3. App `client/src/search.ts`: add `opts.platforms` pool filter;
   `SearchResult` unchanged (the filter restricts the pool, it does
   not add a field).
4. Website `search.js` + inline port: no change to `search()` itself
   (the filter is post-filter). Add `applyPlatformFilter(r, selected)`
   next to `applyPriceFilter`, filtering `r.results` and `r.allGenuine`
   (if P1-7 landed) by the same rule.

### Website (`site/index.html` — live artifact)
1. `renderResults()`: platform chip row under the price chips
   (hidden when no result has platforms data); chip counts from the
   post-price result set.
2. `state`: add `platforms: []` (selected values); reset in
   `runSearch()` on query change; preserved across sort/price/vote
   re-renders (same rule as `state.compareOpen` / `state.showAllOpen`).
3. Delegated click handler: add a `[data-platform]` branch toggling
   the value and re-rendering via the same path `runSearch` uses.
4. Empty-filter state copy (§4) + "Clear filter" button.
5. Tool detail modal: add a "Works with" line listing the tool's
   platforms as text (labels, not chips) when `platforms` is non-null
   and non-empty; omit the line entirely when `null` (unknown is
   omitted, never shown as "—" or "None").

### App (`client/src/App.tsx` + `client/src/search.ts`)
1. `search.ts`: `opts.platforms` pool filter (§4).
2. `App.tsx` `ResultsSection`: platform chip row (desktop) + bottom-
   sheet facet; chip counts; empty-filter state; modal/tool page
   "Works with" line (same omit-when-unknown rule).
3. No new server action. `getCatalog` already returns the tool rows;
   `toOut()` gains the two new fields (§5 schema).

## 6. Acceptance criteria

1. Schema: `platforms` + `platformsCheckedAt` exist in `tools.json`
   records that have been read, and in the app table after the
   migration; `bun run typecheck` passes.
2. With 0 tools populated, no platform chip row appears on either
   surface (no empty facet).
3. With the canonical Verified-5 tools populated, the chips appear
   with real counts; selecting `API` leaves only tools whose
   `platforms` includes `api`; the count on the chip matches the rows.
4. Selecting two platforms is OR (a tool with either passes);
   combining a platform chip with the Actually-free chip is AND.
5. A tool with `platforms: null` never appears as matching any
   platform filter, and its detail modal shows no "Works with" line.
6. The filter never changes the top-5 selection or order (probe
   suite `node probe-verify.js` still passes; top 5 identical
   before/after with no platform selected).
7. The P1-7 button count N reflects the platform-filtered genuine
   count when both features are live.
8. Empty-filter state shows the honest copy + working "Clear filter".
9. Read log: `platform-reads-YYYY-MM-DD.json` exists for the first
   population run, with an `evidenceUrl` per tool. No value in
   `tools.json` lacks a log entry.
10. 390px audit clean with the chip row rendered (chips wrap, no
    horizontal overflow).

## 7. Open questions / risks for the parent

- **Sparse start:** the filter is only as good as the population run.
  Until the run covers the catalog, most tools show no platform data
  and the chips will be thin. That is honest but visibly sparse — the
  first run should prioritise the canonical Verified-5s so the facet
  is useful on the answers visitors actually see.
- **`web` as a chip:** this brief keeps it out of the chip row (§2).
  If the owner wants a "Web app" chip, it is one line — but it would
  return nearly everything, so the brief defaults it off.
- **TAAFT's other filter values** (Agents, GPT, Telegram, Mini Tools)
  are deliberately not copied — they are TAAFT product lines. If the
  owner wants any of them as SolveFind facets, that needs its own
  evidence rule, not a copy.
- **Population cost:** every value needs a vendor-page read. The first
  run is agent work, not automated — same cost class as the P0-3
  weekly pricing read. No automated scraping of vendor pages is
  proposed here.
