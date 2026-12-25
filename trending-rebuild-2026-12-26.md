# SolveFind website — "Verified-5 Live" rebuild (26 Dec 2026)

Owner order: "oitah dekho then website ar app both banaw" (26 Dec ~04:00).
Design spec: `trending-research-2026-12-26.md` §5 + §7 (live inspection) + §8 (TAAFT re-check).
Scope: website only (Space slug `solvefind`). The app is rebuilt by a separate agent — untouched here.

## What was built

New single-file site: [site/index.html](sandbox:/workspace/solvefind/site/index.html)
(60 KB, all CSS/JS inline; catalog loads at runtime — see "Data" below).

### Hero — ink-black band, counter-pitch to the "100 tools" pitch
- H1 (up to 88px, tight tracking, balance): "Don't pick from 100. / Get the **5 verified answers**."
  Green is used loudly exactly once, on the promise ("5 verified answers"). TAAFT is never
  named on the page. Sub-line: "Other directories hand you a hundred tools and tell you to
  pick by votes." — the reel's pitch, answered, without naming it.
- Search pill IS the hero object: 64px pill, autofocus, `/` shortcut, live suggestions
  (problems, EN + Bangla + romanised), clear button, "Actually free only — no card" toggle.
- Live-typed rotating examples (EN, Bangla script, romanised: 'Excel formula problem',
  'এক্সেল ফর্মুলা সমস্যা', 'website problem', 'amar excel formula kaj korche na', 'make a logo',
  'ভিডিও এডিট', …): typed char-by-char, then the REAL Verified-5 for that problem fades in
  below as the live demo. Typing stops the moment the visitor focuses or types.
  Reduced-motion / motion-off: static demo, no typing animation.
