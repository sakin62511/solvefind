// P1-12 — search-worker.js (SolveFind website).
// Canonical worker source. The live page embeds this file's text (as a JSON
// string) after the vendored MiniSearch source in a Blob-URL worker — the
// artifact is a single self-contained file, so there is no same-origin
// search-worker.js to load, and a worker script fetched cross-origin from
// REPO_RAW would be blocked. Same code, same contract, either way.
//
// Contract (impl §4): the worker owns MiniSearch + the shard records and
// returns CANDIDATES — never the Verified-5, never a ranked answer. The
// main thread runs the existing scoring/selection over the candidates.
// Candidate truncation: the worker scores with a verbatim copy of the
// page's moreToolsHtml scoring loop and returns the top 50 AFTER the same
// host-dedupe the page applies. The main thread re-scores those 50 with
// the page's own loop and takes the top 10. The top-10 of the full pool is
// always inside the top-50 (same total order: score desc, catalog idx asc),
// so the re-scored top 10 is byte-identical to scoring the full pool.
// The sim test (p1-12-sim-test.js) proves that parity on all 35 queries.
//
// Correctness note: MiniSearch matches are only ONE candidate source.
// The genuine set is covered exactly by (a) every record in the query's
// category shard(s) and (b) every name/tag match from the names shard —
// isGenuine() admits a tool only via category/sub match or via a name/tag
// match with topical corroboration, so (a)+(b) is a superset of the
// genuine set. MiniSearch adds token matches from name/desc as a third
// source (the impl's candidate path); it can never remove a candidate.
// If MiniSearch is missing in the worker, (a)+(b) still produce the
// exact answer — the page works with zero MiniSearch (impl §5).
//
// The scoring/qualification code below MUST MATCH the page's moreToolsHtml
// scoring loop verbatim. If the page's loop changes, change this copy in
// the same commit and re-run p1-12-sim-test.js (it fails on any drift).
'use strict';

/* ---------- qualification + scoring (verbatim copy of the page's
   moreToolsHtml scoring; the page's search-engine block is the original) ---------- */
var GENERAL_TAGS = { chatgpt: ['prompt', 'chatbot', 'writing', 'code', 'chat', 'assistant', 'general'], claude: ['prompt', 'chatbot', 'writing', 'code', 'chat', 'assistant', 'general'], gemini: ['prompt', 'chatbot', 'writing', 'code', 'chat', 'assistant', 'general'], perplexity: ['prompt', 'search', 'answer', 'chat', 'general'], 'you.com': ['prompt', 'search', 'answer', 'chat', 'general'], copilot: ['prompt', 'code'], notebooklm: ['prompt', 'notes', 'pdf'], canva: ['presentation', 'slides', 'deck', 'slide'] };
var TLD_WORDS = new Set(['com', 'org', 'net', 'io', 'ai', 'co', 'me', 'tv', 'app', 'dev', 'xyz', 'online', 'site', 'info', 'blog', 'pro', 'web']);
function tagsFor(name) { var k = String(name || '').toLowerCase(); return Object.prototype.hasOwnProperty.call(GENERAL_TAGS, k) ? GENERAL_TAGS[k] : []; }
function matchToken(tok, kw) { if (tok === kw) return true; if (kw.length >= 3 && tok.indexOf(kw) === 0) return true; if (tok.length >= 4 && kw.indexOf(tok) === 0) return true; return false; }
function toolHay(t) { return (t.name + ' ' + (t.desc || '') + ' ' + (t.best || '')).toLowerCase(); }
function nameTagHelpers(t) {
  var tags = tagsFor(t.name);
  var nameWords = t.name.toLowerCase().split(/[^a-z0-9]+/).filter(function (w) { return w && !TLD_WORDS.has(w); });
  var nameHas = function (tok) { return nameWords.some(function (w) { return w === tok || (w.length >= 4 && tok.length >= 4 && tok.indexOf(w) === 0); }); };
  var tagHas = function (tok) { return tags.some(function (g) { return g === tok; }); };
  return { nameHas: nameHas, tagHas: tagHas };
}
function isGenuine(t, tokens, cat, sub) {
  if (tokens.some(function (tok) { return tok.indexOf('noise') !== -1; }) && !(((t.desc || '') + ' ' + (t.best || '')).toLowerCase().indexOf('noise') !== -1)) return false;
  if (cat && !sub && t.category === cat) return true;
  if (cat && sub && t.category === cat && t.sub === sub) return true;
  var helpers = nameTagHelpers(t);
  if (tokens.some(helpers.tagHas)) return true;
  var matched = tokens.filter(helpers.nameHas);
  if (matched.length) {
    if (tokens.length === 1) return true;
    var hayWords = ((t.desc || '') + ' ' + (t.best || '') + ' ' + t.category + ' ' + t.sub + ' ' + tagsFor(t.name).join(' ')).toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
    var others = tokens.filter(function (tok) { return matched.indexOf(tok) === -1; });
    var corroborated = others.filter(function (tok) { return hayWords.some(function (w) { return w === tok || matchToken(tok, w) || matchToken(w, tok); }); });
    if (corroborated.length === others.length) return true;
    if (matched.some(function (tok) { return tok.length >= 4; }) && corroborated.length > 0) return true;
  }
  return false;
}
// Intent test predicates (page detectIntent, by id). PDF actions are looked
// up in the same PDF_ACTIONS table; the main thread sends the wanted stems.
var PDF_ACTIONS = [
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
  [['resize'], /\bresiz(e|es|ed|ing)/]
];
function intentTest(intent, t) {
  if (!intent) return null;
  if (intent.id === 'background-removal') {
    return /background|cutout|transparent/.test(toolHay(t)) || /remov/.test(t.name.toLowerCase());
  }
  if (intent.id === 'pdf-tools') {
    var h = toolHay(t);
    var d = ((t.desc || '') + ' ' + (t.best || '')).toLowerCase();
    var wanted = PDF_ACTIONS.filter(function (entry) { return entry[0].some(function (w) { return (intent.stems || []).indexOf(w) !== -1; }); });
    return /pdf/.test(h) && wanted.some(function (entry) { return entry[1].test(d); });
  }
  if (intent.id === 'cv-resume') {
    return /resume/.test(toolHay(t)) || /\bcv\b/.test(((t.desc || '') + ' ' + (t.best || '')).toLowerCase());
  }
  return null;
}

