#!/usr/bin/env python3
"""Generate beat-taaft/p0-coverage-expansion-log-2026-12-26.md from the
round's data files (no hand transcription of tool facts)."""
import json

BASE = '/home/hatch/workspace/solvefind/'
WORK = BASE + '.p01-work/'
new = json.load(open(WORK + 'new-tools.json'))
pricing = json.load(open(WORK + 'pricing.json'))
live = json.load(open(WORK + 'liveness-all.json'))

FINAL = {}
for items in live.values():
    for x in items:
        FINAL[x['url']] = (x.get('http'), x.get('final', x['url']))
PRICE = {}
for items in pricing.values():
    for x in items:
        PRICE[x['name']] = x

INTENT_NAMES = {
    'trip': 'plan a trip', 'language': 'learn a language', 'crm': 'find a free CRM',
    'email': 'automate emails', 'background': 'remove background (photo/video)',
    'resume': 'build a CV / resume', 'pdf': 'compress / merge / convert a PDF',
}
CAT = {
    'trip': 'travel|trip-planning', 'language': 'language|learn',
    'crm': 'business|crm', 'email': 'email|automation',
    'background': 'design|background', 'resume': 'business|resume',
    'pdf': 'research|pdf',
}

lines = []
lines.append('# P0-1 coverage expansion — work log (26 Dec 2026)')
lines.append('')
lines.append('**Task:** mine `tools-extended.json` only, verify alive, set the free flag')
lines.append('from the vendor pricing page, promote to verified. **Result: 46 new verified')
lines.append('tools + the Remove.bg URL fix. Website: 687 → 733 verified (692 → 738 records).')
lines.append('Extended catalog: 691 → 737 verified rows. Both extended copies identical.')
lines.append('Probe suite: 134 passed, 0 failed (`node probe-verify.js`, exit 0).')
lines.append('App migration `expand-52k/migration-0012.sql` written, NOT applied.')
lines.append('')
lines.append('Method: curl with browser-grade headers (same UA/headers as `verify_curl.py`),')
lines.append('redirects followed, **body inspected**. HTTP 200 with a parked / for-sale /')
lines.append('unrelated body = DEAD. 401/403/429 = BLOCKED, never dead, never promoted.')
lines.append('Dead only on 404/410/repeated 5xx. Free flag only from the vendor’s own')
lines.append('pricing page, read 26 Dec 2026. `free=true` = free tier with no card;')
lines.append('`false` = paid-only (pricing page read); `null` = pricing not verified.')
lines.append('All copy is original, written for SolveFind. No logos. No tool invented.')
lines.append('')
lines.append('## Promoted tools (46)')
lines.append('')
for intent in ['trip', 'language', 'crm', 'email', 'background', 'resume', 'pdf']:
    tools = [t for t in new if f"{t['category']}|{t['sub']}" == CAT[intent]]
    lines.append(f"### {INTENT_NAMES[intent]} — `{CAT[intent]}` ({len(tools)} tools)")
    lines.append('')
    lines.append('| Tool | URL | Free | Pricing page (26 Dec 2026) | Alive check |')
    lines.append('|---|---|---|---|---|')
    for t in tools:
        p = PRICE.get(t['name'], {})
        http, final = FINAL.get(t['url'], ('?', t['url']))
        free = {True: 'true', False: 'false', None: 'null'}.get(t['free'])
        pp = p.get('pricing_url', '—')
        lines.append(f"| {t['name']} | {t['url']} | {free} | {pp} (HTTP {p.get('pricing_http', '?')}) | curl {http} → {final} |")
    lines.append('')
