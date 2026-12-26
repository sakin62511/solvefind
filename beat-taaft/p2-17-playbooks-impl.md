# P2-17 — Playbooks / guide layer — IMPLEMENTATION BRIEF

**Analysis context:** `analysis-2026-12-26.md` §2 (current website/app
state — steps per tool, no guide layer), §3 row 25, §4 item 17.
**Status:** SPEC ONLY before this brief. No artifact edited by this brief.
**Applies to:** website artifact `solvefind` first, then app artifact
`solvefind-app` (guides view). One shared data file in the repo
(`guides.json`); both surfaces render from it.

---

## 1. Grounding — repo vs live (read before touching anything)

The builder sees the live code; live is the source of truth. The repo copies
below were read 26 Dec 2026 and may differ from live.

- **Website repo copy:** `~/workspace/solvefind/site/index.html` (HEAD
  `d45682d`, modified 26 Dec 14:28). It **predates** the fix round (26 Dec
  20:56–21:03 website / 21:29 app) and the P0-1 promotion (commit `91a350a`).
  Section anchors below are repo anchors — verify each one exists live
  with the same id before editing. The repo numbering (niches `01`, why
  `02`, methodology `03`, community `04`) is already renumbered by the
  Just Landed insertion (P1-5) — follow live numbering.
- **Counts (26 Dec 2026, do NOT hardcode):** website 35,111 unique tools ·
  **733 verified alive** after the P0-1 promotion; app 35,171 rows · **722
  active** expected after migration 0012. Category counts in the repo
  (excel 38, website 145, video 233, design 190, research 86 = 692) are
  pre-promotion — recompute from the live catalog at build time.
- **What exists today:** every Verified-5 tool already carries numbered
  "How to solve it" steps + a "Watch out" limits line, rendered in the
  result rows and the detail modal. A guide is a **wrapper around that
  existing answer**, not a new content type: short answer + the Verified-5
  + the steps, in reading order, with a date on it.
- **The 7 P0-1 problems** (from `p0-coverage-expansion-plan.md`): plan a
  trip, learn a language, find a free CRM, automate emails, background
  removal, CV/resume, PDF tools. **Plus Excel** ("Excel formula problem",
  the benchmark problem in analysis §1) = **8 first guides**.

## 2. Guide format (locked)

### Structure — every guide, same order, no exceptions
1. **Title** — the problem phrased as the user asks it, e.g. "How to fix
   an Excel formula problem (free tools that work)". Titles are plain
   problem language, never keyword-stuffed, never "Best 5 AI tools…".
2. **"Last updated <date>"** — directly under the title, mono, always
   visible. The date is data (see §4), never hand-typed in the page.
3. **The short answer (2–4 sentences, answer-first).** Names the #1 tool
   and what it does, in plain words. Written by hand, once per guide
   (see §4). Example shape: "Use GPTExcel — paste the broken formula,
   it explains the error and gives you a working one. It is actually
   free, checked 26 Dec 2026. The other four tools below cover the cases
   GPTExcel doesn't."
4. **The Verified-5, as a table/list.** The same five tools, same order,
   same badges (verified-alive + free badge with date), same "Best for"
   line as the `?q=` answer for that problem. Each tool links to its
   detail (website: detail modal; app: `#/tools/<slug>`) and carries its
   direct Visit link. **The guide's tool list is rendered from the live
   search result, not copied into the guide text** — see §4 for how
   staleness is handled.
5. **How to do it — the steps.** The catalog steps for the #1 and #2
   tools, in full (the other three tools' steps stay behind their
   "How to solve it" expanders, as on the results page). Steps are the
   catalog's own words — never rewritten for the guide.
6. **Watch out.** The limits lines for the five, verbatim from the
   catalog. If a tool has no limits text, nothing is invented for it.
7. **What it costs.** One line per tool: the free badge text with its
   date (P0-3 rule — stale badges render as overdue here too, same as
   on the card).
