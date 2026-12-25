# SolveFind app catalog sync — PREPARED PATCH (do NOT apply until the rebuild coordinator signals done)

Date: 26 Dec 2026. Author: SolveFind BUILD specialist (repo-side).
Status: **PREPARED ONLY — not applied.** The rebuild coordinator owns `solvefind-app` right now; applying this mid-rebuild would collide. Apply after the coordinator's done signal, in the order below.

## What this sync is

Website repo (`~/workspace/solvefind`, commit `89981c4`) cleaned the catalog 704 → 692 tools. The app (`~/workspace/ts-spaces/solvefind-app`, `server/src/catalog.json`) still carries the pre-cleanup 704 set — verified identical set to the website's pre-cleanup `tools.json`. This patch takes the app 704 → 692 with the exact same delta.

## 0. PRE-FLIGHT — read before touching anything

1. **Confirm the served DB matches this snapshot.** Checked 26 Dec 2026 against `~/workspace/ts-spaces/solvefind-app/app.db`:
   - `tools`: 704 rows, `settings.catalog_version = 2`, migration `0004_catalog_cleanup_704_tools` applied.
   - `status`: **128 active / 576 failed.** The 576 failed rows are NOT real deaths: a liveness run on 2026-12-26 marked them `failed` with `review_reason = "Liveness check failed 2026-12-26: timed out"` (e.g. AI Excel Translator, AskCSV, SheetMagic — all timed out). The website's curl verification the same day found 688/692 alive, so the app's run hit a network/timeout problem, not 576 dead tools.
   - **If the served DB still shows ~576 failed, the app's public catalog (`getCatalog` filters `status = 'active'`) currently shows ~128 tools and the trust strip is wrong. Re-run the app's admin liveness check from a healthy network path FIRST (it re-activates rows it can reach), then apply this sync. Do not apply the sync onto the broken liveness state and call the counts fixed.**
   - If the served DB differs from this snapshot (different row counts, different `catalog_version`), re-run the row checks in §4 against the served DB before applying.
2. **`seedCatalog` is one-time** (`server/src/actions.ts` — returns early if any tool exists). Updating `catalog.json` alone changes NOTHING in the live DB. The migration (§2) is what changes the live DB; the `catalog.json` update (§3) is only so a future fresh import seeds clean.
3. **Votes/saves on the removed rows: 0** in this snapshot. The migration still deletes them first (0004 pattern) in case votes landed since.

## 1. The delta (website 89981c4, verified by diffing `tools.json` before/after)

16 rows removed by name+URL, 4 rows added by name+URL → net −12 (704 → 692).

### 1a. DELETE — 12 rows with no replacement

| Name | URL (app `catalog.json`) | Why (website 89981c4) |
|---|---|---|
| Free AI Excel Formula Generator | https://betteranalyst.com/ | Duplicate destination — Formula Bot lives at the same URL and is kept. Remove ONLY this name row, NOT the host. |
| ReportPDF | https://armorysystem.com/ | Redirects to a junk/parked destination |
| MakeLanding | https://makelanding.ai/ | Dead / removed by verification |
| CodeWP | https://codewp.ai/ | Dead / removed by verification |
| ChatGPT Phantom | https://www.lofitutor.com/ | Junk redirect destination |
| AI Mochi 1 | https://aimochi1.com/ | Redirects to a parking page (ww547) |
| AI Facefy \| AI Kissing Video Generator | https://seemaker.si/create/ | Removed by verification |
| Scribble Diffusion | https://xoilaczde.tv/ | Junk destination |
| Ask Robi | https://www.askrobi.com/ | Dead / removed by verification |
| PaperBrain | https://www.paperbrain.study/ | Dead / removed by verification |
| Softr | https://www.softr.io/ | Duplicate destination (dedupe after redirect resolution) |
| Codeium | https://devin.ai/desktop | Duplicate destination — Windsurf lives at the same URL and is kept. Remove ONLY this name row, NOT the host. |

### 1b. UPDATE — 4 rows replaced, not deleted

