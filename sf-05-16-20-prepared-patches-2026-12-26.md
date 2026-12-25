# SF-05 / SF-16 / SF-20 — prepared patches (not applied)

Date: 26 Dec 2026. Author: SolveFind BUILD specialist (repo-side).
Context: commit `89981c4` fixed SF-01–SF-20 "except SF-05/06/07/16/20, not specified". SF-06 and SF-07 were implemented + probe-verified this session (search.js + probe-verify.js, 107/107 pass — see commit below). **SF-05, SF-16 and SF-20 are NOT implemented here — this file is the prepared patch + report for each.**

## SF-05 — coverage balance (NOT applied — prepared patch)

### Measured imbalance (26 Dec 2026, `tools.json`, 692 tools)

| Sub-intent | Tools | Effect today |
|---|---|---|
| video\|edit | 154 | deep |
| design\|image | 144 | deep |
| website\|build | 103 | deep |
| video\|generate | 44 | ok |
| research\|papers | 39 | ok |
| research\|search | 34 | ok |
| website\|design | 33 | ok |
| excel\|formula | 25 | ok |
| video\|captions | 20 | ok |
| design\|logo | 18 | ok |
| design\|photo | 17 | ok |
| video\|repurpose | 15 | ok |
| design\|social | 11 | ok |
| research\|summarize | 11 | ok |
| excel\|dashboard | 8 | thin — 5 genuine + 0 fill is impossible; fill covers it honestly |
| website\|fix | 6 | thin |
| excel\|clean | **3** (SheetAI, Arcwise AI, AskCSV) | Verified-5 = 3 genuine + 2 fill |
| website\|seo | **3** (CrakSEO Search Console MCP, PageGenie, LogNorm) | Verified-5 = 3 genuine + 2 fill |
| research\|notes | **2** (NotebookLM, LibreAI) | Verified-5 = 2 genuine + 3 fill |
| excel\|automate | **2** (Numerous.ai, Coefficient) | Verified-5 = 2 genuine + 3 fill* |

\* SF04b probe documents the automate case: the other 3 slots also qualify as genuine via the name path (Excel-named tools), so the 2 automate tools still lead.

**Why not applied now:** adding tools changes the catalog count (692 → 69x), which desyncs three things the trending-rebuild coordinator owns or that need a coordinated update: (1) `site/index.html` hardcodes 688 verified-alive / 692 tools / 79 actually-free in the trust strip + meta description + verify logline; (2) `votes.json` must be regenerated to the new length (probe SF13a asserts 692 entries, all zero); (3) `verify-results.json` must be regenerated 1:1. A quiet repo-side add would break probes and the live site copy. Apply after the coordinator's done signal, as one coordinated change.

### Candidate tools (UNVERIFIED — names only, from published 2026 roundups; never add without the pipeline in §"Apply steps")

No URLs are written here on purpose: the exact URL must come from the vendor's own site at apply time (never guessed from a domain). Sources: https://resources.rework.com/tools/ai-tools/best-ai-tools-for-excel , https://altaitools.com/top/best-ai-tools-for-excel-automation/ , https://v1.memorylake.ai/en/blogs/best-notebooklm-alternatives , https://testedintelligence.com/8-best-notebooklm-alternatives-in-2026-free-paid/ , https://backlinkprice.com/blog/best-ai-seo-ranking-tools , https://www.cysoro.com/blog/best-generative-ai-seo-software/ (all retrieved 26 Dec 2026).

- **excel\|automate (2 → target ≥5):** Autosheet (formerly GPT for Work — bulk-row agent work inside Excel/Sheets); Quadratic (data + code + AI hybrid spreadsheet); Microsoft Power Automate (recurring Excel workflows). Do NOT re-add Zapier / Make — both are already in the catalog under other sub-intents and `merge.py` dedupes by name.
- **research\|notes (2 → target ≥5):** Mem (folderless capture, auto-organises, answers from notes); Tana (AI-native outliner, supertags); Capacities (object-based notes, free Basic tier); Obsidian (free local-first notes + graph); Logseq (free open-source outliner). Fit note: Obsidian/Logseq are note apps first, AI second — acceptable for the "organise my notes" problem, but Mem/Tana/Capacities are the closer AI fit.
- **website\|seo (3 → target ≥5):** Surfer (content scoring, from ~$49/mo, 7-day trial, no free tier); NeuronWriter (NLP scoring, from ~$23/mo, limited free tier per one roundup — hand-check before claiming free); Frase (SERP briefs + scoring, from ~$39/mo, trial only); Clearscope (editorial grading, from ~$129/mo); SE Ranking (all-in-one tracking, from ~$55–129/mo). Pricing honesty: most are paid-only — set `free: false` (or `null` if unverified) and NEVER write "free trial" in `limits`/`desc`/`best` for a non-free tool (`merge.py: sanitize_limits` + probe SF19c enforce this).
- **excel\|clean (3 → target ≥5):** Autosheet (bulk row cleaning); Quadratic (data cleanup with code + AI). Weakest candidate pool of the four — if no further verified candidates survive the pipeline, leave at 3 genuine + 2 honest fill; the tiered system already reports that honestly (probe SF04a pattern). Do not pad with tools that do not clean data.
- **Audio / translation / speech-to-text (0 tools — the S06/S07/S12 honest-empty intents):** out of scope for this patch's four thin subs, but the same pipeline applies if the owner ever wants those categories. Adding a category is a bigger change (new `CAT_KW`/`SUB_KW` entries + niche problems + probes) — separate decision.

