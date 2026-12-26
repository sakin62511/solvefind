# P2-16 — Read-only MCP server (search → Verified-5) — IMPLEMENTATION BRIEF

**Analysis context:** `analysis-2026-12-26.md` §1 (TAAFT's hosted MCP v1.5.0,
~40 tools, no key, Official MCP Registry), §4 item 16.
**Status:** SPEC ONLY before this brief. No artifact edited by this brief.
**Applies to:** a new free-hosted service + a repo data snapshot. It does NOT
touch the website artifact `solvefind` or the app artifact `solvefind-app`
except for one read path (see §5). No paid account, no new sign-up wall.

---

## 1. Grounding — repo vs live (read before touching anything)

The builder sees the live code; live is the source of truth. The repo copies
below were read 26 Dec 2026 and may differ from live.

- **Website repo copy:** `~/workspace/solvefind/site/index.html` (HEAD
  `d45682d`, modified 26 Dec 14:28). It **predates** the fix round (26 Dec
  20:56–21:03 website / 21:29 app) and the P0-1 promotion (commit `91a350a`).
  Nothing in this brief edits it — the MCP server is a separate service
  that reads the catalog, it does not change the site.
- **Counts (26 Dec 2026, do NOT hardcode):** website 35,111 unique tools ·
  **733 verified alive** after the P0-1 promotion (commit `91a350a`);
  app 35,171 rows · **722 active** expected after migration 0012 (being
  applied by the coordinator now). The website is the MCP data authority:
  the snapshot is generated from the website's `tools.json`, not from the
  app DB, because the website is the catalog of record and the app lags it
  (see `app-sync-patch-2026-12-26.md`).
- **Repo raw base** (already used by the website's background fetches):
  `https://raw.githubusercontent.com/sakin62511/solvefind/main/`.
- **What TAAFT has that this answers:** a hosted MCP server, v1.5.0,
  ~40 tools exposed (`search_tools`, `get_tool`, …), no API key, listed in
  the Official MCP Registry (live-checked 19–21 Dec 2026). SolveFind's
  version is deliberately smaller: fewer tools, read-only, Verified-5
  only — the point is that an AI assistant asking SolveFind gets the
  verified answer, not the whole unverified catalog.

## 2. Design decisions (locked by this brief)

1. **Read-only, always.** The server exposes search and read tools only.
   No vote, no save, no report, no admin, no write of any kind. An AI
   assistant can ask and read; it cannot change anything, including its
   own vote. (Votes stay human, browser-based — see P0-4.)
2. **Verified-5 only, never the full catalog.** Every tool the server
   returns is verified-alive. The 34,000+ unverified tools are not
   searchable through the MCP server at all. This is the differentiator:
   TAAFT's MCP serves its whole 58,781-tool directory; SolveFind's serves
   only what it has checked.
3. **No auth wall for reads.** No API key, no sign-up, no token — same
   as TAAFT. Rate limiting is abuse protection only (see §4), never a
   paywall in disguise.
4. **Free-only hosting, no new paid account.** Cloudflare Workers free
   tier (see §3). If the free tier ever becomes insufficient, the server
   degrades (tighter rate limit) rather than gaining a paid tier — the
   free-only rule from the owner's standing orders covers this service
   too.
5. **Snapshot, not a live database read.** The Worker serves a static
   JSON snapshot generated from `tools.json`. No database, no server
   process to keep alive, no credentials in the Worker.
6. **The MCP server is a second reader of the catalog, not a second
   catalog.** It never invents, rewrites, or re-ranks. The Verified-5 it
   returns for a problem is the same Verified-5 the website's search
   returns for that problem (same genuine set, same order, same fields).

## 3. Hosting — Cloudflare Workers (free tier)

- **Service:** one Cloudflare Worker, free tier (100,000 requests/day,
  10 ms CPU — ample for a read-only search over a prebuilt snapshot).
  Account: the owner's existing Cloudflare account if one exists; if
  none exists, creating the free account is the owner's tap (account
  creation needs his named go-ahead per the standing named-action rule —
  flag it, do not create it silently).
