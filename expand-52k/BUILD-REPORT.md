# SolveFind 52k expansion — BUILD REPORT (Phase 1 + Phase 2, final)

Date: 26 Dec 2026. Builder: catalog DATA BUILD subagent (Phase 2).
Build script: `expand-52k/phase2_build.py` (fresh implementation of the Phase 1
rules; it reads only data files and never imports or executes `merge.py`,
`curate.py` or `phase1_build.py`). Raw downloads: `expand-52k/src/`.
Phase 1 detail: `expand-52k/phase1-note.md`. Diagnostics:
`expand-52k/phase2-diag.json`.

## Headline totals

| Surface | Total |
|---|---|
| Website catalog (`tools-extended.json`) | **35,274** |
| App DB after migrations 0007–0009 | **35,274** (692 existing + 34,582 new) |
| Verified-alive (of the 692) | **687** (5 failed: 4 per migration 0006 + Excelformularizer demoted 26 Dec 2026, see below) |
| Still-unverified (all new tools) | **34,582** |

| Layer | Count |
|---|---|
| 692 verified (preserved byte-identical) | 692 |
| Phase 1 base new (HF dataset) | 16,017 built, 16,016 in outputs (see exclusion) |
| Phase 2 new (all sources below) | 18,566 |
| **All new** | **34,582** |
| **Grand total** | **35,274** |

## Demotion: Excelformularizer (26 Dec 2026)

**Tool:** Excelformularizer — https://excelformularizer.com/ — was #5 in the
Verified-5 for "Excel formula problem" (excel/formula).

**Evidence (re-verified live 26 Dec 2026 ~20:17 Dhaka, both ways):**
- curl: HTTP 200, but the entire 452-byte body is only a Cafe24
  "service expired" redirect script — `window.location.href =
  "//hostinfo.cafe24.com/serviceExpire/expiration.html?domain=" + hostname`.
  The status code alone looked alive; the body proves the hosting is expired.
- Browser fetch: the domain no longer serves any Excel tool — the crawled
  page is unrelated Korean debt-rehabilitation (대구개인회생) spam.

**Verdict: DEAD. Demoted to `verified:false` on both surfaces:**
- Website: `tools.json` — `verified: true` → `false`, `checked_at` stamped
  2026-12-26T20:18:03+06:00, `verified_via` → `curl+browser-fetch`, with a
  `demoted` reason field on the record. Verified-alive count 688 → **687**.
- App: `app.db` tools id 27 (slug `excelformularizer`) — `status` `active` →
  `failed`, `review_reason` + `review_since` stamped 2026-12-26, `http_status`
  200, `last_check_at` 2026-12-26, `settings.catalog_version` 7 → 8. The SQL
  is saved as `expand-52k/demotion-excelformularizer-2026-12-26.sql`
  (mirrors the app's own liveness-failure path in `server/src/actions.ts`
  `applyCheck`; deliberately NOT a numbered migration — 0010 belongs to the
  dupe-cleanup agent, 0011 is reserved for Kaggle). Note: the 52k-expansion
  duplicate row id 21689 (slug `excel-formularizer`, same URL) was already
  `failed` and is untouched.

**Re-probe "Excel formula problem" (26 Dec 2026 ~20:20 Dhaka):** both
surfaces return the same Verified-5 — GPTExcel, Formula Bot, ChatGPT,
Claude, and new #5 **AI Excel Translator** (https://aiexceltranslator.com/,
verified:true, re-checked live: HTTP 200, real 45.9 KB tool page).
Excelformularizer appears in neither. Website probe suite: 120 passed,
0 failed.

**Shortfall vs 52,000: 16,726 tools short (67.8% of target).** This is the
honest total from every verified free, downloadable, permissively-licensed
source in the manifest. See "Why the target was not reached" below.

## Files delivered (all under `~/workspace/solvefind/expand-52k/`)

