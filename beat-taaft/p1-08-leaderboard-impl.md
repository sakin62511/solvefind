# P1-8 — Top 100 / Most Saved leaderboard page — IMPLEMENTATION BRIEF

**Spec:** `analysis-2026-12-26.md` §4 item 8. **Gate:** `p0-wilson-votes-spec.md`
§3 (leaderboard de-emphasis) — the Top-100 page stays quiet/hidden until
`totalVotes ≥ 50` across at least 10 tools.
**Status:** SPEC ONLY before this brief. No artifact edited by this brief.
**Applies to:** website artifact `solvefind` first, then app artifact
`solvefind-app` (leaderboard view). Depends on P0-4 (Wilson ranking + one
vote system) — build P0-4 first; this page is meaningless without it.

---

## 1. Grounding — repo vs live (read before touching anything)

The builder sees the live code; live is the source of truth. The repo copies
below were read 26 Dec ~22:10 and may differ from live.

- **Website repo copy:** `~/workspace/solvefind/site/index.html` (HEAD
  `d45682d`, modified 26 Dec 14:28). It **predates** the fix round (26 Dec
  20:56–21:03 website / 21:29 app), the trust-strip guard, the placeholder
  fix and the typeDemo removal. Section anchors below are repo anchors —
  verify each one exists live with the same id before editing. Do not
  reintroduce `typeDemo()` if live removed it.
