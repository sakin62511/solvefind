# P0-3 — "Actually free" badge tied to a dated vendor-page read

**Goal:** the "Actually free" badge must mean "a free tier was read on the
vendor's own page on [date]" — with the date shown on the badge. A stale Free
badge is the single most trust-destroying error this product can make, because
the whole brand is "actually free — no card". Staleness must be visible, never
silent.

**Status:** SPEC ONLY. Queued behind the fix round. No artifact edited.
Evidence: `~/workspace/solvefind/pricing-reads-2026-12-26.json` (first weekly
read, 25 canonical Verified-5 tools) and benchmark §3d (vendor page as the only
authority; Skill Shift / DailyAITools / Numptr consensus).

## 1. Current state (26 Dec 2026 — what is wrong today)

- Website badge (`site/index.html`, `badgeFor(t)`, repo line ~540):
  `Free — actually free, no card`. **No date anywhere on the badge, the card,
  or the detail modal.** The methodology article (§3) says only "'Actually
  free' means a free tier with no card, checked by hand."
- `tools.json` carries `free` (true/false/null) plus `checked` / `checked_at`
  — but those are **liveness** dates (the link was alive), not pricing dates.
  There is **no pricing date field on the website at all**. A `free: true`
  set on 26 Dec 2026 would still render as "actually free" in March 2027
  with nothing to show it rotted.
- The app is ahead: `server/src/schema.ts` already has `pricingCheckedAt`
  ("YYYY-MM-DD pricing was manually verified"), plus `pricingMonitoredAt`
  and `pricingHash`. `server/src/actions.ts` `adminUpdateTool` stamps
  `pricingCheckedAt = today` on any manual free/paid verdict and resets the
  hash; `seedCatalog` sets it from `t.checked` when `free !== null`.
- The app's daily liveness batch already fingerprints pricing:
  `pricingFingerprint()` fetches `{origin}/pricing`, hashes pricing-signal
  words, and `applyCheck` flags "Pricing page changed since last check…
  Re-verify within 48h" when the hash moves. That is a **tripwire, not a
  verdict** — it detects change, it cannot decide "the free tier is gone".
- Counts today: 79 actually free / 5 paid-only / 608 pricing-not-verified
  among the 692 checked tools; among the 687 verified-alive, 78 free / 4
  paid / 605 unverified. Priced-verdict verified-alive tools: **82**.

## 2. Data model

### Website (`tools.json`) — new fields per tool
| Field | Type | Meaning |
|---|---|---|
| `pricingCheckedAt` | `YYYY-MM-DD` (Dhaka date) or `null` | Date the vendor pricing page was last read by a human/agent read and the `free` verdict set from it. `null` iff `free === null`. |
| `pricingUrl` | string or `null` | The exact vendor page the verdict was read from (usually `{origin}/pricing`; sometimes a product page, a `/pro` page, or a feature page — e.g. Deep Research has no pricing page, its verdict was read from the OpenAI announcement page). `null` iff `free === null`. |

Rules:
- `pricingCheckedAt` is set **only** by a pricing read. It is never copied
  from the liveness `checked`/`checked_at` fields and never advanced by a
  liveness run, a fingerprint match, or a failed re-read.
- Changing `free` without a read is forbidden. A read that confirms the old
  verdict still stamps a fresh `pricingCheckedAt` (the date is the evidence).
- A read that changes the verdict also updates `limits`/`best` only if the
  vendor page contradicts them — otherwise leave copy alone.
- The read log lives in the repo as `pricing-reads-YYYY-MM-DD.json`
  (first file: `pricing-reads-2026-12-26.json`): name, URL, category/sub,
  catalog `free` at read time, read `free`, pricing-page URL, HTTP status,
  final URL after redirects, method, one-line factual note. This file is the
  audit trail; `tools.json` is the derived state.

### App (server) — already exists, one addition
- `pricingCheckedAt` column exists; `adminUpdateTool` already stamps it.
  **Add `pricingUrl`** (`text`, nullable) to `server/src/schema.ts` and set
  it in `adminUpdateTool` / `adminAddTool` alongside the verdict, so the app
  can show "read from <url> on <date>" and the fingerprint can fetch the
  recorded page instead of guessing `{origin}/pricing`.
- `pricingFingerprint()` currently fetches `{origin}/pricing`. Change it to
  fetch `pricingUrl` when set, falling back to `{origin}/pricing`. (Known
  miss today: Perplexity's `/pricing` 404s; its real plans page is
  `/enterprise/pricing`. A fingerprint of a 404 page is a false tripwire.)

