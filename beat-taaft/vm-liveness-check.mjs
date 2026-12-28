#!/usr/bin/env node
// vm-liveness-check.mjs — SolveFind VM-side liveness checker (Phase 1a, 27 Dec 2026).
//
// WHAT IT DOES
//   Runs lychee (release binary, ~/.local/bin/lychee) over a list of tool
//   URLs, maps EACH lychee result through the decideCheck classifier rules
//   from server/src/actions.ts, and writes a JSON results file in the
//   recordLivenessResults input shape ({source: "vm-lychee", results: [...]}),
//   ready for the coordinator to import into the app. Each result carries
//   the exact URL actually checked (Fix 1.5, URL-vs-id guard): the import
//   action canonicalizes it against the live catalog row for the toolId
//   and rejects a mismatch, so a mis-zipped url list can never flip the
//   wrong tools again.
//
// INPUT (documented choice)
//   --input <file>: a JSON array of tool URLs. Each element is either:
//     - a plain URL string, or
//     - an object {toolId, url, name?} — the preferred shape, produced by
//       exporting the app's getCatalog action (tools carry id + url).
//     - tools.json rows ({url, name, ...}) also work; toolId is then null
//       and the coordinator MUST resolve app DB ids (via getCatalog)
//       before importing, because recordLivenessResults rejects null ids.
//   The app DB (app.db) is NEVER read directly — AGENTS.md forbids sqlite
//   or scripts against it. The catalog source is the getCatalog export or
//   the repo tools.json, never the DB file.
//
// LYCHEE IS AN INPUT, NOT A VERDICT (Rule 2)
//   lychee's own "broken" label NEVER becomes a SolveFind "dead". Every
//   lychee result is re-mapped through decideCheck's rules:
//     401/403/429            -> blocked   (bot wall / login gate)
//     404/410                -> dead
//     5xx (after lychee's retry) -> dead  (lychee runs with --max-retries 1,
//                               i.e. 2 attempts — the same retry rule as
//                               checkUrl's finalAttempt)
//     2xx-3xx                -> BODY CHECK (Node fetch, first 8 KB, same
//                               parked/challenge markers as decideCheck:
//                               parked body -> dead, challenge body ->
//                               blocked, normal body -> alive)
//     other 4xx              -> inconclusive
//     fetch exception / timeout / lychee-excluded / no lychee result
//                            -> inconclusive ("timed out" / "connection
//                               failed" — the same reason strings checkUrl
//                               produces, so the sweep tally reads them)
//
// BLOCKED IS NEVER DEAD (Rule 3)
//   A 403 from the VM is still a bot wall, not death. The 26 Dec demotion
//   error was exactly this mistake (Julius AI and others demoted on a curl
//   403 alone). The VM checker is a different fetcher, not a license to
//   reclassify: blocked tools stay listed with their old verified date.
//
// SOURCE TAGGING (Rule 2/3 + Job 5)
//   Every results file carries source: "vm-lychee". GitHub Actions runs
//   from GitHub IP ranges, which vendors bot-wall more aggressively —
//   Action results are a SEPARATE source, never merged into VM results,
//   and a GitHub-Action 403 must NEVER demote a tool. recordLivenessResults
//   rejects any source other than "vm-lychee" until a separate,
//   explicitly-tagged Action path is added. If a source cannot be tagged,
//   Action results may be used ONLY to prioritise which URLs the VM
//   checker re-checks first — never imported.
//
// USAGE
//   node vm-liveness-check.mjs --input <tools.json|export.json> [--out <file>] [--limit N]
//   Output defaults to beat-taaft/vm-liveness-results-YYYY-MM-DD.json.
//   lychee binary: ~/.local/bin/lychee (0.24.2, release binary from
//   lycheeverse/lychee, SHA-256 verified at install). Override with
//   --lychee <path>. No fallback was needed: the release binary fits the
//   VM (x86_64 Linux). JustinBeckwith/linkinator is the Node FALLBACK
//   ONLY if lychee does not fit the VM — it was not used.
//   Exit code: 0 = results written (even when some tools are dead —
//   dead is a finding, not a script failure); 1 = script/lychee error
//   (no results file, or a partial one is named in the error).
//
// LYCHEE QUIRKS OBSERVED (27 Dec 2026, v0.24.2)
//   - JSON output needs --verbose: without it success_map/redirect_map
//     are empty (only errors/timeouts are listed).
//   - Exit code 2 when any link errors; 0 when all pass. Both are
//     normal — the JSON is parsed either way.
//   - A trailing non-JSON summary line can follow the JSON on stdout, so
//     the parser extracts the first balanced {...} block instead of
//     JSON.parse on the whole stream.
//   - lychee excludes example.com by default (lands in excluded_map).
//     Excluded URLs are inconclusive (not checked), never dead/alive.
//   - lychee normalises URLs (trailing slash); results are matched back
//     to inputs by trailing-slash-insensitive comparison.
//   - HTTP error entries carry a numeric `code` ("Rejected status code:
//     404 Not Found"); network failures carry no code ("Network error:
//     Connection failed...") and land in error_map; timeouts land in
//     timeout_map.

