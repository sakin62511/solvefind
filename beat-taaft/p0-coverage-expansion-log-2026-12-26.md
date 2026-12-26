# P0-1 coverage expansion — work log (26 Dec 2026)

**Task:** mine `tools-extended.json` only, verify alive, set the free flag
from the vendor pricing page, promote to verified. **Result: 46 new verified
tools + the Remove.bg URL fix. Website: 687 → 733 verified (692 → 738 records).
Extended catalog: 691 → 737 verified rows. Both extended copies identical.
Probe suite: 134 passed, 0 failed (`node probe-verify.js`, exit 0).
App migration `expand-52k/migration-0012.sql` written, NOT applied.

Method: curl with browser-grade headers (same UA/headers as `verify_curl.py`),
redirects followed, **body inspected**. HTTP 200 with a parked / for-sale /
unrelated body = DEAD. 401/403/429 = BLOCKED, never dead, never promoted.
Dead only on 404/410/repeated 5xx. Free flag only from the vendor’s own
pricing page, read 26 Dec 2026. `free=true` = free tier with no card;
`false` = paid-only (pricing page read); `null` = pricing not verified.
All copy is original, written for SolveFind. No logos. No tool invented.

## Promoted tools (46)

### plan a trip — `travel|trip-planning` (6 tools)

| Tool | URL | Free | Pricing page (26 Dec 2026) | Alive check |
|---|---|---|---|---|
| Layla AI | https://layla.ai | null | https://layla.ai/pricing (HTTP 429) | curl 200 → https://layla.ai/ |
| Tripplanner AI | https://tripplanner.ai | null | https://tripplanner.ai (HTTP 200) | curl 200 → https://tripplanner.ai/ |
| Aitinerary | https://aitinerary.ai | null | https://aitinerary.ai/pricing (HTTP 200) | curl 200 → https://www.aitinerary.ai/ |
| Her Trip Planner | https://hertripplanner.ai | null | https://hertripplanner.ai/pricing (HTTP 200) | curl 200 → https://hertripplanner.ai/ |
| Tripetta | https://tripetta.com | null | https://tripetta.com/pricing (HTTP 200) | curl 200 → https://tripetta.com/ |
| Explra | https://explra.com | null | https://explra.com/pricing (HTTP 200) | curl 200 → https://explra.com/ |

### learn a language — `language|learn` (7 tools)

| Tool | URL | Free | Pricing page (26 Dec 2026) | Alive check |
|---|---|---|---|---|
| Memrise | https://memrise.com | null | https://memrise.com (HTTP 200) | curl 200 → https://www.memrise.com/ |
| Mondly | https://mondly.com | null | https://mondly.com (HTTP 200) | curl 200 → https://www.mondly.com/ |
| HelloTalk | https://hellotalk.com | null | https://hellotalk.com (HTTP 200) | curl 200 → https://www.hellotalk.com/ |
| Preply | https://preply.com | null | https://preply.com (HTTP 200) | curl 200 → https://preply.com/ |
| Langotalk | https://langotalk.org | null | https://langotalk.org (HTTP 200) | curl 200 → https://www.langotalk.org/ |
| LingoLooper | https://lingolooper.com | null | https://lingolooper.com (HTTP 200) | curl 200 → https://www.lingolooper.com/ |
| Lingvist | https://lingvist.com | false | https://lingvist.com/pricing (HTTP 200) | curl 200 → https://lingvist.com/ |

### find a free CRM — `business|crm` (7 tools)

| Tool | URL | Free | Pricing page (26 Dec 2026) | Alive check |
|---|---|---|---|---|
| HubSpot | https://hubspot.com | null | https://hubspot.com/pricing (HTTP 200) | curl 200 → https://www.hubspot.com/ |
| Close | https://close.com | false | https://close.com/pricing (HTTP 200) | curl 200 → https://close.com/ |
| Pipedrive | https://pipedrive.com | false | https://pipedrive.com/pricing (HTTP 403) | curl 200 → https://www.pipedrive.com/ |
| Salesforce | https://salesforce.com/platform | false | https://salesforce.com/platform (HTTP 200) | curl 200 → https://www.salesforce.com/platform/?bc=OTH |
| Attio | https://attio.com | true | https://attio.com/pricing (HTTP 200) | curl 200 → https://attio.com/ |
| EngageBay | https://engagebay.com | true | https://engagebay.com/pricing (HTTP 200) | curl 200 → https://www.engagebay.com/ |
| Streak | https://streak.com/ai | true | https://streak.com/ai (HTTP 200) | curl 200 → https://www.streak.com/ai |

### automate emails — `email|automation` (7 tools)

