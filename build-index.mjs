#!/usr/bin/env node
// P1-12 — build-index.mjs: prebuilt MiniSearch *shard records* per niche.
// Reads tools.json + tools-extended.json (repo root), merges them with the
// EXACT dedupe loadExtended() used on the live page (canonical URL + curated
// name), and writes per-category shard files + a names shard + manifest.json
// under ./shards/.
//
// Shard format (measured, see beat-taaft/p1-12/build-report-2026-12-27.md):
//   { v:1, key, generated, catalogVersion, tools: [[idx,name,url,sub,desc,source],...] }
// The MiniSearch index is NOT shipped as prebuilt JSON: measured prebuilt
// MiniSearch JSON is 1.5-2.5x the compact records (research: 1.03 MB gz
// no-store / 1.75 MB gz stored-fields vs 689 KB gz records) and the worker
// builds the same MiniSearch index at runtime from the records (one-time,
// off-thread, cached; impl §2/§3 swap allowance — same API shape, ranking
// untouched). The manifest records the MiniSearch version + the swap.
//   - idx = position in the merged catalog (inlined 0..737, then extended
//     in file order): tie-break order for the scoring sort. Records ship in
//     merged-catalog order.
//   - Only the 34,369 extended unverified tools are sharded. The 5 inlined
//     verified:false tools stay in the page and are unioned on the main
//     thread. Verified tools are excluded (already inlined).
//   - Research is split by sub (papers/search/summarize/notes) per impl §3.
//     Every other category is one shard. Names shard: [[name, shardKey, idx]].
//   - The manifest carries sha256 per shard + the trust-strip totals
//     computed with the same formulas as the page's refreshTrustStats()
//     (as of the catalog check date 2026-12-26, so a manifest refresh
//     reproduces the static logline numbers exactly) + the homepage
//     measurement (filled by --page, see below).
//
// Usage:
//   node build-index.mjs [--out <dir>] [--page <patched index.html>] [--verify]
//   --page: measure the patched page and record homepage bytes in the manifest.
//   --verify: rebuild in memory and compare every shard hash with the files
//     on disk (no writes). Exit non-zero on any mismatch.
// A catalog commit that moves tools between verified/unverified MUST rebuild
// the shards in the same commit (manifest sha256 is the freshness record).
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const CHECK_DATE = '2026-12-26'; // catalog last-run date (logline + trust strip)
const PRICING_FRESH_DAYS = 7;
const MINISEARCH_VERSION = '7.3.0';
const MINISEARCH_MIN_BYTES = 19014; // vendored beat-taaft/p1-12/vendor/minisearch-7.3.0.min.js
const MINISEARCH_MIN_GZIP_BYTES = 6290;

const args = process.argv.slice(2);
const outDir = args.includes('--out') ? args[args.indexOf('--out') + 1] : path.join(ROOT, 'shards');
const pagePath = args.includes('--page') ? args[args.indexOf('--page') + 1] : null;
const verifyOnly = args.includes('--verify');

