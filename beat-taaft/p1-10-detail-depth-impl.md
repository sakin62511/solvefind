# P1-10 — Tool detail depth, verifiable metadata only — IMPLEMENTATION BRIEF

**Spec:** `analysis-2026-12-26.md` §4 item 10. **Analysis context:** §1
(TAAFT card contents: version, country, release age, pricing amounts,
view/save counts, star rating, video demo, comment snippet), §3 row 13
(SolveFind deeper on how-to, TAAFT wider on metadata), §5 do-not-copy
list (no star ratings without verified reviews; never copy TAAFT data).
**Status:** SPEC ONLY before this brief. No artifact edited by this brief.
**Applies to:** website detail modal + tool rows, app tool page
(`#/tools/<slug>`) + `ToolCard`, catalog schema where a new field is
needed. **Pricing amounts only from dated vendor-page reads** (P0-3
rules) — never from memory, never from TAAFT.

---

## 1. Grounding — repo vs live (read before touching anything)

The builder sees the live code; live is the source of truth. The repo copies
below were read 26 Dec ~22:10 and may differ from live.

- **Website repo copy:** `~/workspace/solvefind/site/index.html` (HEAD
  `d45682d`, modified 26 Dec 14:28) — predates the fix round, trust-strip
  guard, placeholder fix, typeDemo removal. Anchors below are repo
  anchors; verify live. Do not reintroduce `typeDemo()`.
- **What a SolveFind card shows today:** rank, name, desc, "Best for",
  free badge (P0-3 dated read), verified-alive badge + checked date,
  Visit tool (direct link), vote, save, expandable steps, limits. The
  detail modal adds the verification paragraph. That is the how-to
  depth TAAFT lacks — P1-10 adds *metadata* depth, it does not replace
  the how-to.
- **What the catalog already has (verified in `tools.json`):** `name,
  url, category, sub, free, desc, best, limits, steps, source, checked,
  http, checked_at, verified, verified_via`, plus (P0-3) `pricingCheckedAt`
  / `pricingUrl` on priced tools. The app adds `pricingHash`,
  `pricingMonitoredAt`, `reviewReason`, `reviewSince`.
- **The upstream dataset has more fields — do not import them blindly.**
  `schema.json` (the 16k-tool source parquet) lists columns including
  `Year Founded`, `Country`, `industry`, `technologies`, `Short
  Description`. Those values are **dataset claims, not verified reads**.
  They may be used only as *leads* for a verification read (§3) — never
  rendered as fact on the strength of the dataset alone. If the dataset
  says "USA, founded 2021" and no read confirms it, the field is
  omitted, not shown.
- **Counts (26 Dec 2026, do NOT hardcode):** 733 verified alive on the
  website after the P0-1 promotion (commit `91a350a`); 722 active
  expected in the app after migration 0012. Votes/saves are 0 everywhere.

## 2. Field list — what is shown, where it comes from, what happens when unknown

Every field below is **optional on the record and omitted in the UI when
unknown**. Omission is the only unknown-state. Never render "—",
"Unknown", "N/A", or a guessed value.

### A. Fields that already exist — surface them (no new data work)

| Field | Source (already in the catalog) | Where it appears |
|---|---|---|
| Verified-alive date | `checked` (website) / `aliveCheckedAt` (app) | Already on cards. **Add to the detail modal / tool page as a full line** if not there already: "✓ Verified alive — checked 26 Dec 2026 (HTTP 200, curl)". The `http` status and `verified_via` (curl/browser) are evidence — show them in the modal, not on the card. |
| Free/paid verdict + read date | `free` + `pricingCheckedAt` + `pricingUrl` (P0-3) | Already on cards. **Add to the modal/tool page:** "Free tier read on <pricingUrl> on <date>" (P0-3 §3). |
| Category + sub | `category` / `sub` | Already on cards. Unchanged. |

### B. New fields — each needs its own evidence rule (§3)