8. **FAQ (2–3 questions, hand-written).** Questions a real user asks
   ("Do I need to sign up?", "Will this work on my phone?"). Answers
   are factual, dated where they make a claim, and never promise what
   the catalog doesn't support.
9. **"How we checked" line.** One sentence + a link to `#methodology`:
   "These 5 tools were checked alive on <date> by <method>. We earn
   nothing from any listing — 0 paid placements." The date is the
   newest `checked` date among the five.

### Length
- **400–700 words of hand-written text** (short answer + FAQ) + the
  rendered Verified-5 and steps. A guide that needs more than 700 words
  is two guides, not a longer one. No 2,000-word SEO article — the
  answer is the product, the guide is the answer in reading order.

### Honesty rules (non-negotiable)
- **Only verified-alive tools appear.** A guide never lists, names, or
  recommends an unverified tool — not even in an "also try" line.
- **Every dated claim carries its date.** Free badges show their read
  date; the "checked alive" line shows its date; the guide itself shows
  "Last updated". A claim without a date is a bug.
- **No tool is recommended for a job its catalog record doesn't support.**
  The short answer and FAQ may only restate what the catalog's `best`,
  `steps`, and `limits` fields already say.
- **No invented numbers.** No "saves you 3 hours", no "used by 10,000
  people", no star rating. The only numbers in a guide are the catalog's
  (5 tools, dates, free/paid verdicts).
- **If the Verified-5 for the problem changes, the guide is stale until
  regenerated** (see §4). A stale guide shows a banner, never a silently
  wrong answer.

## 3. The 8 first guides (and the order after them)

| # | Guide (slug) | Problem (`?q=`) | Why first |
|---|---|---|---|
| 1 | `excel-formula-problem` | Excel formula problem | The benchmark problem (analysis §1); the most proven Verified-5 |
| 2 | `remove-background` | Remove image background | P0-1; was a wrong-Verified-5 fix-round item — guide only ships once the fix-round verdict is final |
| 3 | `cv-resume` | Make a CV / resume | P0-1; must NOT be cv.cm/v (video editor) — the guide's five must be real CV builders |
| 4 | `pdf-tools` | Compress / merge / convert a PDF | P0-1; must NOT be PDF chat/summarize tools |
| 5 | `plan-a-trip` | Plan a trip | P0-1 honest-empty problem |
| 6 | `learn-a-language` | Learn a language | P0-1 honest-empty problem |
| 7 | `free-crm` | Find a free CRM | P0-1 honest-empty problem; "free" is the brand |
| 8 | `automate-emails` | Automate emails | P0-1 honest-empty problem |

**Rule:** a guide ships only when its problem has a genuine Verified-5
(5 genuine matches, or the documented fill rule with "related" marks).
An honest-empty problem with no verified tools yet gets **no guide** —
a guide with no answer is worse than no guide. Guides 5–8 therefore
ship as their P0-1 coverage lands, not all on day one.

**After the first 8:** one guide per remaining niche tile (20 tiles on
the homepage) + one per category (5), in the order the P0-1 coverage
expansion reaches them. No guide is written for a niche whose Verified-5
is still a fix-round item (wrong answers) — the guide inherits the
answer, so a wrong answer makes a wrong guide.

## 4. Data — `guides.json` (hand-written text + rendered answer)

### File
New repo file: `~/workspace/solvefind/guides.json` (repo root). It holds
**only the hand-written parts** — the tool list is never stored in it.

```json
{
  "generated": "2026-12-26T22:00:00+06:00",
  "guides": [
    {
      "slug": "excel-formula-problem",
      "query": "Excel formula problem",
      "title": "How to fix an Excel formula problem (free tools that work)",
      "short_answer": "Use GPTExcel — paste the broken formula, …",
      "faq": [
        {"q": "Do I need to sign up?", "a": "…"},
        {"q": "Will this work on my phone?", "a": "…"}
      ],
      "last_updated": "2026-12-26",
      "verified_five_fingerprint": "gptexcel.uk|formulabot…|…",
      "verified_five_checked": "2026-12-26"
    }
  ]
}
```

