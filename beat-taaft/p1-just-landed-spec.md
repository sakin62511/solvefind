# P1-5 — "Just Landed" feed spec

**Goal:** give the homepage a freshness signal. Every rival homepage shows something
new; SolveFind's is static until you search. TAAFT's feed is a noisy launch ticker —
SolveFind's version is the opposite: only tools that just passed verification.

**Status:** SPEC ONLY. Queued behind the fix round (started 20:56). No artifact edited.

## Placement
- New section directly under the demo/results, above section 01 (niches). Numbered
  as part of the guided sequence (problem → 5 answers → what's new → niches → why → method).
- Website first; app gets the same feed on its home view once the website version lands.

## Data — flip events, not a date sort
- A feed entry is a **verification flip**: a tool whose `verified` flag changed
  false→true, with `{ url, name, category, sub, flippedDate, checkedDate }`.
- Source: liveness run outputs + promotion commits. A `just-landed.json` in the repo
  (max 5 entries, newest first) is updated by each run/promotion; the site fetches
  it in the background like `tools-extended.json`, never blocking first paint.
- Why flips, not "checked date": all 687 current verified tools share one checked
  date (26 Dec 2026), so sorting by date today is meaningless. Flips are the only
  honest "new" signal — and the feed fills itself from the first liveness run
  (27 Dec ~04:10).

## Card contents (same honesty as Verified-5 rows, smaller)
- Name, category tag, original one-line desc, "✓ Verified alive — checked <date>",
  Visit tool (direct link). No votes needed on feed cards (votes live on results).
- Header: "Just landed — newly verified" + the flip date per card.

## Empty state (honest, not fabricated)
- Until the first flip after launch: "No new verifications yet — the next daily
  batch lands 27 Dec ~04:10. Newly verified tools appear here first."
- Never backfill with old tools to make the feed look full.

## Acceptance
- After the first liveness run with ≥1 newly-verified tool, the feed shows it with
  the correct flip date; with 0 flips it shows the empty state; with the JSON fetch
  blocked it shows the last-known entries (same guard pattern as the trust strip).