- `tools.json` — the 692 verified, byte-identical. sha256
  `93a4b17aa0f6044ef3c116a706928109559ab416680c2fd7bbff61bea05bf785`
  (`diff` against `~/workspace/solvefind/tools.json`: IDENTICAL).
- `tools-extended.json` — 35,274 compact records (9 fields only: name, url,
  category, sub, free, desc, source, verified, checked). 692 verified:true /
  checked:'2026-12-26'; 34,582 new verified:false / checked:null.
- `migration-0007.sql` — 13,000 new tools (26 INSERTs × 500 rows).
- `migration-0008.sql` — 13,000 new tools (26 INSERTs × 500 rows).
- `migration-0009.sql` — 8,582 new tools (18 INSERTs × 500 rows).
  All three: multi-row INSERTs, each statement followed by
  `--> statement-breakpoint`, each file ending with the catalog_version bump
  copied exactly from 0006. Columns per spec; `status='failed'`,
  `free=NULL`, `review_reason='Not yet verified — pending first liveness
  check (SolveFind 52k expansion, 26 Dec 2026).'`, created/updated_at as
  `strftime('%s','now')*1000`. Slugs by the seedCatalog algorithm
  (slugify(name); on collision append `-`+slugify(first domain label), then
  `-2`, `-3`…), seeded with the 692's possible slugs so no new slug can
  collide with a live row.
- `phase2-new-tools.json` — full 12-field Phase 2 records (audit artifact).
- `phase2_build.py`, `phase2-diag.json`, `src/` (raw downloads).
- `BUILD-REPORT.md` (this file), `sources-manifest.json`.

## Per-source counts (Phase 2; kept = new tools added)

| Source | License | Raw rows | Kept |
|---|---|---|---|
| lakey009/AI-Tools-List (GitHub) | MIT | 19,466 | 11,565 |
| aitoolbuzz/ai-tools-database-25k (HF) | CC-BY-SA-4.0 | 25,004 | 3,595 |
| ToolDirectory/ai-tools-and-ai-graveyard (HF) | CC-BY-4.0 | 2,583 | 1,091 |
| sultan57/ai-tools-and-agents Intelloro (HF) | CC-BY-4.0 | 1,321 | 617 |
| agipicks/ai-tools (HF) | CC-BY-4.0 | 1,035 | 407 |
| zerocostaipro/free-ai-tools-2026 (HF) | MIT | 989 | 319 |
| jqzdev/meetnewai-ai-tools-catalog (HF) | CC-BY-4.0 | 607 | 258 |
| Scq598588/ai-tools-china (HF) | MIT | 569 | 237 |
| aiusecases-dev/ai-tools-ranked (HF) | CC-BY-4.0 | 257 | 17 |
| safelegalaidata/legal-ai-tools (HF) | CC-BY-4.0 | 131 | 88 |
| joylarkin/AI-Coding-Tools (HF) | MIT | 166 | 85 |
| awesome lists (mahseema on-disk + 3 READMEs) | MIT / CC0 / CC-BY-4.0 | 1,017 | 273 |
| ComparEdge/ai-tools-pricing-2026 (HF) | CC-BY-4.0 | 104 | 4 |
| haseeb788/ai-tools-dataset (HF) | MIT | 50 | 1 |
| i4ubusiness/ai-tools-germany (HF) | CC-BY-4.0 | 48 | 9 |
| vincentcouey/ai-gtm-tools-2026 (HF) | CC-BY-4.0 | 30 | 0 |
| **Phase 2 total** | | **53,377** | **18,566** |

Phase 1 (HF base dataset, CC-BY-4.0): 16,762 records → 16,017 kept
(drop detail in `phase1-note.md`).

## Per-category counts

| Category | 692 verified | All new (P1+P2) | Extended total |
|---|---|---|---|
| research | 86 | 20,125 | 20,211 |
| website | 145 | 5,892 | 6,037 |
| design | 190 | 4,158 | 4,348 |
| excel | 38 | 2,362 | 2,400 |
| video | 233 | 2,045 | 2,278 |
| **Total** | **692** | **34,582** | **35,274** |

