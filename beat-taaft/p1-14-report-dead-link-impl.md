# P1-14 — "Report dead link" on every row + re-check within 24h — IMPLEMENTATION BRIEF

**Spec:** `analysis-2026-12-26.md` §4 item 14. **Analysis context:** §3
row 15 (SolveFind checks, neither publishes removals — P0-2 closes that),
P0-2 verification ledger spec (this feature feeds it: "a reported URL is
re-checked within 24h; the outcome is a ledger entry either way").
**Status:** SPEC ONLY before this brief. No artifact edited by this brief.
**Applies to:** website rows + detail modal, app `ToolCard` + tool page,
app server (new `reports` table + re-check job), repo
`verification-ledger.json` (the outcome ledger). This is the second net
between sweeps: the daily liveness batch is the first net, user reports
are the second.

---

## 1. Grounding — repo vs live (read before touching anything)

The builder sees the live code; live is the source of truth. The repo copies
below were read 26 Dec ~22:10 and may differ from live.

- **Website repo copy:** `~/workspace/solvefind/site/index.html` (HEAD
  `d45682d`, modified 26 Dec 14:28) — predates the fix round, trust-strip
  guard, placeholder fix, typeDemo removal. Anchors below are repo
  anchors; verify live. Do not reintroduce `typeDemo()`.
- **No report control exists anywhere today.** Rows have Vote, Save,
  Visit tool, detail modal. The app has no report action, no `reports`
  table, no re-check job. Everything in this brief is new except the
  ledger it feeds (P0-2) and the liveness check it reuses (app
  `refreshLiveness` / repo `verify.py`).
- **Ledger today:** repo `verification-ledger.json` exists (P0-2); its
  baseline entry is 1 dead tool (Excelformularizer — hosting expired,
  demoted 26 Dec 2026). The P0-2 data flow says each liveness run
  appends `{runDate, checkedThisRun, newlyVerified, newlyDead: [{url,
  name, reason, date}], blocked, pending}`. A report outcome is a
  ledger entry in the same shape, with `source: "user-report"` so
  report-driven demotions are distinguishable from sweep-driven ones.
- **Liveness states (P0-2, reuse exactly):** `ok` (2xx/3xx at a real
  destination, body inspected); `broken` (404/410/repeated 5xx after
  retries — only this counts as dead); `blocked` (401/403/429 — NOT
  dead, re-check from a second route); `never-checked` (no check yet).
  A report re-check that returns `blocked` does **not** demote the
  tool and does **not** close the report as "dead" — it keeps the
  report open and retries (see §4).
- **Counts (26 Dec 2026, do NOT hardcode):** 733 verified alive on the
  website after the P0-1 promotion (commit `91a350a`); 722 active
  expected in the app after migration 0012. Reports start at 0.

## 2. The report control — every row, both surfaces

### Website — result rows + detail modal + "More tools" rows
- **Control:** a small text button in the row's `.actions` area,
  next to Vote / Save: `Report dead link` (plain text button, muted
  colour, 44px min-height — same touch target as the other row
  controls, but visually quieter than Vote/Save so it is not mistaken
  for a primary action). In the detail modal, the same control appears
  under the verification paragraph.
- **Also on:** "More tools (not yet verified)" rows (those links are
  the most likely to be dead — that is why they are unverified) and
  the P1-7 expanded rows, the P1-6 comparison table's Tool cells
  (a small link under the name), the Just Landed feed cards, and the
  P1-8 Top-100 rows when they land. **Every place a tool link is
  shown, the report control is shown.** If a surface is added later,
  the control goes with it — the rule is "every row", not "the
  results rows".
- **What it is not:** it is not a general feedback form, not a "wrong
  info" report, not a vote. The label is exactly `Report dead link`
  — one purpose, one tap. (A general "wrong info" report is a future
  feature; do not expand the scope here.)

### App — `ToolCard` + tool page + comparison page
- Same control, same label, in the card's action row and on the tool
  page under the verification lines. Same "every row" rule: the
  compare page rows, the saved list, the Top-100 page rows when they
  land.

### Behaviour on tap (both surfaces — the report is one tap, then a state)
1. Tap → the control immediately changes to its **submitted state**:
   `Reported — we'll re-check within 24h` (disabled, muted). No
   confirmation dialog, no form, no email, no sign-in. One tap is the
   whole interaction.
2. The submitted state is **remembered per browser** (localStorage:
   website `solvefind-reported-v1`, app `sf-reported` — a set of
   canonical URLs). A visitor who reported a link sees "Reported…"
   on every later visit to that row. This is a *display* memory, not
   the report itself — the report lives server-side (app) or in the
   report log (website, §3).
3. **No duplicate reports from the same browser** for the same URL
   while a report is open (the button is disabled in the submitted
   state). Different browsers may report the same URL — that is
   signal, not spam (see §3 for the counting rule).
4. **No personal data is collected.** No name, no email, no account.
   The report payload is `{url, name, reportedAt, source}` where
   `source` is `website` or `app`. On the app, the server may store
   the voter's `browserToken` hash (same design as votes) for
   rate-limiting only — it is never displayed and never joined to the
   report publicly.

## 3. Where reports go — the store + the ledger feed

### App (the system of record — server-side)
- **New table `reports`** (migration, next after 0012 / after the
  P1-9/P1-10 migrations — sequential, do not collide):
  `id, toolId (nullable — the URL may not be in the app catalog),
  url (text, not null), name (text, nullable), status (enum:
  "open" | "confirmed-dead" | "confirmed-alive" | "blocked-retry"),
  reportedAt (timestamp), reportCount (integer — how many distinct
  browser tokens reported this URL), checkedAt (timestamp, nullable),
  checkResult (text, nullable — "ok" | "broken" | "blocked" + HTTP
  status + reason), ledgerEntry (boolean — whether the outcome was
  written to `verification-ledger.json`).`
- **New server actions** (`server/src/actions.ts`):
  - `reportDeadLink` (public, no-auth): request `{url, name?}`,
    response `{ok, status, reportCount}`. Rate limit: same 30/min per
    browser token as votes (reuse `rateLimitSignal`). Dedupes by
    (url, browserToken hash) — a second report from the same browser
    for the same open report is a no-op returning the existing state.
    Creates the row (status `open`) or increments `reportCount` for a
    new browser.
  - `listReports` (admin-only, same passphrase gate as the admin tab):
    returns open reports ordered by `reportCount` desc, then
    `reportedAt` asc (most-reported first — that is the triage order).
    The admin tab gains a "Reports" section showing this list with the
    re-check outcome per row.
- **The app is the system of record** because it has a server and a
  database. The website has neither — see below.

### Website (no server — reports go to the app, with a file fallback)
- **Primary path:** the website's report button POSTs the app's
  `reportDeadLink` action (same `/actions` endpoint and transport as
  P0-4 mode A — the same origin/CORS question applies; the builder
  runs the same one-line fetch test and records pass/fail. If P0-4
  mode A already passed, this POST rides the same permission).
- **Fallback path (app unreachable):** the report is stored in
  `localStorage` (`solvefind-reported-pending-v1` — a queue of
  `{url, name, reportedAt}`) and retried on the next page load (one
  attempt per load, silent). The button still shows "Reported…" —
  the visitor's tap is honoured in the UI immediately; the delivery
  is best-effort and retried. If the queue is still undelivered after
  7 days, it is dropped (a report older than a week is stale — the
  daily sweep will have covered the URL by then) and the drop is
  logged to the console.
- **No third-party form service.** No Google Form, no Formspree, no
  email-to-inbox. The report goes to the app or to the retry queue —
  those are the only two destinations. If the owner wants an email
  notification for new reports, that is a separate decision (and it
  would need his email + a provider call — not this brief).

### The ledger feed (both surfaces → one ledger)
- Every report outcome — dead, alive, or blocked — is a
  `verification-ledger.json` entry (P0-2 shape + `source:
  "user-report"` + `reportedAt` + `reportCount`). The entry is written
  by the same commit/job that applies the outcome (§4). A report that
  confirms a tool alive is still a ledger entry (it is evidence the
  link was checked because a visitor asked, not just because a sweep
  ran). The ledger never hides a report outcome.
- The website renders the ledger numbers from
  `verification-ledger.json` (P0-2 §2) — report-driven entries appear
  there automatically, with no website code change beyond P0-2's.

## 4. The 24h re-check flow — who checks, what happens, what the reporter sees

### Who checks (the job)
- **Owner:** the app's daily liveness batch (`refreshLiveness`) gains
  a **reports pass** that runs *before* the sweep: every `open`
  report is re-checked with the same `applyCheck` / `checkUrl` logic
  the sweep uses (curl + body inspection, same states as §1). The
  reports pass runs on **every** liveness run (daily ~04:10) **and**
  on demand from the admin tab ("Re-check open reports now" button).
- **24h is a ceiling, not a schedule:** a report filed at 05:00 is
  re-checked at the next ~04:10 run — up to ~23h later. That meets
  "within 24h" by construction, as long as the daily run actually
  runs. If the daily run misses a day, the next run still picks up
  every open report (reports do not expire from the queue — only the
  website's *undelivered* queue expires after 7 days, §3). The admin
  "Re-check now" button is the escape hatch when the owner wants a
  faster answer.
- **The website has no re-check job** (no server). Website reports
  are re-checked by the app's job after they arrive via §3's primary
  path. A website report that never reaches the app (fallback queue
  still pending) is not re-checked — that is the honest limit of the
  static surface, and it is why the primary path matters.

### Outcomes (the state machine — one report, one outcome, no silent closes)
| Re-check result | Report status → | Catalog effect | Ledger entry |
|---|---|---|---|
| `broken` (404/410/repeated 5xx) | `confirmed-dead` | Tool demoted: website `verified: false` (same demotion as a sweep find); app `status: "failed"` + `reviewReason` set. The tool leaves every Verified-5, feed, and leaderboard on the next render. | Yes — `newlyDead` with `source: "user-report"`, URL, name, reason, date. The dead count increments (P0-2: never reset, never hidden). |
| `ok` (2xx/3xx, body inspected) | `confirmed-alive` | None — the tool stays verified. `aliveCheckedAt` / `checked` is refreshed to the re-check date (it was a real check). | Yes — a `checked-alive` entry with `source: "user-report"` (the ledger records the check, not a removal). |
| `blocked` (401/403/429) | `blocked-retry` (stays open) | None. The old verified date stays (P0-2 rule: a blocked read leaves the old date in place so staleness is visible). | Yes — a `blocked` entry noting the report + the block. The report is retried at the next liveness run; after **3 consecutive blocked** re-checks it stays `blocked-retry` and the admin list flags it for a human/browser re-check (same as the sweep's blocked handling). It is never auto-closed as alive or dead on a block. |
| Tool not in the app catalog (website-only URL) | Checked by URL directly (the re-check fetches the URL, it does not need a catalog row) | If broken: the URL is added to the ledger as dead and flagged to the coordinator (the website catalog needs a demotion commit). If alive: `confirmed-alive`, ledger entry, no catalog change. | Yes, either way. |

### What the reporter sees (the outcome, shown to the reporter)
- **The reporter is anonymous and has no account — there is no
  notification channel.** The outcome is shown *in place*, on the row
  they reported, when they next visit it:
  - If the tool was demoted: the row is gone from results (it is no
    longer verified). If the visitor opens the same `?q=` answer, the
    tool is absent and the honesty line / "More tools" section may show
    it as not-yet-verified if it is still in the catalog as such. The
    ledger (methodology section) shows the removal with the date.
  - If the tool was confirmed alive: the row's "Reported…" state clears
    (the localStorage submitted-state for that URL is cleared when the
    app's counts/ledger fetch shows the report resolved — website:
    the next `signalCounts`/ledger fetch carries the resolution; app:
    the tool's record carries it) and the control returns to `Report
    dead link`. The verification date on the row is now the re-check
    date — the evidence is visible on the row itself.
  - If blocked-retry: the control stays "Reported — re-check in
    progress" (it does not revert to unreported and does not claim an
    outcome).
- **Public accountability (the real notification):** the ledger is the
  reporter's receipt. The methodology/ledger block shows "N dead links
  removed after visitor reports (latest: <date>)" — a visitor who
  reported a link can see that reports lead to removals. That sentence
  is added by this brief to the P0-2 ledger block (one line, real
  numbers, `source: "user-report"` count).
- **No "thank you" page, no email confirmation.** The in-place state
  change + the public ledger line are the whole feedback loop. That is
  proportionate for an anonymous one-tap report.

## 5. Rate limits + anti-abuse

- App server: same 30 vote/save actions per browser token per minute
  as P0-4 — reports share that bucket (a report is a signal action).
  Additionally: max **10 reports per browser token per day** (a
  visitor reporting every row is either testing or abusing — either
  way the cap stops a flood; legitimate reporting of a few dead links
  never hits it).
- Website local mode: the button disables after one tap per URL per
  browser (§2); a client-side velocity cap (max 10 report taps per
  minute per browser) mirrors the P0-4 vote cap.
- **Reports never auto-demote.** A report — even 50 reports on one URL
  — only triggers a re-check. Only the re-check's `broken` verdict
  demotes. This is the structural defence against a malicious mass
  report: the worst an attacker can do is cause a re-check, and a
  re-check of a live tool confirms it alive. State this in the
  methodology copy (one sentence) so the mechanism is public.
- `reportCount` is used for **triage order only** (most-reported
  first). It is never displayed publicly as a count on the row (a "12
  people reported this" label would be a trust claim about a link that
  has not been verified yet).

## 6. Code changes (exact)

### App — server (`server/src/actions.ts` + `server/src/schema.ts`)
1. New `reports` table (§3) + migration (next sequential number).
2. New public action `reportDeadLink` (§3) + admin action
   `listReports` (§3). Reuse the existing rate limiter.
3. `refreshLiveness`: add the reports pass before the sweep (§4) —
   re-check every `open` / `blocked-retry` report, apply the outcome
   table (§4), write the ledger entry (the ledger write is a repo
   commit by the coordinator from the run output — same as P1-5's
   `just-landed.json` rule: the app cannot write to the repo, so the
   run surfaces its report outcomes in `lastLivenessSummary` and the
   coordinator applies the `verification-ledger.json` commit).
4. Admin tab: "Reports" section (list from `listReports` + "Re-check
   open reports now" button that triggers the reports pass on demand).
5. `toOut()` / `getCatalog`: no new field needed for the control
   itself; the *resolution* signal (report resolved → clear the
   submitted state) rides the ledger fetch on the website and a
   `reportStatus` per tool in the app's tool payload — add
   `reportStatus: "open" | "resolved" | null` to `toOut()` only if the
   builder needs it for the in-place clearing; if the app can clear
   the state from the ledger/summary alone, skip the field. Record
   the choice.

### App — client (`client/src/App.tsx`)
1. `ToolCard` + `ToolPage` + compare rows + saved list: the `Report
   dead link` control (§2), calling `reportDeadLink` and setting the
   submitted state (`sf-reported` localStorage set + server response).
2. Submitted-state clearing on resolution (§4).

### Website (`site/index.html` — live artifact)
1. `rowHtml()` + modal + "More tools" rows: the control (§2).
2. Report submit: POST the app's `reportDeadLink` (primary path);
   on failure queue to `solvefind-reported-pending-v1` and retry on
   load (§3). Submitted state in `solvefind-reported-v1`.
3. Resolution clearing: on the ledger fetch (P0-2), clear the
   submitted state for URLs whose report resolved (§4).
4. Methodology/ledger block: add the "N dead links removed after
   visitor reports (latest: <date>)" line (§4).
5. No change to search, ranking, votes, or the trust strip.

### Repo
1. `verification-ledger.json`: report outcomes append in the P0-2
   shape + `source: "user-report"` (§3/§4). The ledger's "dead
   removed" count includes report-driven removals (it is one count,
   with the source field distinguishing them).

## 7. Acceptance criteria

1. Every row on both surfaces (results, modal/tool page, More tools,
   expanded rows, feed cards, compare table) shows `Report dead link`.
2. One tap → "Reported — we'll re-check within 24h", disabled,
   remembered across reloads; a second tap from the same browser is
   impossible while open.
3. A staged dead URL (test tool whose host 404s): report → next
   liveness run (or admin "Re-check now") → tool demoted, ledger
   entry with `source: "user-report"`, dead count incremented, row
   gone from results.
4. A staged live URL: report → re-check → `confirmed-alive`, ledger
   entry, verification date refreshed, control returns to `Report
   dead link` on next visit.
5. A staged blocked URL (403): report → re-check → `blocked-retry`,
   no demotion, no alive confirmation, control stays "re-check in
   progress"; after 3 blocked runs it is flagged in the admin list.
6. 50 reports on one live URL from distinct browsers → re-check
   confirms alive, no demotion (abuse test).
7. Website with the app endpoint unreachable: report still shows
   "Reported…", queued in localStorage, delivered on the next load
   when the endpoint returns.
8. Rate limit: 11th report from one browser token in a day is
   rejected (server) / blocked (client cap).
9. Ledger line "N dead links removed after visitor reports (latest:
   <date>)" renders with real numbers.
10. Probe suite `node probe-verify.js` still passes (no ranking
    change). `bun run typecheck` passes. 390px audit clean with the
    control on every row.

## 8. Open questions / risks for the parent

- **Website → app POST depends on P0-4 mode A (CORS).** If the
  `/actions` endpoint cannot accept the website's origin, website
  reports queue locally and deliver late (or never, if the visitor
  never returns). That weakens the second net on the website surface
  specifically. The fallback in §3 is the honest design under that
  constraint; a same-origin proxy is new scope if the owner wants
  guaranteed website delivery.
- **24h is met by the daily run's cadence, not by a per-report timer.**
  A report filed just after a run waits ~23h. If the owner wants a
  faster ceiling (e.g. 4h), that needs a more frequent reports pass —
  a scheduling decision, not a code change in this brief.
- **The app cannot write `verification-ledger.json`** (no repo write
  path) — same constraint as P1-5's `just-landed.json`. The coordinator
  applies the ledger commit from the run summary. If that step is
  missed, reports resolve in the DB but the public ledger lags — the
  admin list shows the gap (ledgerEntry flag), so it is visible, not
  silent.
- **Admin passphrase is unset** (analysis §6 open item). `listReports`
  is admin-only; until the passphrase is set, the admin tab's gate is
  whatever the app already uses — verify live and do not invent a new
  auth mechanism in this brief.
