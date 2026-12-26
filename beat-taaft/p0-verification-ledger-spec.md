# P0-2 — Public verification ledger spec ("Graveyard count")

**Goal:** make SolveFind's verification moat visible as numbers. TAAFT publishes no
removal count and its counter only goes up. Dang.ai proved the format works (1,957
shut-down tools of 8,368 tracked, 23.4% shutdown rate). SolveFind checks — now it
must show the receipts.

**Status:** SPEC ONLY. Queued behind the fix round (started 20:56). No artifact edited.

## What the ledger shows (all dated, all public)
| Field | Source | Current baseline (26 Dec 2026) |
|---|---|---|
| Last full sweep / last run date | Liveness run timestamp | 26 Dec 2026 (692-tool verification run) |
| Tools checked in the last 30 days | Liveness run logs | 692 |
| Verified alive now | Catalog count, verified!==false | 687 |
| Not yet verified | Catalog count, verified===false | 34,424 |
| Dead tools removed (count + date) | Ledger entries | 1 (Excelformularizer — hosting expired, demoted 26 Dec 2026; first ledger entry) |
| Checked-and-failed, kept but never badged | Catalog (verified===false with checked date) | 5 (4 bot-blocked / login-gated, 1 dead site) |
| Blocked, not dead (401/403/429) | Liveness states | 4 of the 5 above |

## States (never binary)
- `ok` — 2xx/3xx at a real destination, body inspected (not parked/expired/unrelated).
- `broken` — 404 / 410 / repeated 5xx after retries. Only this state counts as dead.
- `blocked` — 401 / 403 / 429 (bot protection). NOT dead. Re-check from a second
  route, pace per host; a blocked read leaves the old date in place so staleness
  is visible.
- `never-checked` — no check yet; labelled "Not yet verified", never in a Verified-5.

## Data flow
1. Each liveness run (app `refreshLiveness` daily batch; website verification runs)
   appends to `verification-ledger.json` in the repo:
   `{ runDate, checkedThisRun, newlyVerified, newlyDead: [{url, name, reason, date}], blocked, pending }`.
2. Website: fetch `verification-ledger.json` like `tools-extended.json` (background,
   never blocks first paint); render a ledger block in the methodology section
   (new 4th article or a block under the logline) + extend the logline with
   "X dead removed (latest: <date>)". Fall back to last-known values if the fetch fails.
3. App: surface the same numbers in the admin overview (already has a review queue)
   and in the public trust strip.
4. "Report dead link" (P1-14) feeds the same ledger: a reported URL is re-checked
   within 24h; the outcome is a ledger entry either way.

## Rules (honesty constraints)
- A dead count only ever moves on evidence (a ledger entry with URL + reason + date).
- Never reset the dead count. Never hide a demotion.
- The trust strip keeps its current numbers; the ledger is additional evidence,
  not a replacement.
- The 5 checked-and-failed tools stay disclosed exactly as now (4 blocked, 1 dead).

## Acceptance
- After the first liveness run (27 Dec ~04:10), the ledger shows the run's real
  numbers; the website renders them; a second render with the ledger fetch blocked
  still shows the last-known values (same guard pattern as the trust strip).
