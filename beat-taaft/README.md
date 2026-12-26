# Beat TAAFT — work folder

Mission (owner, 26 Dec 20:58): make SolveFind better than theresanaiforthat.com in EVERYTHING.
Phase 1 = analysis (done). Phase 2 = build in P0→P2 order, once the fix round completes.

## Files
| File | What it is |
|---|---|
| `analysis-2026-12-26.md` | **Phase 1 report.** TAAFT strengths/weaknesses with dated evidence, 31-row gap table, prioritized build list (P0/P1/P2), do-NOT-copy list, status. Read this first. |
| `p0-coverage-expansion-plan.md` | P0-1. Mine the 35,111-tool catalog for the 4 honest-empty problems + 3 fix-round intents; verify alive; promote to verified. Includes the taxonomy decision (new categories needed). |
| `p0-verification-ledger-spec.md` | P0-2. Public verification ledger ("Graveyard count"): last sweep, 30-day checks, dead-removed count+date, blocked-not-dead states. Data from liveness runs. |
| `p1-just-landed-spec.md` | P1-5. "Just Landed" feed: 5 newest verified tools by flip date, dated, honest empty state until the first flip. |
| `p1-comparison-view-spec.md` | P1-6. Head-to-head table of the 5 (free tier, best-for, verified date). |
| `p1-show-all-verified-spec.md` | P1-7. "Show all verified matches" expansion — the honest answer to TAAFT's 21. Depends on the open 5-vs-10 decision. |

## Status (26 Dec ~21:00)
- **Fix round (20:56) still running** on both artifacts (solvefind web_static edit +
  solvefind-app web_fullstack edit). NOTHING in this folder edits any artifact.
  All Phase 2 work is prepared as specs and queued.
- TAAFT live-browser findings (26 Dec ~21:00) folded into the analysis: 21 tools for
  "Excel formula problem" (2 verified), filter row "All 2" vs 21 cards, 58,781 tools
  live, "Used by 100M+ humans".

## Apply order (when the fix round completes)
1. P0-1 coverage expansion (data) — needs a taxonomy decision on new category names.
2. P0-2 verification ledger (data + UI) — first liveness run 27 Dec ~04:10 feeds it.
3. P0-3 "Actually free" dated vendor-page reads + P0-4 Wilson votes + one vote system
   (specs to be written at build time from benchmark §3c/§3d — no separate files yet).
4. P1-5 Just Landed → P1-6 comparison view → P1-7 show-all-verified.
5. Then P1-8→P1-15, P2-16→P2-20 per the analysis build list.

## Decisions still open (owner)
- 5 vs 10 (widget-182acc12) — gates P1-7's cap.
- New category names for travel / language / CRM / email (gates P0-1 Phase A).
- Newsletter provider (free tier only) — gates P2-18.
- Admin passphrase, public Share links, PicassoPix keep/drop (pre-existing, other lane).
