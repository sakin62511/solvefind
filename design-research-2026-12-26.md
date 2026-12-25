# SolveFind Design Research — 26 Dec 2026

Owner order: "solve find design top lvl koroh internet research koreh" (26 Dec ~03:42).
Scope: BOTH website (Space `solvefind`) and app (Space `solvefind-app`).

## 1. What the best AI-tools directories do (checked 26 Dec 2026)

### There's An AI For That (TAAFT) — 55,910+ tools, DR 78, ~3.5M monthly visitors
- Task-based, not tool-based: homepage leads with tasks (10,909 tasks), tool pages sit
  inside a task tree (Work → Productivity → Search).
- Community signals everywhere: vote + save counts on every card, "Most Saved" ranking
  (ChatGPT ~18,432 saves), yearly leaderboard; only registered users can vote.
- Pricing filters: 100% free / Freemium / Free Trial. Sort: For You, Trending, today/week/month.
- Weaknesses to beat: sign-in wall covers first screen; "Featured" slots are paid
  bid-for-position; upvotes can be bought ($15 campaigns); no published ranking method;
  no liveness verification — dead tools stay listed; ~100 tools per search, no short answer.

### Toolify — 31,436 AIs, 459 categories, ~5.1M monthly visits
- Ranks tools by monthly traffic, shows traffic charts on tool pages.
- Sort: Best, Most saved, Recent, Relevant. Separate lists for extensions, apps, GPTs, models.
- Listing $99 one-time, dofollow promised. No free option.

### Futurepedia — 2,491 verified tools (HubSpot bought Apr 2026 for $19.1M)
- Editor-curated: role-based onboarding builds a personal AI plan in under 3 minutes.
- Category pages open with a written guide BEFORE the list; tool pages have editor rating,
  pros/cons, dated pricing summary. Verified listing $497 (submit page 404 since Nov 2026).
- Lesson: a short written answer/guide above the list is what makes a directory feel curated.

### Future Tools (Matt Wolfe) — 4,656 hand-picked tools, top-rated directory (8.9/10)
- Human review only, 75%+ of submissions REJECTED. No paid listings.
- Filters: Free / Freemium / Paid / Open Source, 29 categories, "Matt's Picks",
  sort by popularity (last 30 days). Daily AI news feed + Top 20 picks.
- Lesson: scarcity + human curation is the trust signal that beats catalog size.

### Product Hunt — launch-day discovery
- Free to list; homepage featuring is an editorial call. Social proof first:
  Hero → social proof immediately → features → pricing.

### AlternativeTo / RankmyAI
- AlternativeTo: comparison-first ("alternatives to X"), community votes.
- RankmyAI: 76,000+ tools ranked on hard numbers (traffic, reviews, funding).
- Lesson: numbers + comparisons help a visitor decide from the list itself.

### SolveFind's edge (keep it, make it visible)
- Verified-alive with a real checked date (nobody else re-verifies; 22% of listings
  untouched 2+ years point to dead sites). Verified-5 short answer, not 200 results.
- Actually-free filter (truly free, no card). Bangla problem search. Step-by-step how-to.
- Community votes with honest zero seed — never invent counts.

## 2. Premium web design, late 2026 (production sites, not moodboards)

Sources: Wire Design System (wire.wise-relations.com), "What Web Design Actually Looks
Like in Late 2026" (sarinavaii.ir), "The Premium Web, Decoded — 2026" (elysiumlabs.co.za),
VibeDesigner trends 2026, Everex Calgary trends 2026.

### Two paths — SolveFind takes Path A (Neo-editorial)
- **Path A Neo-editorial:** sharp corners or barely-there radius; serif headings +
  sans-serif body; generous whitespace vs dense content blocks; hairline borders at low
  opacity instead of shadows; ONE accent, used sparingly; warm neutral backgrounds
  (stone/sand) instead of pure white. Typography IS the design.
- **Path B Neo-minimal dark:** near-black, opacity-based, glass/blur, big button radius.
  (SolveFind stays light — trust + readability for a directory; dark would fight the
  "verified, honest" positioning.)