| Tool | URL | Free | Pricing page (26 Dec 2026) | Alive check |
|---|---|---|---|---|
| Mailchimp | https://mailchimp.com | true | https://mailchimp.com/pricing (HTTP 200) | curl 200 → https://mailchimp.com/ |
| ActiveCampaign | https://activecampaign.com | false | https://activecampaign.com/pricing (HTTP 200) | curl 200 → https://www.activecampaign.com/ |
| MailerLite | https://mailerlite.com | true | https://mailerlite.com/pricing (HTTP 200) | curl 200 → https://www.mailerlite.com/ |
| GetResponse | https://getresponse.com | false | https://getresponse.com/pricing (HTTP 200) | curl 200 → https://www.getresponse.com/ |
| Klaviyo | https://klaviyo.com | true | https://klaviyo.com/pricing (HTTP 200) | curl 200 → https://www.klaviyo.com/ |
| Omnisend | https://omnisend.com | true | https://omnisend.com/pricing (HTTP 200) | curl 200 → https://www.omnisend.com/ |
| Mailmodo | https://mailmodo.com | false | https://mailmodo.com/pricing (HTTP 200) | curl 200 → https://www.mailmodo.com/ |

### remove background (photo/video) — `design|background` (7 tools)

| Tool | URL | Free | Pricing page (26 Dec 2026) | Alive check |
|---|---|---|---|---|
| Erase.bg | https://erase.bg | true | https://erase.bg/pricing (HTTP 200) | curl 200 → https://www.erase.bg:443/ |
| Slazzer | https://slazzer.com | true | https://slazzer.com/pricing (HTTP 200) | curl 200 → https://www.slazzer.com/ |
| Clipping Magic | https://clippingmagic.com | false | https://clippingmagic.com/pricing (HTTP 200) | curl 200 → https://clippingmagic.com/ |
| PhotoScissors | https://photoscissors.com | true | https://photoscissors.com/pricing (HTTP 200) | curl 200 → https://photoscissors.com/ |
| Removal.ai | https://removal.ai | false | https://removal.ai/pricing (HTTP 200) | curl 200 → https://removal.ai/ |
| Clipdrop | https://clipdrop.co | true | https://clipdrop.co/pricing (HTTP 200) | curl 200 → https://clipdrop.co/ |
| Pixian.AI | https://pixian.ai | true | https://pixian.ai/pricing (HTTP 200) | curl 200 → https://pixian.ai/ |

### build a CV / resume — `business|resume` (6 tools)

| Tool | URL | Free | Pricing page (26 Dec 2026) | Alive check |
|---|---|---|---|---|
| Resume.io | https://resume.io | true | https://resume.io/pricing (HTTP 200) | curl 200 → https://resume.io/ |
| Novoresume | https://novoresume.com | true | https://novoresume.com/pricing (HTTP 200) | curl 200 → https://novoresume.com/ |
| Kickresume | https://kickresume.com/en | true | https://kickresume.com/en/pricing (HTTP 200) | curl 200 → https://www.kickresume.com/en/ |
| FlowCV | https://flowcv.com | true | https://flowcv.com/pricing (HTTP 200) | curl 200 → https://flowcv.com/ |
| Rezi | https://rezi.ai | true | https://rezi.ai/pricing (HTTP 200) | curl 200 → https://www.rezi.ai/ |
| Jobfy | https://jobfy.io | null | https://jobfy.io/pricing (HTTP 403) | curl 200 → https://www.jobfy.io/ |

### compress / merge / convert a PDF — `research|pdf` (6 tools)

| Tool | URL | Free | Pricing page (26 Dec 2026) | Alive check |
|---|---|---|---|---|
| iLovePDF | https://ilovepdf.com | true | https://ilovepdf.com/pricing (HTTP 200) | curl 200 → https://www.ilovepdf.com/ |
| PDFCandy | https://pdfcandy.com/edit-pdf.html | null | https://pdfcandy.com/edit-pdf.html (HTTP 200) | curl 200 → https://pdfcandy.com/edit-pdf.html |
| TopPDF | https://toppdf.co | null | https://toppdf.co/pricing (HTTP 200) | curl 200 → https://www.toppdf.co/ |
| PDF Converter | https://pdf-converter.ai | null | https://pdf-converter.ai (HTTP 200) | curl 200 → https://pdf-converter.ai/en |
| Foxit | https://foxit.com | false | https://foxit.com/pricing (HTTP 200) | curl 200 → https://www.foxit.com/ |
| UPDF | https://updf.com | true | https://updf.com/pricing (HTTP 200) | curl 200 → https://updf.com/ |

### Remove.bg URL fix (already verified, not a new promotion)

