# Beat-TAAFT Phase 2 — status (27 Dec 2026, coordinator log)

Owner authorization: 27 Dec ~17:12 voice ("তুমি তোমার বেস্ট পিকটা করে এগিয়ে
যাও"). Work runs in P0→P2 order on both surfaces (website `solvefind` +
app `solvefind-app`).

## Already live BEFORE this round (verified from artifact version history, 27 Dec ~17:15)

- Website v30 / app v30. P0-1 (coverage, incl. CRM free-only fix v21),
  P0-2 ledger (v22), P0-3 Actually-free badges (v23), P0-4 Wilson votes
  (v24 + app sentinel fix v29), P1-5 Just Landed (v25), P1-6 comparison
  (v26 + fidelity fixes v28/v29), P1-7 show-all (v27), P1-9 platform
  filters (v30, migration 0015, app catalog v14).
- Platform filter decision: multi-select OR — already built, confirmed,
  no change.
- Taxonomy decision (27 Dec ~17:15, recorded in
  `p0-taxonomy-decisions.md`): adopt `travel`, `language`, `business`,
  `email` (+ subs `design|background`, `business|resume`, `research|pdf`)
  as final; Duolingo move `research|papers` → `language|learn` APPROVED.
- Liveness: `catalogversion` returns `lastLivenessRun: null` (27 Dec
  ~17:15) — NO daily liveness run has ever succeeded. 26 Dec: 600s
  timeout; 27 Dec 04:10: worker terminated; 27 Dec 05:41 manual retry
  (7934381b): "already dispatched", committed nothing. Ledger data is the
  26 Dec baseline (738 checked, 733 website / 723 app verified, 1 dead
  removed). Liveness fix is the critical path for P0-2 freshness.
- P1-8 Top 100 gate: `signalCounts` 27 Dec ~17:20 returns totalVotes 0,
  totalSaves 0, counts [] — gate (≥50 votes across ≥10 tools) NOT met.
  P1-8 stays unbuilt until real votes exist.
- P2-18 newsletter provider: beehiiv Free picked (see
  `p2-18-newsletter-decision.md`). Account creation + API key need his tap
  — blocked, not buildable by Muse.

## In flight (8 parallel specialist agents, spawned 27 Dec ~17:2x)

| Agent | Scope | Deliverable |
|---|---|---|
| liveness-fix | refreshLiveness diagnosis + fix (source), ledger update path | Source diff + ready-to-paste artifact.edit request + cron spec |
| website-p1-ux | P1-10, P1-11, P1-13, P1-14 on website | Patch + applier per item + edit requests |
| app-p1-ux | P1-10, P1-11, P1-13, P1-14 on app | Source edits + typecheck/tests + edit requests |
| p1-12-performance | P1-12 both surfaces | Patch/dispatch + before/after measurements |
| p1-15-collections | P1-15 both surfaces | Patch/dispatch + tests |
| p2-16-mcp | Read-only MCP server | Server code + hosting/deploy plan |
| p2-17-19 | Playbooks + static task pages (website) | Patch(es)/generated files + per-page verification |
| p2-20-mobile | Bottom-sheet filters + perf budget, both surfaces | Patch/dispatch + parity/budget evidence |

## Completed: P2-16 MCP server (27 Dec ~17:19)

- Snapshot: `~/workspace/solvefind/build_verified_snapshot.py` →
  `verified-tools.json` (733 verified tools, generated 2026-12-27T17:17+06;
  86 fresh-free, 5 stale-free; 9 categories). Nothing invented.
- Server: `~/workspace/solvefind/mcp/` — `core.mjs` (4 tools:
  search_tools, get_tool, list_categories, get_verified_five; rate limit
  30/min, 1,000/day/IP), `worker.js` + `wrangler.toml` (Cloudflare
  Workers free tier), `local-server.mjs`, `server.json` registry draft.