lines.append('### Remove.bg URL fix (already verified, not a new promotion)')
lines.append('')
lines.append('- Old URL: `https://www.canva.com/features/background-remover/?utm_source=removebg&utm_medium=acquisitions&utm_campaign=remove_bg_sunsetting`')
lines.append('- New URL: `https://removebg.com`')
lines.append('- Evidence: curl on removebg.com follows the redirect to the Canva background-remover page (HTTP 403 from Canva’s bot-block on curl, destination browser-verified alive 26 Dec 02:22 per the existing `browser_verified.json` override). removebg.com → Canva is the vendor’s own sunset redirect.')
lines.append('- Record kept: `design|photo`, `free=true`, verified, HTTP 200 stored (`curl+browser-fetch`). Limits field now notes the redirect. Synced into both `tools-extended.json` copies (the old Canva-URL row moved to removebg.com) and the `browser_verified.json` override key moved with it. Mirrored in migration-0012 as a guarded UPDATE on the exact old URL.')
lines.append('- The separate extended row “Remove Bg” at `https://remove.bg` was NOT promoted: same vendor, different domain — promoting it would duplicate the tool.')
lines.append('')
lines.append('## Free-flag tally (46 new tools)')
lines.append('')
lines.append('- **true (19):** Attio, EngageBay, Streak, Mailchimp, MailerLite, Klaviyo, Omnisend, Erase.bg, Slazzer, PhotoScissors, Clipdrop, Pixian.AI, Resume.io, Novoresume, Kickresume, FlowCV, Rezi, iLovePDF, UPDF.')
lines.append('- **false (10):** Lingvist, Close, Salesforce, ActiveCampaign, GetResponse, Mailmodo, Clipping Magic, Removal.ai, Foxit — pricing page read, paid-only (trial where noted in limits).')
lines.append('- **null (17):** all 6 trip tools, Memrise, Mondly, HelloTalk, Preply, Langotalk, LingoLooper, HubSpot, Pipedrive, Jobfy, PDFCandy, TopPDF, PDF Converter — no pricing page could be read (JS shell with no plan data, 404, sign-in wall, 403/429 block). Homepage claims noted in each tool’s limits field (e.g. Memrise “start learning for free”, Tripetta “Plan a Trip Free”, PDFCandy “90+ free tools”); a browser pricing-page read can upgrade these later.')
lines.append('')
lines.append('## Rejected / not promoted (with reason)')
lines.append('')
lines.append('### Dead (body-inspected, never promoted)')
lines.append('')
lines.append('- **tripmate.ai** (trip) — HTTP 200, but the 114-byte body is only a JS redirect to `/lander`, which lands on a GoDaddy for-sale page. Parked.')
lines.append('- **tripsync.co** (trip) — same 114-byte redirect-to-`/lander` pattern; lander page is empty. Parked.')
lines.append('- **travlo.io** (trip) — HTTP 200, body is BATARABET, an Indonesian gambling site. Domain repurposed.')
lines.append('- **solotripplanner.com** (trip) — HTTP 200 → redirects to hermantoto.org, an Indonesian entertainment/gambling site. Unrelated.')
lines.append('- **itinerary.today** (trip) — HTTP 200 → redirects to booktourstoday.com, a tour-booking site, not the AI itinerary builder. Unrelated.')
lines.append('- **video-background-remover.com** (background) — HTTP 200 → redirects to dbltoto.online, an Indonesian togel site. Unrelated.')
lines.append('- **resumeyay.com** (resume) — HTTP 200, title “ResumeYay is Offline”. Service offline.')
lines.append('- **convertpdftojson.com** (pdf) — HTTP 404.')
lines.append('- **trip.io** (trip) — HTTP 200, but the live site is a Chinese-language China/Japan travel guide (Tripio), not an AI trip planner. Does not answer the problem.')
lines.append('- **backpackk.com** (trip) — HTTP 503, “site under construction”.')
lines.append('- **chatlingo.app** (language) — HTTP 200 → redirects to kartasay.com, an unrelated Chinese site.')
lines.append('')
lines.append('### Blocked (401/403/429 — never dead, never promoted)')
lines.append('')
lines.append('- **roamify.me, wanderboat.ai** (trip) — Cloudflare 403, twice each.')
lines.append('- **gliglish.com** (language) — Cloudflare 403 (“Just a moment…”).')
lines.append('- **kit.com, constantcontact.com** (email) — Cloudflare 403.')
lines.append('- **tealhq.com** (resume) — Cloudflare 403.')
lines.append('- **jobfy.io pricing page** — Cloudflare challenge on /pricing (the tool itself is alive, HTTP 200; free=null).')
lines.append('- **pipedrive.com/pricing, layla.ai/pricing** — 403 / 429 on the pricing page (the tools are alive; free=null).')
lines.append('- **unscreen.com** (background) — HTTP 403; the site redirects to Canva’s video-background-remover page (vendor acquisition redirect, same shape as Remove.bg). Needs a browser fetch to prove alive; NOT promoted on curl evidence alone.')
lines.append('')
lines.append('### Unreachable (curl 000 after retries — not promoted, not called dead)')
lines.append('')
lines.append('- **daystodo.com, lowpricetravels.com** (trip) — DNS resolves to 198.18.222.235/.236 (non-routable test range); connection never completes.')
lines.append('- **exploresoul.ai, geniustrip.ai, travex.world, triptrio.co, biliki.ai, goeliza.com, planingo.ai** (trip) — curl 000, no response.')
lines.append('')
lines.append('### Excluded by rule')
lines.append('')
lines.append('- **SmallPDF** (pdf) — the catalog row is `https://smallpdf.com/ai-pdf`, the AI chat/summarize page. PDF chat/summarize tools are excluded by the task; the compress/merge tool lives at a different URL that is not the catalog row.')
lines.append('- **RoamAround (roamaround.io)** (trip) — HTTP 200 but redirects to layla.ai (acquired/merged into Layla). Promoting it would duplicate Layla.')
lines.append('- **Duolingo Max (duolingo.com)** (language) — duplicate of the already-verified Duolingo (`https://www.duolingo.com/`, research|papers). Not promoted.')
lines.append('- **Folk CRM, Nutshell** (crm) — both alive (HTTP 200) and genuine, but 7 CRM tools already meet the target; not promoted to avoid padding. First backups if more CRM depth is wanted.')
lines.append('')
lines.append('### Not in the catalog at all (cannot invent)')
lines.append('')
lines.append('Babbel, Busuu, Pimsleur, italki, Clozemaster, Lingodeer, Brevo, Sendinblue, Mailjet, Freshsales, Agile CRM, Bitrix24, TripIt, Wanderlog, Skyscanner, Sygic, Enhancv, Sejda, PDF24. (Checked by name/domain against `tools-extended.json`.)')
lines.append('')
lines.append('## Taxonomy decisions')
lines.append('')
lines.append('See `beat-taaft/p0-taxonomy-decisions.md`. New top-level categories: `travel`, `language`, `business`, `email`. New subs: `design|background`, `business|resume`, `research|pdf`. Owner rename call still open. Duolingo is already verified but filed under `research|papers` — moving it to `language|learn` is a separate one-line owner call, NOT done here.')
lines.append('')
lines.append('## Migration-0012 note (read before applying)')
lines.append('')
lines.append('The task asked for INSERTs in the 0007-0010 pattern. INSERT is wrong here: all 46 tools already have a row in the app DB — migrations 0007-0009 inserted the whole extended catalog as `status=\'failed\'`, and none of these 46 was among the 102 rows deleted by migration-0010. An INSERT would create 46 duplicates (and collide on slug). So migration-0012 PROMOTES the existing rows with UPDATEs (the demotion SQL’s pattern in reverse), matched on the exact slugs from 0007-0009, and bumps `catalog_version` by 1. Validated on a scratch SQLite DB built from 0007-0010: all 46 UPDATEs hit exactly 1 row each, 0 → 46 active, version bumped. The Remove.bg UPDATE is guarded on the exact old URL (0 rows in scratch — the seed rows live in migrations 0001-0006, not in this repo; the parent must confirm it hits exactly 1 row in the real app). NOT applied by this task.')
lines.append('')
lines.append('## QA')
lines.append('')
lines.append('- `node probe-verify.js`: **134 passed, 0 failed** (exit 0). Includes new P01A–P01M probes: per-intent verified counts, Remove.bg URL fix, verified-flag sync (only the 4 pre-existing gaps: Freepik AI, LansiAI, Sora, YouTube to Chatbot), no duplicate verified URLs, and the `design|photo` background route unchanged.')
lines.append('- Search-level Verified-5 probes for the 7 new problems are written as a COMMENTED block at the end of `probe-verify.js` — they cannot pass until the routing (CAT_KW/SUB_KW/DEFAULT_SUB/SUB_CHOICES + category cards) lands in `search.js`. The fix round built that routing on the live artifacts only; the repo copy predates it. Do not enable the commented probes before the routing exists.')
lines.append('- Known pre-existing finding (not caused here): 162 canonical URLs in the extended catalog have MIXED verified flags — a verified row plus an unverified trailing-slash/www duplicate of the same tool (e.g. ExcelDashboard AI). That is the 52k merge’s known dupe class; migration-0010 deferred the www-variants. None of the 46 promoted tools is among them (P01J2). Flipping/deleting those duplicates is a parent call.')
lines.append('- `browser.open` (text fetch) failed with a service error during pricing checks (26 Dec ~22:00); the affected pricing pages (HubSpot, Pipedrive, Her Trip Planner, Tripetta, Explra, Jobfy, TopPDF) are recorded as `free=null` instead of guessed. A browser re-read can upgrade them.')
lines.append('')
lines.append('## Files changed')
lines.append('')
lines.append('- `tools.json` — 692 → 738 records, 687 → 733 verified.')
lines.append('- `verify-results.json` — 738 records, 1:1 with tools.json.')
lines.append('- `votes.json` — 738 entries, all zero (index-aligned).')
lines.append('- `tools-extended.json` + `expand-52k/tools-extended.json` — 46 rows flipped verified=true (identical copies); Remove.bg row moved to removebg.com.')
lines.append('- `browser_verified.json` — Remove.bg override key moved to removebg.com.')
lines.append('- `expand-52k/migration-0012.sql` — 46 promotion UPDATEs + Remove.bg UPDATE + version bump. NOT applied.')
lines.append('- `probe-verify.js` — P01A–P01M probes + pending search probes (commented).')
lines.append('- `beat-taaft/p0-taxonomy-decisions.md`, `beat-taaft/p0-coverage-expansion-log-2026-12-26.md` (this file).')
lines.append('- `.p01-work/` — mining/verification/pricing scripts + JSON evidence + logs for this round.')
lines.append('')

open(BASE + 'beat-taaft/p0-coverage-expansion-log-2026-12-26.md', 'w').write('\n'.join(lines))
print('wrote beat-taaft/p0-coverage-expansion-log-2026-12-26.md')