| Field | Type | Source of truth | Shown as |
|---|---|---|---|
| `releasedAt` | `YYYY-MM-DD` or `YYYY-MM` or `null` | Vendor's own site (about page, changelog, press page, app-store listing reached from the vendor) — the date the tool/product first launched. Month precision is acceptable when only the month is published (`2023-04`). Never a year alone if the month is published; never a date from a third-party directory. | "Released Apr 2023" in the modal/tool page. Release *age* ("3y ago") is computed from `releasedAt` at render time, never stored — so it never goes stale. |
| `version` | string or `null` | Vendor's own site / changelog / app-store listing — the current public version the vendor displays. Only when the vendor publishes one. A version seen on a third-party directory is not evidence. | "Version 2.4.1" in the modal/tool page. No version shown when the vendor does not publish one (most web apps don't — that is normal, not a gap). |
| `country` | ISO country code + display name, or `null` | Vendor's own site (about/contact page, footer address, terms) — where the company is based. A `.com` domain is not a country. A founder's nationality is not the company's country. | "Based in United States" in the modal/tool page. |
| `priceFrom` | `{amount, currency, period, readAt, readUrl}` or `null` | **P0-3 rules only:** a dated vendor-page read of the vendor's own pricing page, recorded in `pricing-reads-YYYY-MM-DD.json`. `amount` is the lowest paid plan's starting price (e.g. `19`, `USD`, `month`). `readAt` / `readUrl` are the P0-3 `pricingCheckedAt` / `pricingUrl` for that tool. | "From $19/mo — read on <url> on <date>" in the modal/tool page. **Never on the card** until the P0-3 staleness rule is applied to it: if `pricingCheckedAt` is > 7 days old, the amount is hidden and the badge falls back to the P0-3 stale state. A price amount without a fresh dated read is worse than no amount. |
| `viewCount` / `saveCount` | integers or `null` | **SolveFind's own counts only.** `saveCount` is the app's server `save_count` (P0-4 system) — real saves by real visitors. `viewCount` does **not exist yet**: there is no view tracking on either surface (no trackers, by design). Until a privacy-respecting view count exists, no view count is shown anywhere. **Never copy TAAFT's view counts** — they are TAAFT's data, and the do-not-copy list forbids it. | "Saved by N visitors" (app server count; website via the P0-4 counts fetch when live, else omitted). No view count until §4 lands it honestly. |

### C. Deliberately NOT built (do-not-copy / no-evidence)

- **Star ratings.** No verified reviews exist. A star rating without
  verified reviews is fabrication (analysis §5). Never add a star
  row, never compute stars from votes (votes are not reviews).
- **Video demos / comment snippets.** TAAFT's embeds are third-party
  content SolveFind does not have and cannot verify. Out of scope.
- **"Users" / "MRR" / funding / employee counts.** No verifiable source
  on the vendor's own site in the general case. If a vendor publishes
  it, it is a future field with its own evidence rule — not this brief.
- **Logos.** The no-logos rule stands (analysis §5).

## 3. Evidence rules (per field — the builder must be able to audit each value)

- **One read, one log entry.** Every new-field value is recorded in the
  same repo read log as its sibling: `releasedAt` / `version` /
  `country` go in a `metadata-reads-YYYY-MM-DD.json` (same shape as the
  P0-3 pricing log: name, url, field, value, evidenceUrl, method,
  note); `priceFrom` goes in `pricing-reads-YYYY-MM-DD.json` (it is a
  pricing verdict, P0-3 owns it).
- **Vendor's own site is the only authority** for `releasedAt`,
  `version`, `country`, `priceFrom`. A third-party directory
  (including the upstream parquet dataset, including TAAFT) is a lead
  that points at the vendor page — the value is set only when the
  vendor page itself confirms it.
- **Conflicts:** if the vendor page and the dataset disagree, the
  vendor page wins and the log note records the disagreement. If two
  vendor pages disagree (e.g. about page says 2021, changelog's first
  entry is 2022), record the earlier published evidence and note the
  conflict; if it cannot be resolved, leave the field `null`.