| Field | Meaning |
|---|---|
| `slug`, `query`, `title`, `short_answer`, `faq` | Hand-written, once per guide. `query` is the exact `?q=` string whose Verified-5 the guide renders. |
| `last_updated` | `YYYY-MM-DD` — the date the guide text was last edited **or** its Verified-5 last changed, whichever is later. Set by the regeneration script, never by hand. |
| `verified_five_fingerprint` | Canonical URLs of the guide's five tools, in order, joined with `\|`. Written by the regeneration script at guide build time. This is the staleness detector (§5). |
| `verified_five_checked` | Newest `checked` date among the five at build time. Shown in the "How we checked" line. |

### Who writes it
- **Hand-written part** (title, short answer, FAQ): written once per
  guide by the agent/owner, reviewed like any site copy. Kept short
  (§2 length rule).
- **Generated part** (fingerprint, checked date, `last_updated`):
  repo script `build_guides.py` (or a node script — match the repo's
  existing tooling; `verify.py` is Python, `probe-verify.js` is Node;
  either is fine, pick one and note it). The script runs the website
  search (`search.js`) for each guide's `query`, takes the top 5, and
  writes the fingerprint + checked date. **It never edits the
  hand-written text.**
- The script runs in the same commit as any catalog change that alters
  a guide's Verified-5 (same rule as `just-landed.json` and
  `verified-tools.json` — one commit, catalog + derived files together).

### Staleness (the guide must never lie about its own answer)
- At render time, the site/app computes the live Verified-5 for the
  guide's `query` and compares its fingerprint with the stored one.
- **Match:** render normally.
- **Mismatch:** render the guide with a banner at the top, exact copy:
  > "This guide's answer changed since it was last updated on
  > <last_updated> — the tools below are the current verified answer."
  and render the **current** five (never the stale stored five). The
  banner stays until `build_guides.py` is re-run and the fingerprint
  updated in a commit.
- The banner rule applies on both surfaces. A guide is never rendered
  from a stored tool list — the stored list exists only as a fingerprint.

## 5. Where guides live

### Website
- **URLs:** `/guides/<slug>/` (e.g. `/guides/excel-formula-problem/`).
  The website is a static artifact, so each guide is a real file:
  `site/guides/<slug>/index.html`, generated by `build_guides.py` from
  `guides.json` + the live search result at generation time — **but**
  the tool list inside the generated HTML is rendered by client-side JS
  from the inlined catalog at view time (same search port as `?q=`), so
  the page is never a frozen copy of the five. The static HTML carries
  the title, short answer, FAQ, "last updated", and the JSON-LD (§6);
  the Verified-5 section is a `<div id="guideAnswer">` filled by JS on
  load, with the fingerprint check (§4) running before render.
- **Discovery:** (a) a "Read the guide →" link under the Verified-5
  rows on the matching `?q=` answer (shown only when a guide exists
  for that query); (b) a "Guides" link from the niche tile for that
  problem; (c) a guides index at `/guides/` listing all 8 with their
  "last updated" dates. No homepage section — guides are reached from
  answers, not pushed at visitors.
- **Section numbering:** guides are not part of the homepage guided
  sequence (niches/why/methodology/community) — no renumbering.

### App
- **Route:** `#/guides/<slug>` (new view) + `#/guides` index. Same
  `guides.json` fetched from the raw repo URL (same pattern as the
  Just Landed feed fetch), cached in `localStorage` with the same
  last-known guard. The Verified-5 renders from the app's live
  `searchTools` result for the guide's `query` — same fingerprint check
  as the website.
- **Discovery:** same as the website — a link under the results and
  from the category/niche view when a guide exists for that problem.
- **No new server action, no schema change, no migration.** Guides are
  a client-side render of a static file, like the Just Landed feed.