import { spawn } from "node:child_process";
import { readFileSync, writeFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const LYCHEE_DEFAULT = join(process.env.HOME ?? "~", ".local", "bin", "lychee");
const UA = "SolveFind liveness check (+https://solvefind.ai)";
const LYCHEE_TIMEOUT_S = 20; // per-request; the checker is deliberately more
// lenient than the worker's 5s checkUrl timeout — if the VM still cannot
// reach a tool with 20s + 1 retry, that is stronger evidence than the
// worker's 5s verdict, not weaker. (Observed 27 Dec: this VM's egress
// takes 7-9s to first byte on hubspot.com / google.com, so a 10s timeout
// timed out on obviously-alive sites — the sample run proved it.)
const LYCHEE_CONCURRENCY = 4; // low on purpose: with slow egress, high
// concurrency starves requests into timeouts of their own making.
const BODY_TIMEOUT_MS = 30000; // body check: one GET, same leniency as lychee.
// (Observed 27 Dec: redirect chains cost ~5s per hop from this VM —
// deepl.com alone takes ~5s for its first 301 — so a 15s budget still
// timed out on DeepL's chain. 30s covers a 3-4 hop chain; a body fetch
// that still times out is honestly inconclusive, not dead.)
const BODY_MAX_BYTES = 8192; // same as checkUrl's readBodyUpTo.

// Parked / challenge body markers — mirrored verbatim from
// isParkedBody / isChallengeBody in server/src/actions.ts (decideCheck).
// Keep in sync with that file; a marker change there needs the same change
// here, or the VM checker and the worker will disagree on 200s.
const PARKED_BODY_MARKERS = [
  "serviceexpire", "service expired", "domain expired", "domain has expired",
  "buy this domain", "this domain is for sale", "domain is parked",
  "parked domain", "domain parking", "this domain is parked",
];
const CHALLENGE_BODY_MARKERS = [
  "just a moment", "checking your browser", "verify you are human",
  "are you a robot", "cf-challenge", "please verify you are human",
  "complete the captcha", "attention required",
];

function isParkedBody(bodyText) {
  const t = bodyText.toLowerCase();
  return PARKED_BODY_MARKERS.some((m) => t.includes(m));
}
function isChallengeBody(bodyText) {
  const t = bodyText.toLowerCase();
  return CHALLENGE_BODY_MARKERS.some((m) => t.includes(m));
}

/** decideCheck, mirrored for the body-check fetch (finalAttempt = true:
 *  the body check is a single attempt, and lychee already retried once). */
function decideCheck(status, bodyText) {
  if (status === 401 || status === 403 || status === 429) {
    return { kind: "blocked", reason: `HTTP ${status} (bot wall / login gate — blocked, not dead)` };
  }
  if (status === 404 || status === 410) return { kind: "dead", reason: `HTTP ${status}` };
  if (status >= 500) return { kind: "dead", reason: `HTTP ${status} (repeated 5xx after retries)` };
  if (status >= 200 && status < 400) {
    if (isParkedBody(bodyText)) return { kind: "dead", reason: `HTTP ${status} but body is a parked/expired page` };
    if (isChallengeBody(bodyText)) return { kind: "blocked", reason: `HTTP ${status} but body is a bot-challenge page` };
    return { kind: "alive", reason: `HTTP ${status}` };
  }
  return { kind: "inconclusive", reason: `HTTP ${status}` };
}

function todayDhaka() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Dhaka" }).format(new Date());
}
function canonUrl(u) {
  // Trailing-slash-insensitive match: lychee appends "/" to bare hosts.
  return u.replace(/\/+$/, "");
}
function parseArgs(argv) {
  const out = { input: null, out: null, limit: null, lychee: LYCHEE_DEFAULT, concurrency: 8 };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === "--input") out.input = argv[++i];
    else if (a === "--out") out.out = argv[++i];
    else if (a === "--limit") out.limit = Number(argv[++i]);
    else if (a === "--lychee") out.lychee = argv[++i];
    else if (a === "--concurrency") out.concurrency = Number(argv[++i]);
    else if (a === "--help" || a === "-h") {
      console.log("Usage: node vm-liveness-check.mjs --input <file.json> [--out <file.json>] [--limit N] [--lychee <path>] [--concurrency N]");
      process.exit(0);
    } else {
      throw new Error(`Unknown argument: ${a}`);
    }
  }
  if (!out.input) throw new Error("--input <file.json> is required.");
  return out;
}
function loadInput(path) {
  const raw = JSON.parse(readFileSync(path, "utf8"));
  const arr = Array.isArray(raw) ? raw : raw.tools ?? raw.results ?? null;
  if (!Array.isArray(arr)) throw new Error(`Input ${path} is not a JSON array (or {tools: [...]}).`);
  const tools = [];
  for (const el of arr) {
    if (typeof el === "string") tools.push({ toolId: null, url: el, name: null });
    else if (el && typeof el === "object" && typeof el.url === "string") {
      tools.push({
        toolId: typeof el.toolId === "number" ? el.toolId : (typeof el.id === "number" ? el.id : null),
        url: el.url, name: typeof el.name === "string" ? el.name : null,
      });
    }
  }
  if (tools.length === 0) throw new Error(`No usable URLs in ${path}.`);
  return tools;
}
function runLychee(lycheePath, urlFile) {
  return new Promise((resolvePromise, reject) => {
    const args = [
      "--verbose", "--format", "json", "--no-progress",
      "--timeout", String(LYCHEE_TIMEOUT_S), "--max-retries", "1",
      "--max-concurrency", String(LYCHEE_CONCURRENCY),
      "--user-agent", UA, urlFile,
    ];
    const child = spawn(lycheePath, args, { stdio: ["ignore", "pipe", "pipe"] });
    let stdout = ""; let stderr = "";
    child.stdout.on("data", (d) => { stdout += d; });
    child.stderr.on("data", (d) => { stderr += d; });
    child.on("error", (e) => reject(new Error(`Failed to run lychee at ${lycheePath}: ${e.message}`)));
    child.on("close", (code) => {
      // lychee exits 0 (all ok) or 2 (some links errored) — both are
      // normal; only a missing/empty JSON output is a failure.
      if (code !== 0 && code !== 2) {
        reject(new Error(`lychee exited with code ${code}: ${stderr.slice(0, 500)}`));
        return;
      }
      resolvePromise({ stdout, stderr });
    });
  });
}
/** lychee can print a trailing non-JSON summary after the JSON object, so
 *  extract the first balanced {...} block instead of parsing raw stdout. */