- **Website today:** a leaderboard *section* (section 04, "Most voted by
  visitors") rendered by `renderBoard` (~repo lines 657–663), with a quiet
  empty state at 0 votes. P1-8 is a **separate page**, not a bigger
  version of that section — the homepage section stays as-is (quiet until
  votes exist) and the new page is the destination votes point to.
- **App today:** a "Most voted" / "Most saved" list in the Community
  section, **hidden until real votes/saves exist** (`App.tsx` ~lines
  1318–1321). Same rule applies to the new page.
- **Counts (26 Dec 2026, do NOT hardcode):** 0 votes everywhere, 0 saves
  everywhere. Website 35,111 unique tools / 687 verified alive (733 after
  the P0-1 promotion, commit `91a350a`); app 35,171 rows / 722 active
  expected after migration 0012. The gate is therefore **closed today** —
  the page ships as an honest empty state, never as fabricated rankings
  (see §3).
- **Wilson is the ranking, raw count is the display** (P0-4 §2): rank by
  Wilson lower bound with Beta(1,1) prior, display "12 votes". Ties keep
  Best-match order. Votes re-order, never select — no tool enters a
  Verified-5 because it is on this page, and no tool's verified status
  changes because it is ranked here.

## 2. The gate — the page exists, the rankings do not (yet)

| State | What the visitor sees |
|---|---|
| **Gate closed** (`totalVotes < 50` OR fewer than 10 tools with ≥1 vote) | The page route exists and renders, but shows only the honest empty state (§3). **No navigation link to it is shown anywhere** — no topbar link, no homepage section link, no footer link. The existing homepage leaderboard section keeps its quiet empty state. The page is reachable only by direct URL (so it can be QA'd) and is **not linked from any indexable surface** until the gate opens. |
| **Gate opens** (`totalVotes ≥ 50` across ≥ 10 tools, both conditions, computed from the live counts — app `signalCounts` / `getCatalog.counts.totalVotes` on the app; the website's server-vote fetch (P0-4 mode A) or regenerated `votes.json` (mode B)) | The page renders the ranked list (§4). A link appears: website — one link in the homepage leaderboard section ("See the Top 100 →") and one footer link; app — a link in the Community section and in the bottom nav / home. The methodology section gains one line stating the gate and the current totals. |

- The gate is **computed at render time from live counts**, never a
  hardcoded "open" flag and never a date. If votes later fall (they
  cannot — votes are up-only and toggleable, so a total could dip if
  voters un-vote), the gate re-closes and the page returns to the empty
  state. That is correct behaviour, not a bug.
- The gate threshold (`50` votes / `10` tools) is the P0-4 number; the
  parent may raise/lower it. It is a named constant
  (`TOP100_GATE_VOTES = 50`, `TOP100_GATE_TOOLS = 10`) in both codebases,
  not a literal buried in render code.
- **No `noindex` games:** while the gate is closed the page is not
  linked, so crawlers do not find it; do not add a `noindex` meta that
  then has to be removed. When the gate opens, the page is linked and
  crawlable like any other page. (Static task pages for SEO are P2-19;
  this page's crawlability is the same mechanism, one page earlier.)

## 3. Empty state (gate closed) — exact copy

> **No leaderboard yet — votes are still arriving.**
>
> The Top 100 opens once visitors have cast 50 votes across at least
> 10 tools. Right now: **0 votes on 0 tools.**
>
> Vote on any tool in a Verified-5 — the best-voted tools will appear
> here, ranked by Wilson score so one vote can't crown a tool.

- The two numbers in the second paragraph are **live** (total votes,
  tools-with-votes), rendered from the same counts source the gate
  reads. At 0 votes they read "0 votes on 0 tools" — that is the honest
  state, not a placeholder to fill.
- Never fill the empty state with Best-match tools, "trending" tools,
  or the Verified-5 of a default query to make the page look full.
  An empty leaderboard is a true statement about a new directory; a
  fabricated Top 100 is the TAAFT failure mode (buyable upvotes, paid
  "Top featured") in miniature.
- The empty state still shows the **method line** in small type:
  "Ranked by Wilson score (95% confidence, Beta(1,1) prior). Votes are
  a community signal, not a verified fact." — the method is public
  before the first vote, so the first ranking is already explained.

## 4. The ranked list (gate open)

### What is ranked
- **Top 100 tab (default):** all verified-alive tools with ≥1 vote,
  ranked by Wilson lower bound desc, ties by Best-match order, capped
  at 100 rows. Tools with 0 votes never appear — the page is "Top 100
  by votes", not "100 tools".
- **Most Saved tab:** the same, ranked by save count. Saves are
  up-only like votes. **No Wilson on saves** — saves have no
  up/down structure to score; rank by raw save count desc, ties by
  Best-match order. The tab label shows the real save total
  ("Most saved — N saves").
- Both tabs show only **verified-alive** tools (website:
  `verified !== false`; app: `status === "active"`). A tool that is
  demoted (dead link) leaves the page on the next render — it does not
  linger with a stale rank.
- **No paid placement, ever.** Rank is Wilson (votes) or raw saves
  only. There is no sponsored row, no "featured" slot, no boost. The
  methodology line on the page says so in one sentence.

### Row contents (same honesty as Verified-5 rows, one line each)
- Rank number (`01`–`100`, `String(n).padStart(2,'0')` — the P1-7
  `010` bug must not be repeated here).
- Name — website: `<button data-detail="<url>">` opening the existing
  detail modal; app: link to `#/tools/<slug>`.
- Category tag (`category → sub`, same mono tag as the rows).
- One-line desc (the tool's existing original one-liner).
- Vote count displayed raw ("12 votes") + Wilson is **never shown**.
- Free badge — the same `badgeFor(t)` / `<FreeBadge>` the rows show,
  including the P0-3 dated read ("Actually free — checked 26 Dec 2026")
  and the stale/overdue state. A stale free badge on a leaderboard row
  is still shown downgraded, never promoted to fresh.
- Verified-alive line (`✓ checked <date>`).
- Visit tool — direct link, no redirect.
- Vote / save buttons on each row, wired to the same handlers as the
  result rows (P0-4 live mode POSTs the app's `vote` action; fallback
  mode local toggle). Voting from the leaderboard re-ranks the page on
  the next render; it does not need to re-rank in place mid-interaction
  (the row's own count updates from the returned count; the order
  updates on the next load / tab switch).

### Page structure
- Header: `Top 100 — most voted by visitors` + sub
  "Ranked by Wilson score, so a burst of votes can't crown a tool.
  Votes re-order, never select."
- Tabs: `Most voted` / `Most saved` (pill tabs, `aria-selected`,
  keyboard-accessible). Tab state is view state only; switching tabs
  does not change the URL on the website (the page is one route, see
  §5) — or, if the builder prefers, `?tab=saved` is acceptable as long
  as the default URL (no param) is the Most-voted tab. Pick one and
  record it; do not ship both behaviours.
- Count line under the header, always real: "Showing N of M voted
  tools" (N = rows rendered, M = tools with ≥1 vote). When M < 100,
  N = M and the line says so — never pad to 100.
- Render in chunks: render the first 25 rows, then a "Show more"
  button adding 25 at a time (same idiom as P1-7's expansion). 100
  rows at once is a needless first-paint cost; the button is honest
  ("Show more — 25 of 47 shown").
- Footer of the page: the method paragraph + a link back to the
  methodology section + "Votes are a community signal, not a verified
  fact."

## 5. Route / placement

### Website (static site — one new page, no framework)
- New file `site/top-100.html`, built from the same template shell as
  `site/index.html` (same topbar, hero treatment, footer, CSS). It is
  **not** a section inside `index.html` — the task says "second
  indexable surface", which means its own URL.
- URL: `/top-100` (served as `top-100.html`; the artifact's static
  hosting serves `.html` — verify the live hosting maps `/top-100` to
  the file, and record the canonical URL in the build report).
- The page loads the same catalog the homepage does (inlined `TOOLS`
  at build time + background `tools-extended.json` fetch + vote counts
  via the P0-4 path). It must not ship a second copy of the catalog:
  the vote counts come from the P0-4 fetch (`signalCounts` / `votes.json`),
  and tool records come from the same inlined catalog the homepage
  uses. If the inlined catalog is stale relative to the vote counts
  (a voted tool not in the inlined array), the row renders from the
  vote payload's URL + name if available, otherwise it is skipped and
  flagged in the console — never invented.
- The homepage leaderboard section gains the "See the Top 100 →" link
  **only when the gate is open** (same render-time gate check). The
  link is a plain `<a href="/top-100">`, not a JS route.
- The page shares the site CSS; add only `.top100` / `.top100-row`
  styles for what the rows don't cover. No new font, no new colour.

### App (full-stack — one new route)
- New route `#/top-100` in `App.tsx`, next to the existing
  `#/compare/...` and `#/tools/<slug>` routes. New component
  `Top100Page` (or `LeaderboardPage`) in `App.tsx`, reusing `ToolCard`
  row rendering where it fits (a compact row variant, not the full
  card — 100 full cards is unreadable; use the same compact row the
  website uses, adapted to app idioms).
- Data: the page calls the existing `getCatalog` (already returns
  `vote_count` / `save_count` per tool + `counts.totalVotes` /
  `counts.totalSaves`) — **no new server action**. The gate reads
  `counts.totalVotes` and the count of tools with `vote_count > 0`.
  If P0-4's `signalCounts` action landed first, the page may call that
  instead for a lighter payload — either way, no new endpoint.
- Gate-closed behaviour on the app is identical: the route renders the
  empty state (§3); no nav link to it is rendered anywhere until the
  gate opens.
- The app's existing Community "Most voted" / "Most saved" lists stay
  as they are (hidden until real votes/saves exist) — the new page is
  the full destination, the home lists stay the teaser. Do not delete
  the home lists.

## 6. Code changes (exact)

### Website
1. New `site/top-100.html` (template shell + page script). Reuse the
   homepage's `wilsonLower()` (P0-4) — do not write a second Wilson.
2. `site/index.html`: homepage leaderboard section (`renderBoard`)
   gains the conditional "See the Top 100 →" link (rendered only when
   the gate is open); footer gains the same link under the same
   condition. `renderBoard` itself is unchanged (still Wilson-ranked,
   still quiet at 0 votes).
3. Gate helper (shared by both pages): `top100GateOpen(counts)` —
   `counts.totalVotes >= TOP100_GATE_VOTES && toolsWithVotes >=
   TOP100_GATE_TOOLS`, where `toolsWithVotes` counts tools with
   `vote_count > 0` in the same payload. Put it in the shared vote
   code (`votes.js` + inline port), not inline in two places.
4. No change to `search.js`, `tools.json`, `votes.json` format, or the
   trust strip. The page is a new consumer of existing data.

### App
1. `client/src/App.tsx`: new `#/top-100` route + `Top100Page`
   component (tabs, chunked render, empty state, gate check from
   `getCatalog` counts). Reuse `wilsonLower()` from `search.ts`
   (P0-4) — do not duplicate it.
2. Community section: add the conditional link to `#/top-100` when
   the gate is open.
3. No new server action, no schema change, no migration. `getCatalog`
   already returns everything the page needs.

## 7. Acceptance criteria

1. Gate closed (today, 0 votes): `/top-100` / `#/top-100` renders the
   empty state with the exact copy in §3 and live "0 votes on 0 tools";
   **no link to the page exists anywhere** on either surface.
2. Gate opens (seeded test data with 50 votes across 10 tools in a
   staging copy): the page lists the tools in Wilson order, raw counts
   displayed, Wilson never shown; the homepage/app links appear.
3. Wilson regression: a tool with 1 vote never outranks a tool with 95
   votes on the page (P0-4 table: 1 → 0.208, 95 → 0.944).
4. Most Saved tab ranks by raw saves; a tool with 0 saves never
   appears on it.
5. A demoted (verified-false / failed) tool disappears from the page
   on the next render.
6. Rank numbers render `10`, not `010` (P1-7 bug class).
7. "Show more" chunks at 25; the count line always states the real
   N of M.
8. 390px audit: 0px horizontal overflow with the page rendered
   (gate-open state, 100 rows, both tabs).
9. No new network request beyond the P0-4 vote-counts fetch the page
   already needs; first paint is not blocked by the vote fetch (empty
   state renders immediately, rows fill in when counts arrive).
10. No fabricated ranking anywhere: with < 50 votes or < 10 voted
    tools, no ranked list is rendered on either surface.

## 8. Open questions / risks for the parent

- **Gate numbers** (`50` / `10`) are the P0-4 spec's numbers, not the
  owner's. He may want them lower (faster) or higher (stricter).
- **Website vote-counts source** depends on P0-4 mode A vs B (live
  `signalCounts` POST vs regenerated `votes.json`). Until that is
  settled, the website page's gate reads whichever mode P0-4 landed.
- **"Most Saved" has no Wilson equivalent** — raw-save ranking is the
  brief's call (saves are not votes). If the owner wants a confidence
  score on saves too, that is a new decision, not a build detail.
- **The page is a second indexable surface** — once the gate opens it
  will be crawled. Its content is real (voted tools), so that is
  intended; flagging only so it is a conscious launch, not an accident.