- The demo is the real search result, computed live by the ported `search.js` — on load it
  runs `Excel formula problem` and renders its Verified-5 (GPTExcel #1) peeking below the
  hero. Nothing is mocked. DEMO1 probe asserts GPTExcel is #1.
- #1 is visually distinct: the first row is a solid-ink row with white type and a
  "01 · BEST MATCH" label; rows 02–05 are numbered paper rows. (Community pick stays a
  separate green badge, only when a real vote exists.)
- Trust strip, loud: oversized mono numbers with a source label under each —
  **688 VERIFIED ALIVE** (curl liveness check, 26 Dec 2026) · **79 ACTUALLY FREE**
  (hand-checked free tier, no card) · **26 DEC 2026 LAST CHECKED** (verification run,
  692 tools) · **0 PAID PLACEMENTS** (SolveFind policy — ever). Count-up on load.
- Motion: masked rise on hero, fade on demo swap, count-up, hover arrow moves — all
  ≤250ms CSS-only, `prefers-reduced-motion` respected. No parallax, no scroll-reveal.

### Share loop (the trending engine)
- Every Verified-5 gets a **"⧉ Copy answer link"** button; the URL always carries `?q=`
  (updated via `history.replaceState` on every search), and `?q=` deep-links re-run the
  same search on load. Pure helper `answerLink(query, base)` added to `search.js`;
  LINK1/LINK2 probes verify the EN + Bangla round-trip returns the identical Verified-5.
  No auto-posting anywhere; copy uses clipboard API with an execCommand fallback.
- "Why these 5?" box is visible under every answer (detected intent, genuine vs filled
  counts, "No paid placements — ever"), plus a "No featured slots. No bought votes."
  section (§02) answering TAAFT's paid "Top featured" irrelevance.

### Inspection fixes (§7)
- Verified-5 no longer hidden on first load — the live demo is the first thing under the hero.
- The standalone "0 votes" community section below the hero is GONE. Honest vote text
  ("0 votes — be the first") lives only on result rows; the leaderboard (§04, lower on the
  page) shows one quiet line until somebody votes — it never manufactures entries.
- Mobile header: single row (wordmark + Saved + How-we-verify), no stacking pills; short
  placeholder, no truncation; rows stack, tap targets ≥44px, `overflow-x: hidden`.
- One restrained hero visual anchor: the dark band itself + oversized type + the live demo.
  No images, no logos — the no-logos rule is kept (see "Known gap" below).

### Preserved (unchanged logic, ported verbatim from search.js / votes.js)
Verified-5 cap + qualify rule (category/name/tag only), bare-query defaults (SF-14 revert),
votes in localStorage `solvefind-votes-v1`, Community pick, sort Best match / Most voted,
pricing chips + Actually-Free filter, saves + Saved view, Bangla + Romanised map, 20 niche
problems (bento below hero), verified-alive dates, honest empty states + category cards,
"Showing X of 5" honesty line with genuine/filled counts, detail modal with steps/limits/
HTTP status, Methodology + verification-log summary. Catalog data UNCHANGED (692 tools,
688 verified — the app's 704 was not merged). Badges unchanged: ink "Free" pill only when
free===true; green ONLY for alive; amber dashed "Pricing not verified"; neutral "Paid".

## Data — how the page gets the catalog (read this before rebuilding the Space)
- The page uses `window.SOLVEFIND_TOOLS` / `window.SOLVEFIND_VOTES` if the build inlines
  them (previous builds inlined tools.json — preferred, keeps the page self-contained).
- Otherwise it fetches `tools.json` then `https://raw.githubusercontent.com/sakin62511/solvefind/main/tools.json`
  (same for `votes.json`). raw.githubusercontent.com serves `access-control-allow-origin: *`,
  but this was NOT verified from the Space origin — if the Space sandbox blocks the fetch,
  the page shows an honest "Catalog could not load" state with a reload button, never fake data.
- Recommended: whoever rebuilds the Space should inline the catalog (as before) OR bundle
  tools.json + votes.json next to index.html. The fetch chain is the fallback, not the plan.

## Repo changes (uncommitted — parent must commit + push)
- `site/index.html` — NEW, the rebuilt site (this file).
- `search.js` — ADDED pure `answerLink(query, base)` + export. No search logic touched.
- `probe-verify.js` — ADDED DEMO1 (GPTExcel #1 for Excel formula), LINK1/LINK2 (answer-link
  round-trip EN + Bangla). Suite is now 101 checks (98 baseline + 3 new).

## NOT done by this agent — parent must do these (blocked here)
1. **Probes NOT run.** An execution-risk flag fired on the directory listing in this session,
   so I ran no `node`, `git`, or build commands. Run: `cd ~/workspace/solvefind && node probe-verify.js`
   — expect 101/101. If DEMO1 fails (GPTExcel not #1), the hero demo is still the real result,
   but the probe's premise is wrong — fix the probe, not the ranking.
2. **Not committed / pushed.** Commit the three files above to `main` on
   https://github.com/sakin62511/solvefind (suggested message: "Verified-5 Live rebuild:
   dark hero, live demo, copy answer link (26 Dec 2026)").
3. **Space NOT rebuilt.** This subagent only has `artifact.restore` in its toolset — no
   create/edit/status functions were available. Rebuild the `solvefind` Space from
   `site/index.html` (inline the catalog if possible, per "Data" above), then verify live:
   hero renders striking (dark band, oversized type, live demo), "এক্সেল সমস্যা" → direct
   Verified-5 (GPTExcel #1), vote 0→1 works, copy-answer-link works, filters/save/empty
   states work, audit pass, no console errors, 0px mobile overflow at 390px.
4. **Fonts NOT verifiable here.** Google Fonts was blocked in the audit sandbox; the page
   links Inter + IBM Plex Mono + Noto Sans Bengali with system fallbacks. Verify the intended
   fonts actually render in a real browser, desktop + phone.

## Known gaps / flags
- **Admin lock NOT ported.** The passphrase flow (sakin62511@gmail.com, Sakin) lives only in
  the previous artifact — no implementation exists in the repo, so this file has no admin UI.
  Port it from the prior artifact version during the rebuild, or the rebuild drops a
  must-not-change item.
- **TAAFT icon gap (flagged per brief, not closed).** Every TAAFT card carries the tool's icon
  image; SolveFind has ZERO images by the owner's no-logos rule. This rebuild answers with
  oversized type, the dark band, numbered rows, the live demo and the trust strip — no copied
  logos. If the first screen still feels visually thinner than TAAFT's, that is the remaining
  gap, and closing it with imagery would need the owner to relax the no-logos rule.
- **Sign-in-wall claim:** per §8, do not claim TAAFT has a sign-in wall as freshly verified —
  the 25 Dec 22:02 UTC fetch showed none (may be a JS overlay the fetch misses).
