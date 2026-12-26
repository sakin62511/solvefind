# P2-19 — Static task pages for SEO — IMPLEMENTATION BRIEF

**Analysis context:** `analysis-2026-12-26.md` §1 (TAAFT's `/s/<task>/`
pages, 17,663 ranking keywords), §3 row 31, §4 item 19.
**Status:** SPEC ONLY before this brief. No artifact edited by this brief.
**Applies to:** website artifact `solvefind` first (static pages are a
website feature); app artifact `solvefind-app` gets the matching route
only (§5). One repo build script generates the pages.

---

## 1. Grounding — repo vs live (read before touching anything)

The builder sees the live code; live is the source of truth. The repo copies
below were read 26 Dec 2026 and may differ from live.

- **Website repo copy:** `~/workspace/solvefind/site/index.html` (HEAD
  `d45682d`, modified 26 Dec 14:28). It **predates** the fix round (26 Dec
  20:56–21:03 website / 21:29 app) and the P0-1 promotion (commit `91a350a`).
  The website is a **static artifact** (`web_static`): every page must be
  a real file in the artifact, or rendered client-side from the inlined
  catalog. A static task page is therefore a real generated HTML file
  plus client-side rendering of the live answer (see §4) — not a server
  route, because there is no server.
- **Counts (26 Dec 2026, do NOT hardcode):** website 35,111 unique tools ·
  **733 verified alive** after the P0-1 promotion; app 35,171 rows · **722
  active** expected after migration 0012. Category counts in the repo
  (excel 38, website 145, video 233, design 190, research 86 = 692) are
  pre-promotion — recompute at build time.
- **What exists today:** shareable `?q=` answer links work
  (`?q=Excel+formula+problem` renders the Verified-5), but they are
  client-rendered from an empty shell — a crawler that doesn't run JS
  sees no answer. TAAFT's equivalent is a real indexable page per task
  (`/s/excel+formula+problem/`). This brief closes that gap without
  copying TAAFT's URL scheme or design.
- **Related work:** P2-17 guides cover the same 8 problems with
  hand-written text; P1-11 related-tasks links are the "related tasks"
  block these pages carry. The three briefs share the Verified-5
  renderer and the fingerprint staleness check — build them in the order
  P1-11, P2-17, P2-19, or together, so the shared pieces are written
  once.

## 2. Page set (first wave, then expansion)

### Wave 1 — 13 pages (ship first)
| Page | Slug | Source query |
|---|---|---|
| Excel formula problem | `excel-formula-problem` | Excel formula problem |
| Remove image background | `remove-background` | Remove image background |
| Make a CV / resume | `cv-resume` | Make a CV / resume |
| Compress / merge a PDF | `pdf-tools` | Compress a PDF |
| Plan a trip | `plan-a-trip` | Plan a trip |
| Learn a language | `learn-a-language` | Learn a language |
| Find a free CRM | `free-crm` | Find a free CRM |
| Automate emails | `automate-emails` | Automate emails |
| Excel & spreadsheets (category) | `category-excel` | — (category browse) |
| Website development (category) | `category-website` | — |
| Video editing (category) | `category-video` | — |
| Graphic design (category) | `category-design` | — |
| Research (category) | `category-research` | — |

**Rule:** a task page ships only when its problem has a genuine
Verified-5 (same rule as P2-17 §3). An honest-empty problem gets no
page — a static page with no answer is an indexed empty page, which is
worse than no page. Pages for the 4 honest-empty problems therefore
ship as their P0-1 coverage lands, not on day one. Category pages ship
whenever the category has ≥5 verified tools (all five do today).

### Wave 2 — the remaining niche tiles
One page per remaining homepage niche tile (20 tiles total; 8 are wave
1), in the order P0-1 coverage reaches them. No page for a niche whose
Verified-5 is still a fix-round item — the page inherits the answer.