function parseLycheeJson(stdout) {
  const start = stdout.indexOf("{");
  if (start < 0) throw new Error("lychee printed no JSON object.");
  let depth = 0; let inStr = false; let esc = false;
  for (let i = start; i < stdout.length; i += 1) {
    const ch = stdout[i];
    if (inStr) {
      if (esc) esc = false;
      else if (ch === "\\") esc = true;
      else if (ch === '"') inStr = false;
    } else if (ch === '"') inStr = true;
    else if (ch === "{") depth += 1;
    else if (ch === "}") {
      depth -= 1;
      if (depth === 0) return JSON.parse(stdout.slice(start, i + 1));
    }
  }
  throw new Error("lychee JSON output is unbalanced.");
}
function collectMapEntries(json, mapName) {
  const out = [];
  const map = json[mapName];
  if (map && typeof map === "object") {
    for (const entries of Object.values(map)) {
      if (Array.isArray(entries)) out.push(...entries);
    }
  }
  return out;
}
async function readBodyUpTo(url) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), BODY_TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      redirect: "follow", signal: ctrl.signal,
      headers: { "user-agent": UA },
    });
    const buf = Buffer.from(await res.arrayBuffer());
    return { status: res.status, body: buf.subarray(0, BODY_MAX_BYTES).toString("utf8") };
  } finally { clearTimeout(timer); }
}
/** Body check for a lychee-2xx result: one GET, classified with the
 *  decideCheck rules. A body-fetch failure proves nothing about the tool
 *  (lychee just saw a 200), so it is inconclusive, not dead. */
