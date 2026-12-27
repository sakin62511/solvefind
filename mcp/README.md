# SolveFind MCP server — read-only (P2-16)

Search → Verified-5 for AI assistants. No key, no writes, no paid tier.

## What it is

One Cloudflare Worker (free tier) serving a static snapshot of the
verified-alive catalog. Four tools only:

| Tool | What it does |
|---|---|
| `search_tools` | Verified-5 for a problem in plain words (`query`, `limit` ≤ 10, `free_only`, `category`) |
| `get_tool` | One verified-alive tool by `url` or `name`; `not_found` for anything else — never a made-up record |
| `list_categories` | Verified categories + P0-1 niches, counts computed from the snapshot |
| `get_verified_five` | Alias of `search_tools` with limit fixed at 5 |

Every returned tool is verified-alive, carries its dated free badge
(P0-3 stale rule: a free claim older than 7 days is labelled overdue and
excluded from `free_only`), and is marked `related: true` when it is a
same-category fill rather than an exact match. No votes, no saves, no
admin, no writes of any kind exist in this server — a `tools/call` for
any other name returns "method not found".

## Files

| File | Role |
|---|---|
| `../build_verified_snapshot.py` | Generates `../verified-tools.json` from `tools.json` (verified only) |
| `../verified-tools.json` | Snapshot: 733 verified tools, generated 2026-12-27T17:17:04+06:00 (680 KB — steps text is the bulk; the 5,000-tool split trigger still stands) |
| `mcp/core.mjs` | Pure search + tool handlers + JSON-RPC dispatch (no I/O; shared by both adapters) |
| `mcp/local-server.mjs` | Node HTTP server for local testing (reads the snapshot from disk) |
| `mcp/worker.js` | Cloudflare Worker — the deployment target (fetches the snapshot from raw GitHub, Cache API 1 h TTL) |
| `mcp/wrangler.toml` | Worker config (free tier; no account id, token or secret in it) |
| `mcp/server.json` | Official MCP Registry listing draft (URL placeholder — fill after deploy) |
| `mcp/test-mcp.mjs` | Smoke test: 32 checks against the live local server |
| `mcp/test-worker.mjs` | Worker-adapter test: cache / stale-cache / 503 paths, 6 checks |
| `mcp/registry-listing.md` | Registry submission steps + exact listing copy |

## 1. Hosting decision — Cloudflare Workers free tier (per the brief §3)

- **Why:** free tier (100,000 req/day, 10 ms CPU) is ample for a
  read-only search over a prebuilt snapshot; no database, no server to
  keep alive, no credentials in the Worker; snapshot served from the
  repo's raw GitHub URL with a 1-hour cache, so a promotion commit
  reaches the server within ~1 hour.
- **Account: EXISTS — no new account needed.** A Cloudflare account
  already exists under sakin62511@gmail.com ("Welcome to Cloudflare"
  email 20 Dec 2026; Sign in with Google to the Cloudflare Dashboard
  confirmed his 26 Dec). What is still needed is the owner's login tap
  to deploy (see §2) — account creation is NOT a blocker.
- **No custom domain.** The default `<name>.workers.dev` URL is the
  design; `mcp.solvefind…` would need a domain the owner has not
  bought. Do not buy one.
- **Fallback (not built):** serving the snapshot from the app's existing
  full-stack server. Only investigate if Cloudflare is declined.

## 2. Deploy — BLOCKED on the owner's Cloudflare login tap

No token lookup was done (standing stop order, 26 Dec ~01:44 — tokens
come only through the secure flow he supplies). The coordinator (or a
browser agent with his login) runs:

```sh
cd ~/workspace/solvefind/mcp
npx wrangler login        # <-- OWNER'S TAP: sign in to Cloudflare in the browser
npx wrangler deploy       # deploys worker "solvefind-mcp" to <name>.workers.dev
```

Then verify from outside (no login needed):

```sh
curl https://solvefind-mcp.<subdomain>.workers.dev/health
# {"ok":true,"snapshot":"2026-12-27T17:17:04+06:00","verified":733}
curl -s -X POST https://solvefind-mcp.<subdomain>.workers.dev/mcp \
  -H 'Content-Type: application/json' \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"search_tools","arguments":{"query":"Excel formula problem"}}}'
# first result must be GPTExcel, then Formula Bot, ChatGPT, Claude, AI Excel Translator
```