- Old URL: `https://www.canva.com/features/background-remover/?utm_source=removebg&utm_medium=acquisitions&utm_campaign=remove_bg_sunsetting`
- New URL: `https://removebg.com`
- Evidence: curl on removebg.com follows the redirect to the Canva background-remover page (HTTP 403 from Canva’s bot-block on curl, destination browser-verified alive 26 Dec 02:22 per the existing `browser_verified.json` override). removebg.com → Canva is the vendor’s own sunset redirect.
- Record kept: `design|photo`, `free=true`, verified, HTTP 200 stored (`curl+browser-fetch`). Limits field now notes the redirect. Synced into both `tools-extended.json` copies (the old Canva-URL row moved to removebg.com) and the `browser_verified.json` override key moved with it. Mirrored in migration-0012 as a guarded UPDATE on the exact old URL.
- The separate extended row “Remove Bg” at `https://remove.bg` was NOT promoted: same vendor, different domain — promoting it would duplicate the tool.

## Free-flag tally (46 new tools)

- **true (19):** Attio, EngageBay, Streak, Mailchimp, MailerLite, Klaviyo, Omnisend, Erase.bg, Slazzer, PhotoScissors, Clipdrop, Pixian.AI, Resume.io, Novoresume, Kickresume, FlowCV, Rezi, iLovePDF, UPDF.
- **false (10):** Lingvist, Close, Salesforce, ActiveCampaign, GetResponse, Mailmodo, Clipping Magic, Removal.ai, Foxit — pricing page read, paid-only (trial where noted in limits).
- **null (17):** all 6 trip tools, Memrise, Mondly, HelloTalk, Preply, Langotalk, LingoLooper, HubSpot, Pipedrive, Jobfy, PDFCandy, TopPDF, PDF Converter — no pricing page could be read (JS shell with no plan data, 404, sign-in wall, 403/429 block). Homepage claims noted in each tool’s limits field (e.g. Memrise “start learning for free”, Tripetta “Plan a Trip Free”, PDFCandy “90+ free tools”); a browser pricing-page read can upgrade these later.

## Rejected / not promoted (with reason)

### Dead (body-inspected, never promoted)

- **tripmate.ai** (trip) — HTTP 200, but the 114-byte body is only a JS redirect to `/lander`, which lands on a GoDaddy for-sale page. Parked.
- **tripsync.co** (trip) — same 114-byte redirect-to-`/lander` pattern; lander page is empty. Parked.
- **travlo.io** (trip) — HTTP 200, body is BATARABET, an Indonesian gambling site. Domain repurposed.
- **solotripplanner.com** (trip) — HTTP 200 → redirects to hermantoto.org, an Indonesian entertainment/gambling site. Unrelated.
- **itinerary.today** (trip) — HTTP 200 → redirects to booktourstoday.com, a tour-booking site, not the AI itinerary builder. Unrelated.
- **video-background-remover.com** (background) — HTTP 200 → redirects to dbltoto.online, an Indonesian togel site. Unrelated.
- **resumeyay.com** (resume) — HTTP 200, title “ResumeYay is Offline”. Service offline.
- **convertpdftojson.com** (pdf) — HTTP 404.
- **trip.io** (trip) — HTTP 200, but the live site is a Chinese-language China/Japan travel guide (Tripio), not an AI trip planner. Does not answer the problem.
- **backpackk.com** (trip) — HTTP 503, “site under construction”.
- **chatlingo.app** (language) — HTTP 200 → redirects to kartasay.com, an unrelated Chinese site.

### Blocked (401/403/429 — never dead, never promoted)

- **roamify.me, wanderboat.ai** (trip) — Cloudflare 403, twice each.
- **gliglish.com** (language) — Cloudflare 403 (“Just a moment…”).
- **kit.com, constantcontact.com** (email) — Cloudflare 403.
- **tealhq.com** (resume) — Cloudflare 403.
- **jobfy.io pricing page** — Cloudflare challenge on /pricing (the tool itself is alive, HTTP 200; free=null).
- **pipedrive.com/pricing, layla.ai/pricing** — 403 / 429 on the pricing page (the tools are alive; free=null).
- **unscreen.com** (background) — HTTP 403; the site redirects to Canva’s video-background-remover page (vendor acquisition redirect, same shape as Remove.bg). Needs a browser fetch to prove alive; NOT promoted on curl evidence alone.

### Unreachable (curl 000 after retries — not promoted, not called dead)

- **daystodo.com, lowpricetravels.com** (trip) — DNS resolves to 198.18.222.235/.236 (non-routable test range); connection never completes.
- **exploresoul.ai, geniustrip.ai, travex.world, triptrio.co, biliki.ai, goeliza.com, planingo.ai** (trip) — curl 000, no response.

### Excluded by rule