async function bodyCheck(url) {
  try {
    const { status, body } = await readBodyUpTo(url);
    return decideCheck(status, body);
  } catch (e) {
    const reason = e && e.name === "AbortError" ? "timed out" : "connection failed";
    return { kind: "inconclusive", reason: `${reason} (body check)` };
  }
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  let tools = loadInput(args.input);
  if (args.limit) tools = tools.slice(0, args.limit);
  const checkedDate = todayDhaka();
  const dir = mkdtempSync(join(tmpdir(), "solvefind-lychee-"));
  const urlFile = join(dir, "urls.txt");
  writeFileSync(urlFile, tools.map((t) => t.url).join("\n") + "\n");
  const { stdout } = await runLychee(args.lychee, urlFile);
  const json = parseLycheeJson(stdout);

  const successes = collectMapEntries(json, "success_map");
  const errors = collectMapEntries(json, "error_map");
  const timeouts = collectMapEntries(json, "timeout_map");
  const excluded = collectMapEntries(json, "excluded_map");
  // redirect_map entries carry {origin, redirects} (no url key) — they
  // are informational only; the success_map entry already carries the
  // final status for a redirected URL.

  // Index lychee results by canonical URL.
  const byUrl = new Map(); // canon -> {kind, reason, httpStatus}
  for (const e of successes) {
    const code = e.status?.code ?? null;
    byUrl.set(canonUrl(e.url), { map: "success", code, entry: e });
  }
  for (const e of errors) {
    const code = typeof e.status?.code === "number" ? e.status.code : null;
    byUrl.set(canonUrl(e.url), { map: "error", code, entry: e });
  }
  for (const e of timeouts) byUrl.set(canonUrl(e.url), { map: "timeout", code: null, entry: e });
  for (const e of excluded) byUrl.set(canonUrl(e.url), { map: "excluded", code: null, entry: e });

  // Map each lychee result through decideCheck's rules. lychee's own
  // "broken" label is never read — only the status code / failure mode.
  const mapped = new Map(); // input index -> {kind, reason, httpStatus, needsBody}
  for (let i = 0; i < tools.length; i += 1) {
    const tool = tools[i];
    const hit = byUrl.get(canonUrl(tool.url));
    if (!hit) {
      mapped.set(i, { kind: "inconclusive", reason: "no lychee result (unchecked)", httpStatus: null });
      continue;
    }
    if (hit.map === "success") {
      // 2xx-3xx -> body check (done below, concurrently).
      mapped.set(i, { kind: null, reason: null, httpStatus: hit.code, needsBody: true });
    } else if (hit.map === "timeout") {
      mapped.set(i, { kind: "inconclusive", reason: "timed out", httpStatus: null });
    } else if (hit.map === "excluded") {
      mapped.set(i, { kind: "inconclusive", reason: "excluded from lychee run (not checked)", httpStatus: null });
    } else {
      // error_map: numeric code -> decideCheck status rules; no code ->
      // a fetch exception -> inconclusive.
      const code = hit.code;
      if (code === null) {
        const text = hit.entry.status?.text ?? "";
        const reason = /timed? ?out/i.test(text) ? "timed out" : "connection failed";
        mapped.set(i, { kind: "inconclusive", reason, httpStatus: null });
      } else if (code === 401 || code === 403 || code === 429) {
        mapped.set(i, { kind: "blocked", reason: `HTTP ${code} (bot wall / login gate — blocked, not dead)`, httpStatus: code });
      } else if (code === 404 || code === 410) {
        mapped.set(i, { kind: "dead", reason: `HTTP ${code}`, httpStatus: code });
      } else if (code >= 500) {
        // lychee already retried once (--max-retries 1): a 5xx here is
        // the final attempt, so it is dead — the same rule as
        // decideCheck(status, body, finalAttempt=true).
        mapped.set(i, { kind: "dead", reason: `HTTP ${code} (repeated 5xx after retries)`, httpStatus: code });
      } else if (code >= 200 && code < 400) {
        mapped.set(i, { kind: null, reason: null, httpStatus: code, needsBody: true });
      } else {
        // Any other 4xx proves neither life nor death.
        mapped.set(i, { kind: "inconclusive", reason: `HTTP ${code}`, httpStatus: code });
      }
    }
  }

  // Body checks for the 2xx results, in a small worker pool.
  const needBody = [...mapped.entries()].filter(([, m]) => m.needsBody);
  let next = 0;
  async function worker() {
    for (;;) {
      const idx = next++;
      if (idx >= needBody.length) return;
      const [i] = needBody[idx];
      const d = await bodyCheck(tools[i].url);
      const m = mapped.get(i);
      m.kind = d.kind; m.reason = d.reason; m.needsBody = false;
      // httpStatus stays lychee's final status code (200 for a success);
      // the body check's verdict is carried in kind/reason.
    }
  }
  await Promise.all(Array.from({ length: Math.min(args.concurrency, Math.max(1, needBody.length)) }, () => worker()));

  const counts = { alive: 0, dead: 0, blocked: 0, inconclusive: 0 };
  const results = tools.map((tool, i) => {
    const m = mapped.get(i);
    counts[m.kind] += 1;
    return {
      toolId: tool.toolId,
      // Fix 1.5 (URL-vs-id guard): the exact URL actually checked for
      // this toolId. recordLivenessResults canonicalizes this against
      // the live catalog row for the toolId and rejects a mismatch —
      // the 21:03 batch zipped a url list onto the wrong toolIds and
      // the import accepted it. Never drop or re-derive this field.
      url: tool.url,
      kind: m.kind,
      reason: m.reason,
      httpStatus: m.httpStatus,
      checkedDate,
    };
  });
  const unresolved = results.filter((r) => r.toolId === null).length;
  const outPath = args.out ?? join(
    dirname(fileURLToPath(import.meta.url)),
    `vm-liveness-results-${checkedDate}.json`,
  );
  const payload = {
    source: "vm-lychee",
    generatedAt: new Date().toISOString(),
    checkedDate,
    input: resolve(args.input),
    lychee: { binary: args.lychee, timeoutSeconds: LYCHEE_TIMEOUT_S, maxRetries: 1 },
    counts,
    unresolvedToolIds: unresolved,
    results,
  };
  writeFileSync(outPath, JSON.stringify(payload, null, 2) + "\n");
  console.log(`lychee: total=${json.total ?? tools.length} successful=${json.successful ?? 0} errors=${json.errors ?? 0} timeouts=${json.timeouts ?? 0} excludes=${json.excludes ?? 0}`);
  console.log(`mapped: alive=${counts.alive} dead=${counts.dead} blocked=${counts.blocked} inconclusive=${counts.inconclusive} (of ${tools.length})`);
  if (unresolved > 0) {
    console.log(`NOTE: ${unresolved} result(s) have toolId null (input had no app DB id) — resolve ids via getCatalog before importing with recordLivenessResults.`);
  }
  console.log(`wrote ${outPath}`);
}

main().catch((e) => {
  console.error(`vm-liveness-check failed: ${e.message}`);
  process.exit(1);
});