Phase 2 alone: research 15,965 / website 994 / video 673 / design 487 /
excel 447. Phase 1 alone: website 4,898 / research 4,160 / design 3,671 /
excel 1,915 / video 1,373.

## Dedupe stats

Phase 2 (53,377 raw rows → 18,566 kept; 34,811 dropped):

| Drop reason | Count |
|---|---|
| Duplicate canonical URL | 30,697 |
| Duplicate lowercase name | 3,275 |
| ToolDirectory graveyard (dead tools) | 661 |
| No recoverable URL | 127 |
| Bad name (empty / >100 chars / CJK) | 51 |

Global dedupe keys (also recorded in `sources-manifest.json`): canonical URL
(https, no `www.`, no trailing slash, no query/fragment, lowercase host+path)
+ lowercase name, across ALL sources + the 692 + the Phase 1 base set.
Phase 1 drops (from `phase1-note.md`): 20 no URL, 1 duplicate URL, 172
duplicate names, 23 BLOCKED_HOSTS, 529 already in the 692.

## Batch verification plan (first liveness pass)

Pending (unverified) tools: **34,582**. At 2,500 checks per daily run:

- **34,582 ÷ 2,500 = 13.8 → 14 days** for the first full pass.
- Phase 2 only (18,566): 7.4 → **8 days**.
- Phase 1 only (16,016): 6.4 → **7 days**.

Suggested order: Phase 1 first (its ~2,650 non-Active rows are the most
likely dead), then Phase 2 by source — lakey009 first (no liveness field at
all), then aitoolbuzz (its own Status field says ~2,558 of its rows were
already dead at capture in Jan 2026). Every new row is `status='failed'`
with the "Not yet verified" review reason, so the batch pass promotes
survivors to `active` and leaves the dead in `failed`.

## Licenses / attribution (for the website footer)