## 6. JSON-LD schema

Every guide page carries one `HowTo` block (the guide is a how-to), plus
the site's existing `WebSite`/`CollectionPage` context where it already
exists. Do not add `Article` — the guide is instructions, not news.

```json
{
  "@context": "https://schema.org",
  "@type": "HowTo",
  "name": "How to fix an Excel formula problem (free tools that work)",
  "description": "<short answer, first 1–2 sentences>",
  "datePublished": "2026-12-26",
  "dateModified": "2026-12-26",
  "step": [
    {"@type": "HowToStep", "name": "Paste the broken formula into GPTExcel", "text": "<catalog step 1 text>"},
    {"@type": "HowToStep", "name": "…", "text": "…"}
  ],
  "tool": [
    {"@type": "SoftwareApplication", "name": "GPTExcel", "url": "https://gptexcel.uk/", "applicationCategory": "Excel formulas", "offers": {"@type": "Offer", "price": "0", "priceCurrency": "USD"}}
  ]
}
```

Rules:
- `dateModified` = `last_updated` from `guides.json`. `datePublished` =
  the date the guide first shipped (kept in the file, added by hand on
  first publish, never changed after).
- `step` = the catalog steps of the #1 tool only (the steps rendered in
  full in §2 item 5). Step text is the catalog's words.
- `tool` = the five tools, each with `name`, `url`, and an `offers`
  block **only when the free verdict is fresh** (P0-3): `price: "0"` iff
  `free === true` and fresh; omit `offers` entirely for paid or
  pricing-not-verified tools. Never state a price amount (P1-10 rule).
- The JSON-LD is generated by `build_guides.py` from the same data as
  the page — never hand-written per guide, so it cannot drift from the
  rendered answer.
- App: the same JSON-LD object via the existing `useJsonLd` helper
  (already used for `CollectionPage`/`ItemList` in `ResultsSection`).

## 7. Acceptance criteria

1. All 8 first guides exist (or, for guides 5–8, are explicitly held
   with the reason "no genuine Verified-5 yet" — a held guide is a
   correct state, not a missing one).
2. Each guide renders its problem's live Verified-5 — same 5 tools, same
   order, same badges and dates as the `?q=` answer for that query.
3. "Last updated" shows on every guide; `dateModified` in the JSON-LD
   equals it.
4. Staleness test: change one tool in a guide's Verified-5 in a staging
   copy → the banner appears with the exact copy in §4 and the current
   five render; re-run `build_guides.py` → the banner clears and the
   fingerprint updates.
5. No guide names or links an unverified tool anywhere (check the
   rendered HTML + the JSON-LD `tool` array).
6. Hand-written text is 400–700 words per guide (count the short answer
   + FAQ; the rendered tool list and steps don't count).
7. 390px audit clean (0px overflow) on a guide page, website and app.
8. The guides index lists every shipped guide with its "last updated"
   date; held guides are not listed.

## 8. Open questions / risks for the parent

- **Who writes the short answer + FAQ?** This brief assumes the agent
  drafts them and the owner reviews — the copy is short (8 × ~500
  words) but it is the site's voice. If the owner wants to write them
  himself, guides 1–4 can ship with the tool list only and the text
  added later — flag which route he wants.
- **Guides 2–4 depend on fix-round verdicts** (background removal,
  CV/resume, PDF tools were wrong-Verified-5 items). A guide built on
  a wrong five is a wrong guide — the build order is fix round first,
  guides second for those three.
- **Guide vs static task page (P2-19):** a guide and a task page cover
  the same problem. The guide is the reading-order version (short
  answer + FAQ); the task page is the indexable answer page. They share
  the Verified-5 renderer and the fingerprint check. If the owner wants
  only one of the two, the guide is the one to keep (it carries the
  human text); the task page is the one to drop (it is pure SEO
  surface). Flag the choice — this brief builds both as specified.