- Tests: `node mcp/test-mcp.mjs` 32/32 PASS; `node mcp/test-worker.mjs`
  6/6 PASS. Excel Verified-5 byte-identical order to repo search.js
  (GPTExcel, Formula Bot, ChatGPT, Claude, AI Excel Translator);
  trip/CRM probes genuine, no fill; stale-free tools never appear;
  Excelformularizer returns not_found; all write-sounding tools rejected.
- BLOCKED on deploy: needs his Cloudflare login tap (`npx wrangler
  login` → `npx wrangler deploy` from `~/workspace/solvefind/mcp`);
  precondition: commit + push `verified-tools.json` to main first.
  Registry submission after deploy (his GitHub tap). Files uncommitted
  in repo — coordinator to commit/push.
- Follow-ups: trip/CRM probes need a live-site re-check after deploy;
  snapshot is 680 KB; regenerate in the same commit as any
  promotion/demotion, at least weekly.

## Completed: Liveness fix (27 Dec ~17:21) — source ready, NOT yet deployed

- Diagnosis (verified in source): `refreshLiveness` loaded ALL ~723
  active + up to 2,500 pending (~3,200) into one queue, 24 workers, and
  wrote `lastLivenessRun` only after `Promise.all` — both failed runs
  committed nothing. No cursor/resume/deadline/checkpoint. Per-tool cost
  up to ~20s worst case (HEAD×2 + GET + pricing fingerprint).
- Correctness bugs found + fixed in source: `checkUrl` was HEAD-only
  (never saw a body — parked/expired 200 counted alive); 401/403/429
  were marked `failed` (blocked demoted as if dead — now blocked, never
  dead, old `aliveCheckedAt` kept).
- Fix (in `~/workspace/ts-spaces/solvefind-app/server/src/actions.ts`,
  verified present by coordinator: 8 identifier hits,
  `server/src/liveness.test.ts` exists, 12 tests): cursor-based slices
  (`{token?, limit? default 200 max 400, reset?}`, persisted
  `liveness_cursor` in settings, checkpoint every 25 checks, 420s soft
  deadline, concurrency 24→8, `lastLivenessRun` written after EVERY
  slice); GET-based `checkUrl` with 8KB body inspection (parked/expired
  body = dead; dead only on 404/410/repeated 5xx); pricing fingerprint
  only when >7 days old; new public `getLivenessExport` action;
  `adminOverview` returns `livenessExport`. No schema migration needed.
- Ledger gap: nothing ever wrote `verification-ledger.json` — new merge
  script `beat-taaft/update-ledger-from-export.mjs` (export → ledger,
  append-only deadRemoved, sweepHistory max 30, never commits).
- Tests: server typecheck PASS; 12/12 unit tests PASS (32 assertions);
  local checker dry run 8/8 PASS; external 20-URL dry run INCONCLUSIVE
  (VM egress — curl google.com fails, grist.org 8.3s; production egress
  proven by the 26 Dec 692-check run). Merge-script test PASS.
- Cron change needed: replace 1× daily with 4× daily (04:10, 10:10,
  16:10, 22:10 Dhaka, args `{limit: 200}`) — 800 tools/day, active
  re-check ~1 day, backlog ~43 days. Do NOT run a full-sweep manual run.
- Gaps flagged: live slice timing unverified (first live slice is the
  real test; degrades gracefully via checkpointing); 10 migration-0011
  demoted tools are OUTSIDE the sweep (failed + aliveCheckedAt set —
  need adminReverifyTool one by one or a follow-up phase);
  ledger checkedAndFailed/blockedNotDead still 26 Dec until hand
  reconciliation; embedded LEDGER_FALLBACK in server/src/ledger.ts still
  26 Dec snapshot — regenerate after first completed sweep + merge.
- Coordinator next step: apply the ready-to-paste artifact.edit request
  (in the agent report), then trigger refreshLiveness {limit: 20} and
  verify lastLivenessRun non-null + getLivenessExport checkedThisRun 20.

Agents prepare patches/dispatches only — NO artifact.edit by agents
(coordinator applies sequentially to avoid same-slug collisions).