- **What both paths reject:** the AI-generated tell — 8px radius on everything, blue
  gradients, uniform shadows, Tailwind defaults, `translateY(-2px)` shadow-lift hovers,
  perfect symmetry everywhere.

### Type got loud, layout got quiet
- Display type bigger and tighter: `clamp(2.5rem, 6vw, 5rem)`, line-height 0.95,
  letter-spacing -0.04em, `text-wrap: balance`. 80px+ hero vs 14–16px body — a 5–6:1
  jump; middle sizes skipped on purpose; mono eyebrows stand in for mid-weights.
- Fewer drop shadows, fewer rounded cards on gradients, more hairline rules and flat
  surfaces. Visual budget moved from decoration to typography.
- Three voices, strict jobs: (1) neo-grotesk workhorse — nav, headings, body
  (Suisse/Neue Haas/Inter Now; free stand-ins: Geist, Inter); (2) MONO for metadata —
  labels, eyebrows, specs, timestamps (Geist Mono, IBM Plex Mono, Space Mono);
  (3) serif italic for ONE emotional line per screen (GT Alpina/Sectra; free: Newsreader
  italic, Playfair). "Typography is the brand — the logo barely matters."

### Colour — OKLCH, one signal colour
- `oklch()` palettes, `color-mix()` for hover/border states. One loud accent against
  warm neutrals, never four competing gradients. Monochrome first: off-white ground,
  near-black ink, exactly one saturated accent doing all the pointing.
- Fine grain / paper-like texture over flat colour, barely-there noise.
- Glass came back but only with a solid fallback + real background behind the blur.

### Cards — border-based, not shadow-based
- Three schools: shadow-based (IBM — noisy in grids), border-based (Tailwind 2025 —
  very low opacity borders, e.g. `gray-950/5`), borderless (Linear — whitespace only).
- For a directory grid: border-based, hairline, radius 0–6px. Cards defined by
  structure + type, not by floating.

### Motion — native or nothing, under 250ms
- CSS-only transitions; anything above 250ms feels like the site is thinking.
- No decorative parallax, no scroll-reveal on every card. Motion vocabulary: masked
  text rises, ↗ arrows as the universal affordance, hovers that displace rather than glow.

### Bento grids grew up
- Mixed-size tiles are now a pattern, not a trend; ordinary grids + a couple of
  spanning rules, tiles aligned with subgrid. Use for the 5 niche cards + stats.

## 3. Search-first UX, 2026

Sources: Blanche Agency "Design websites for AI-assisted search", venue.cloud AI onsite
search, designpath.app "Search UX Best Practices" (Baymard 2026: 56% of sites' search
still mediocre or worse), tarikultanvir.com GEO guide.

- **New KPI: "time to confidence", not "time on page".** Answer-first: a fast scannable
  answer, then proof/context, then expandable depth. Every page is a homepage.
- **Search is 8 parts, not one box:** box, submit, query, suggestions (screen 1);
  results list, result item, refinements, empty result (screen 2). Teams that design
  only the box leave the rest unowned.
- **Known-item vs exploratory:** known-item (named tool) wants ONE correct result fast;
  exploratory (a problem) wants a set to narrow — filters/sort/result item carry it.
  SolveFind serves exploratory: the result item must let the visitor CHOOSE from the
  list itself — name + the 1–2 attributes people choose on + proof.
- **Autocomplete with context:** suggest categories, popular problems, attributes — not
  just string completions. Dynamic facets that matter for the current intent.
- **Zero-result resilience:** soft matching, relax filters, fall back to popular items
  in the inferred category — never a dead end. (SolveFind's honest empty state + category
  cards already does this; keep it, make it beautiful.)
- **Answer cards above results:** key steps/policy highlights above the list.
- **Intent over keywords:** map query → intent (category, sub-intent) + entities.
  (SolveFind's qualify rule already does this — surface the detected intent in the UI:
  "Excel → Formula" as a visible breadcrumb, so the visitor trusts the 5.)