- **Population order:** canonical Verified-5 tools first (the tools
  visitors actually open), then the rest of the verified catalog. A
  field left `null` is not a defect — it is an unread field.
- **No bulk import from the parquet dataset.** The dataset's `Year
  Founded` / `Country` columns cover thousands of tools and would fill
  these fields in one script. That is exactly the machine-generated
  listing pattern the analysis rejects (TAAFT weakness 4). Do not do
  it, even as a "first pass".

## 4. View counts — the honest path (do not fake it)

TAAFT shows view counts per card. SolveFind has no view tracking (no
trackers, by design — analysis §2). There are exactly two honest routes,
and this brief picks one:

- **Chosen: server-side, privacy-respecting page-view counting on the
  app only.** A `tool_views` table (or a counter column incremented by
  a `recordView` server action called once per tool-page visit per
  browser token per day) gives real "N visitors viewed this tool"
  numbers. The website (static, no server) cannot count views itself;
  it reads the app's counts via the P0-4 counts path (extend
  `signalCounts` with `views` when the table exists) or omits the
  number. **This is new scope beyond the field list — it is specified
  here so the decision is recorded, but the builder must not build it
  inside P1-10 unless the parent confirms.** Until it exists, no view
  count appears anywhere. The absence is honest; a fabricated or
  copied count is not.
- **Rejected: copying TAAFT's view counts.** Forbidden by the
  do-not-copy list and by the evidence rule (§3). Also rejected:
  estimating views from votes, from search impressions, or from any
  model. A count is a count or it is nothing.

## 5. UI — where the depth lives

### Website — detail modal (`openModal` in `site/index.html`)
- Add a **"Details" block** in the modal, below the existing
  verification paragraph, above the steps. One line per known field,
  in this fixed order: Released → Version → Based in → From price →
  Saved by → Verified alive (with HTTP + method). Each line is a
  mono label + value (`Released — Apr 2023`). Unknown fields are
  **omitted lines**, never placeholder lines.
- The **card itself is unchanged** except for one addition: when a
  tool has a `priceFrom` with a fresh dated read, the Free-tier badge
  area gains nothing new — the amount lives in the modal only, so the
  card stays scannable and the amount is always shown next to its
  read date and source URL. (If the owner wants amounts on cards,
  that is a follow-up decision with its own staleness handling — the
  modal-first placement is the safe default.)
- `priceFrom` staleness: the modal shows the amount only when
  `pricingCheckedAt` is ≤ 7 days old (P0-3 rule). Older → the line is
  omitted and the badge shows the P0-3 stale state. The read date is
  always shown next to the amount when the amount is shown.

### App — tool page (`#/tools/<slug>`, `ToolPage`) + `ToolCard`
- Same "Details" block on the tool page, same field order, same
  omit-when-unknown rule, using app idioms (`prettyDate()` for dates).
- `ToolCard` (results rows): unchanged, except the save count line
  ("Saved by N") appears when `save_count > 0` — it is already a
  server count, so it is real. No view count on cards (see §4).
- The app's existing `ComparePage` gains the new fields as columns
  only if P1-6's table is extended later — not in this brief. Do not
  touch `ComparePage` here.

### Both surfaces — the "why this is missing" rule
- When a modal/tool page shows **zero** detail fields (a tool with no
  metadata read yet), the Details block is omitted entirely. There is
  no "No details yet" placeholder — the verification paragraph and
  steps already fill the modal. The absence of a block is not an error
  state.

## 6. Schema / code changes (exact)

### Schema (do first — the fields must exist before population)
1. Website `tools.json` per tool (additive, all nullable):
   `releasedAt` (`YYYY-MM-DD` or `YYYY-MM` or `null`), `version`
   (string or `null`), `country` (ISO code string, e.g. `"US"`, or
   `null`), `priceFrom` (object `{amount, currency, period, readAt,
   readUrl}` or `null`). `saveCount` is **not** stored in `tools.json`
   — it comes from the P0-4 counts fetch at render time, like votes.