- **CC-BY-SA-4.0 — aitoolbuzz/ai-tools-database-25k-aitoolbuzz**
  (https://huggingface.co/datasets/aitoolbuzz/ai-tools-database-25k-aitoolbuzz):
  only name + URL + Task were taken; **fresh short descriptions were
  written** (facts only) and its verbatim Short Descriptions were never
  copied. Share-alike note applies to any adapted description text.
- **CC-BY-4.0 — credit these in the footer:**
  - everyinfra/global-16k-ai-tools-directory-dataset (Phase 1 base)
    — https://huggingface.co/datasets/everyinfra/global-16k-ai-tools-directory-dataset
  - ToolDirectory/ai-tools-and-ai-graveyard
    — https://huggingface.co/datasets/ToolDirectory/ai-tools-and-ai-graveyard
  - sultan57/ai-tools-and-agents (Intelloro data)
    — https://huggingface.co/datasets/sultan57/ai-tools-and-agents
  - agipicks/ai-tools — https://huggingface.co/datasets/agipicks/ai-tools
  - jqzdev/meetnewai-ai-tools-catalog
    — https://huggingface.co/datasets/jqzdev/meetnewai-ai-tools-catalog
  - aiusecases-dev/ai-tools-ranked
    — https://huggingface.co/datasets/aiusecases-dev/ai-tools-ranked
  - safelegalaidata/legal-ai-tools
    — https://huggingface.co/datasets/safelegalaidata/legal-ai-tools
  - ComparEdge/ai-tools-pricing-2026
    — https://huggingface.co/datasets/ComparEdge/ai-tools-pricing-2026
  - i4ubusiness/ai-tools-germany
    — https://huggingface.co/datasets/i4ubusiness/ai-tools-germany
  - vincentcouey/ai-gtm-tools-2026
    — https://huggingface.co/datasets/vincentcouey/ai-gtm-tools-2026
  - ikaijua/Awesome-AITools — https://github.com/ikaijua/Awesome-AITools
- **MIT (clean):** lakey009/AI-Tools-List, zerocostaipro/free-ai-tools-2026,
  Scq598588/ai-tools-china, joylarkin/AI-Coding-Tools,
  mahseema/awesome-ai-tools, haseeb788/ai-tools-dataset.
- **CC0 (clean):** filipecalegario/awesome-generative-ai,
  jamesmurdza/awesome-ai-devtools.
- No logos were shipped. No marketing copy was copied beyond short factual
  descriptions (≤14 words via the Phase 1 `make_desc` rule).

## Verification performed (all pass)

- `tools.json`: `diff` vs `~/workspace/solvefind/tools.json` → IDENTICAL;
  sha256 `93a4b17a…` unchanged.
- `tools-extended.json` parses; 35,274 = 692 + 16,016 + 18,566; every record
  has exactly the 9 compact fields; 692 verified:true / checked 2026-12-26;
  34,582 verified:false / checked:null.
- 0 duplicate canonical URLs; 0 duplicate lowercase names across all new;
  0 overlap with the 692 by URL or name.
- 0 BLOCKED_HOSTS URLs in any new record; 0 CJK text in any new name/desc;
  all new URLs https, no `www.`, no query string, no trailing slash.
- 0 duplicate slugs across the three migration files and 0 collisions with
  the 692's possible seedCatalog slugs.
- All three migration files applied cleanly to a scratch SQLite DB (never
  `app.db`): 34,582 rows, all `status='failed'`, `free` all NULL, all steps
  valid JSON arrays of 5, 0 bad categories; `catalog_version` 4 → 7 after
  the three bump statements (70 INSERT statements total).
- 20 random new tools spot-checked by eye (mixed Phase 1 + Phase 2):
  names/URLs/categories/descs sane. (Spot-check sample is in the build log,
  not in this report.)

## Corrections and judgement calls made during the build

1. **Phase 1 exclusion — 'AI Mochi 1' (https://aimochi1.com).**
   `base-new-tools.json` contains one record on a BLOCKED_HOSTS host
   (`aimochi1.com`) that Phase 1's own drop list should have caught (the
   phase1 note lists aimochi1.com among the 23 blocked hosts hit). The file
   itself was left untouched (reuse as-is), but the record was **excluded
   from the final outputs only** — the verify rule is "no BLOCKED_HOSTS URL
   anywhere". Effect: Phase 1 contributes 16,016, not 16,017.
2. **Pre-existing blocked hosts in the 692 — NOT fixed.** `tools.json`
   itself contains 2 records on BLOCKED_HOSTS hosts: 'Softr Studio'
   (softr.io, affiliate-tracked URL) and 'Landing AI' (makelanding.ai).
   They were carried verbatim into `tools-extended.json` because the 692
   must stay byte-identical. Flag for a website-side cleanup decision; the
   migration files do not touch them.
3. **ai-china Chinese names recovered, not dropped.** 169 rows have
   Chinese-only names (e.g. 通义千问, 豆包, 可灵). The source's own English
   `id` slug was used as the display name (Tongyi, Doubao, Kling, CapCut…)
   and fresh English one-liners were written from name + category. 142 of
   the 169 survived dedupe; 0 CJK text ships anywhere.
4. **ai-gtm has no homepage URL.** Only `pricingUrl` exists, so the
   homepage was derived from its host root (e.g. jasper.ai). All 30 rows
   were already in the catalog by URL/name — **0 new tools** from this
   source. Recorded so a later merge does not re-add them.
5. **zerocost boilerplate descriptions discarded.** Its `description`
   field is review-site boilerplate ("…pricing breakdown, free tier limits,
   verified user ratings…"), so those rows got generic category
   descriptions instead of the boilerplate.
6. **Awesome READMEs: articles filtered out.** The genai README mixes
   tools with articles, papers, models and directories. Heading filters +
   headline filters (labels containing `?` or ` | `, or 7+ words) removed
   ~230 article/model/directory links. ~27 remaining awesome records point
   at blog/news announcement pages (e.g. LlamaParse's launch post) rather
   than tool homepages — the liveness pass will judge those URLs.
7. **Wayback URLs unwrapped.** One legal-ai record pointed at a
   web.archive.org snapshot; it was unwrapped to the live URL it snapshots
   (which deduped against an existing record).
8. **lakey009 names are handle-derived.** The file has no display names,
   only slugs (`scrip-ai` → "Scrip AI", `freeadcopy.com` → "Freeadcopy").
   Domain-suffix handles were stripped so no name ends in a bare TLD word.
9. **Graveyard enforced as a negative list.** 467 dead-tool names + 8 dead
   domains from ToolDirectory's `ai-graveyard.csv` were dropped from every
   source (661 Phase 2 drops), not just ToolDirectory's own file.

## Known quality limits (flagged, not hidden)

1. **Categories are coarse — worse than Phase 1.** Only 1,097 of 18,566
   Phase 2 records scored ≥2 on the CATS rules; 2,031 were mapped from a
   source-category keyword map; **15,437 (83%) fell back to `research`**
   because lakey009 and aitoolbuzz carry no usable category field. Combined,
   20,125 of 34,582 new tools (58%) sit in `research` — 16,969 of them in
   `research/papers` alone. A later category review pass is needed
   before the research bucket is presentable; this build follows the spec
   (CATS → keyword map → `research`) exactly.
2. **Liveness is unmeasured for most new tools.** ~2,650 Phase 1 rows carry
   a non-Active status in the dataset's own field; aitoolbuzz's Status says
   ~2,558 of its rows were already dead in Jan 2026; lakey009 and most
   small sources have no status field at all. Expect the 14-day liveness
   pass to fail a meaningful share. Do not present 35,274 as 35,274 live
   tools.
3. **Thin descriptions.** ~1,807 Phase 2 records got the generic
   description ("AI tool for …") because the source's Task/description was
   empty or just the tool's own name. Phase 1's 16,017 all have Task-based
   descs.
4. **URL noise (small).** 1 record points at a JetBrains plugin page
   (CodeGPT), 1 at a GitHub repo (SWE-DEV), a few at non-homepage paths
   (e.g. `/schedule-ec`, `/autopilot`) — kept verbatim (canonicalised) as
   the sources record them; liveness will sort them out.
5. **Kaggle excluded (all sets).** Downloading needs a free Kaggle account
   sign-in, which this build does not have. No Kaggle account was created.
   `sources-manifest.json` records the dedupe keys and per-source counts so
   a Kaggle merge can run later against `tools-extended.json` with the same
   canonicalisation. Kaggle 19k (CC0) is the only remaining verified large
   source; the research estimate for it was +5,700–9,500, but the overlap
   rates measured here (aitoolbuzz: 80% dup by URL; lakey: 36% dup by URL)
   suggest the low end. Even an optimistic Kaggle merge leaves a gap of
   roughly 7,000–11,000 vs 52,000.

## Why the target was not reached

The research manifest estimated ~38,200 verified reachable (16,739 base +
21,433 new). The actual total is 35,274. The difference is measured
overlap, not missing sources: URL+name global dedupe is stricter than the
research's name-only estimate; the base's real new count vs the 692 was
16,017 (not 16,739); awesome-full contributed 1 net new tool, not 224,
because lakey009 and aitoolbuzz had already claimed its tools; ai-gtm
contributed 0. No other free 10k-scale downloadable AI-tool list was found
on Hugging Face, Kaggle or GitHub in the 26 Dec research sweep (55 HF
datasets screened). Closing the remaining 16,726 gap needs the Kaggle 19k
download (account sign-in required) and/or a source type outside this
brief (licensed directory data, or a new open dataset appearing).
