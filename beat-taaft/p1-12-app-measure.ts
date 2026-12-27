// P1-12 — app BEFORE/AFTER measurement (Bun).
// The app has no public origin (unpublished), so the home-load number is a
// MEASURED simulation, not a live network capture:
//  - shell: exact bytes of the shipped .space-build assets (index.html,
//    JS/CSS bundles, manifests, icons)
//  - catalog: the real getCatalog payload shape (server toOut field list,
//    verbatim) serialised from a derived 723-tool active set:
//    tools.json verified rows minus the 10 still-failed app-demoted tools
//    (Julius AI, Lovable, Replit, Midjourney, Leonardo AI, Looka,
//    Remove.bg, Scholarcy, Claude, SciSpace), platforms from
//    platform-reads-2026-12-27.json, vote/save counts 0, reportStatus null.
//    Slugs/domains are derived the way the app derives them (name ->
//    slug, URL hostname minus www). The DB's real ids/slugs may differ by
//    a few bytes per row; the method is recorded so the number can be
//    re-derived from the live app once published.
//  - search latency: the real client searchTools over the same 723-tool
//    set, same 35 queries as the website parity set, 3 warm runs.
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { searchTools, type Tool } from "/home/hatch/workspace/ts-spaces/solvefind-app/client/src/search.ts";

const ROOT = "/home/hatch/workspace/solvefind";
const APP = "/home/hatch/workspace/ts-spaces/solvefind-app";
const BEFORE = JSON.parse(fs.readFileSync(`${ROOT}/beat-taaft/p1-12/before-more-tools.json`, "utf8"));
const QUERIES = Object.keys(BEFORE);
const DEMOTED = new Set(["Julius AI", "Lovable", "Replit", "Midjourney", "Leonardo AI", "Looka", "Remove.bg", "Scholarcy", "Claude", "SciSpace"]);

const toolsJson = JSON.parse(fs.readFileSync(`${ROOT}/tools.json`, "utf8"));
const verified = toolsJson.filter((t: any) => t.verified !== false);
const active = verified.filter((t: any) => !DEMOTED.has(t.name));
const platformReads: Record<string, any> = JSON.parse(fs.readFileSync(`${ROOT}/platform-reads-2026-12-27.json`, "utf8"));