## 3. Badge UI and the staleness rule

Freshness window: **7 days** for every tool carrying a priced verdict
(`free === true` or `false`). The window is the same for both — the weekly
read ( §4 ) re-reads all 82 priced-verdict verified tools, so 7 days is the
cadence, not an aspiration.

| State | Badge text (card + modal) | Behaviour |
|---|---|---|
| Fresh free (`free === true`, `pricingCheckedAt` ≤ 7 days old) | `Actually free — checked 26 Dec 2026` | Full green badge. Counts in the trust-strip "Actually free" number. Included in the "Actually free only" toggle and the Actually-free price chip. Modal adds: "Free tier read on <pricingUrl> on <date>." |
| Stale free (`free === true`, `pricingCheckedAt` > 7 days old) | `Free — check overdue, last read 19 Dec 2026` (amber/muted style, never green) | **Excluded** from the "Actually free only" toggle, the Actually-free price chip, and the trust-strip "Actually free" count. Still shown on its card with the overdue badge — the tool is not hidden, the claim is downgraded. The honesty line under results gains "N tools hidden from the free filter — their free check is overdue." |
| Fresh paid (`free === false`, ≤ 7 days) | `Paid — checked 26 Dec 2026` | Normal paid badge. Included in the Paid chip. |
| Stale paid (`free === false`, > 7 days) | `Paid — last read 19 Dec 2026` (muted) | Excluded from the Paid chip until re-read. Same rule, symmetric — a stale paid claim is less dangerous but the same staleness. |
| Unverified (`free === null`) | `Pricing not verified` (unchanged) | Unchanged. Never in any price filter except "Pricing not verified". |
| Read failed (blocked / 404 / JS shell / timeout) | Verdict and `pricingCheckedAt` **unchanged**; no badge change on the day of the failure | A failed read never extends the date and never changes the verdict. If the failure pushes the tool past 7 days, it becomes stale by the normal rule. The read log records the failure (HTTP status, final URL, reason) so the next run retries it first. A 403/429 is "blocked, not dead" — same as the liveness rule. |

Trust strip / logline:
- The "Actually free" trust-strip number counts **fresh free badges only**.
  Stale free tools are counted separately in the logline: "N free badges
  overdue for re-check (last read <oldest date>)". The overdue count must
  never be hidden — it is the staleness made visible.
- Methodology §3 article is rewritten to state the rule in one paragraph:
  "'Actually free' means a free tier was read on the vendor's own pricing
  page on the date shown on the badge. We re-read every priced tool weekly.
  A badge past its re-check date is shown as overdue and dropped from the
  free filter until it is read again."

Fallbacks (fetch/data failures on the site itself):
- If `tools.json` has no `pricingCheckedAt` for a tool with `free === true`
  (legacy data), treat it as stale (overdue badge, excluded from the free
  filter) — never as fresh. Missing date = no evidence.
- If the extended catalog merge changes a tool's `free` value, the merged
  record must carry that tool's `pricingCheckedAt`/`pricingUrl` too; a merge
  that drops the date drops the badge to overdue.

## 4. Cadence and ownership — two mechanisms, not one

### (a) Daily tripwire — the daily liveness batch (already exists, app side)
- Owner: the app's daily liveness batch (`applyCheck`, next run 27 Dec
  ~04:10). It fingerprints the pricing page of every alive tool with a
  priced verdict and flags a hash change as "Re-verify within 48h".
- The website has no equivalent. Website verification runs must not claim
  pricing freshness they did not check; the website displays the
  `pricingCheckedAt` from `tools.json` only.
- A fingerprint flag does **not** change `free` and does **not** touch
  `pricingCheckedAt`. It puts the tool at the front of the next weekly read.

### (b) Weekly vendor-page read — NEW, separate job (the verdict owner)
- Owner: a weekly pricing-read run (agent-run, same method as
  `pricing-reads-2026-12-26.json`: curl fetch of the vendor pricing page
  with a browser user-agent; browser read where the page needs JavaScript
  or curl is blocked; search-index excerpt of the vendor's own page only
  when a direct fetch is unavailable, and the method field must say so).
- Scope: **all 82 priced-verdict verified-alive tools** (78 free + 4 paid),
  every week — not just the 25 canonical Verified-5 tools. The canonical 25
  are the must-pass subset (they are what visitors actually see); the other
  57 are read in the same run. New P0-1 coverage tools get their first
  pricing read from the coverage agent that verifies them; after that they
  join the weekly run.
