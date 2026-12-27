# P0-1 taxonomy decisions (26 Dec 2026 — data work; owner rename call still open)

Current taxonomy is exactly 5 top-level categories: excel, website, video,
design, research. The 7 new intents do not fit them — filing travel tools
under `research|papers` (where the catalog rows came from) would corrupt the
qualification rules, exactly the wrong move the plan warns about (option (b)).

## New top-level categories (Phase A)
| Category | Sub | Problem answered | Why this name |
|---|---|---|---|
| `travel` | `trip-planning` | plan a trip | The problem is trip planning, not "tourism" in general. Sub name says the job. |
| `language` | `learn` | learn a language | The problem is learning. (Duolingo is already verified in the catalog but filed under `research|papers` — moving it to `language|learn` is a separate one-line owner call; NOT done in this round.) |
| `business` | `crm` | find a free CRM | CRM and resume are both business jobs; one top-level keeps the category list short. |
| `email` | `automation` | automate emails | Email automation is its own problem space; it is not "website" or "business" work. (Could also live as `business|email`, but the problem is asked as "automate emails", so `email` reads better as a category card.) |

## Existing categories, new subs (Phase B)
| Category | New sub | Problem answered | Why not a new top-level |
|---|---|---|---|
| `design` | `background` | remove background (photo/video) | Background removal is photo work; `design|photo` already answers it and the S09/BN02 probes expect `design|photo`. New sub `background` sits under design so the intent is explicit, while the photo tools stay findable. **Note:** new background tools are filed `design|background`, NOT `design|photo`, so the S09 probe ("remove background from photo" expects all `design|photo`) is unaffected. The fix round's live routing maps the background intent to this sub. |
| `business` | `resume` | build a CV / resume | Same top-level as CRM — a job-search business job. |
| `research` | `pdf` | compress / merge / convert a PDF | PDF work already lives under research (summarize); a `pdf` sub for compress/merge/convert keeps it in the same family without mixing with the summarize/chat tools. |

## Owner calls still open
1. Category names: `travel`, `language`, `business`, `email` are the data
   side's picks. Rename freely — the migration + tools.json carry these
   strings, so a rename is a find/replace across tools.json,
   tools-extended.json and migration-0012 before the parent applies it.
2. `email` vs `business|email`: picked top-level `email` (see above).
3. Duolingo move (`research|papers` → `language|learn`): one-line change,
   not made here — needs the owner's yes because it changes an existing
   Verified-5's membership.
4. Code side (not this round): `search.js` CAT_KW / SUB_KW /
   DEFAULT_SUB_ON_PROBLEM / SUB_CHOICES + category cards need the 4 new
   categories and the 3 new subs before any new-problem query can return a
   Verified-5 on the site or in the repo probe suite. The data below is
   ready; the routing is the parent's next step.

## Decision (27 Dec 2026 ~17:15 Dhaka — owner-authorized best pick)
The owner authorized Muse to make the open calls ("তুমি তোমার বেস্ট পিকটা
করে এগিয়ে যাও", 27 Dec ~17:12 voice). Decision: **adopt the data side's
picks as final — `travel`, `language`, `business`, `email` as top-level
categories** (with subs `trip-planning`, `learn`, `crm`, `automation`) plus
the Phase B subs (`design|background`, `business|resume`, `research|pdf`).
Why: the names say the problem being solved (trip planning, learning a
language, CRM, email automation), they match how users phrase the problem,
and they keep the category list short (business covers both CRM and resume).
`email` stays top-level, not `business|email`, because users ask "automate
emails" as its own problem. These names are already live on both surfaces
(website v21+ / app migration 0012+), so this decision confirms the shipped
taxonomy — no rename. The Duolingo move (item 3 above) is APPROVED as part
of the same best-pick call: Duolingo is a language-learning tool and belongs
in `language|learn`, not `research|papers` — apply the one-line move with
the next data patch and verify the language Verified-5 still returns it.

## Counts (verified 26 Dec 2026)
- Phase A: travel 6, language 7, business|crm 7, email 7 = 27
- Phase B: design|background 7 (+ Remove.bg URL fix, already verified),
  business|resume 6, research|pdf 6 = 19
- Total newly verified: 46 (target ≥35 — met). Website: 687 → 733 verified.
- Free flags on the 46: true 19, false 10, null 17 (null = no pricing page
  readable; see the work log for the per-tool pricing evidence).
