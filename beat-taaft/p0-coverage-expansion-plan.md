# P0-1 — Coverage expansion plan (mine the catalog, verify, promote)

**Goal:** close the biggest gap vs TAAFT — SolveFind answers 5 categories; TAAFT answers
10,629 tasks. First milestone: answer the 4 everyday problems that currently return an
honest empty state, plus the 3 intents the fix round is re-routing. Then 10 problems,
then 20 niches.

**Status:** SPEC ONLY. Queued behind the fix round (started 20:56). No artifact edited.
No tool invented — every candidate comes from the existing extended catalog.

## Phase A — the 4 honest-empty problems (first)
| Problem | Why it matters | What "answered" means |
|---|---|---|
| plan a trip | Everyday problem; TAAFT has a whole travel task set | ≥5 verified travel-planning tools (itinerary, flights/hotels planning, packing) |
| learn a language | Everyday problem | ≥5 verified language-learning tools |
| find a free CRM | Business problem; "free" is the SolveFind brand | ≥5 verified CRM tools with free tier confirmed |
| automate emails | Business problem | ≥5 verified email-automation tools |

## Phase B — the 3 fix-round intents (data for the routing the fix round is building)
- **Background removal** (photo/video): candidates exist in the catalog as
  unverified rows (e.g. the Remove.bg entry — URL must be removebg.com, not Canva).
- **CV / resume**: real CV/resume builders — must NOT be cv.cm/v (video editor).
- **PDF tools**: compress / merge / convert — must NOT be PDF chat/summarize tools
  (iLovePDF / SmallPDF exist in the DB as failed/unverified — re-verify them first).

## Method (no invention, ever)
1. **Mine `tools-extended.json` only** (35,111 rows, already in the repo). Filter by
   category keywords per problem (travel/itinerary/trip; language/learn/translate;
   CRM/customer/sales; email/automation/sequence; background remover; resume/CV;
   PDF compress/merge/convert). Dedupe by canonical URL (lowercase host+path, no www,
   no trailing slash, no query/fragment). Exclude anything already verified.
2. **Verify alive — same method as 26 Dec, plus the Excelformularizer lesson:**
   curl with browser-grade headers, follow redirects, **inspect the body** — HTTP 200
   with an expired-hosting / parked / for-sale / unrelated body = DEAD, not alive.
   401/403/429 = BLOCKED, never dead (retry from a second route; pace per host).
   Dead only on 404/410/repeated 5xx after retries.
3. **Free flag only from the vendor's own pricing page** (read it, note the date).
   `free=true` means a free tier with no card. Anything else: `false` (paid-only) or
   `null` (pricing not verified — never shown as free).
4. **Original copy only:** one-line description + "Best for" + limits + numbered steps
   written for SolveFind. Never copy the tool's own site text. No logos.
5. **Promote:** add the full record to `tools.json` (name, url, category, sub, free,
   desc, best, limits, steps, source, checked, http, verified=true) AND sync the
   verified flag into `tools-extended.json` (both copies — the demotion-sync lesson:
   the two files must never disagree).
6. **New categories need a taxonomy decision:** the current taxonomy is exactly 5
   (excel, website, video, design, research). Travel / language / CRM / email do not
   fit. Options: (a) add top-level categories (travel, language, business, email)
   with sub-intents — requires BUILD_SPEC update + category cards + CAT_KW/SUB_KW
   additions on both surfaces; (b) keep 5 categories and file the new tools under
   the closest existing one — WRONG, it would corrupt the qualification rules.
   Recommendation: (a). Owner call needed on category names.
7. **QA before publish:** `probe-verify.js` suite must pass; per-query probes for each
   new problem must return a genuine Verified-5 (no fill pretending to be exact);
   the "More tools" section must not leak verified tools and vice versa.

## Targets
- Phase A: 4 problems × ≥5 verified tools = ≥20 newly verified tools.
- Then: 10 everyday problems answered; then 20 niches (the bento already lists 20).
- Never chase raw count — a verified tool that answers a real problem beats ten
  unverified rows. (TAAFT's 58,781 is not the contest; verified share is.)

## Coordination with the fix round
- Fix round = CODE (routing/intents, demotions, link fix, cosmetics).
- This plan = DATA (verified tools for the new intents/categories).
- No overlap, no conflict. Apply after the fix round lands, in this order:
  mine → verify → promote → probe → republish website → apply app migration.