| Name | Old URL (app) | New URL / change (website 692) |
|---|---|---|
| PicassoPix | https://picassopix.com/ | https://www.backtorr.com/feed/click/?t1=128&tid=789&uid=26&subid=picassopix.com&id=g1.pBhRucXC6xeYhra3SkF9hdXXDByeBzvlrNaO1JpduaoG0aeXe_hFAaXAlKfsclNoiswkCGyca9yXksum6CIW8Bsw41AXvi-HYm2tlpgWCWgDA3aG5olU03_w_fYCauzhZ31IxswFAPNFqduSba1b_w6Zp82S3UbE4OMbGfBPgwvE47FsLHnTay7M2RQiUuMxWSrofue9W7Vgflx2QYVPRUWuUT6srQZ6xL2hXMkbZbcpbnFIPjVtb01I14yB1cSyvaYLwhRFPn1-lppEmCxHTkWpEuhszC2reRClNggk9cullXu1g7jdDc-22n6iDDEtadyYcw4zyQCoGnXOJdOD38P2uJPxr9z8IFYwk2kir6OVa2vMXGLI3jt6ArZ62dFiFIKgzYTwSapSsMpBiFwWLo_-2PpM9X_l4RQ1o2OFJ1UvjnRkcyZe9anYkuxl6cWOzdBIBX8JVJY-io66e6nC479C1d0xJ6Bo-1HKbQo — ⚠️ FLAG: this is the redirect destination curl followed from picassopix.com; it is an affiliate-style tracking link. The website carries it verbatim for parity. Coordinator/owner to confirm keeping it vs. dropping PicassoPix entirely. `domain` column must become `www.backtorr.com`. |
| Bing Chat | https://explore.microsoft.com/en-us/edge/copilot?ep=2514&es=415&cs=3487937218&form=MA13SQ | https://explore.microsoft.com/en-us/edge/copilot?ep=2514&es=415&form=MA13SQ&ch=1&cs=756685434 (redirect-resolved URL; `domain` unchanged) |
| Replit Ghostwriter → **Replit Agent** | https://replit.com/site/ghostwriter | Same URL, **rename to `Replit Agent`**, category `website`, sub `build`. Also update `steps` first line: the website's steps still say "Open Replit Ghostwriter…" — keep as-is for parity, or fix to "Replit Agent" in both places together (do not diverge). |
| HeyGen | https://www.heygen.com/ | https://www.heygen.com/?variant=mcp (redirect-resolved URL; `domain` unchanged). NOTE: HeyGen is the ONE removed-set row that is currently `active` in the app DB — it is live-visible today at the stale URL. |

### 1c. DEDUPES — verify, no action

- **Vercel v0:** exactly one row in the app (`https://v0.app/`, active). ✓ No action.
- **Kling:** exactly one row in the app (`https://kling.ai/`, active). ✓ No action.
  (Earlier cleanup 0004 already deleted the `Kling AI` / old `Vercel v0` dupes and renamed `v0` → `Vercel v0`.)

### 1d. VERIFICATION DRIFT — decision needed, do not silently force

The website's Verified-5 rule (SF-01) is: only a stored HTTP 200 — or a real browser fetch proving the page loads — counts as verified-alive. 401/403/429 → `verified: false`, kept in the catalog but never badged, never in a Verified-5. The app's `checkUrl` (`server/src/actions.ts`) deliberately treats 401/403/429 as **alive** ("bot wall, site answered"). That semantic difference shows up live:

| Tool | Website (692) | App DB (this snapshot) |
|---|---|---|
| Sora (`https://sora.com/`) | `verified: false`, http 403, curl 403 + browser fetch failed | `active`, http_status 200, alive_checked 2026-12-26 |
| Freepik AI (`https://www.freepik.com/`) | `verified: false`, http 403 | `active`, http_status 403 |
| LansiAI | `verified: false`, http 403 | `failed` ✓ aligned |
| YouTube to Chatbot | `verified: false`, 303 login-gated | `failed` ✓ aligned |

Sora's URL is already `https://sora.com/` in the app — no URL change needed. But **Sora and Freepik AI are currently badged alive / eligible for the app's Verified-5 while the website excludes them.** Options for the coordinator/parent (pick one, record it):
- **(A, recommended) Align the app with the website rule:** change `checkUrl` so 401/403/429 is NOT alive unless a browser fetch proves the page loads (same bar as `browser_verified.json`), then re-run liveness for Sora + Freepik AI. Both would go `failed` (excluded from Verified-5) until a real fetch proves them alive.
- **(B) Accept the drift:** keep the app's bot-wall rule and note the two catalogs disagree on 2 tools. Do NOT do this silently — it means the same "Verified-5" brand means different things on website vs app.

## 2. Migration draft — `drizzle/0005_catalog_sync_89981c4.sql` (write the file at apply time, do not create it now)

Follow the 0004 pattern (votes/saves deletes first, then tools). SQL below is exact for this snapshot — re-verify the `WHERE` clauses against the served DB first (§0.1).