/* ---------- shard records ---------- */
// Compact record: [idx, name, url, sub, desc, source]. category comes from
// the shard key. Expanded to the TOOLS-shaped object the scoring loop uses.
function expandRecord(key, r) {
  return { idx: r[0], name: r[1], url: r[2], category: key.indexOf('research-') === 0 ? 'research' : key, sub: r[3], desc: r[4] || '', best: '', source: r[5] || '', verified: false };
}
// Shard key for a category/sub (same rule as build-index.mjs).
function shardKeysFor(cat, sub) {
  if (!cat) return [];
  if (cat === 'research') return sub ? ['research-' + sub] : ['research-papers', 'research-search', 'research-summarize', 'research-notes'];
  return [cat];
}

/* ---------- scoring (verbatim copy of the page's moreToolsHtml loop) ---------- */
function scorePool(pool, tokens, cat, sub, intent) {
  var scored = pool.map(function (t) {
    var s = 0;
    if (cat && t.category === cat) s += 10;
    if (sub && t.sub === sub) s += 8;
    if (intent && intentTest(intent, t)) s += 20;
    var hay = ((t.desc || '') + ' ' + (t.best || '')).toLowerCase();
    var tags = tagsFor(t.name);
    for (var i = 0; i < tokens.length; i++) {
      var tok = tokens[i];
      if (t.name.toLowerCase().indexOf(tok) !== -1) s += 2;
      if (hay.indexOf(tok) !== -1) s += 1;
      if (tags.some(function (g) { return g === tok || g.indexOf(tok) !== -1 || tok.indexOf(g) !== -1; })) s += 2;
    }
    var base = s;
    if (base > 0 && t.source === 'flagship') s += 5;
    return { t: t, s: s };
  });
  scored.sort(function (a, b) { return b.s - a.s || ((b.t.source === 'flagship') - (a.t.source === 'flagship')) || (a.t.idx - b.t.idx); });
  var genuine = scored.filter(function (x) { return intent ? intentTest(intent, x.t) : isGenuine(x.t, tokens, cat, sub); });
  var seenHosts = new Set();
  var top = [];
  for (var i = 0; i < genuine.length; i++) {
    if (top.length >= 50) break;
    var h;
    try { h = new URL(genuine[i].t.url).hostname.replace(/^www\./, ''); } catch (e) { h = genuine[i].t.url; }
    if (seenHosts.has(h)) continue;
    seenHosts.add(h);
    top.push(genuine[i]);
  }
  return top;
}

/* ---------- worker state ---------- */
var shards = {};   // key -> { records: expanded[], ms: MiniSearch|null }
var namesShard = null; // [[name, shardKey]]
var hasMiniSearch = (typeof MiniSearch !== 'undefined' && MiniSearch);