## Completed: P2-17 playbooks + P2-19 static task pages (27 Dec ~17:26) — patch ready, NOT yet applied

- Headline: all 8 guides + all 13 task pages ship. Repo `search.js`
  is STALE vs the live artifact's newer search port (live already has
  background/PDF/CV intents + travel/language/business/email) — the
  agent verified against the LIVE search (live probe in Node); every
  problem returns a genuine 5/5. Repo search.js must not be used for
  generation.
- Verified live answers (27 Dec probe): Excel GPTExcel/ChatGPT/Better
  Analyst/Claude/AI Excel Translator; background Remove.bg/Fotor/
  Claid.ai/Backgroundremoverai/ProRemover; CV Resume.io/Novoresume/
  Kickresume/FlowCV/Rezi; PDF iLovePDF/PDFCandy/PDF Converter/TopPDF/
  UPDF; trip Tripplanner AI/Her Trip Planner/Tripetta/Layla AI/
  Aitinerary; language Memrise/Mondly/LingoLooper/Lingvist/HelloTalk;
  CRM Attio/EngageBay/Streak/HubSpot/Close; email Mailchimp/MailerLite/
  Klaviyo/Mailmodo/ActiveCampaign; 5 category pages verified.
- Built: `guides.json` (8 guides, 468–555 words, 3 FAQs each),
  `task-pages.json` (13-page manifest), generators `build_guides.py`,
  `build_task_pages.py`, `beat-taaft/build_common.py`,
  `live_search_probe.js`, `verify_p2_17_19.py`; static files
  `site/guides/<slug>/` (8) + index, `site/tasks/<slug>/` (13),
  `site/sitemap.xml` (23 URLs), `site/robots.txt` (allows /tasks/,
  /guides/; Disallow /*?q=). Live patch
  `beat-taaft/p2-17-19-live.patch` + applier + sim test — hash views
  `#/guides/<slug>`, `#/guides`, `#/tasks/<slug>` + discovery links
  under ?q= answers + JSON-LD + staleness banners.
- Tests: `verify_p2_17_19.py --with-check` 191 passed / 0 failed;
  sim test 25/25; patch --check-only 4 anchors once each;
  round-trip apply byte-identical; `node --check` clean on both
  scripts. Staleness drift detection works (tamper → exit 1).
- Apply order (critical): commit + push repo files FIRST (live patch
  fetches guides.json/task-pages.json from GitHub raw — until pushed,
  hash views silently do nothing), then artifact.edit, then browser
  verify incl. 390px audit.
- Flags: titles say "5 verified free tools" only for cv-resume (all
  free=true); others say "5 verified tools". Canonicals/sitemap assume
  `https://solvefind.ai` (footer: "future home") — CONFIRM before
  publishing; no domain bought. Price amounts in catalog limits
  (Mailmodo "$149/month", FlowCV "$0 forever") redacted in generated
  output, but live ?q= rows/modal still render limits verbatim —
  pre-existing, flagged for P1-10. Catalog inconsistencies flagged:
  Deep Research / Flair AI free=true but limits say "Pricing not
  verified"; live CATS hardcoded counts (38/145/233/197/92) differ from
  recomputed (37/144/231/196/92) — pages use recomputed. App-surface
  routes (#/guides, #/tasks in solvefind-app) NOT done — needs a
  separate app dispatch. Niche-tile guide links skipped (tiles are
  buttons, can't nest a link).

## Completed: Website P1 UX bundle P1-10/11/13/14 (27 Dec ~17:30) — patches ready, NOT yet applied

- All four patches + appliers + sim tests delivered; coordinator
  re-verified 27 Dec ~17:30: all 9 files exist, P1-10 --check-only
  6/6 anchors match the live export, bundle check chains all four
  cleanly (combined patched HTML written, no anchor failures).
- P1-10 detail depth: Details block (Released/Version/Based in/From
  price/Saved by/Verified alive) in modal; priceFrom gated on fresh
  (≤7d) P0-3 read. HONESTY FINDING: 0 of 738 tools carry
  releasedAt/version/country/priceFrom — block renders nothing until
  a vendor-page-read population run lands (separate data task, blocked).
- P1-11 related tasks: derived from the single NICHE_TILES source;
  live bento has 27 tiles in 9 categories (not 20/5); Rule 1
  same-category (max 3) + Rule 2 neighbour; counts are live
  allGenuine.length; empty-answer tiles excluded.
- P1-13 dark mode: full token table, zero colour literals outside
  tokens (asserted in applier); 44×44 toggle system→light→dark→
  system, persisted; no-flash head script; contrast measured (WebAIM)
  — body 17.33:1 light / 16.29:1 dark, all bars pass.
- P1-14 report dead link: on every row surface; one tap →
  "Reported — we'll re-check within 24h", disabled, per-browser
  memory, 10/min cap; report never changes verified state (asserted).
  Server side NOT built (reports table, reportDeadLink/listReports
  actions, reports pass in refreshLiveness, admin Reports section,
  reportDead/reportsResolved ledger fields) — app-side work; until
  then reports queue locally (APP_ORIGIN null).
- Apply order: P1-10 → P1-11 → P1-13 → P1-14 (P1-14 uses P1-13's
  --on-dark-muted token).
- Flags: probe-verify.js crashes at SF13a (expects old VOTES.tools
  shape; votes.json is now {generated, votes:{}, saves:{}}) —
  pre-existing, needs updating; ranking non-regression covered by sim
  tests (38/38 total: 8+7+11+12). Check-only ran against the 26 Dec
  23:19 UTC export — re-run --check-only against a FRESH export
  before applying (appliers fail loudly on drift).

## Completed: P1-15 shareable collections (27 Dec ~17:31) — app source edited, website patch ready

- App (source edited directly): migration `drizzle/0016_collections.sql`
  (journal idx 15; `collections` + `collection_items`, unique
  (collection_id, url), no catalog-version bump, tables ship empty);
  new `server/src/collectionUtils.ts` (CSPRNG 10-char base62 ids,
  title 1–80 / desc ≤200, caps 100 items / 10 lists per day); 9 new
  server actions (create/add/remove/reorder/update/delete/
  getCollection/myCollections/adminDeleteCollection); client
  `#/c/<id>` public page + `#/my-lists` (note: `#/collections` was
  already the curated index) + `AddToListMenu` on ToolCard/ToolPage.
  Owner hash uses the vote salt; shared 30/min bucket; adding never
  votes/saves.
- Website: patch `p1-15-collections-live.patch` (208 lines, 12 edits)
  + applier (--check-only passes, anchors once each). Add-to-list
  button (rows, More-tools rows, modal), mode-A transport, modal
  chooser, My-lists section in Saved view.
- Tests: app typecheck clean (exit 0); fixture
  `p1-15-app-fixture.ts` 98/98 PASS (incl. vote/save counts identical
  before/after collection actions); website sim 13/13 PASS.
- Deviations: createCollection returns hash path `#/c/<id>` (server
  has no public origin); website ships degraded by design —
  APP_ORIGIN null, so live website shows the honest offline line
  ("Lists need the SolveFind app — try again when you're back
  online"); chooser/create proven in sim, go live when origin is set.
- Incidental fix: pre-existing P1-10 bug — adminUpdateTool crashed
  on null priceFromCurrency (.toUpperCase() on null); one-line fix.
- Apply: app is VERIFY-AND-PUBLISH (source already edited — do NOT
  re-apply old-text anchors); website is apply-the-patch (--check-only
  again first). Order: app first, website second, then record origin.
- Still needs live browser after publish: 390px audit, end-to-end
  create/open flow, vote/save invariance on live numbers.
- NOTE: app P1-UX agent was still editing the same source tree
  concurrently (P1-13 imports landed mid-task; P1-15 re-ran tests
  after and typecheck is clean) — coordinator must typecheck + run
  fixtures once more before the app rebuild apply.

## Completed: P2-20 mobile bottom-sheet filters + perf budget (27 Dec ~17:34) — patch/dispatch ready, NOT yet applied

- Website patch `p2-20-mobile-filters-live.patch` (627,395 B, 13
  hunks) + applier (--check-only: 6 currency markers + 16 anchors
  once each) + sim test. App: 4 edits in `client/src/App.tsx`
  (Escape/focus/scroll effect + refs, trigger ref, drag handle +
  close ref, budget paragraph); fixture
  `p2-20-app-fixture.test.ts`.
- Filter parity PROVEN: website sim 12/12 (sheet holds exactly the
  desktop filters; identical top-5s/counts for Actually free, Most
  voted, platform API, API+Chrome OR, free+API AND); app fixture
  11/11 (platform parity through searchTools on the 738-record
  catalog; Wilson re-rank never changes membership). Sim caught +
  fixed 2 real defects. No-regression: P1-9 sim 15/15, P1-7 sim
  14/14, probe suite 150/0 on the patched file.
- Budget (P1-12 numbers, unchanged): website homepage cold 9.28 MB
  — FAILS <1.5 MB (cause: 8.50 MB tools-extended.json background
  fetch; P1-12 is the fix); repeat 0.76 MB upper — FAILS <0.5 MB
  upper bound. App cold ≈1.11 MB estimated PASS; repeat 0.01 MB
  estimated PASS. Gate ships in WARN mode (exit 0); flips to block
  in the P1-12 commit. `perf-measurement.json` must be committed to
  repo main for the website runtime refresh.
- Apply order: surfaces independent, website first then app.
- FLAGS: app typecheck NOT clean — 5 errors in server/src/actions.ts
  from the still-running app P1-UX agent's in-progress refactor
  (unused imports + 'Cannot find name runReportsPass'); do NOT ship
  the app until that lands and typecheck is clean; re-check at apply
  time. P1-7 app fixture has 1 pre-existing failure (47/48 — stale
  assertion about setCompareOpen, not a regression). 390px live audit
  NOT done (agent had no live browser) — coordinator to do via
  artifact.inspect post-apply.

## Completed: App P1 UX bundle P1-10/11/13/14 (27 Dec ~17:38) — source edited, NOT yet deployed

- Final verification this session: `bun run typecheck` exit 0, 0
  errors; all four fixtures 89 pass / 0 fail (329 expect() calls:
  P1-10 27, P1-11 14, P1-13 26, P1-14 22). Migration dry run on
  scratch DB: 35,171 total / 723 active / v14 → v16 after 0017+0018,
  all new columns present, 0 non-null new values, dedup unique index
  enforced. (This also resolves the P2-20 flag: app typecheck is
  clean now.)
- P1-10: migration 0017 (6 nullable columns + v14→15); schema +
  adminUpdateTool validation (priceFrom* requires pricingUrl);
  detailLines/formatReleased/releaseAgeLabel/countryName/
  priceFromLine in search.ts; ToolDetails on ToolPage; SaveCountChip
  null at 0. NO population data — all fields null until dated
  vendor-page reads (separate data task, blocked).
- P1-11: RELATED_NEIGHBOUR + relatedProblems() (Rule 1 same-category
  first 3 non-empty + Rule 2 neighbour, cap 4, live counts);
  ResultsSection onPickProblem prop + pickProblem (fixes stale
  submitted bug for FAQ links too). P0-1 neighbour choices set as
  workflow judgements: travel→learn-a-language, language→plan-a-
  trip, business→automate-emails, email→find-a-free-crm —
  CONFIRMED as best pick by coordinator 27 Dec ~17:38 under the
  owner's best-pick authorization (sensible cross-links between the
  new categories; one constant to change if ever revisited).
- P1-13: theme.css html[data-theme="dark"] overrides; theme.ts
  helpers; no-flash head script; ThemeToggle as 6th bottom-nav item
  (app has no header); contrast measured from real token values, all
  pass (body 17.33/16.29, muted 6.89/6.59, etc.); --alive light
  3.08:1 is never text (status dots only, 3:1 graphics bar passes).
- P1-14: migration 0018 (reports + reportReporters, v15→16);
  reportOutcome.ts truth table; public reportDeadLink (30/min
  shared bucket, 10/day/browser, dedup, never touches tools table);
  admin listReports/recheckReports; runReportsPass runs FIRST in
  every refreshLiveness slice (uses applyCheckDetailed — same
  verdict as sweep); report-driven dead entries ride
  LivenessExport.newlyDead with source "user-report"; admin Reports
  section; LedgerBlock line only when N>0.
- Apply order: P1-10 → P1-11 → P1-13 → P1-14 (migrations
  sequential; P1-13/P1-14 both touch App.tsx).
- Gaps flagged: P1-10 metadata population run still needed; P1-14
  ledgerEntry stays 0 in-app until coordinator commits outcomes to
  verification-ledger.json (app cannot write the repo file);
  website-only dead URL outcomes live in last_reports_outcomes but
  not in export newlyDead (catalog removals only); ToolPage
  "Problems {tool} helps with" links have the same stale-submitted
  bug — deliberately NOT fixed (out of scope).

## Completed: P1-12 performance (27 Dec ~17:48) — patch/dispatch ready, NOT yet applied

- Website homepage: 9,268,090 B (8.84 MiB, FAIL) → 823,991 B
  (0.79 MB, PASS). The 8.4 MB tools-extended.json background fetch
  is gone — per-niche shards + Web Worker. App homepage: 1,164,659
  B (1.11 MB, PASS) — measured, not estimated. Ranking / Verified-5
  byte-identical: probe suite 90 PASS / 0 FAIL, sim 12/12, worker
  parity 35/35.
- Deliverables: website patch (73,714 B, 13 hunks) + applier
  (--check-only 16/16 anchors once each); shards/ (9 shards,
  6,279,821 B; largest research-papers 2,682,521 B / 576,060 B gz)
  + 13 intent lists (519 records) + manifest.json (35,107 / 733 /
  34,374); build-index.mjs (--verify OK); search-worker.js +
  vendored MiniSearch 7.3.0 (19,014 B); build report; website + app
  dispatches. App change already in source: App.tsx budget
  paragraph now carries measured 1,164,659 B; typecheck clean;
  fixture 4/4 PASS.
- Key findings: intent lists are the one real correctness fix
  (moreToolsHtml intent queries missed desc-only tools, e.g.
  Mycvcreator for "write a CV" — 13 verbatim intent lists now
  precomputed); runtime-built MiniSearch index (not prebuilt JSON,
  1.5–2.5× larger); Blob-URL worker (artifact ships no sibling
  files); failure mode HIDE, never partial; research-papers shard
  misses the <400 KB target (576,060 B gz — on-demand only, not
  homepage load).
- Apply order: commit + push repo files FIRST (build-index.mjs,
  shards/*.json, perf-measurement.json, beat-taaft/p1-12/ evidence;
  verify raw.githubusercontent.com/.../shards/manifest.json
  resolves) → website patch → app edit. Live-browser checks still
  owed (Blob worker in a real browser, cold homepage network panel,
  390px audits, app live re-measurement once published).
- Probe-suite SF13a crash is pre-existing (votes.json shape drift)
  — reproduces at git HEAD; untouched by this round.

## Still to do (coordinator, after agents report)

1. Apply each delivered patch/dispatch via artifact.edit, one at a time,
   --check-only first where an applier exists; verify live after each.
2. Run the liveness fix + manual refreshLiveness run; confirm
   lastLivenessRun non-null and ledger numbers fresh.
3. Final QA pass (live, both surfaces): P0-1..P0-4 + P1-5/6/7/9
   regression + all newly shipped items; Duolingo placement check.
4. Final report to parent: what shipped (evidence), what is blocked,
   exact next tap if any needs the user.
