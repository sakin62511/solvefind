# P1-7 — "Show all verified matches" spec

**Goal:** the honest answer to TAAFT's 21 tools per problem. Verified-5 stays the
answer — but a user who wants more can expand to every verified match, on demand.
Breadth without the dump.

**Status:** SPEC ONLY. Queued behind the fix round (started 20:56). No artifact edited.
**Decision dependency:** owner's 5-vs-10 widget (widget-182acc12) still unanswered.
This spec assumes "show all verified" (no fixed cap beyond a sane render cap);
if he picks 10, cap the expanded list at 10 instead.

## Behavior
- Under the Verified-5 rows (and above "More tools (not yet verified)"), show a
  "Show all verified matches (N)" button ONLY when the verified pool has more
  than 5 genuine matches for the query. N is the real count.
- Expanding lists all genuine verified matches in rank order, same card style as
  the Verified-5 (rank continues 06, 07, …), capped at 20 rendered with a count
  line "Showing X of Y verified matches" if Y > 20.
- Collapsing returns to the Verified-5. The "More tools (not yet verified)" section
  stays separate below, unchanged.

## Data / code
- The search function must return the full genuine list, not just the top 5:
  add an `allGenuine` array to the result (ranked the same way). The top 5 and
  their order MUST NOT change — the expansion is a view over the same ranking.
- Same change on both surfaces (website `search` port + app `client/src/search.ts`).

## Guardrails (honesty constraints)
- Expanded list = genuine matches ONLY. Filled (non-genuine same-category) tools
  are never included unmarked; if included at all they carry the "related" mark
  and sit after all genuine matches.
- Never an unverified tool in the expanded list. Never invent a match to reach
  a round number.
- When the query has ≤5 genuine matches, no button appears at all (nothing to expand).

## Acceptance
- "Excel formula problem": button shows the real genuine count; expanding lists
  exactly the genuine verified matches in rank order; top 5 unchanged; no button
  appears for a query with ≤5 genuine matches; probe suite still passes.