- **Transport:** MCP Streamable HTTP (`POST /mcp`, JSON-RPC) — the
  current MCP standard; SSE transport is deprecated and is NOT built.
  `GET /` returns a plain human-readable page ("SolveFind MCP — read-only
  …") so a browser visit is not a dead end. `GET /health` returns
  `{"ok": true, "snapshot": "<date>", "verified": <count>}`.
- **Snapshot fetch:** on each request (or on a 1-hour cache — see §4),
  the Worker fetches the snapshot from the repo raw URL
  (`https://raw.githubusercontent.com/sakin62511/solvefind/main/verified-tools.json`).
  GitHub raw serves it with cache headers; the Worker caches it in the
  Workers Cache API with a **max TTL of 1 hour**. A promotion commit
  therefore reaches the MCP server within ~1 hour, worst case.
- **Fallback if Cloudflare is unavailable or the owner declines a new
  account:** serve the same snapshot through the app's existing
  full-stack server as a second host (the app already serves HTTP via
  its platform runtime). That route is NOT designed here — the builder
  must confirm the app platform allows a custom public HTTP route before
  proposing it. Cloudflare Workers is the primary design; do not build
  both.
- **What is NOT built:** a paid tier, usage-based billing, per-user keys,
  an admin panel for the Worker, analytics/tracking of who queries it,
  or a separate MCP server per surface (one server serves both the
  website's catalog and the app's — the data is the same catalog).

## 4. The tools it exposes

All tools are read-only. Parameter names are the contract; the builder
implements exactly these, no extras in v1.

| Tool | Parameters | Returns |
|---|---|---|
| `search_tools` | `query` (string, required — the problem in plain words, e.g. "Excel formula problem"), `limit` (int, optional, default 5, max 10), `free_only` (bool, optional, default false), `category` (string, optional) | The Verified-5 for the problem (or fewer if fewer genuinely match), each as a tool object (see §5). Plus `total_verified_matches` (the genuine count, so the caller knows there are more) and `note` when the answer contains a filled/related slot. |
| `get_tool` | `url` (string, required — the tool's canonical URL) or `name` (string, required if no `url`) | The full tool object for one verified-alive tool, or a `not_found` error that says plainly the tool is not verified-alive (never a made-up record). |
| `list_categories` | none | The 5 verified categories (excel, website, video, design, research) plus the P0-1 problem niches, each with its verified-alive count and a one-line description. Counts are computed from the snapshot, never hardcoded. |
| `get_verified_five` | `problem` (string, required) | Alias of `search_tools` with `limit` fixed at 5. Exists so an assistant can ask for "the Verified-5" by name without knowing the limit parameter. Same return shape as `search_tools`. |

**Tool object shape** (identical across all four tools):

```json
{
  "name": "GPTExcel",
  "url": "https://gptexcel.uk/",
  "category": "excel",
  "sub": "formula",
  "desc": "Original one-line description from the catalog — never rewritten for MCP.",
  "best_for": "Best for … (catalog text, 'Best for' prefix stripped)",
  "free": true,
  "free_label": "Actually free — checked 26 Dec 2026",
  "pricing_checked_at": "2026-12-26",
  "verified_alive": true,
  "checked_at": "2026-12-26",
  "limits": "Watch out: … (catalog limits text)",
  "steps": ["Step 1 …", "Step 2 …"],
  "related": false
}
```

- `free_label` follows the P0-3 badge rules, including the stale rule: a
  tool whose `pricingCheckedAt` is > 7 days old is returned with
  `free_label: "Free — check overdue, last read <date>"` and is **excluded**
  when `free_only=true`. The MCP server never presents a stale free claim
  as fresh.
- `related: true` marks a filled slot (a non-genuine same-category tool
  included only to fill the five) — same rule as the P1-6 comparison
  table (`genuine: false`). A filled slot is never presented as an exact
  match, including to an AI caller.
- **Never returned:** unverified tools, tools with `verified === false`,
  vote counts presented as quality scores, invented descriptions, or
  pricing amounts without a dated vendor-page read (P1-10 rule).

**Rate limiting (abuse protection, not a paywall):** Cloudflare's free
rate limiting (or a simple in-Worker counter): max 30 requests/minute
per IP, 1,000/day per IP. Over the limit returns HTTP 429 with
`{"error": "rate_limited", "retry_after_seconds": 60}` — a plain
message, not a sales page. No allow-list, no key to bypass it.

## 5. Data — `verified-tools.json` (the snapshot)

### File
New repo file: `~/workspace/solvefind/verified-tools.json` (repo root,
next to `tools.json` / `tools-extended.json` / `just-landed.json`).
Generated, never hand-edited.

```json
{
  "generated": "2026-12-26T22:00:00+06:00",
  "source": "tools.json",
  "verified_count": 733,
  "tools": [ { /* tool object, §4 shape, one per verified-alive tool */ } ]
}
```

### Generation — repo script `build_verified_snapshot.py`
- Reads `tools.json`, filters to verified-alive tools only
  (`verified !== false` and alive-checked — the same pool the website
  search uses; mirror the website's pool rule, do not invent a new one).
- Emits one entry per tool in the §4 shape. `free_label` is computed
  from `free` + `pricingCheckedAt` by the P0-3 rule at generation time
  (so the snapshot carries the label, the Worker does no date math).
- `steps` is the catalog steps array as stored; `limits` the catalog
  limits text. No copy is written or rewritten for the snapshot.
- **Size guard:** with 733 verified tools the file is small (tens of KB).
  If verified count ever passes 5,000, the script splits the snapshot
  per category (`verified-tools-<category>.json`) and the Worker fetches
  only the needed shard — that split is NOT built now, only noted as the
  trigger.
- The script is run by the same commit that changes the verified set:
  **every promotion/demotion commit regenerates the snapshot in the same
  commit.** The P0-1 coverage flow, the daily liveness batch's repo
  commit, and `just-landed.json` updates all share this rule — one
  commit, catalog + feed + snapshot together.

### Sync and freshness
- The Worker caches the snapshot ≤ 1 hour (Workers Cache API). The
  `/health` endpoint reports the snapshot's `generated` date and
  `verified_count`, so staleness is checkable from outside.
- If the raw-GitHub fetch fails, the Worker serves its cached copy and
  keeps serving it (stale cache, not an error). If there is no cached
  copy and the fetch fails, it returns a 503 with a plain message —
  never a fabricated tool list.
- **The app does not generate the snapshot.** The app's catalog lags
  the website's (722 vs 733); the snapshot comes from `tools.json`
  only. The app's liveness run surfaces its flips in the admin summary;
  the coordinator applies the repo commit (same flow as
  `just-landed.json` — see P1-5 §3).

## 6. Registry + discovery

- **Official MCP Registry listing:** submit the server (`mcp.solvefind`
  endpoint — the Worker URL, e.g. `https://solvefind-mcp.<owner>.workers.dev/mcp`)
  to the Official MCP Registry (free listing, no key required — same
  route TAAFT used). Listing copy states the read-only + verified-only
  scope in one line: "Read-only search over SolveFind's verified-alive
  tools. No key. No writes."
- **Website methodology section:** one paragraph + the endpoint URL, in
  the same methodology article that carries the verification method
  (repo `site/index.html` `#methodology`, section 03 in the repo
  numbering — renumbered by the Just Landed insertion; verify live).
  Copy: "AI assistants can query the same verified answer through our
  read-only MCP server at <url>. It returns only tools we have checked
  alive — never the unverified catalog — and it cannot vote, save, or
  change anything."
- **Do NOT** list the server anywhere that implies it is a paid product,
  and do NOT add a "Powered by" badge to the homepage. The MCP server is
  infrastructure, not a homepage feature.

## 7. Acceptance criteria

1. `POST /mcp` with a `search_tools` call for "Excel formula problem"
   returns the same 5 tools, in the same order, as the website's
   Verified-5 for that query (compare against the live site at build
   time — the P0-1 promotion may have changed the five since 26 Dec).
2. `search_tools` with `free_only=true` returns only tools with a fresh
   free badge; a stale-free tool is excluded.
3. `get_tool` for an unverified tool URL returns `not_found` — never a
   record, never a partial record.
4. No tool, endpoint, or parameter in the server can write anything:
   grep the Worker source for vote/save/admin/write paths — there are
   none; a `tools/call` for any non-listed tool name returns
   "method not found".
5. After a promotion commit (catalog + snapshot regenerated together),
   `/health` shows the new `verified_count` within 1 hour.
6. With the GitHub raw fetch blocked, the Worker serves the cached
   snapshot; with no cache and the fetch blocked, it returns 503, never
   fabricated tools.
7. The methodology section on the website carries the endpoint URL and
   the read-only scope line; the Official MCP Registry listing is
   submitted (or, if submission needs the owner's tap, the submission
   link + exact listing copy is handed to the parent).
8. No new paid account exists after this build (Cloudflare Workers free
   tier only; account creation, if needed, is the owner's tap).

## 8. Open questions / risks for the parent

- **Cloudflare account:** does the owner already have one, or is
  creating a free account a new tap to ask for? The Worker cannot be
  deployed without it. (Account creation is a named-action item — do
  not create it silently.)
- **Worker subdomain / custom domain:** the default
  `<name>.workers.dev` URL is free and sufficient. A custom domain
  (`mcp.solvefind…`) needs a domain the owner has not bought — do not
  buy one; the workers.dev URL is the design.
- **App-server fallback (§3):** unconfirmed whether the app platform
  allows a custom public HTTP route. Only investigate if Cloudflare is
  declined.
- **Snapshot split trigger (5,000 verified tools):** a note, not a
  build — at the current verification pace it is months away.