**Precondition (repo side):** `verified-tools.json` must be committed
and pushed to `main` first — the Worker fetches it from
`raw.githubusercontent.com/sakin62511/solvefind/main/verified-tools.json`.
Until it is pushed, the Worker returns 503 (by design — never a
fabricated list). Commit `build_verified_snapshot.py` +
`verified-tools.json` + `mcp/` together.

## 3. Regeneration rule (same commit as the catalog change)

Every promotion/demotion commit regenerates the snapshot in the same
commit:

```sh
python3 build_verified_snapshot.py   # from the repo root
```

The snapshot's `free_label` is computed at generation time from
`pricingCheckedAt` (7-day window), so the file must be regenerated at
least weekly or free badges go stale by the rule. `/health` reports the
snapshot's `generated` date, so staleness is checkable from outside.

## 4. Tests (run locally, no account needed)

```sh
node mcp/test-mcp.mjs      # 32 checks — PASS 32/32 on 27 Dec 2026
node mcp/test-worker.mjs   # 6 checks (cache / stale-cache / 503) — PASS 6/6
```

What the tests prove, and against what ground truth:

- **Excel formula problem → GPTExcel, Formula Bot, ChatGPT, Claude,
  AI Excel Translator** — byte-identical order to the repo's
  `search.js`, the website's reference search (acceptance 1, Excel leg).
- **plan a trip → Tripplanner AI, Her Trip Planner, Tripetta, Layla AI,
  Aitinerary** (5 of the 6 catalog trip tools, all genuine, no fill).
  **find a free CRM → Attio, EngageBay, Streak, HubSpot, Close** (5 of
  the 7 catalog CRM tools, all genuine, no fill). Ground truth here is
  `tools.json` itself — the repo `search.js` cannot route the new P0-1
  categories yet, so there is no reference-search comparison for these
  two. The coordinator should re-check them against the LIVE website
  after deploy (the live site v21+ reportedly has the new routing).
- **free_only** returns only fresh-free badges; the 5 known stale-free
  tools (Julius AI, Replit, Canva, Leonardo AI, Elicit — `free: true`
  with no `pricingCheckedAt`) never appear.
- **get_tool** for the unverified Excelformularizer URL returns
  `not_found`, never a record.
- **Writes rejected:** `tools/call` for vote / save / unsave / report /
  admin / delete_tool / add_tool / update_tool / submit_vote /
  record_vote all return "method not found"; `tools/list` has exactly
  the 4 tools; the source has no vote/save/admin tool definition and no
  SQL write or outbound POST; the snapshot carries no vote/save/admin/
  passphrase field.
- **Worker cache paths:** fetch blocked + cache present → stale snapshot
  served; fetch blocked + no cache → 503, never fabricated tools.

## 5. After deploy (coordinator steps — NOT done by this build)

1. Fill the real workers.dev URL into `mcp/server.json` (replace the
   `REPLACE-WITH-REAL-SUBDOMAIN` placeholder) and publish the registry
   listing — see `mcp/registry-listing.md` (needs his GitHub login tap
   for `mcp-publisher login github`, namespace
   `io.github.sakin62511/solvefind-mcp`).
2. Website methodology section (`site/index.html` `#methodology`) —
   add one paragraph + the endpoint URL (verbatim copy below). This is
   an artifact edit for the coordinator, not this build:

   > AI assistants can query the same verified answer through our
   > read-only MCP server at <endpoint URL>. It returns only tools we
   > have checked alive — never the unverified catalog — and it cannot
   > vote, save, or change anything.

3. Re-run the Excel probe against the LIVE endpoint and the LIVE
   website on the same day; they must agree (acceptance 1).

## 6. What is deliberately NOT built

Paid tier, per-user keys, usage billing, an admin panel for the Worker,
analytics/tracking of who queries it, a separate server per surface,
SSE transport (deprecated), the app-server fallback, the 5,000-tool
snapshot split (trigger only, months away at the current pace).