```sql
-- 0005_catalog_sync_89981c4: apply website cleanup 89981c4 (704 -> 692) to the app DB.
-- Pre-flight: served DB must match the 26 Dec 2026 snapshot (704 rows, catalog_version 2)
-- and the 576-row timed-out liveness run must have been re-run first (see patch doc §0).
DELETE FROM votes WHERE tool_id IN (SELECT id FROM tools WHERE name IN ('Free AI Excel Formula Generator', 'ReportPDF', 'MakeLanding', 'CodeWP', 'ChatGPT Phantom', 'AI Mochi 1', 'AI Facefy | AI Kissing Video Generator', 'Scribble Diffusion', 'Ask Robi', 'PaperBrain', 'Softr', 'Codeium'));
--> statement-breakpoint
DELETE FROM saves WHERE tool_id IN (SELECT id FROM tools WHERE name IN ('Free AI Excel Formula Generator', 'ReportPDF', 'MakeLanding', 'CodeWP', 'ChatGPT Phantom', 'AI Mochi 1', 'AI Facefy | AI Kissing Video Generator', 'Scribble Diffusion', 'Ask Robi', 'PaperBrain', 'Softr', 'Codeium'));
--> statement-breakpoint
DELETE FROM tools WHERE name IN ('Free AI Excel Formula Generator', 'ReportPDF', 'MakeLanding', 'CodeWP', 'ChatGPT Phantom', 'AI Mochi 1', 'AI Facefy | AI Kissing Video Generator', 'Scribble Diffusion', 'Ask Robi', 'PaperBrain', 'Softr', 'Codeium');
--> statement-breakpoint
UPDATE tools SET url = 'https://www.backtorr.com/feed/click/?t1=128&tid=789&uid=26&subid=picassopix.com&id=g1.pBhRucXC6xeYhra3SkF9hdXXDByeBzvlrNaO1JpduaoG0aeXe_hFAaXAlKfsclNoiswkCGyca9yXksum6CIW8Bsw41AXvi-HYm2tlpgWCWgDA3aG5olU03_w_fYCauzhZ31IxswFAPNFqduSba1b_w6Zp82S3UbE4OMbGfBPgwvE47FsLHnTay7M2RQiUuMxWSrofue9W7Vgflx2QYVPRUWuUT6srQZ6xL2hXMkbZbcpbnFIPjVtb01I14yB1cSyvaYLwhRFPn1-lppEmCxHTkWpEuhszC2reRClNggk9cullXu1g7jdDc-22n6iDDEtadyYcw4zyQCoGnXOJdOD38P2uJPxr9z8IFYwk2kir6OVa2vMXGLI3jt6ArZ62dFiFIKgzYTwSapSsMpBiFwWLo_-2PpM9X_l4RQ1o2OFJ1UvjnRkcyZe9anYkuxl6cWOzdBIBX8JVJY-io66e6nC479C1d0xJ6Bo-1HKbQo', domain = 'www.backtorr.com' WHERE name = 'PicassoPix';
--> statement-breakpoint
UPDATE tools SET url = 'https://explore.microsoft.com/en-us/edge/copilot?ep=2514&es=415&form=MA13SQ&ch=1&cs=756685434' WHERE name = 'Bing Chat';
--> statement-breakpoint
UPDATE tools SET name = 'Replit Agent' WHERE name = 'Replit Ghostwriter';
--> statement-breakpoint
UPDATE tools SET url = 'https://www.heygen.com/?variant=mcp' WHERE name = 'HeyGen';
--> statement-breakpoint
INSERT INTO settings (key, value) VALUES ('catalog_version', '3') ON CONFLICT(key) DO UPDATE SET value = '3';
```

Expected result: 692 rows; the 12 deleted names gone; PicassoPix / Bing Chat / Replit Agent / HeyGen at the new URLs; exactly one `Vercel v0`, one `Kling`; `catalog_version = 3`.

## 3. `catalog.json` update (same apply window)

Replace `server/src/catalog.json` with the website's `tools.json` 692-set (same record shape; the website file carries extra fields `verified`, `checked_at`, `verified_via` — harmless to the seed mapper, which reads `name/url/category/sub/free/desc/best/limits/steps/source/checked/http`). NOTE: in the website file, Sora's `http` is 403 (not the 200 the app seed currently carries) — that is the correct post-sync value; do not "fix" it back to 200. Only matters for a future fresh import; the live DB is governed by §2 + the §1d decision.

## 4. Post-apply verification (all must pass before reporting done)

1. `SELECT COUNT(*) FROM tools;` → 692. `SELECT name FROM tools WHERE name IN (<12 deleted names>);` → 0 rows. The 4 updated URLs return exactly as §1b.
2. `SELECT COUNT(*) FROM tools WHERE name IN ('Vercel v0','Kling');` → 2 (one each).
3. `bun run typecheck` (client + server) → exit 0; regenerate the drizzle journal entry for 0005.
4. Re-run the app's ranking unit-checks (Excel formula / এক্সেল সমস্যা / excel somossha) — note the known pre-existing discrepancy (app ranks Formula Bot #1 for the English Excel query; website ranks GPTExcel #1 — different ranking code, parent decision pending in `app-rebuild-2026-12-26.md` §3; this sync does not touch ranking).
5. Re-run the app's admin liveness check for Sora + Freepik AI and record the §1d decision outcome.
6. Confirm the trust strip counts after the liveness re-run (§0.1) — they must come from the live DB, not `catalog.json`.

## 5. What this patch deliberately does NOT do

- No design/theme/layout changes (coordinator's scope).
- No ranking changes (the app's Formula Bot #1 vs website's GPTExcel #1 is a separate parent decision).
- No `app.db` edits by hand — the migration is the only DB write path.