### Apply steps (when the coordinator signals done)

1. For each candidate: take the exact URL from the vendor's own homepage. Add a record to `tools.json` with `category`/`sub` as above, `free` set ONLY from a hand-check of the vendor pricing page (`true` = verified free tier, `false` = paid-only, `null` = not verified), `desc`/`best` in the catalog's one-line style, `limits` via `sanitize_limits` wording, `steps` in the 5-step how-to style, `source: "dataset"`, `checked` = today's date.
2. Run `python3 verify_curl.py` (full pass — it writes `tools.json` in place, `verify-results.json` 1:1, and `verify-review-<date>.json`). Any candidate that is not HTTP 200 after redirect-following, or that redirects to a parked/junk destination, is REMOVED, not kept unverified — unless it is a bot-blocked site proved alive by a real browser fetch (`browser_verified.json`, SF-01 rule).
3. Regenerate `votes.json` to the new tool count (all zeros — never invent votes, SF-13).
4. Update `site/index.html` trust-strip counts + meta description + verify logline to the new totals (or confirm the coordinator's rebuild computes them live).
5. Run `node probe-verify.js` — must be 107+ pass, 0 fail. Add probes for the new genuine counts (e.g. an SF04-style probe asserting the thin sub now returns 5 genuine, 0 fill).
6. Commit + push with the new counts in the message.

## SF-16 / SF-20 — finding text NOT on file (cannot implement without the source)

The Tinyfish audit's full finding text lives only in the ChatGPT chat (https://chatgpt.com/c/6b2ecd4b-e048-83e8-85d3-d28a72fa67dc, 26 Dec 2026 ~02:08–02:14). The repo, `~/MEMORY.md`, `~/memory/topics/ai-tools-directory.md` and the 26 Dec daily memory record all list SF-16 and SF-20 only as "NOT addressed" — **their titles, severity and specifics were never captured anywhere this agent can read.** The task handoff labels the five unaddressed findings only as "(coverage balance, Bangla morphology, ranking standards)" — three labels for five findings, so SF-16/SF-20 cannot even be matched to a label with confidence. **Nothing is invented here.**

Recovery steps (for the parent/owner — this agent cannot open that ChatGPT chat):
1. Re-open the audit chat above and copy the SF-16 and SF-20 finding text verbatim into this file (or into `~/memory/topics/ai-tools-directory.md`).
2. If the chat is unavailable, re-run the Tinyfish audit (TinyFetch worked; TinySearch/browser automation did not start — wallet was −$1.31) or a fresh ChatGPT repo review and capture all 20 findings in writing this time.
3. Then apply the same pattern used for SF-06/SF-07 this session: implement ONLY if safe and probe-verified; otherwise write the fix as a prepared patch + report. Never break the probe suite (currently 107/107).

What is already known to be safe to assume: SF-16/SF-20 are NOT verification-integrity, pricing-honesty, dedupe, votes, free-filter or bare-query issues — those are SF-01/02/03/04/08/09/10/11/12/13/14/15/17/18/19, all fixed in 89981c4 or reverted per owner decision. Do not re-fix those under the SF-16/20 label.

## Also flagged during this session (not SF-05/06/07/16/20 — for the next verification pass)

- **Rows (`https://rows.com/product`, excel\|dashboard, flagship, verified true / http 200 on 2026-12-26):** a Dec 2026 roundup (https://resources.rework.com/tools/ai-tools/best-ai-tools-for-excel) claims "Rows AI shut down on May 31, 2026 after Superhuman acquired the Berlin-based company". A curl from this VM on 26 Dec 2026 returned 302 on `https://rows.com/` and timed out (000) on `/product` — inconclusive (this VM's network is flaky; the 89981c4 notes record 269 false http=0 in one pass). **Do not remove Rows on this evidence.** Next verification pass should browser-fetch rows.com/product and confirm the product is actually live, not just a 200 from a shutdown/acquisition notice page. Same check applies in general: curl-200 proves the link is alive, not that the product still exists.