- Output: `pricing-reads-YYYY-MM-DD.json` in the repo, then the verdicts are
  applied to `tools.json` (`free`, `pricingCheckedAt`, `pricingUrl`) and to
  the app DB via `adminUpdateTool` (which stamps `pricingCheckedAt` and
  resets `pricingHash`, re-baselining the tripwire).
- Why not fold this into the daily liveness batch: the daily batch is
  automated curl. Pricing pages are JavaScript-heavy, locale-sensitive and
  bot-blocked (this read: ResearchGate 403, Canva/Remove.bg 403, Clipchamp
  blocked, Perplexity /pricing 404, Pixlr free tier invisible to curl).
  An automated daily verdict would churn false positives. The benchmark
  consensus is two tiers: automated daily change-detection + human-grade
  weekly verdict. This spec adopts exactly that.
- Timing: run the read early in the week so the 7-day window never lapses
  for the canonical 25. If a run is missed, badges go stale by the rule in
  §3 — the site degrades honestly instead of pretending the reads happened.

## 5. Pending data changes from the first read (apply, do not re-read)

From `pricing-reads-2026-12-26.json` (25 tools: 17 free / 1 paid / 7
unverified). Apply to `tools.json` + app DB; the spec does not apply them.
- Upgrades (`null` → `true`): **Flair AI** (Free $0 forever),
  **Deep Research** (ChatGPT feature; Free users get 5 queries/month).
- Downgrades (`true` → `null`, verdict not established): **Remove.bg**
  (standalone pricing page no longer exists; redirects to Canva pricing,
  403 to fetch), **Pixlr** (fetched pricing text shows paid plans only;
  free tier may render via JavaScript — needs a browser read).
- Downgrade (`true` → `false`): **Pebblely** (vendor page lists only Lite
  $9 / Basic $19 / Pro $39; no free plan).
- Flags needing a human/browser re-check, not a data change: **Cursor**
  (`cursor.com/pricing` serves Grok pricing after a redirect),
  **Perplexity** (old `/pricing` 404s; current plans page is
  `/enterprise/pricing`), **Clipchamp** (free verdict rests on homepage
  text, pricing fetch blocked), **Windsurf** (pricing now served from
  `devin.ai`), **Matrices** (domain expired, parked for sale — liveness
  flag for the verification ledger, not just pricing).

## 6. Repo-vs-live flags (builder: verify live before editing)

- The repo `site/index.html` predates the live artifact edits (trust-strip
  guard, placeholder fix, typeDemo removal, fix round). The live file may
  already differ at: `badgeFor(t)` (repo ~line 540), the detail modal
  "Verification" paragraph (`openModal`, repo ~line 780), the trust strip
  counts (`refreshTrustStats`, repo ~lines 783–803), the methodology §3
  article (repo ~line 373), and the logline (`#verifyLog`, repo ~line 375).
  The builder sees live code — apply the badge/date/staleness changes to
  the live file and mirror them in the repo copy + `search.js` reference
  only where the logic lives (the website's search is inlined in
  `index.html`; `search.js` is the Node reference, not the shipped code).
- The repo copy still contains a `typeDemo()` function the live artifact
  reportedly removed; do not reintroduce it while editing the boot block.
- `tools.json` is the website's data file; the app's `server/src/catalog.json`
  is only a seed. Pricing verdicts must land in both via the flows in §4(b),
  not by hand-editing the app DB (see `app-sync-patch-2026-12-26.md` §0).

## 7. Acceptance

- Every card carrying a free/paid badge shows a read date; no priced badge
  renders without one.
- A tool whose `pricingCheckedAt` is 8+ days old renders the overdue badge
  and is excluded from its price filter and from the trust-strip free count;
  the logline shows the overdue count.
- A forced clock test (set `pricingCheckedAt` 8 days back on one tool in a
  staging copy) produces the overdue badge; setting it 7 days back does not.
- A read failure (block the pricing URL) leaves verdict and date untouched.
- After the first weekly run, `pricing-reads-YYYY-MM-DD.json` exists, all 82
  priced-verdict tools have a fresh `pricingCheckedAt`, and the overdue
  count in the logline is 0.
- The app's `pricingUrl` column exists and `pricingFingerprint()` uses it
  when set (Perplexity no longer trips the fingerprint on a 404 page).