2. App `server/src/schema.ts`: add `releasedAt` (text, nullable),
   `version` (text, nullable), `country` (text, nullable — ISO code),
   `priceFromAmount` (integer, nullable, minor units? No — store the
   amount as displayed, e.g. `19`, with `priceFromCurrency` text and
   `priceFromPeriod` text, all nullable, all set only from a P0-3
   read). New migration (next after 0012 / after the P1-9 migration,
   whichever lands first — migrations are sequential, do not create
   two migrations with the same number). `seedCatalog` maps them
   (null when absent); `adminUpdateTool` accepts them; `toOut()`
   exposes them.
3. Website `search.js` + inline port: no change to `search()` — the
   new fields are display-only and travel on the result objects
   unchanged. The modal builder reads them from the result object.
4. App `client/src/search.ts`: no change to ranking. The `Tool`
   type gains the new fields (they flow through `getCatalog`).

### Website (`site/index.html` — live artifact)
1. `openModal`: add the Details block (§5) reading the new fields
   from the tool object; `priceFrom` gated on P0-3 freshness.
2. Card: add "Saved by N" line when the P0-4 counts payload has a
   save count > 0 for the tool; omit otherwise.
3. No change to `renderResults()` ranking, `rowHtml()` structure, or
   the trust strip.

### App (`client/src/App.tsx`)
1. `ToolPage`: add the Details block (§5), same order, same
   omit-when-unknown rule.
2. `ToolCard`: add "Saved by N" when `save_count > 0`.
3. No new server action (views are §4 future scope, not this brief).

## 7. Acceptance criteria

1. A tool with all fields populated shows all six detail lines in
   the modal/tool page, each with its evidence (date, URL where
   applicable); a tool with none shows no Details block.
2. `releasedAt` renders as "Apr 2023" (month precision) or "12 Apr
   2023" (day precision); the age ("3y ago") is computed at render
   time and matches the stored date.
3. `priceFrom` appears only with a fresh (≤ 7 days) P0-3 read; a
   forced clock test (set `pricingCheckedAt` 8 days back) hides the
   amount and shows the P0-3 stale badge.
4. No price amount anywhere traces to memory or to TAAFT: every
   `priceFrom` has a `pricing-reads-YYYY-MM-DD.json` entry with a
   vendor `readUrl`.
5. No star rating, no video demo, no copied view count appears on
   either surface.
6. No view count appears anywhere (until the §4 server counting is
   built and confirmed — it is not part of this brief's acceptance).
7. `country` shows only when the vendor's own site states it; a
   tool whose dataset row says a country but whose vendor page does
   not shows no country line.
8. Probe suite `node probe-verify.js` still passes (display-only
   change; ranking untouched). `bun run typecheck` passes.
9. 390px audit clean with the Details block rendered (longest real
   values: a long version string, a long pricing URL).
10. Read logs exist: `metadata-reads-YYYY-MM-DD.json` for the first
    population run, with an `evidenceUrl` per value; no new-field
    value in `tools.json` lacks a log entry.

## 8. Open questions / risks for the parent

- **View counts (§4):** the brief records the honest route (server
  counting on the app) but does **not** authorise building it inside
  P1-10. If the owner wants view counts on cards, that is a separate
  build (table + action + website read path) — confirm before building.
- **Price amounts on cards vs modal-only:** this brief puts amounts
  in the modal/tool page only. TAAFT shows amounts on cards; matching
  that is a one-decision change, but it puts a staleness-sensitive
  number in the most-scanned place. The brief defaults to modal-only.
- **Population cost:** every field needs a vendor-page read, same cost
  class as P0-3/P1-9. The first run should cover the canonical
  Verified-5s; the long tail stays `null` until read. That sparseness
  is honest, but the Details block will be thin on most tools at first.
- **`version` will be null for most web apps** (vendors don't publish
  one). That is expected — the field exists for the tools that do
  publish a version, not as a completeness target.