- **SmallPDF** (pdf) — the catalog row is `https://smallpdf.com/ai-pdf`, the AI chat/summarize page. PDF chat/summarize tools are excluded by the task; the compress/merge tool lives at a different URL that is not the catalog row.
- **RoamAround (roamaround.io)** (trip) — HTTP 200 but redirects to layla.ai (acquired/merged into Layla). Promoting it would duplicate Layla.
- **Duolingo Max (duolingo.com)** (language) — duplicate of the already-verified Duolingo (`https://www.duolingo.com/`, research|papers). Not promoted.
- **Folk CRM, Nutshell** (crm) — both alive (HTTP 200) and genuine, but 7 CRM tools already meet the target; not promoted to avoid padding. First backups if more CRM depth is wanted.

### Not in the catalog at all (cannot invent)

Babbel, Busuu, Pimsleur, italki, Clozemaster, Lingodeer, Brevo, Sendinblue, Mailjet, Freshsales, Agile CRM, Bitrix24, TripIt, Wanderlog, Skyscanner, Sygic, Enhancv, Sejda, PDF24. (Checked by name/domain against `tools-extended.json`.)

## Taxonomy decisions

See `beat-taaft/p0-taxonomy-decisions.md`. New top-level categories: `travel`, `language`, `business`, `email`. New subs: `design|background`, `business|resume`, `research|pdf`. Owner rename call still open. Duolingo is already verified but filed under `research|papers` — moving it to `language|learn` is a separate one-line owner call, NOT done here.

## Migration-0012 note (read before applying)

The task asked for INSERTs in the 0007-0010 pattern. INSERT is wrong here: all 46 tools already have a row in the app DB — migrations 0007-0009 inserted the whole extended catalog as `status='failed'`, and none of these 46 was among the 102 rows deleted by migration-0010. An INSERT would create 46 duplicates (and collide on slug). So migration-0012 PROMOTES the existing rows with UPDATEs (the demotion SQL’s pattern in reverse), matched on the exact slugs from 0007-0009, and bumps `catalog_version` by 1. Validated on a scratch SQLite DB built from 0007-0010: all 46 UPDATEs hit exactly 1 row each, 0 → 46 active, version bumped. The Remove.bg UPDATE is guarded on the exact old URL (0 rows in scratch — the seed rows live in migrations 0001-0006, not in this repo; the parent must confirm it hits exactly 1 row in the real app). NOT applied by this task.

## QA

- `node probe-verify.js`: **134 passed, 0 failed** (exit 0). Includes new P01A–P01M probes: per-intent verified counts, Remove.bg URL fix, verified-flag sync (only the 4 pre-existing gaps: Freepik AI, LansiAI, Sora, YouTube to Chatbot), no duplicate verified URLs, and the `design|photo` background route unchanged.
- Search-level Verified-5 probes for the 7 new problems are written as a COMMENTED block at the end of `probe-verify.js` — they cannot pass until the routing (CAT_KW/SUB_KW/DEFAULT_SUB/SUB_CHOICES + category cards) lands in `search.js`. The fix round built that routing on the live artifacts only; the repo copy predates it. Do not enable the commented probes before the routing exists.
- Known pre-existing finding (not caused here): 162 canonical URLs in the extended catalog have MIXED verified flags — a verified row plus an unverified trailing-slash/www duplicate of the same tool (e.g. ExcelDashboard AI). That is the 52k merge’s known dupe class; migration-0010 deferred the www-variants. None of the 46 promoted tools is among them (P01J2). Flipping/deleting those duplicates is a parent call.
- `browser.open` (text fetch) failed with a service error during pricing checks (26 Dec ~22:00); the affected pricing pages (HubSpot, Pipedrive, Her Trip Planner, Tripetta, Explra, Jobfy, TopPDF) are recorded as `free=null` instead of guessed. A browser re-read can upgrade them.

## Files changed

- `tools.json` — 692 → 738 records, 687 → 733 verified.
- `verify-results.json` — 738 records, 1:1 with tools.json.
- `votes.json` — 738 entries, all zero (index-aligned).
- `tools-extended.json` + `expand-52k/tools-extended.json` — 46 rows flipped verified=true (identical copies); Remove.bg row moved to removebg.com.
- `browser_verified.json` — Remove.bg override key moved to removebg.com.
- `expand-52k/migration-0012.sql` — 46 promotion UPDATEs + Remove.bg UPDATE + version bump. NOT applied.
- `probe-verify.js` — P01A–P01M probes + pending search probes (commented).
- `beat-taaft/p0-taxonomy-decisions.md`, `beat-taaft/p0-coverage-expansion-log-2026-12-26.md` (this file).
- `.p01-work/` — mining/verification/pricing scripts + JSON evidence + logs for this round.