### Explicitly NOT pages
- One page per tool (35,111 pages is sprawl, and tool pages would
  duplicate the vendors' own pages).
- One page per unverified tool or per search query in general (only
  curated niches + categories get static pages; everything else stays
  on the client-rendered `?q=` route).

## 3. URL scheme

- **Task pages:** `/tasks/<slug>/` — e.g.
  `https://<site>/tasks/excel-formula-problem/`.
- **Category pages:** `/tasks/category-<category>/` — e.g.
  `/tasks/category-excel/`. (Category pages live under `/tasks/` too, so
  there is one sitemap section and one generation script.)
- **Deliberate difference from TAAFT:** TAAFT uses
  `/s/excel+formula+problem/`. SolveFind uses clean hyphenated slugs
  under `/tasks/`. Do not copy TAAFT's scheme — the slug is the
  problem, readable by a human, with no `+` encoding and no `/s/`
  prefix.
- **Canonical:** each page's `<link rel="canonical">` is its own
  `/tasks/<slug>/` URL. The matching `?q=` URL is NOT canonicalised to
  the task page and the task page is NOT canonicalised to `?q=` — they
  are two routes to the same answer, and the task page is the one meant
  to rank. Add `<link rel="alternate">` from the `?q=` answer to its
  task page when one exists (a "View the permanent page" link under the
  rows), so visitors and crawlers can find it.
- **Trailing slash:** always, with a redirect rule if the host supports
  it (static artifact hosts usually serve `index.html` for the slashed
  path; verify the live host's behaviour at build time and record it —
  do not assume).

## 4. What each page contains

Every task page is a **static shell with the answer rendered twice**:
once in the static HTML (for crawlers — the SEO point of this brief)
and once by client-side JS from the live catalog (for visitors — so the
page is never a frozen copy). Both renders show the same five; if they
disagree, the JS render wins on screen and a banner says so (§5).

### Static HTML (in the generated file — what a crawler sees)
1. `<title>`: "<Problem> — 5 verified free tools | SolveFind" (e.g.
   "Excel formula problem — 5 verified free tools | SolveFind").
   Category pages: "<Category name> — verified free tools | SolveFind".
2. `<meta name="description">`: one sentence, hand-written per page
   (stored in the page manifest, §5) — the short answer's first
   sentence, not a generated string.
3. **The Verified-5, fully rendered in static HTML:** rank, name (as a
   link to the tool URL), one-line desc, "Best for", free badge with its
   read date, "✓ Verified alive — checked <date>". This is the same
   content as the `?q=` rows, rendered at generation time from
   `tools.json` via the website search (`search.js`).
4. **"Why these 5?"** — the same honesty box as the results page (genuine
   count, fill marks, "votes re-order, never select").
5. **Related tasks** (P1-11): links to the neighbouring task pages
   (same category first, then the other wave-1 problems). Plain `<a>`
   links — this is the internal-link graph that makes the pages
   crawlable as a set.
6. **JSON-LD** (§6).
7. **"Answer last checked <date>"** line + a link to the live `?q=`
   answer ("See the live answer").

### Client-side (what a visitor sees)
- On load, the page runs the website search port for its query and
  re-renders the answer section from the live inlined catalog (same
  `renderResults` path as `?q=`, minus the search bar — the page IS the
  answer, so no search box is shown above it; the site header search
  remains).
- **Fingerprint check:** the generated file carries the fingerprint of
  the five it was generated with (same `verified_five_fingerprint`
  mechanism as P2-17 §4). If the live five differ, the page shows the
  live five with the banner: "This page's answer changed since it was
  last generated on <date> — the tools below are the current verified
  answer." The static HTML is never edited by the browser — the banner
  + live render are the correction, and the regeneration (§5) is the
  fix.
- Votes, saves, sort, price chips, compare toggle (P1-6), and show-all
  (P1-7) work exactly as on the `?q=` answer — the task page is the
  same results view with a different entry URL, not a second results
  implementation. Do not fork `renderResults` for it.

### Category pages (differences from task pages)
- No single problem query: the page renders the category's verified
  tools as a browse list — the top 5 by best-match for the category's
  most-asked problem, then a "show all verified in this category" list
  (P1-7 pattern, capped at 20 rendered) — because a category has 38–233
  verified tools and a 5-tool answer would be arbitrary.
- The static HTML renders the same top 5 + the count ("233 verified
  tools in Video editing") + links to the category's task pages.
- JSON-LD is `CollectionPage` + `ItemList`, not `HowTo`.

### What a page never contains
- Unverified tools (not in the static HTML, not in the JS render).
- A filled/related slot presented as an exact match (marked "related",
  same as P1-6).
- Pricing amounts (P1-10 rule), star ratings, view/save counts as
  quality claims, or any number not from the catalog.

## 5. Generation + freshness

### Generator — repo script `build_task_pages.py` (or node; pick one, note it)
- Input: a page manifest in the repo (`task-pages.json`): slug, query
  (or category), title, meta description (hand-written, one sentence).
- For each page: run the website search (`search.js`) for the query,
  render the static HTML from the result, write the fingerprint +
  generation date into the file, and write the file to
  `site/tasks/<slug>/index.html`.
- Output is committed to the repo (the artifact is built from the repo
  — generated pages are checked in, like `tools.json`).

### Freshness — three mechanisms, in order of strength
1. **Same-commit regeneration (primary).** Every commit that changes
   the verified set (promotion, demotion, liveness batch) re-runs the
   generator and commits regenerated pages in the same commit — same
   rule as `just-landed.json`, `verified-tools.json`, and `guides.json`.
   A catalog change that alters a page's five regenerates that page.
2. **Client-side correction (safety net).** The fingerprint check (§4):
   a stale page shows the live answer + banner. A stale static page is
   never silently wrong on screen.
3. **Drift check (audit).** A weekly repo job (agent-run, same cadence
   as the pricing read) re-runs the generator with `--check` (no write)
   and reports any page whose live five differ from its generated five.
   The report goes to the parent/coordinator; a drift older than 7 days
   is a build failure, not a note — it means mechanism 1 missed a
   commit.

### Sitemap + robots
- `site/sitemap.xml`: lists the homepage, `/guides/`, and every task
  page, with `<lastmod>` = the page's generation date. Regenerated by
  the same script, same commit.
- `site/robots.txt`: allows `/tasks/`, `/guides/`; disallows `?q=` (the
  client-rendered answer URLs are not the crawl target — the task
  pages are). This is the one place `?q=` is deprioritised, and it is
  deliberate: one canonical surface per answer for crawlers.

### App
- **Route:** `#/tasks/<slug>` renders the same answer from the app's
  live `searchTools` result (client-rendered, as all app views are).
  The app does NOT ship static HTML files — it is a SPA, so its task
  route is for visitors arriving from a shared link, not for crawlers.
  The website is the SEO surface; the app route is parity for humans.
- No new server action, no schema change, no migration.

## 6. JSON-LD schema

Task pages: `CollectionPage` + `ItemList` (the page is a list answer),
plus a `FAQPage` block only when the matching guide (P2-17) exists —
reuse the guide's FAQ verbatim, do not write a second FAQ.

```json
{
  "@context": "https://schema.org",
  "@type": "CollectionPage",
  "name": "Excel formula problem — 5 verified free tools",
  "description": "<meta description, same sentence>",
  "datePublished": "2026-12-26",
  "dateModified": "2026-12-26",
  "mainEntity": {
    "@type": "ItemList",
    "itemListElement": [
      {"@type": "ListItem", "position": 1, "url": "https://gptexcel.uk/", "name": "GPTExcel"}
    ]
  }
}
```

- `dateModified` = the page's generation date. `datePublished` = first
  generation date (kept in the manifest, never changed after).
- The `ItemList` carries the five tools' canonical URLs + names only —
  no descriptions in JSON-LD (the page HTML already has them; do not
  duplicate copy into structured data).
- Category pages: same shape, `ItemList` = the top 5 + `numberOfItems`
  = the category's verified count.
- The JSON-LD is generated by the script from the same search result as
  the static HTML — never hand-written, so it cannot drift from the
  rendered answer.

## 7. Acceptance criteria

1. Wave-1 pages exist as real files under `site/tasks/<slug>/index.html`
   (or are explicitly held with the reason "no genuine Verified-5 yet").
2. A crawler fetch (JS disabled — `curl` the file) shows the full
   Verified-5 in the HTML: names, descs, badges with dates, checked
   dates. No answer content is JS-only.
3. Each page's live render matches its static HTML when the fingerprint
   matches (same 5, same order, same badges/dates).
4. Staleness test: change one tool in a page's five in a staging copy →
   the banner appears with the exact copy in §4 and the live five
   render; re-run the generator → the banner clears, the static HTML
   matches again, and `<lastmod>` in the sitemap updates.
5. `sitemap.xml` lists every shipped task page with a correct
   `<lastmod>`; `robots.txt` disallows `?q=` and allows `/tasks/`.
6. No page names or links an unverified tool; no filled slot is
   unmarked; no price amount appears.
7. Related-tasks links on each page point to real shipped task pages
   (no dead internal links — check by crawling the generated set).
8. 390px audit clean (0px overflow) on a task page, website and app.
9. The `?q=` answer for a problem with a task page shows the "View the
   permanent page" link to it.

## 8. Open questions / risks for the parent

- **Host redirect behaviour (§3):** whether the static host redirects
  `/tasks/<slug>` (no trailing slash) to `/tasks/<slug>/`. Verify at
  build time; if it 404s, add a note in the methodology or a
  client-side redirect — do not assume.
- **Wave-1 holds:** pages for the 4 honest-empty problems and any
  fix-round problem (background removal, CV/resume, PDF tools) ship
  only when their Verified-5 is final. The build report must list held
  pages with reasons, not silently ship fewer pages.
- **Guide vs task page (same question as P2-17 §8):** both cover the
  same problem. If the owner wants only one, keep the guide (human
  text) and drop the task page (pure SEO surface). This brief builds
  both as specified — flag the choice, don't decide it in the build.
- **Drift-check ownership:** the weekly `--check` job needs an owner
  (same agent as the pricing read is the natural fit). Until one is
  named, mechanism 1 + the client-side banner are the freshness story
  — say so in the build report.