- **Speed:** first paint of suggestions under 100–150ms; incremental enrichment.
- **GEO (answer-engine optimisation):** short direct answer of 2–3 sentences first under
  every heading; real facts (prices, limits, dates); schema markup (JSON-LD); "last
  updated" dates visible; keep key text in HTML, not behind JS.

## 4. Design decisions for SolveFind (from this research)

**Direction: Neo-editorial, light, warm paper ground, monochrome-first.**
- Ground: warm off-white (#FAF7F2 / oklch warm stone), ink near-black (#16130F).
- ONE signal colour only: verification green, used ONLY for "alive" status.
  Interactive/primary elements are solid ink (buttons, links) — no second accent colour.
  Amber (#9A6206 on #FDF0D3) ONLY for the "Pricing not verified" label; neutral outline
  for "Paid". Red appears only for broken/unverified tools (never inside a Verified-5).
  No purple, no blue, no gradients, no lime. This is the ONE coherent system for BOTH
  website and app (see §6 reconciliation — ChatGPT's dark purple palette NOT adopted).
- Type: ONE grotesk workhorse — Inter (variable, free). Headings 600–700, body 400–450,
  search input 17–19px, body 14–16px, descriptors 14px, metadata 12px with tabular
  numerals. Mono (IBM Plex Mono) ONLY for functional metadata: eyebrows, counts, dates,
  "CHECKED 26 DEC 2026". No decorative/serif display font — nothing competes with search.
  Bangla: Noto Sans Bengali, 14px/16px minimum, line-height ≥1.6.
- Radius: 0–2px on cards/rows (sharp = crafted), 999px only on the search pill + chips.
  Hairline borders (ink at 8% opacity), no drop shadows on cards; one soft shadow
  ONLY under the hero search box.
- Bento: hero (search) full-width; stats strip as mono numbers; 5 niche cards as a
  bento (Excel card spans 2 cols); Verified-5 as NUMBERED ROWS 01–05 (not a card grid —
  ranking IS the layout, per TAAFT's move to rows).
- Result row (decision page in miniature): rank number in mono, name in grotesk 20px
  semibold, one-line "Why this fits" + "Best for", free badge answering "is this
  actually free?" in under 1 second, "✓ Verified alive — checked 26 Dec 2026" in mono
  11px, vote button (▲ count, ≥44px tap target), Visit ↗, steps collapsed behind
  "How to solve it". Community pick gets a solid accent left-rule + "★ Community pick"
  eyebrow — only after a real vote.
- Trust strip under hero, mono caps: "692 TOOLS · 688 VERIFIED ALIVE · CHECKED 26 DEC 2026 ·
  0 PAID PLACEMENTS" (website numbers; app shows its own 704) + persistent understated
  "No paid placements — ever" badge in header/footer.
- Search UX: big pill search (≥48px tall), autofocus, "/" shortcut, clear button,
  live suggestions while typing (popular problems + niche chips, EN + Bangla script +
  romanised), recent searches, detected-intent breadcrumb ("EXCEL → FORMULA") above
  results, "Showing X of 5" honesty line, "5 exact matches" / "3 exact + 2 related"
  states with a divider, empty state with category cards, never a dead end.
- Verification as a visible trust ritual: per-row verification line; clicking/expanding
  a verification badge shows last-checked date, method (automated link check), final URL
  and HTTP status — all from real data. NEVER claim functionality was tested from an
  HTTP check alone. Methodology section on the site (curl verifier, parking-domain
  blocklist, tiered qualification) + public verification-log summary (last run date,
  counts). "Why these 5?" explainer box above results (detected intent + genuine/fill
  counts, already in the data).
- Pricing badges (monochrome, never implying featured/sponsored): solid INK "Free"
  pill only when free===true ("Actually free — no card") — green is reserved for the
  alive indicator ONLY, so the Free badge is ink, not green (this resolves a
  contradiction in the first draft, which said both "green only for alive" and
  "solid green Free pill"; the app audit 26 Dec caught the green Free pill and it
  was fixed to ink on both surfaces); neutral outline "Paid"; amber dashed
  "Pricing not verified" pill. No "Free trial" language. Filters above
  results: All / Actually free / Paid / Pricing not verified. Do NOT invent Freemium,
  no-sign-up, open-source or app-type filters — the data has no such fields.
- Votes: show "0 votes — be the first" rather than hiding empty votes; note in the UI
  that votes re-order but never change which 5 tools appear. Website keeps localStorage
  votes by design; app keeps server-side votes. Never pretend the website's votes are
  server-side. Never fake counts.
- Motion: CSS-only, ≤200ms, hover = border darkens + arrow moves (↗), no lift.
- Mobile-first 390px (360–430px range): single column, search pill full width, rank rows
  stack full-width, filters in a bottom sheet, 0px overflow, tap targets ≥44px, correct
  Bangla wrapping. First screen: search + 3 example chips (English, Bangla script,
  romanised).
- Accessibility: focus-visible rings, aria-labels on vote/save, colour never the only
  signal (badges have text), contrast ≥4.5:1 on body text.

## 5. What must NOT change (function, only form)
- Verified-5 cap + qualify rule; votes (website localStorage `solvefind-votes-v1`,
  app server-side); Community pick badge; sort Best match / Most voted; pricing chips +
  Actually-Free filter; saves/Saved view; Bangla search + Romanised map; 20 niche
  problems; verified-alive dates; honest empty states; admin lock (sakin62511@gmail.com,
  Sakin; passphrase flow unchanged); app PWA manifest + service worker.
- Catalog data unchanged (website 692, app 704 — known drift, not merged here).
- No invented tools, no fake vote counts, no paid placements, no logos.

## 6. Critique reconciliation (DeepSeek 4/10 + ChatGPT 5.5/10, both 26 Dec 2026)

- DeepSeek (chat 788821ed-3d61-464b-a6b5-70ec77559e43): product/verification logic 9/10,
  design layer 3/10. Saw repo excerpt only, not full code.
- ChatGPT (chat 6b2ee390-d908-83ec-a06a-2750a5e187b3): 5.5/10 "Needs redesign", target 9/10.
  Assessed repo/README/BUILD_SPEC, not a rendered frontend.
- **Palette decision (ONE system, both surfaces): DeepSeek's warm off-white/near-black
  wins over ChatGPT's dark purple (#10131C / #7965F5).** Reasons: (1) two sources
  (this research + DeepSeek) point to neo-editorial light; (2) the app already lives in
  pale mint + deep green — light evolution keeps identity; (3) dark purple would fight
  the "verified, honest" positioning and Bangla readability. Refined further: monochrome-
  first — solid-ink primary actions, verification green reserved ONLY for "alive", amber
  ONLY for pricing-unknown. No purple, no blue, no lime, no gradients.
- **Typography:** both critiques agree — Inter/Geist + Noto Sans Bengali, restrained sizes.
  DeepSeek's "no decorative fonts" overrules the research draft's serif-italic voice:
  NO serif display font in the directory UI. Mono stays, but only as functional metadata.
- **Rows, not cards:** both critiques + TAAFT's own move → Verified-5 as numbered rows.
- **Verification levels:** adopt as honest subset only — Alive (date + method + final URL
  + HTTP status, from real data) and Pricing checked / not verified. NEVER claim a tool's
  functionality was tested from an HTTP check alone.
- **Pricing filters:** keep All / Actually free / Paid / Pricing not verified. Do NOT add
  Freemium / no-sign-up / open-source / app-type filters — the data has no such fields.
- **Votes:** DeepSeek's "0 votes — be the first" + "votes never change the 5" note adopted
  on both surfaces. ChatGPT's server-side-votes point applies to the APP only (already
  server-side); the website keeps localStorage by design — never pretend otherwise.
- **Deferred (no destination exists — do NOT add dead links):** "Suggest a tool / Suggest
  a problem" submission flow (no inbox exists); a full per-tool public verification log
  beyond the run summary (summary + methodology section instead); "five categories too
  restrictive long-term" (out of scope for this redesign — catalog is fixed at 5).
- **Kept despite critique:** the niche list stays visible BELOW the search hero (owner
  correction 26 Dec ~01:08: niches must be listed so a visitor can see where solutions
  are found); category grid does not sit above search.