function domainOf(url: string): string {
  try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return String(url || "").replace(/^https?:\/\//, "").replace(/^www\./, "").split("/")[0]; }
}
function slugOf(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}

const tools: Tool[] = active.map((t: any, i: number) => {
  const pr = platformReads[t.name];
  return {
    id: i + 1, slug: slugOf(t.name), name: t.name, url: t.url, domain: domainOf(t.url),
    category: t.category, sub: t.sub, free: t.free ?? null,
    desc: t.desc ?? "", best: t.best ?? "", limits: t.limits ?? "", steps: Array.isArray(t.steps) ? t.steps : [],
    source: t.source ?? "", status: "active", httpStatus: typeof t.http === "number" ? t.http : null,
    vote_count: 0, save_count: 0,
    aliveCheckedAt: t.checked_at ?? null, pricingCheckedAt: t.pricingCheckedAt ?? null,
    pricingUrl: t.pricingUrl ?? null,
    platforms: pr ? pr.platforms ?? null : null,
    platformsCheckedAt: pr ? pr.platformsCheckedAt ?? null : null,
    releasedAt: null, version: null, country: null,
    priceFromAmount: null, priceFromCurrency: null, priceFromPeriod: null,
    reviewReason: null, reportStatus: null,
  };
});

// --- getCatalog payload: verbatim toOut field list (server/src/actions.ts) ---
const payload = tools.map((t) => ({
  id: t.id, slug: t.slug, name: t.name, url: t.url, domain: t.domain,
  category: t.category, sub: t.sub, free: t.free,
  desc: t.desc, best: t.best, limits: t.limits, steps: t.steps, source: t.source,
  status: t.status, httpStatus: t.httpStatus,
  vote_count: t.vote_count, save_count: t.save_count,
  aliveCheckedAt: t.aliveCheckedAt, pricingCheckedAt: t.pricingCheckedAt,
  pricingUrl: t.pricingUrl,
  platforms: t.platforms, platformsCheckedAt: t.platformsCheckedAt,
  releasedAt: t.releasedAt, version: t.version, country: t.country,
  priceFromAmount: t.priceFromAmount, priceFromCurrency: t.priceFromCurrency,
  priceFromPeriod: t.priceFromPeriod,
  reviewReason: t.reviewReason,
  reportStatus: t.reportStatus,
}));
const catalogJson = JSON.stringify({ tools: payload });
const catalogBytes = Buffer.byteLength(catalogJson, "utf8");
const catalogGz = zlib.gzipSync(Buffer.from(catalogJson, "utf8")).length;

// --- shell: exact .space-build bytes ---
const shellFiles = [
  "index.html",
  "assets/index-znera86t.js",
  "assets/index-y786mek6.css",
  "manifest.webmanifest",
  "icon-192.png",
  "icon-512.png",
];
let shellBytes = 0;
const shellDetail: { name: string; bytes: number }[] = [];
for (const f of shellFiles) {
  const p = path.join(APP, ".space-build", f);
  const b = fs.statSync(p).size;
  shellBytes += b;
  shellDetail.push({ name: f, bytes: b });
}
const homepageBytes = shellBytes + catalogBytes;
const homepageGz = shellBytes + catalogGz; // rough: shell uncompressed + catalog gz (server gzip applies per resource)

console.log(`app active tools: ${tools.length} (verified ${verified.length} - demoted ${verified.length - active.length})`);
console.log(`catalog payload (toOut shape): ${catalogBytes} B raw, ${catalogGz} B gz, mean ${(catalogBytes / tools.length).toFixed(1)} B/tool`);
console.log(`shell: ${shellBytes} B`);
for (const d of shellDetail) console.log(`  ${d.name}: ${d.bytes} B`);
console.log(`homepage cold (shell + catalog): ${homepageBytes} B = ${(homepageBytes / 1048576).toFixed(2)} MB (raw) — budget 1,500,000 B: ${homepageBytes < 1500000 ? "PASS" : "FAIL"}`);
console.log(`homepage cold with catalog gzipped: ~${homepageGz} B = ${(homepageGz / 1048576).toFixed(2)} MB`);

// --- search latency: real searchTools, 35 queries, 3 warm runs ---
const runs: number[] = [];
let worst = { q: "", ms: 0 };
for (let run = 0; run < 3; run++) {
  const t0 = performance.now();
  for (const q of QUERIES) {
    const s0 = performance.now();
    const r = searchTools(tools, q, {});
    const ms = performance.now() - s0;
    if (ms > worst.ms) worst = { q, ms };
    void r;
  }
  runs.push(performance.now() - t0);
}
console.log(`searchTools 35 queries x 3 runs: ${runs.map((r) => r.toFixed(1)).join(" / ")} ms (mean ${(runs.reduce((a, b) => a + b, 0) / runs.length).toFixed(1)} ms, ${(runs.reduce((a, b) => a + b, 0) / runs.length / QUERIES.length).toFixed(2)} ms/query)`);
console.log(`slowest single query: ${JSON.stringify(worst.q)} ${worst.ms.toFixed(1)} ms`);
console.log(`worker decision: no app worker — ${(runs.reduce((a, b) => a + b, 0) / runs.length / QUERIES.length).toFixed(2)} ms/query on the main thread over 723 tools is far below any jank threshold; a worker would add IPC + serialisation for no gain (impl §4).`);

fs.writeFileSync(`${ROOT}/beat-taaft/p1-12-app-measure.json`, JSON.stringify({
  measured: "2026-12-27",
  method: "simulated from derived 723-tool active set (tools.json verified minus 10 app-demoted) + exact .space-build shell bytes; app unpublished, live network re-measurement owed once published",
  activeTools: tools.length,
  catalogBytes, catalogGz, catalogMeanBytes: catalogBytes / tools.length,
  shellBytes, shellDetail,
  homepageBytes, homepageGz,
  budgetBytes: 1500000,
  passesCold: homepageBytes < 1500000,
  searchMsPerRun: runs,
  searchMeanMsPerQuery: runs.reduce((a, b) => a + b, 0) / runs.length / QUERIES.length,
  slowestQuery: worst,
  workerDecision: "no worker",
}, null, 2) + "\n");
console.log("wrote beat-taaft/p1-12-app-measure.json");