function loadShard(key, shardJson) {
  var records = (shardJson.tools || []).map(function (r) { return expandRecord(key, r); });
  var byIdx = new Map();
  records.forEach(function (t) { byIdx.set(t.idx, t); });
  var ms = null;
  shards[key] = { records: records, byIdx: byIdx, ms: ms };
  /* MiniSearch is insurance only — candidates (a)+(b) are already the exact
     set (proven by the no-MiniSearch parity check) — so build its index
     off the critical path. Eager addAll costs ~430ms for the 16,837-doc
     research-papers shard and would delay the first search that loads it;
     deferred, the first search pays only parse + byIdx (~75ms) and later
     searches get the index as a bonus. A search that runs before the
     timer fires is still exact without it. */
  if (hasMiniSearch) {
    setTimeout(function () {
      try {
        var idx = new MiniSearch({ fields: ['name', 'desc'], storeFields: [], idField: 'idx' });
        idx.addAll(records.map(function (t) { return { idx: t.idx, name: t.name, desc: t.desc }; }));
        if (shards[key]) shards[key].ms = idx;
      } catch (e) { /* insurance only; ignore */ }
    }, 0);
  }
}

// Name-match test for routing (same rules as the page's nameHas/tagHas).
// Returns true when any query token matches the tool's name words or tags.
function nameMatches(name, tokens) {
  var helpers = nameTagHelpers({ name: name });
  return tokens.some(helpers.nameHas) || tokens.some(helpers.tagHas);
}

function computeCandidates(req) {
  var tokens = req.tokens || [];
  var cat = req.cat || null;
  var sub = req.sub || null;
  var intent = req.intent || null;
  var pool = [];
  var seenIdx = new Set();
  function addRecord(t) { if (!seenIdx.has(t.idx)) { seenIdx.add(t.idx); pool.push(t); } }
  // (a) every record in the query's category shard(s)
  var keys = shardKeysFor(cat, sub);
  var missing = [];
  keys.forEach(function (k) {
    if (shards[k]) shards[k].records.forEach(addRecord);
    else missing.push(k);
  });
  // (b) name/tag matches from the names shard (any category)
  var needShards = [];
  if (namesShard) {
    for (var i = 0; i < namesShard.length; i++) {
      var entry = namesShard[i];
      if (!nameMatches(entry[0], tokens)) continue;
      var sk = entry[1];
      if (shards[sk]) {
        var rec = shards[sk].byIdx.get(entry[2]);
        if (rec) addRecord(rec);
      } else if (needShards.indexOf(sk) === -1) needShards.push(sk);
    }
  }
  // (d) intent records: tools whose haystack passes the query's specific-
  // intent test, precomputed by the build (the only way to find a tool
  // that matches only in its description, e.g. a CV tool whose name never
  // says "cv"). The main thread loads the shards these point at first.
  var intentRecords = req.intentRecords || [];
  intentRecords.forEach(function (pair) {
    var sk = pair[0], ix = pair[1];
    if (shards[sk]) {
      var rec = shards[sk].byIdx.get(ix);
      if (rec) addRecord(rec);
    } else if (needShards.indexOf(sk) === -1) needShards.push(sk);
  });
  // (c) MiniSearch token matches in loaded shards (superset insurance)
  if (hasMiniSearch) {
    Object.keys(shards).forEach(function (k) {
      var ms = shards[k].ms;
      if (!ms) return;
      var hits = [];
      try { hits = ms.search(tokens.join(' '), { prefix: true }); } catch (e) { hits = []; }
      hits.forEach(function (hit) {
        var rec = shards[k].byIdx.get(hit.id);
        if (rec) addRecord(rec);
      });
    });
  }
  var top = scorePool(pool, tokens, cat, sub, intent);
  return {
    candidates: top.map(function (x) { return [x.t.idx, x.t.name, x.t.url, x.t.category, x.t.sub, x.t.desc, x.t.source, x.s]; }),
    missing: missing,
    needShards: needShards,
  };
}

/* ---------- worker wiring (browser Worker only) ---------- */
if (typeof self !== 'undefined' && typeof self.postMessage === 'function' && typeof importScripts === 'function') {
  self.onmessage = function (ev) {
    var msg = ev.data || {};
    try {
      if (msg.type === 'loadShard') { loadShard(msg.key, msg.shard); self.postMessage({ type: 'loaded', key: msg.key }); }
      else if (msg.type === 'loadNames') { namesShard = msg.names || null; self.postMessage({ type: 'loaded', key: 'names' }); }
      else if (msg.type === 'search') {
        var r = computeCandidates(msg);
        self.postMessage({ type: 'result', id: msg.id, candidates: r.candidates, missing: r.missing, needShards: r.needShards });
      }
    } catch (e) {
      self.postMessage({ type: 'error', id: msg.id || null, message: String((e && e.message) || e) });
    }
  };
}

/* ---------- node export (sim test only; inert in a worker) ---------- */
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { computeCandidates: computeCandidates, loadShard: loadShard, scorePool: scorePool, isGenuine: isGenuine, intentTest: intentTest, shardKeysFor: shardKeysFor, expandRecord: expandRecord, setNames: function (n) { namesShard = n; }, _shards: shards };
}
