# P1-6 — Comparison view spec

**Goal:** let a visitor decide from the list itself. TAAFT forces 21 cards of
scrolling; Futurepedia/Toolify both do head-to-head tables. SolveFind's 5 rows
already rank — the table makes the trade-offs visible in one glance.

**Status:** SPEC ONLY. Queued behind the fix round (started 20:56). No artifact edited.

## Placement + behavior
- A "Compare all 5" toggle under the Verified-5 rows (next to the "Why these 5?"
  box). Expands a table; collapses back. Pure client-side render from the same
  result set — no new data fetch, no new endpoint.
- Website first; app gets the same table in its results view once the website
  version lands.

## Columns (one row per tool, rank order, #1 highlighted)
| Tool | Free tier | Best for | Verified |
|---|---|---|---|
| name (link) | Actually free — no card / Paid / Pricing not verified | one-line best-for | ✓ checked <date> |

- "Watch out" (limits) appears as a sub-line under the tool name where present.
- Filled slots (non-genuine same-category fill) are marked "related" exactly as the
  honesty line already marks them — never presented as exact matches.

## Mobile
- Table scrolls horizontally within the card OR stacks to one card per tool below
  640px (same breakpoint the rows already use). No overflow at 390px — the
  0px-overflow audit must pass with the table open.

## Honesty constraints
- Only verified tools appear. Never an unverified tool, never a filled slot
  unmarked, never a price amount without a dated vendor-page read (until P1-10
  lands, the Free tier column uses only the existing free badge values).
- No "winner" declaration — the table shows facts; rank #1 is already the
  best-match winner.

## Acceptance
- Toggle opens/closes; the table matches the 5 rows exactly (same order, same
  badges, same dates); filled slots marked; 390px audit clean with table open.