function canonicalUrl(u) {
  try { const p = new URL(u); return p.hostname.toLowerCase().replace(/^www\./, '') + p.pathname.toLowerCase().replace(/\/+$/, ''); }
  catch (e) { return String(u || '').toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/[?#].*$/, '').replace(/\/+$/, ''); }
}
function sha256(s) { return crypto.createHash('sha256').update(s, 'utf8').digest('hex'); }
function gzipBytes(s) { return zlib.gzipSync(Buffer.from(s, 'utf8')).length; }
function dhakaTodayMs(iso) {
  const m = String(iso).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) : null;
}
function pricingAgeDays(t, todayIso) {
  const read = dhakaTodayMs(t && t.pricingCheckedAt);
  if (read === null) return null;
  return Math.round((dhakaTodayMs(todayIso) - read) / 86400000);
}
function pricingFresh(t, todayIso) { const a = pricingAgeDays(t, todayIso); return a !== null && a >= 0 && a <= PRICING_FRESH_DAYS; }
function isFreshFree(t, todayIso) { return t.free === true && pricingFresh(t, todayIso); }
function isStaleFree(t, todayIso) { return t.free === true && !pricingFresh(t, todayIso); }
function pricingDateLabel(t) {
  const m = String((t && t.pricingCheckedAt) || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return parseInt(m[3], 10) + ' ' + months[parseInt(m[2], 10) - 1] + ' ' + m[1];
}

const inlined = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools.json'), 'utf8'));
const ext = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools-extended.json'), 'utf8'));

// --- merge, exactly like the live page's loadExtended() ---
const tools = inlined.map((t) => ({ ...t }));
const seen = new Set(tools.map((t) => canonicalUrl(t.url)));
const curatedNames = new Set(tools.map((t) => String(t.name || '').toLowerCase()));
let added = 0;
for (const t of ext) {
  const k = canonicalUrl(t.url);
  if (seen.has(k) || curatedNames.has(String(t.name || '').toLowerCase())) continue;
  seen.add(k);
  if (!('pricingCheckedAt' in t)) t.pricingCheckedAt = null;
  if (!('pricingUrl' in t)) t.pricingUrl = null;
  if (!('platforms' in t)) t.platforms = null;
  if (!('platformsCheckedAt' in t)) t.platformsCheckedAt = null;
  tools.push(t); added++;
}
const unverified = tools.map((t, idx) => ({ t, idx })).filter(({ t }) => t.verified === false);
const sharded = unverified.filter(({ t, idx }) => idx >= inlined.length); // extended only; the 5 inlined stay in the page
const inlinedUnverified = unverified.length - sharded.length;

// --- shard keys: category, research split by sub ---
function shardKey(t) { return t.category === 'research' ? 'research-' + t.sub : t.category; }
const byShard = new Map();
for (const { t, idx } of sharded) {
  const key = shardKey(t);
  if (!byShard.has(key)) byShard.set(key, []);
  byShard.get(key).push([idx, t.name, t.url, t.sub, t.desc || '', t.source || '']);
}
const namesShard = sharded.map(({ t, idx }) => [t.name, shardKey(t), idx]);

// --- intent lists: tools whose haystack passes a specific-intent test ---
// moreToolsHtml admits an intent query SOLELY by intent.test(tool) over
// name+desc+best — across ALL categories. Category shards + name matches
// cannot find a tool that only matches in its description (e.g. a CV tool
// filed under design whose name never says "cv"). So the build precomputes,
// with the page's verbatim intent tests, the [shardKey, idx] list per
// intent; the client loads the list + the shards it points at, and the
// worker/sync adds exactly those records. Exact by construction.
// PDF actions are per-action lists (id = first stem): the client fetches
// only the actions the query's tokens actually want.
function toolHay(t) { return (t.name + ' ' + (t.desc || '') + ' ' + (t.best || '')).toLowerCase(); }
const PDF_ACTIONS = [
  [['compress', 'shrink', 'reduc'], /\b(compress|shrink|reduc(e|es|ed|ing|tion))/],
  [['merge', 'combin'], /\b(merg(e|es|ed|ing)|combin(e|es|ed|ing|ation))/],
  [['convert'], /\bconvert/],
  [['split'], /\bsplit/],
  [['rotat'], /\brotat(e|es|ed|ing|ion)/],
  [['sign', 'signature'], /\bsign(s|ed|ing|ature)?\b/],
  [['extract'], /\bextract/],
  [['unlock'], /\bunlock/],
  [['protect'], /\bprotect/],
  [['watermark'], /\bwatermark/],
  [['resize'], /\bresiz(e|es|ed|ing)/],
];
const intentLists = {};
function addIntent(id, pred) {
  const recs = [];
  for (const { t, idx } of sharded) if (pred(t)) recs.push([shardKey(t), idx]);
  intentLists[id] = recs;
}
addIntent('cv-resume', (t) => /resume/.test(toolHay(t)) || /\bcv\b/.test(((t.desc || '') + ' ' + (t.best || '')).toLowerCase()));
addIntent('background-removal', (t) => /background|cutout|transparent/.test(toolHay(t)) || /remov/.test(String(t.name || '').toLowerCase()));
for (const [stems, re] of PDF_ACTIONS) {
  addIntent('pdf-' + stems[0], (t) => /pdf/.test(toolHay(t)) && re.test(((t.desc || '') + ' ' + (t.best || '')).toLowerCase()));
}

// --- trust-strip totals, same formulas as refreshTrustStats() (as of CHECK_DATE) ---
const checked = tools.filter((t) => t.checked === CHECK_DATE);
const stale = checked.filter((t) => isStaleFree(t, CHECK_DATE));
const dated = stale.filter((t) => pricingDateLabel(t)).map((t) => t.pricingCheckedAt).sort();
const totals = {
  total: tools.length,
  alive: tools.filter((t) => t.verified !== false).length,
  pending: tools.filter((t) => t.verified === false).length,
  inlinedUnverified,
  shardedUnverified: sharded.length,
  freeN: checked.filter((t) => isFreshFree(t, CHECK_DATE)).length,
  paidN: checked.filter((t) => t.free === false).length,
  unverN: checked.filter((t) => t.free !== true && t.free !== false).length,
  checkedTotal: checked.length,
  overdue: { count: stale.length, oldestDated: dated.length ? dated[0] : null, undated: stale.length - dated.length },
  asOf: CHECK_DATE,
};

// --- measurement (page size, only when --page is passed) ---
let measured = null;
if (pagePath) {
  const pageBytes = fs.statSync(pagePath).size;
  const jl = fs.existsSync(path.join(ROOT, 'just-landed.json')) ? fs.statSync(path.join(ROOT, 'just-landed.json')).size : 0;
  const lg = fs.existsSync(path.join(ROOT, 'verification-ledger.json')) ? fs.statSync(path.join(ROOT, 'verification-ledger.json')).size : 0;
  measured = {
    date: new Date().toISOString().slice(0, 10),
    pageBytes, justLandedBytes: jl, ledgerBytes: lg,
    homepageBytes: pageBytes + jl + lg,
    largestFile: 'index.html', largestBytes: pageBytes,
    budgetBytes: 1500000,
    note: 'Cold homepage load: page + background JSON fetches (just-landed + ledger). Shards excluded (on demand, per search). tools-extended.json no longer fetched.',
  };
}

const generated = new Date().toISOString().slice(0, 10);
const shardFiles = {};
for (const [key, rows] of [...byShard.entries()].sort()) {
  const body = JSON.stringify({ v: 1, key, generated, catalogVersion: totals.total, tools: rows });
  shardFiles[key] = { file: 'shards/' + key + '.json', bytes: Buffer.byteLength(body, 'utf8'), gzipBytes: gzipBytes(body), tools: rows.length, sha256: sha256(body), _body: body };
}
const namesBody = JSON.stringify({ v: 1, key: 'names', generated, catalogVersion: totals.total, names: namesShard });
shardFiles.names = { file: 'shards/names.json', bytes: Buffer.byteLength(namesBody, 'utf8'), gzipBytes: gzipBytes(namesBody), tools: namesShard.length, sha256: sha256(namesBody), _body: namesBody };
const intentFiles = {};
for (const [id, recs] of Object.entries(intentLists)) {
  const body = JSON.stringify({ v: 1, key: 'intent-' + id, generated, catalogVersion: totals.total, records: recs });
  intentFiles[id] = { file: 'shards/intent-' + id + '.json', bytes: Buffer.byteLength(body, 'utf8'), gzipBytes: gzipBytes(body), records: recs.length, sha256: sha256(body), _body: body };
}
const largest = Object.entries(shardFiles).sort((a, b) => b[1].bytes - a[1].bytes)[0];
const manifest = {
  generated, catalogVersion: totals.total, totals,
  minisearch: {
    version: MINISEARCH_VERSION, minBytes: MINISEARCH_MIN_BYTES, minGzipBytes: MINISEARCH_MIN_GZIP_BYTES,
    runtime: 'worker-built from shard records (prebuilt index JSON measured 1.5-2.5x larger; see build report)',
    vendor: 'beat-taaft/p1-12/vendor/minisearch-7.3.0.min.js',
  },
  largestShard: { key: largest[0], bytes: largest[1].bytes, gzipBytes: largest[1].gzipBytes },
  measured,
  shards: Object.fromEntries(Object.entries(shardFiles).map(([k, v]) => [k, { file: v.file, bytes: v.bytes, gzipBytes: v.gzipBytes, tools: v.tools, sha256: v.sha256 }])),
  intents: Object.fromEntries(Object.entries(intentFiles).map(([k, v]) => [k, { file: v.file, bytes: v.bytes, gzipBytes: v.gzipBytes, records: v.records, sha256: v.sha256 }])),
};

if (verifyOnly) {
  let bad = 0;
  const onDisk = JSON.parse(fs.readFileSync(path.join(outDir, 'manifest.json'), 'utf8'));
  for (const [key, info] of Object.entries(manifest.shards)) {
    const disk = fs.readFileSync(path.join(ROOT, info.file), 'utf8');
    if (sha256(disk) !== info.sha256) { console.log('MISMATCH', key, 'disk sha differs from fresh build'); bad++; }
  }
  for (const [key, info] of Object.entries(manifest.intents)) {
    const disk = fs.readFileSync(path.join(ROOT, info.file), 'utf8');
    if (sha256(disk) !== info.sha256) { console.log('MISMATCH intent', key, 'disk sha differs from fresh build'); bad++; }
  }
  if (JSON.stringify(onDisk.totals) !== JSON.stringify(totals)) { console.log('MISMATCH totals differ from fresh build'); bad++; }
  console.log(bad ? `VERIFY FAIL (${bad} mismatches)` : `VERIFY OK: ${Object.keys(manifest.shards).length} shards + ${Object.keys(manifest.intents).length} intent lists + totals match the catalog`);
  process.exit(bad ? 1 : 0);
}

fs.mkdirSync(outDir, { recursive: true });
for (const [key, info] of Object.entries(shardFiles)) fs.writeFileSync(path.join(ROOT, info.file), info._body);
for (const [key, info] of Object.entries(intentFiles)) fs.writeFileSync(path.join(ROOT, info.file), info._body);
fs.writeFileSync(path.join(outDir, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
console.log(`shards: ${Object.keys(shardFiles).length} files in ${outDir}`);
for (const [key, info] of Object.entries(shardFiles).sort((a, b) => b[1].bytes - a[1].bytes))
  console.log(`  ${key}: ${info.tools} tools, ${info.bytes} B (${info.gzipBytes} B gz) sha256 ${info.sha256.slice(0, 12)}…`);
console.log(`intents: ${Object.keys(intentFiles).length} lists`);
for (const [key, info] of Object.entries(intentFiles).sort((a, b) => b[1].records - a[1].records))
  console.log(`  intent-${key}: ${info.records} records, ${info.bytes} B (${info.gzipBytes} B gz) sha256 ${info.sha256.slice(0, 12)}…`);
console.log(`manifest: total ${totals.total} · alive ${totals.alive} · pending ${totals.pending} (sharded ${totals.shardedUnverified} + inlined ${totals.inlinedUnverified}) · free ${totals.freeN} · paid ${totals.paidN} · unverified-pricing ${totals.unverN} · overdue ${totals.overdue.count}`);
console.log(`largest shard: ${largest[0]} (${largest[1].bytes} B / ${largest[1].gzipBytes} B gz)`);
if (measured) console.log(`measured homepage: ${measured.homepageBytes} B (page ${measured.pageBytes} + just-landed ${measured.justLandedBytes} + ledger ${measured.ledgerBytes}) — budget 1,500,000 B: ${measured.homepageBytes < 1500000 ? 'PASS' : 'FAIL'}`);
else console.log('measured: not recorded (re-run with --page <patched index.html> after the page patch lands)');
