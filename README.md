# SolveFind

Search by **problem**, not by tool name. A visitor types a problem
("Excel formula problem", "এক্সেল ফর্মুলা সমস্যা", "excel somossha")
and gets a **Verified-5**: five tools that are alive, in the right
category and sub-intent, with step-by-step how-to instructions.

Live site: the SolveFind Space (website). Source of truth for the
catalog is `tools.json` in this repo.

## Verification — the rule that matters

A tool is shown as **verified-alive only if a real check proved it**:

- `verify_curl.py` curls every catalog URL (browser-grade headers,
  follows redirects, one retry on network errors / 5xx) and writes
  `verify-results.json` **1:1 with `tools.json`** — same URLs, per-tool
  `checked_at`, real final URL + HTTP status.
- A redirect to an **unrelated, parked, or for-sale** destination is
  NOT alive. Parking/junk finals (HugeDomains, Sedo, Afternic, Dan,
  `betgray*`, `armorysystem`, `xoilaczde`, `lofitutor`, …) get the tool
  **removed** from the catalog; unrelated redirects are flagged in
  `verify-review-<date>.json` and marked `verified: false`.
- 404 / 410 / 502 → removed from the catalog.
- 401 / 403 / 429 / 202 / 3xx / unreachable → kept in the catalog but
  `verified: false` — never badged, never in a Verified-5.
- A small number of bot-blocked sites are proved alive by a real
  browser page fetch instead; those overrides live in
  `browser_verified.json` (`method: "browser-fetch"`, with evidence).
- `search.js` excludes `verified === false` tools from every search
  pool. Tools without a `verified` field (legacy) are treated as
  included — every record the verifier writes carries the field.

Run it: `python3 verify_curl.py` (writes `tools.json` in place,
`verify-results.json`, and `verify-review-<date>.json`).

## Pricing honesty

- `free: true` = actually free (verified). `free: false` = paid-only.
  `free: null` = **pricing not verified** — the site must say
  "Pricing not verified — check the pricing page on the tool's site
  before you pay." and must never render a "free trial then paid"
  claim for such a tool. `merge.py` enforces this for flagship
  records (`sanitize_limits`), and the probe suite (SF-19) checks it.
- `merge.py` also carries `BLOCKED_HOSTS`: tools removed by
  verification (dead / parked / junk / repurposed) are never
  resurrected by a re-merge.

## Search rules (`search.js`)

- **Tiered qualification (SF-04):** tier 1 is a genuine match — the
  tool's category + sub-intent match, or a query token matches its
  name/tags (with corroboration). Only when fewer than 5 genuine tools
  exist do the best remaining tools from the same category fill the
  Verified-5, and the result reports `genuineCount` / `filledCount`
  so the UI can say "3 exact matches + 2 related Excel tools".
  Fill never happens without a detected category — nonsense and
  no-match queries stay honestly empty.
- **Bare category queries (SF-14 REVERTED, owner 26 Dec):** a bare
  category query ("Excel problem", "video problem", "এক্সেল সমস্যা")
  defaults to the category's default sub-intent (Excel → formula,
  website → fix, video → edit, design → photo, research → search)
  and returns its Verified-5 directly — no choice screen.
- **Romanised Bangla (SF-15):** "excel somossha", "amar excel
  formula kaj korche na" are understood (`ROMAN_BANGLA_MAP`).
- **Bangla vocabulary (SF-06, 26 Dec 2026):** `BANGLA_MAP` covers
  inflected Bangla (এক্সেলের, ভিডিওটি, লোগোটা work by substring
  replacement) plus এসইও → seo, পরিষ্কার → clean, ডেটা → data,
  ডকুমেন্ট → document, অডিও → audio, নয়েজ → noise, অনুবাদ →
  translate, স্পিচ → speech, টেক্সট → text. Intents with no
  category (audio/noise removal, translation, speech-to-text) stay
  honestly empty in Bangla exactly as in English (S06/S07/S12).
- Bangla script, case/whitespace variants, and the 20 niche problems
  (4 sub-intents × 5 categories, exactly 5 each) are covered by
  `probe-verify.js` — run `node probe-verify.js`.

## Ranking standard (SF-07)

The Verified-5 order is deterministic and documented — no hidden
boosts, no paid placement, ever:

- **Pool:** only `verified !== false` tools (`search.js` excludes
  unverified tools; `verified === false` = bot-blocked / login-gated).
- **Score:** category match +10, sub-intent match +8, name-token
  match +2, description/best match +1, general-tag match +2,
  `free: true` +1 when the query says "free". A flagship gets +5
  **only if it already scored > 0** — a flagship never appears for a
  query it does not match, and the boost never outranks a higher
  genuine score (a non-flagship with category + sub = 18 beats a
  flagship with category only = 15).
- **Tie-break:** score desc, flagship first, then catalog order.
  The old non-transitive comparator is gone — the same query always
  returns the same order (probes V01–V03).
- **Genuine vs fill:** tier 1 is a genuine match (category + sub,
  or name/tag with topical corroboration). Fill from the same
  category only tops the 5 up, and the result reports
  `genuineCount` / `filledCount` so the UI says so honestly.
- **Guard:** a keyword must not qualify tools for an unrelated
  intent — `detectSub` skips `video|captions` for noise queries
  ("remove noise from video audio" must not return caption tools
  as genuine matches; probes NOISE1/NOISE2).

## Votes (`votes.js`, SF-13)

Community votes are real and honest: base counts come from
`votes.json` (all zeros at seed — nothing invented), one vote per
tool per browser (localStorage `solvefind-votes-v1`, toggleable).
Votes never change *which* 5 tools a search shows — "Most voted"
only re-ranks the same Verified-5, the Community pick badge appears
only when somebody has actually voted, and the leaderboard is empty
until somebody votes.

## Files

- `tools.json` — the catalog (692 tools after the 26 Dec 2026
  verification pass; 5 categories, 20 sub-intents; 688 verified-alive,
  4 unverified bot-blocked/login-gated tools kept in the catalog but
  never badged and never in a Verified-5).
- `search.js` — search + routing (Node + browser).
- `votes.js` — community voting logic (Node + browser).
- `verify_curl.py` — the liveness verifier.
- `merge.py` / `flagships.py` — catalog build from the dataset,
  awesome-ai-tools, and the hand-checked flagship list.
- `probe-verify.js` — regression suite (107 checks: 63 original
  probes + SF-04 / SF-14 / SF-15 / SF-19 / SF-13 / SF-01 / SF-11 /
  SF-06 / SF-07).
- `browser_verified.json` — browser-fetch liveness overrides.
- `verify-results.json` — per-tool verification records (1:1).
- `verify-review-<date>.json` — removals, dedupes, flags per run.
