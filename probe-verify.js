// SolveFind search probes — regression suite for the qualify-rule fix.
// Run: node probe-verify.js
// S01-S12 / BN01-BN10 are the QA probe queries (S06/S07/S12 were the
// fabricated Verified-5 cases). Niche problems = the 20 problems on the
// site (4 sub-intents x 5 categories) — each must return exactly 5.
const { search, isGenuine, tokenize, detectCategory, detectSub, applyPlatformFilter } = require('./search.js');
const { answerLink } = require('./search.js');

let pass = 0, fail = 0;
function check(id, query, want) {
  const r = search(query);
  const names = r.results.map(x => x.name);
  const ok = want(r, names);
  if (ok) { pass++; console.log(`PASS ${id} | ${JSON.stringify(query)} | cat=${r.category} sub=${r.sub} n=${r.count} | ${names.join(' ; ')}`); }
  else { fail++; console.log(`FAIL ${id} | ${JSON.stringify(query)} | cat=${r.category} sub=${r.sub} n=${r.count} | ${names.join(' ; ')}`); }
  return r;
}
const n = (k) => (r) => r.count === k;
const nCat = (k, cat) => (r) => r.count === k && r.category === cat;
const nSub = (k, cat, sub) => (r) => r.count === k && r.category === cat && r.sub === sub;
const allSub = (cat, sub) => (r) => r.count === 5 && r.results.every(x => x.category === cat && x.sub === sub);
const empty = (r) => r.count === 0 && r.results.length === 0;

// --- S01-S12 (English QA probes) ---
check('S01', 'Excel formula problem', nSub(5, 'excel', 'formula'));
check('S02', 'build a website', nSub(5, 'website', 'build'));
check('S03', 'edit a video', nSub(5, 'video', 'edit'));
check('S04', 'summarize a pdf', nSub(5, 'research', 'summarize'));
check('S05', 'make a logo', nSub(5, 'design', 'logo'));
check('S06', 'remove noise from audio', nSub(5, 'audio', 'noise')); // P0-1 tranche 2 (27 Dec 2026): audio|noise now answers — was empty; repo search.js has no audio routing yet, so this fails honestly until the routing lands there (live artifacts + app already route it)
check('S07', 'translate document', nSub(5, 'language', 'translate')); // P0-1 tranche 2: language|translate now answers — was empty; same repo-search.js caveat as S06
check('S08', 'make a presentation', (r, names) => r.count === 5 && r.category === 'design' && r.sub === 'social' && names[0] === 'Canva');
check('S09', 'remove background from photo', (r) => allSub('design', 'photo')(r) && r.results[0].name === 'Fotor' && !r.results.some(x => x.name === 'Remove.bg')); // demoted 27 Dec 2026: Remove.bg dead, Fotor now #1 in design|photo
check('S10', 'find research papers', nSub(5, 'research', 'papers'));
check('S11', 'automate repetitive Excel work', nSub(5, 'excel', 'automate'));
// S12 (updated 26 Dec 2026 fix round, S-P6): caption tools DO exist in the
// catalog (20 video|captions tools), so a speech-to-text query now returns
// them instead of staying empty. The old "no transcription tools" claim
// was wrong — 'speech'/'transcribe'/'transcript' are video keywords now.
check('S12', 'speech to text transcribe audio', nSub(5, 'video', 'captions'));
// S08 variants
check('S08b', 'make slides for a talk', (r, names) => r.count === 5 && r.category === 'design' && r.sub === 'social' && names[0] === 'Canva');
check('S08c', 'create a deck', (r, names) => r.count === 5 && r.category === 'design' && r.sub === 'social' && names[0] === 'Canva');
// S04 variant
check('S04b', 'ask questions from a pdf', (r) => r.count === 5 && r.category === 'research');
// mapping fires only with a video token — 'transcribe my video' routes to captions
check('S12b', 'transcribe my video', nSub(5, 'video', 'captions'));
// NOISE1 (P0-1 tranche 2, 27 Dec 2026): a noise-removal query now returns
// the audio|noise Verified-5 — NOT caption tools (SF-07's substance is
// preserved; only the empty expectation changes). Repo search.js has no
// audio routing yet, so this fails honestly until the routing lands there.
check('NOISE1', 'remove noise from video audio', nSub(5, 'audio', 'noise'));
check('NOISE2', 'speech to text from my video', nSub(5, 'video', 'captions'));
// pure name lookup still works
check('NAME1', 'canva', (r, names) => r.count >= 1 && names[0] === 'Canva');
check('NAME2', 'chatgpt', (r, names) => r.count >= 1 && names[0] === 'ChatGPT');
// site example chip: prompt help routes to the general AI assistants
check('CHIP1', 'prompt engineering problem', (r, names) => r.count === 5 && names.includes('ChatGPT') && names.includes('Claude'));
check('DOC1', 'summarize a document', nSub(5, 'research', 'summarize'));

// --- BN01-BN10 (Bangla QA probes) ---
check('BN01', 'এক্সেল ফর্মুলা সমস্যা', nSub(5, 'excel', 'formula'));
check('BN02', 'ছবির ব্যাকগ্রাউন্ড সরানো', (r) => allSub('design', 'photo')(r) && r.results[0].name === 'Fotor' && !r.results.some(x => x.name === 'Remove.bg')); // demoted 27 Dec 2026: Fotor now #1, Remove.bg gone
check('BN03', 'ভিডিও এডিট', nSub(5, 'video', 'edit'));
check('BN04', 'ওয়েবসাইট বানাতে', nSub(5, 'website', 'build'));
check('BN05', 'লোগো তৈরি', nSub(5, 'design', 'logo'));
check('BN06', 'পিডিএফ সারাংশ', nSub(5, 'research', 'summarize'));
check('BN06b', 'PDF সারাংশ', nSub(5, 'research', 'summarize'));
check('BN07', 'গবেষণা পেপার', nSub(5, 'research', 'papers'));
check('BN08', 'ভিডিও ক্যাপশন', nSub(5, 'video', 'captions'));
check('BN09', 'সোশ্যাল মিডিয়া পোস্ট ডিজাইন', nSub(5, 'design', 'social'));
check('BN10', 'এক্সেল ড্যাশবোর্ড চার্ট', nSub(5, 'excel', 'dashboard'));
// --- BN11-BN14 (SF-06 Bangla vocabulary, 26 Dec 2026) ---
// 'এসইও' (SEO) and 'পরিষ্কার' (clean) were unmapped: the SEO query filled
// with generic website tools and the clean query missed excel|clean.
check('BN11', 'ওয়েবসাইটের এসইও', (r) => r.count === 5 && r.category === 'website' && r.sub === 'seo' && ['CrakSEO Search Console MCP', 'PageGenie', 'LogNorm'].every(n => r.results.slice(0, 3).map(x => x.name).includes(n)));
check('BN12', 'স্প্রেডশিটের ডেটা পরিষ্কার করতে চাই', (r) => r.count === 5 && r.category === 'excel' && r.sub === 'clean' && ['SheetAI', 'Arcwise AI', 'AskCSV'].every(n => r.results.slice(0, 3).map(x => x.name).includes(n)));
// Audio / translate intents now have categories (P0-1 tranche 2,
// 27 Dec 2026): Bangla noise/translate queries route exactly like the
// English S06/S07 probes. Repo search.js has no audio/language routing
// yet, so BN13/BN14 fail honestly until the routing lands there.
check('BN13', 'অডিও থেকে নয়েজ সরাতে চাই', nSub(5, 'audio', 'noise'));
check('BN14', 'ডকুমেন্ট অনুবাদ করতে চাই', nSub(5, 'language', 'translate'));

// --- 20 niche problems (4 sub-intents x 5 categories) — exactly 5 each ---
const NICHE = [
  ['N-excel-formula', 'Excel formula problem', 'excel', 'formula'],
  ['N-excel-clean', 'clean messy Excel spreadsheet', 'excel', 'clean'],
  ['N-excel-dashboard', 'Excel dashboard chart', 'excel', 'dashboard'],
  ['N-excel-automate', 'automate repetitive Excel work', 'excel', 'automate'],
  ['N-website-build', 'build a website', 'website', 'build'],
  ['N-website-fix', 'fix my broken website', 'website', 'fix'],
  ['N-website-seo', 'website SEO ranking', 'website', 'seo'],
  ['N-website-design', 'redesign my website', 'website', 'design'],
  ['N-video-edit', 'edit a video', 'video', 'edit'],
  ['N-video-captions', 'add captions to video', 'video', 'captions'],
  ['N-video-generate', 'generate video from text', 'video', 'generate'],
  ['N-video-repurpose', 'repurpose video into clips', 'video', 'repurpose'],
  ['N-design-logo', 'make a logo', 'design', 'logo'],
  ['N-design-image', 'generate an image', 'design', 'image'],
  ['N-design-social', 'design social media post', 'design', 'social'],
  ['N-design-photo', 'remove background from photo', 'design', 'photo'],
  ['N-research-papers', 'find research papers', 'research', 'papers'],
  ['N-research-summarize', 'summarize a pdf', 'research', 'summarize'],
  ['N-research-search', 'search for answers', 'research', 'search'],
  ['N-research-notes', 'organize my notes', 'research', 'notes'],
];
for (const [id, q, cat, sub] of NICHE) check(id, q, nSub(5, cat, sub));

// --- Site niche-label wordings (found by the Space rebuild audit) ---
// 'Clean messy data' and 'SEO & ranking' returned 0; 'Charts & dashboards'
// returned only 1 (ExcelDashboard AI via name match). The labels use words
// that were sub-keywords only, never category keywords.
// (Qualification is category-wide by design, so the 3 genuine sub tools
// lead and the category's next-best tools fill the remaining slots —
// exactly the site's fill behaviour. The audit failure was 0 results;
// the fix is that the genuine tools are now returned first.)
check('LBL1', 'Clean messy data', (r) => r.count === 5 && r.category === 'excel' && r.sub === 'clean' && ['SheetAI', 'Arcwise AI', 'AskCSV'].every(n => r.results.slice(0, 3).map(x => x.name).includes(n)));
check('LBL2', 'SEO & ranking', (r) => r.count === 5 && r.category === 'website' && r.sub === 'seo' && ['CrakSEO Search Console MCP', 'PageGenie', 'LogNorm'].every(n => r.results.slice(0, 3).map(x => x.name).includes(n)));
check('LBL3', 'Charts & dashboards', (r) => r.count === 5 && r.category === 'excel' && r.sub === 'dashboard' && r.results.every(x => x.category === 'excel' && x.sub === 'dashboard'));
// Guard: the 'data' mapping must not hijack non-Excel clean queries.
check('GRD1', 'clean up video', (r) => r.count === 5 && r.category === 'video');

// --- Nonsense / robustness ---
check('X01', 'asdfghjkl', empty);
check('X02', '   ', empty);
check('X03', 'x'.repeat(500), empty);
check('X04', 'asdfghjkl '.repeat(50).trim(), empty);
check('X05', '', empty);

// --- Case / whitespace variants return identical Verified-5 ---
const base = search('Excel formula problem').results.map(x => x.name).join('|');
for (const [id, q] of [
  ['V01', 'EXCEL FORMULA PROBLEM'],
  ['V02', '  excel   formula   problem  '],
  ['V03', 'Excel Formula Problem'],
]) {
  const r = search(q);
  const same = r.results.map(x => x.name).join('|') === base;
  if (same) { pass++; console.log(`PASS ${id} | ${JSON.stringify(q)} | identical Verified-5`); }
  else { fail++; console.log(`FAIL ${id} | ${JSON.stringify(q)} | got ${r.results.map(x => x.name).join(' ; ')}`); }
}

// --- SF-04 tiered qualification (genuine leads, category fill is honest) ---
// A query whose sub-intent has fewer than 5 genuine tools still returns 5,
// but the first slots must be the genuine ones and the result must SAY how
// many are genuine vs filled.
check('SF04a', 'Clean messy data', (r) => r.count === 5 && r.genuineCount === 3 && r.filledCount === 2);
check('SF04b', 'automate repetitive Excel work', (r) => r.count === 5 && r.genuineCount === 4 && r.filledCount === 1 &&
  ['Coefficient', 'Numerous.ai'].every(n => r.results.slice(0, 2).map(x => x.name).includes(n)));
// Note on SF04b (updated 26 Dec 2026 fix round, S-P9): only 2 excel|automate
// tools exist. The other slots used to qualify by the name path because
// 'excelformularizer'.startsWith('excel') counted as a name match — S-P9
// dropped that branch, so Excelformularizer is no longer genuine here and
// GPTExcel fills the 5th slot instead (genuine 4 + fill 1). The 2 automate
// tools still lead (sub-intent bonus).
check('SF04c', 'SEO & ranking', (r) => r.count === 5 && r.genuineCount === 3 && r.filledCount === 2);
check('SF04d', 'organize my notes', (r) => r.count === 5 && r.genuineCount >= 2 && r.genuineCount <= 3 && r.filledCount === 5 - r.genuineCount);
check('SF04e', 'make a logo', (r) => r.count === 5 && r.genuineCount === 5 && r.filledCount === 0);
check('SF04f', 'remove background from photo', (r) => r.count === 5 && r.genuineCount === 5 && r.filledCount === 0);

// --- SF-14 REVERTED (owner 26 Dec: "আগের মতো করো — সরাসরি result দেখাবে") ---
// Bare category queries default to the category's default sub-intent and
// return its Verified-5 directly — no choice screen, no silent 0 results.
check('SF14a', 'Excel problem', nSub(5, 'excel', 'formula'));
check('SF14b', 'video problem', nSub(5, 'video', 'edit'));
check('SF14c', 'website problem', nSub(5, 'website', 'fix'));
check('SF14d', 'Excel formula problem', (r) => r.ambiguous !== true && r.sub === 'formula' && r.count === 5);
check('SF14e', 'clean up video', (r) => r.ambiguous !== true && r.count === 5 && r.category === 'video');
check('SF14f', 'design problem', nSub(5, 'design', 'photo'));
check('SF14g', 'research problem', nSub(5, 'research', 'search'));

// --- SF-15 Romanised Bangla ---
check('SF15a', 'excel somossha', nSub(5, 'excel', 'formula'));
check('SF15b', 'excel somossa', nSub(5, 'excel', 'formula'));
check('SF15c', 'amar excel formula kaj korche na', nSub(5, 'excel', 'formula'));
check('SF15d', 'excel somossha formula', nSub(5, 'excel', 'formula'));

// --- SF-19 free filter: only t.free === true may be labelled / returned free ---
const TOOLS = require('./tools.json');
const VOTES = require('./votes.json');
const { createVoteStore, baseFromVotesJson, communityPick, sortMostVoted, leaderboard } = require('./votes.js');
function checkData(id, ok, detail) {
  if (ok) { pass++; console.log(`PASS ${id} | ${detail}`); }
  else { fail++; console.log(`FAIL ${id} | ${detail}`); }
}
// freeOnly returns only actually-free tools
{
  const r1 = search('Excel formula problem', { freeOnly: true });
  checkData('SF19a', r1.count >= 1 && r1.results.every(x => x.free === true),
    `freeOnly Excel formula: n=${r1.count}, all free=${r1.results.every(x => x.free === true)}`);
  const r2 = search('make a logo', { freeOnly: true });
  // SF19b (updated 26 Dec 2026 fix round, S-P4): no actually-free logo tool
  // exists in the catalog (every design|logo tool is free=null or paid), so
  // a free-only logo search is now honestly empty instead of 5 same-category
  // fill tools. The site's empty state names the pricing filter (F7).
  checkData('SF19b', r2.count === 0 && r2.results.length === 0,
    `freeOnly logo: n=${r2.count} (honest empty — no actually-free logo tool exists)`);
}
// No unverified (free !== true) tool may claim a free tier anywhere.
{
  const bad = TOOLS.filter(t => t.free !== true && (
    /free trial/i.test(t.limits || '') || /free trial/i.test(t.desc || '') || /free trial/i.test(t.best || '') ||
    /free tier/i.test((t.steps || []).join(' ')) || /no card/i.test((t.steps || []).join(' '))));
  checkData('SF19c', bad.length === 0,
    `unverified tools claiming a free tier/trial: ${bad.length}${bad.length ? ' — ' + bad.slice(0, 5).map(t => t.name).join(', ') : ''}`);
  const freeTrue = TOOLS.filter(t => t.free === true).length;
  const freeFalse = TOOLS.filter(t => t.free === false).length;
  const freeNull = TOOLS.filter(t => t.free !== true && t.free !== false).length;
  checkData('SF19d', freeTrue + freeFalse + freeNull === TOOLS.length && freeTrue > 0,
    `free counts: true=${freeTrue} false=${freeFalse} unverified=${freeNull} total=${TOOLS.length}`);
}

// --- SF-13 votes: one vote per tool per browser, toggleable, honest seed ---
// votes.json ships the P0-4 map form ({votes:{}, saves:{}}) — there is no
// index-aligned `tools` array. Derive the seed array from the map (a URL
// with no entry counts 0), so SF13a reads the repo's actual form instead
// of crashing on VOTES.tools. votes.json itself is never rewritten here.
const VOTE_SEED = Array.isArray(VOTES.tools)
  ? VOTES.tools
  : TOOLS.map(t => (VOTES.votes && VOTES.votes[t.url]) || 0);
{
  const store = createVoteStore(baseFromVotesJson(TOOLS, VOTES));
  checkData('SF13a', store.totalVotes() === 0 && VOTE_SEED.length === TOOLS.length && VOTE_SEED.every(v => v === 0),
    `votes.json seed honest: ${VOTE_SEED.length} entries, all zero, totalVotes=${store.totalVotes()}`);
  const r = search('make a logo');
  const first = r.results[0];
  checkData('SF13b', store.toggle(first.url) === 1 && store.hasVoted(first.url) && store.count(first.url) === 1,
    `toggle on: ${first.name} count=${store.count(first.url)}`);
  checkData('SF13c', store.toggle(first.url) === 0 && !store.hasVoted(first.url) && store.count(first.url) === 0,
    `toggle off: ${first.name} count=${store.count(first.url)}`);
  checkData('SF13d', communityPick(r.results, store) === null,
    `communityPick with no votes is null (no fake badge)`);
  store.toggle(r.results[1].url);
  const pick = communityPick(r.results, store);
  checkData('SF13e', pick && pick.url === r.results[1].url,
    `communityPick after one vote: ${pick ? pick.name : 'null'}`);
  const reranked = sortMostVoted(r.results, store);
  checkData('SF13f', reranked.length === 5 && reranked.map(x => x.url).sort().join('|') === r.results.map(x => x.url).sort().join('|') && reranked[0].url === r.results[1].url,
    `most-voted re-ranks the SAME 5, voted tool first`);
  const lb0 = leaderboard(TOOLS, createVoteStore(baseFromVotesJson(TOOLS, VOTES)), 10);
  checkData('SF13g', Array.isArray(lb0) && lb0.length === 0,
    `leaderboard empty until somebody votes (no manufactured entries)`);
  const lb1 = leaderboard(TOOLS, store, 10);
  checkData('SF13h', lb1.length === 1 && lb1[0].url === r.results[1].url && lb1[0].votes === 1,
    `leaderboard after one vote: ${lb1.length} entry, ${lb1[0] ? lb1[0].name : ''} (${lb1[0] ? lb1[0].votes : 0})`);
  // search() wires votes: results carry counts, Community pick flagged, most-voted sort re-ranks the same 5
  const rs = search('make a logo', { voteStore: store, sort: 'most-voted' });
  checkData('SF13i', rs.results.length === 5 && rs.results[0].url === r.results[1].url && rs.results[0].communityPick === true && rs.results[0].votes === 1,
    `search with voteStore: most-voted first, communityPick flagged, votes attached`);
}

// --- SF-01 / SF-09 / SF-11 data acceptance (only valid AFTER the verify run) ---
// Every catalog record must carry a real verification verdict: verified
// boolean, checked date, HTTP status. verify-results.json must align 1:1
// with tools.json (same URLs, per-tool checked_at, real final + status).
{
  const missing = TOOLS.filter(t => typeof t.verified !== 'boolean' || !t.checked || typeof t.http !== 'number');
  checkData('SF01a', missing.length === 0,
    `tools without verified/checked/http: ${missing.length} of ${TOOLS.length}`);
  const badged = TOOLS.filter(t => t.verified === true && t.http !== 200);
  checkData('SF01b', badged.length === 0,
    `verified===true tools with stored HTTP != 200: ${badged.length}`);
  const badQueries = ['Excel formula problem', 'make a logo', 'remove background from photo', 'build a website', 'find research papers'];
  const unverifiedShown = badQueries.flatMap(q => search(q).results).filter(x => x.verified === false);
  checkData('SF01c', unverifiedShown.length === 0,
    `unverified tools in Verified-5 across 5 probe queries: ${unverifiedShown.length}`);
  let vr = null;
  try { vr = require('./verify-results.json'); } catch (e) { vr = null; }
  if (vr) {
    const vrUrls = new Set(Object.keys(vr));
    const toolUrls = new Set(TOOLS.map(t => t.url));
    const onlyVr = [...vrUrls].filter(u => !toolUrls.has(u));
    const onlyTools = [...toolUrls].filter(u => !vrUrls.has(u));
    checkData('SF11a', onlyVr.length === 0 && onlyTools.length === 0,
      `verify-results.json alignment: ${vrUrls.size} records vs ${toolUrls.size} tools (extra ${onlyVr.length}, missing ${onlyTools.length})`);
    const stale = Object.values(vr).filter(v => !v.checked_at);
    const junkAlive = Object.values(vr).filter(v => v.alive === true && v.final && /betgray|armorysystem|7papuwa4d|xoilaczde|lofitutor|hugedomains|forsale|for-sale/i.test(v.final));
    checkData('SF11b', stale.length === 0 && junkAlive.length === 0,
      `verify records without checked_at: ${stale.length}; junk finals marked alive: ${junkAlive.length}`);
  } else {
    checkData('SF11a', false, 'verify-results.json missing (verify run has not finished)');
  }
}

// --- Website fix round (26 Dec 2026): S-P3/P4/P5/P6/P9/P10/P11 ---
// Bare-category queries rank purely by score (S-P10); 'data' no longer
// routes to Excel (S-P4); noise queries stay honestly empty (S-P5);
// 'canva' returns Canva only (S-P9); bare 'website' has no Deepfakes Web
// (S-P3); one hostname per Verified-5 (S-P11).
check('FIX-excel-bare', 'Excel', (r, names) => r.count === 5 && names[0] === 'GPTExcel');
check('FIX-excel-bn', 'এক্সেল সমস্যা', (r, names) => r.count === 5 && names[0] === 'GPTExcel');
check('FIX-excel-roman', 'excel somossa', (r, names) => r.count === 5 && names[0] === 'GPTExcel');
check('FIX-research-bare', 'research', (r, names) => r.count === 5 && names[0] === 'Perplexity');
check('FIX-website-bare', 'website', (r, names) => r.count === 5 && names[0] === 'Vercel v0' && !names.includes('Deepfakes Web'));
check('FIX-canva-only', 'canva', (r, names) => r.count === 1 && names[0] === 'Canva');
check('FIX-speech', 'speech to text', (r) => r.count === 5 && r.category === 'video' && r.sub === 'captions');
check('FIX-data', 'data', empty);
check('FIX-data-recovery', 'data recovery', empty);
check('FIX-noise-video', 'remove noise from video audio', nSub(5, 'audio', 'noise')); // P0-1 tranche 2: now the audio|noise Verified-5, not caption tools, not empty (repo search.js caveat as S06)
check('FIX-noise-bn', 'অডিও থেকে নয়েজ সরানো', nSub(5, 'audio', 'noise')); // P0-1 tranche 2: Bangla noise routes to audio|noise (repo search.js caveat as S06)
check('FIX-dedup', 'website problem', (r) => {
  const hosts = r.results.map(x => { try { return new URL(x.url).hostname.replace(/^www\./, ''); } catch (e) { return x.url; } });
  return r.count === 5 && new Set(hosts).size === hosts.length;
});
check('FIX-clean-still-excel', 'Clean messy data', (r) => r.count === 5 && r.category === 'excel' && r.sub === 'clean');

// --- "Verified-5 Live" rebuild (26 Dec 2026): hero demo + share loop ---
// The hero demo is the REAL Excel-formula Verified-5, not a mock: its #1
// must be GPTExcel (also the consensus pick on TAAFT's Excel task page).
check('DEMO1', 'Excel formula problem', (r, names) => r.count === 5 && names[0] === 'GPTExcel');
// The answer link must round-trip: build it, parse ?q= back out, and the
// same query must return the identical Verified-5.
{
  const link = answerLink('Excel formula problem', 'https://solvefind.example/');
  const back = decodeURIComponent(new URL(link).searchParams.get('q'));
  const same = search(back).results.map(x => x.name).join('|') === search('Excel formula problem').results.map(x => x.name).join('|');
  checkData('LINK1', link === 'https://solvefind.example/?q=Excel%20formula%20problem' && back === 'Excel formula problem' && same,
    `answer link round-trip: ${link} -> q=${JSON.stringify(back)}, identical Verified-5=${same}`);
  const bnLink = answerLink('এক্সেল সমস্যা', 'https://solvefind.example/');
  const bnBack = decodeURIComponent(new URL(bnLink).searchParams.get('q'));
  const bnSame = search(bnBack).results.map(x => x.name).join('|') === search('এক্সেল সমস্যা').results.map(x => x.name).join('|');
  checkData('LINK2', bnBack === 'এক্সেল সমস্যা' && bnSame,
    `Bangla answer link round-trip: ${bnLink} -> identical Verified-5=${bnSame}`);
}

// --- P0-1 coverage expansion (26 Dec 2026): 46 newly verified tools ---
// Data-level probes. Search-level Verified-5 probes for the 7 new problems
// are NOT runnable against the repo search.js yet: it has no CAT_KW/SUB_KW
// for travel/language/business/email, and no CV/resume or PDF-compress
// routing (the fix round added that routing on the LIVE artifacts only).
// The exact search probes to enable once the routing lands are written out
// as a comment block at the end of this section — do not enable them
// before the routing exists, or the suite will fail honestly.
// What IS asserted here: the data the routing will feed — >=5 verified
// tools per new intent, the Remove.bg URL fix, and the verified-flag sync
// between tools.json and tools-extended.json (both copies).
{
  const EXT = require('./tools-extended.json');
  const canon = (u) => { try { return new URL(u).hostname.replace(/^www\./, '') + new URL(u).pathname.replace(/\/$/, ''); } catch (e) { return u; } };
  const inCat = (cat, sub) => TOOLS.filter(t => t.verified === true && t.category === cat && t.sub === sub);
  const counts = [
    ['P01A', 'travel', 'trip-planning', 6],
    ['P01B', 'language', 'learn', 7],
    ['P01C', 'business', 'crm', 7],
    ['P01D', 'email', 'automation', 7],
    ['P01E', 'design', 'background', 7],
    // P01F removed 27 Dec 2026: business|resume is now 11 (6 from 26 Dec +
    // 5 tranche-2 tools from 27 Dec) — covered by P02A below, which checks
    // the split dates. The old "want 6, all checked 2026-12-26" assertion
    // is false by the promotion, not by a data error.
    ['P01G', 'research', 'pdf', 6],
  ];
  for (const [id, cat, sub, want] of counts) {
    const got = inCat(cat, sub);
    checkData(id, got.length === want && got.every(t => t.http === 200 && t.checked === '2026-12-26'),
      `${cat}|${sub}: ${got.length} verified (want ${want}) — ${got.map(t => t.name).join(', ')}`);
  }
  // P0-1 tranche 2 (27 Dec 2026): per-intent verified counts for the 4 new
  // problems (checked 2026-12-27, not 2026-12-26 like P01A–G above).
  // P02A is split-date: business|resume is 11 = 6 old (checked 2026-12-26)
  // + 5 tranche-2 (checked 2026-12-27). It supersedes the removed P01F.
  {
    const got = inCat('business', 'resume');
    const NEW5 = ['Coverler', 'CoverDoc', 'Cover Letter AI', 'AI Cover Letter Creator', 'LazyApply'];
    const newOk = NEW5.every(n => { const t = got.find(x => x.name === n); return t && t.http === 200 && t.checked === '2026-12-27'; });
    const oldOk = got.filter(x => !NEW5.includes(x.name)).every(t => t.http === 200 && t.checked === '2026-12-26');
    checkData('P02A', got.length === 11 && newOk && oldOk,
      `business|resume: ${got.length} verified (want 11) — ${got.map(t => t.name).join(', ')}`);
  }
  const counts2 = [
    ['P02B', 'language', 'translate', 5],
    ['P02C', 'video', 'record', 5],
    ['P02D', 'audio', 'noise', 5],
  ];
  for (const [id, cat, sub, want] of counts2) {
    const got = inCat(cat, sub);
    checkData(id, got.length === want && got.every(t => t.http === 200 && t.checked === '2026-12-27'),
      `${cat}|${sub}: ${got.length} verified (want ${want}) — ${got.map(t => t.name).join(', ')}`);
  }
  // Remove.bg demotion (27 Dec 2026): verified=false (dead), URL still
  // removebg.com, still filed design|photo. The old "verified===true"
  // assertion is false by the demotion, not by this tranche.
  const rb = TOOLS.find(t => t.name === 'Remove.bg');
  checkData('P01H', !!rb && rb.url === 'https://removebg.com' && rb.verified === false && rb.http === 200 &&
    rb.category === 'design' && rb.sub === 'photo' && /Canva/.test(rb.limits || '') && /redirect/.test(rb.limits || ''),
    `Remove.bg URL=${rb ? rb.url : 'MISSING'} verified=${rb && rb.verified} (demoted dead 27 Dec 2026) http=${rb && rb.http} limits mention Canva redirect=${rb && /Canva/.test(rb.limits || '')}`);
  // Verified-flag sync: tools.json verified <=> tools-extended.json verified,
  // by canonical URL. Re-derived at apply time (27 Dec 2026): the 4
  // pre-existing gaps (Freepik AI, LansiAI, Sora, YouTube to Chatbot) are
  // CLOSED — the demotions landed in extended too — so the known-gap set
  // is now empty and the sync must be exact (0/0), not 4.
  const KNOWN_GAP = new Set([]);
  const toolsVer = new Set(TOOLS.filter(t => t.verified === true).map(t => canon(t.url)));
  const extVer = new Set(EXT.filter(t => t.verified === true).map(t => canon(t.url)));
  const onlyExt = [...extVer].filter(u => !toolsVer.has(u));
  const onlyTools = [...toolsVer].filter(u => !extVer.has(u));
  checkData('P01I', onlyExt.length === 0 && onlyExt.every(u => KNOWN_GAP.has(u)) && onlyTools.length === 0,
    `verified-flag sync: extended-only=${onlyExt.length} (${onlyExt.join(', ')}) tools-only=${onlyTools.length}`);
  // No verified tool may leak into the "More tools (not yet verified)" pool
  // through THIS round: every promoted tool must have exactly one extended
  // row, verified=true, with the new category/sub/free. (Pre-existing
  // finding, NOT caused here: 161 canonical URLs in the extended catalog
  // have MIXED verified flags — a verified row plus an unverified
  // trailing-slash/www duplicate of the same tool, e.g. ExcelDashboard AI
  // at https://www.exceldashboard.ai/ (verified) and https://exceldashboard.ai
  // (unverified). Those duplicates predate this round — the 52k merge's
  // known dupe class; migration-0010 deferred the www-variants. None of
  // the 46 promoted tools is among them. Fixing the 161 (flip the duplicate
  // rows to verified, or delete them) is a parent call; it touches 161
  // records outside this round's scope.)
  const NEW_URLS = ['https://layla.ai', 'https://tripplanner.ai', 'https://aitinerary.ai',
    'https://hertripplanner.ai', 'https://tripetta.com', 'https://explra.com',
    'https://memrise.com', 'https://mondly.com', 'https://hellotalk.com', 'https://preply.com',
    'https://langotalk.org', 'https://lingolooper.com', 'https://lingvist.com',
    'https://hubspot.com', 'https://close.com', 'https://pipedrive.com', 'https://salesforce.com/platform',
    'https://attio.com', 'https://engagebay.com', 'https://streak.com/ai',
    'https://mailchimp.com', 'https://activecampaign.com', 'https://mailerlite.com', 'https://getresponse.com',
    'https://klaviyo.com', 'https://omnisend.com', 'https://mailmodo.com',
    'https://erase.bg', 'https://slazzer.com', 'https://clippingmagic.com', 'https://photoscissors.com',
    'https://removal.ai', 'https://clipdrop.co', 'https://pixian.ai',
    'https://resume.io', 'https://novoresume.com', 'https://kickresume.com/en', 'https://flowcv.com',
    'https://rezi.ai', 'https://jobfy.io',
    'https://ilovepdf.com', 'https://pdfcandy.com/edit-pdf.html', 'https://toppdf.co',
    'https://pdf-converter.ai', 'https://foxit.com', 'https://updf.com',
    // P0-1 tranche 2 (27 Dec 2026): the 20 newly verified tools.
    'https://coverler.com', 'https://coverdoc.ai', 'https://coverletter-ai.com',
    'https://aicoverlettercreator.com', 'https://lazyapply.com/cover-letter-generator',
    'https://deepl.com', 'https://immersivetranslate.com/en', 'https://doc2lang.com',
    'https://aitranslatedocs.com', 'https://laratranslate.com/translate',
    'https://loom.com', 'https://obsproject.com', 'https://screenapp.io',
    'https://screenstory.io', 'https://gemoo.com/focusee',
    'https://podcast.adobe.com/enhance', 'https://audo.ai', 'https://noiseremoval.net',
    'https://voicecleaner.ai', 'https://crystalsound.ai'];
  const extRowsByCanon = new Map();
  for (const r of EXT) {
    const c = canon(r.url);
    if (!extRowsByCanon.has(c)) extRowsByCanon.set(c, []);
    extRowsByCanon.get(c).push(r);
  }
  const badNew = NEW_URLS.filter(u => {
    const rows = extRowsByCanon.get(canon(u)) || [];
    if (rows.length !== 1 || rows[0].verified !== true) return true;
    const t = TOOLS.find(x => canon(x.url) === canon(u));
    return !t || rows[0].category !== t.category || rows[0].sub !== t.sub || rows[0].free !== t.free;
  });
  checkData('P01J', badNew.length === 0,
    `promoted tools with exactly one verified extended row (matching cat/sub/free): ${NEW_URLS.length - badNew.length}/${NEW_URLS.length}${badNew.length ? ' — bad: ' + badNew.join(', ') : ''}`);
  const mixedCanons = [...extRowsByCanon.values()].filter(rows => {
    const flags = new Set(rows.map(r => r.verified === true));
    return rows.length > 1 && flags.size > 1;
  });
  const mixedHasNew = mixedCanons.some(rows => rows.some(r => NEW_URLS.some(u => canon(u) === canon(r.url))));
  checkData('P01J2', !mixedHasNew,
    `pre-existing mixed-flag duplicate canons in extended catalog: ${mixedCanons.length} (none is a promoted tool: ${!mixedHasNew})`);
  // No duplicate verified URLs in tools.json.
  const dupUrls = TOOLS.filter(t => t.verified === true).map(t => canon(t.url));
  checkData('P01K', new Set(dupUrls).size === dupUrls.length,
    `duplicate verified URLs in tools.json: ${dupUrls.length - new Set(dupUrls).size}`);
  // Background intent still answers through the existing route while the
  // new design|background sub awaits routing: S09's Verified-5 must stay
  // all design|photo and must not leak the new background-sub tools in.
  // (27 Dec 2026 demotion: Remove.bg is OUT — Fotor is now #1.)
  checkData('P01L', (() => { const r = search('remove background from photo');
    return r.count === 5 && r.results.every(x => x.category === 'design' && x.sub === 'photo') &&
      r.results[0].name === 'Fotor' &&
      !r.results.some(x => x.name === 'Remove.bg') &&
      !r.results.some(x => x.sub === 'background'); })(),
    `'remove background from photo' still returns the design|photo Verified-5 (Fotor #1, no Remove.bg), no design|background leak`);
  // Totals after the round.
  checkData('P01M', TOOLS.length === 758 && TOOLS.filter(t => t.verified === true).length === 750,
    `tools.json: ${TOOLS.length} records, ${TOOLS.filter(t => t.verified === true).length} verified (was 738 / 733)`);
}

/* --- P0-1 search probes, PENDING the routing landing (do not enable yet) ---
   The routing the fix round built on the live artifacts must land in
   search.js (CAT_KW + SUB_KW + DEFAULT_SUB_ON_PROBLEM + SUB_CHOICES +
   category cards) before these can pass. When it lands, enable:
   check('P01S-trip', 'plan a trip', nSub(5, 'travel', 'trip-planning'));
   check('P01S-lang', 'learn a language', nSub(5, 'language', 'learn'));
   check('P01S-crm', 'find a free CRM', nSub(5, 'business', 'crm'));
   check('P01S-email', 'automate emails', nSub(5, 'email', 'automation'));
   check('P01S-resume', 'build a resume', nSub(5, 'business', 'resume'));
   check('P01S-pdf', 'compress a pdf', nSub(5, 'research', 'pdf'));
   check('P01S-bg', 'remove background from photo', nSub(5, 'design', 'background'));
   --- P0-1 tranche 2 (27 Dec 2026) NOTE: unlike the P0-1 probes above,
   the tranche-2 search probes ARE enabled (S06, S07, NOISE1, FIX-noise-video,
   FIX-noise-bn, BN13, BN14) per the tranche-2 task order — they encode the
   live answers, and they FAIL HONESTLY against this repo search.js until
   its CAT_KW/SUB_KW gain business|resume, language|translate, video|record
   and the audio category (the routing already lives on the live website
   export and in the app's search.ts). Do not "fix" them by reverting the
   expectations to empty; fix them by landing the routing in search.js.
   Notes for the routing work:
   - P01S-bg changes what S09/BN02/SF04f expect today (design|photo incl.
     Remove.bg). Either the background intent maps to design|background and
     S09 is updated to expect it (Remove.bg must move to design|background
     too, or S09's "includes Remove.bg" assertion breaks), or the intent
     keeps design|photo and the new background tools stay reachable only
     via "show all verified". Decide with the owner; do not silently
     change S09.
   - 'compress a pdf' today returns research|summarize tools (S04's
     territory). The routing must separate compress/merge/convert (pdf)
     from summarize/chat, and the "PDF chat/summarize" exclusion must hold:
     ChatPDF / AskYourPDF must never appear in a research|pdf answer.
   - 'find a free CRM' must respect the Actually-Free filter: with
     freeOnly it may only return free===true CRM tools (HubSpot is
     free=null, so the free-only CRM answer is Attio / EngageBay / Streak
     until HubSpot's pricing page is readable).
*/

// --- P1-6 comparison view: per-result genuine flag (additive only) ---
// Every result carries genuine:true/false; the count of genuine:true
// equals genuineCount, the rest are the filledCount "related" slots, and
// the flag changes no ranking, count, or genuine/filled counts.
{
  const r1 = search('Clean messy data');
  checkData('P16a', r1.count === 5 && r1.genuineCount === 3 && r1.filledCount === 2 &&
    r1.results.filter(x => x.genuine === true).length === 3 &&
    r1.results.filter(x => x.genuine === false).length === 2 &&
    r1.results.slice(0, 3).every(x => x.genuine === true) &&
    r1.results.slice(3).every(x => x.genuine === false),
    `'Clean messy data': genuine flags 3 true / 2 false, genuine first — ${r1.results.map(x => x.name + ':' + (x.genuine ? 'exact' : 'related')).join(', ')}`);
  const r2 = search('make a logo');
  checkData('P16b', r2.count === 5 && r2.genuineCount === 5 && r2.filledCount === 0 &&
    r2.results.every(x => x.genuine === true),
    `'make a logo': all 5 genuine — ${r2.results.map(x => x.name).join(', ')}`);
  const r3 = search('automate repetitive Excel work');
  checkData('P16c', r3.count === 5 && r3.genuineCount === 4 && r3.filledCount === 1 &&
    r3.results.filter(x => x.genuine === true).length === 4 &&
    r3.results.filter(x => x.genuine === false).length === 1,
    `'automate repetitive Excel work': genuine flags 4 true / 1 false`);
  // Most-voted re-ranking keeps the flag on the tool (it travels with the
  // result object, so a fill row is still marked "related" after it moves).
  const store16 = createVoteStore(baseFromVotesJson(TOOLS, VOTES));
  const r4 = search('Clean messy data', { voteStore: store16 });
  store16.toggle(r4.results[4].url); // vote the last (fill) tool
  const r5 = search('Clean messy data', { voteStore: store16, sort: 'most-voted' });
  const votedFill = r5.results[0];
  checkData('P16d', r5.count === 5 && votedFill.genuine === false && votedFill.url === r4.results[4].url &&
    r5.results.filter(x => x.genuine === true).length === 3 &&
    r5.results.filter(x => x.genuine === false).length === 2,
    `most-voted: voted fill tool moves to #1 and is STILL genuine:false — ${votedFill.name}`);
  // Empty results carry no flag-bearing rows.
  checkData('P16e', search('asdfghjkl').results.length === 0,
    `empty query: no results, no flags`);
}

// --- P1-7 "Show all verified matches": the allGenuine array ---
// The expansion is a view over the same ranking: the top 5 and their
// order must be byte-identical to the pre-change run (SA4 baseline in
// beat-taaft/p1-7-sa4-before.txt, embedded below as EXPECTED_TOP5).
function trueGenuineCount(query) {
  const tokens = tokenize(query);
  const cat = detectCategory(tokens);
  const sub = detectSub(cat, tokens, query.toLowerCase());
  const hostOf = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch (e) { return u; } };
  const seen = new Set();
  let n = 0;
  for (const t of TOOLS) {
    if (t.verified === false || !isGenuine(t, tokens, cat, sub)) continue;
    const h = hostOf(t.url);
    if (seen.has(h)) continue;
    seen.add(h);
    n++;
  }
  return n;
}
{
  // SA1 — Excel formula: allGenuine is the true deduped genuine list
  // (24), its first 5 are the Verified-5 in order, results unchanged.
  const r = search('Excel formula problem');
  const expectedTop5 = ['GPTExcel', 'Formula Bot', 'ChatGPT', 'Claude', 'AI Excel Translator'];
  const trueCount = trueGenuineCount('Excel formula problem');
  checkData('SA1', Array.isArray(r.allGenuine) && r.allGenuine.length === trueCount && trueCount === 24 &&
    r.allGenuine.slice(0, 5).map(x => x.name).join('|') === expectedTop5.join('|') &&
    r.results.map(x => x.name).join('|') === expectedTop5.join('|') &&
    r.count === 5 && r.genuineCount === 5 && r.filledCount === 0,
    `'Excel formula problem': allGenuine=${r.allGenuine ? r.allGenuine.length : 'n/a'} (true=${trueCount}), first 5 = Verified-5 — ${r.allGenuine ? r.allGenuine.slice(0, 5).map(x => x.name).join(', ') : ''}`);
  // SA2 — thin genuine pools have no button: allGenuine <= 5.
  const rCanva = search('canva');
  const rClean = search('Clean messy data');
  checkData('SA2', rCanva.allGenuine.length === 1 && rClean.allGenuine.length === 3 &&
    rCanva.allGenuine.length <= 5 && rClean.allGenuine.length <= 5,
    `'canva': allGenuine=${rCanva.allGenuine.length}; 'Clean messy data': allGenuine=${rClean.allGenuine.length} — both <= 5, no button`);
  // SA3 — every allGenuine entry is genuine + verified; no fill tool
  // (and no unverified tool) appears in the expansion, on a query with
  // fill ('Clean messy data': 3 exact + 2 related) and without.
  function allGenuineClean(query) {
    const rr = search(query);
    const tokens = tokenize(query);
    const cat = detectCategory(tokens);
    const sub = detectSub(cat, tokens, query.toLowerCase());
    const fillUrls = new Set(rr.results.filter(x => x.genuine === false).map(x => x.url));
    const hosts = new Set();
    let dupHost = false;
    for (const x of rr.allGenuine) {
      if (!isGenuine({ name: x.name, url: x.url, category: x.category, sub: x.sub, desc: x.desc, best: '' }, tokens, cat, sub)) return { ok: false, why: x.name + ' fails isGenuine' };
      if (x.verified === false) return { ok: false, why: x.name + ' unverified' };
      if (x.genuine !== true) return { ok: false, why: x.name + ' genuine flag not true' };
      if (fillUrls.has(x.url)) return { ok: false, why: x.name + ' is a fill tool' };
      let h; try { h = new URL(x.url).hostname.replace(/^www\./, ''); } catch (e) { h = x.url; }
      if (hosts.has(h)) dupHost = true;
      hosts.add(h);
    }
    return { ok: !dupHost, why: dupHost ? 'duplicate host in allGenuine' : '' };
  }
  const sa3a = allGenuineClean('Excel formula problem');
  const sa3b = allGenuineClean('Clean messy data');
  checkData('SA3', sa3a.ok && sa3b.ok,
    `allGenuine genuine+verified, no fill, one host one slot — Excel: ${sa3a.ok ? 'ok' : sa3a.why}; Clean: ${sa3b.ok ? 'ok' : sa3b.why}`);
  // SA4 — top-5 regression: all 20 niche problems identical to the
  // pre-change run (captured 26 Dec 2026 in p1-7-sa4-before.txt).
  const EXPECTED_TOP5 = {
    'N-excel-formula': 'GPTExcel ; Formula Bot ; ChatGPT ; Claude ; AI Excel Translator',
    'N-excel-clean': 'SheetAI ; Arcwise AI ; AskCSV ; AI Excel Translator ; Excel Master',
    'N-excel-dashboard': 'Ajelix ; Rows ; Julius AI ; Akkio ; ExcelDashboard AI',
    'N-excel-automate': 'Coefficient ; Numerous.ai ; AI Excel Translator ; Excel Master ; GPTExcel',
    'N-website-build': 'Framer ; Wix AI ; Webflow ; Replit ; Jimdo AI',
    'N-website-fix': 'Cursor ; GitHub Copilot ; Windsurf ; Tabnine ; Vercel v0', // Jules demoted dead 27 Dec 2026 — Vercel v0 takes #5
    'N-website-seo': 'CrakSEO Search Console MCP ; PageGenie ; LogNorm ; MyClever AI Website Builder ; Vercel v0',
    'N-website-design': 'Uizard ; Landing AI ; BiglyPage ; Wib AI ; Landing Genie',
    'N-video-edit': 'CapCut ; Descript ; Kapwing ; Clipchamp ; Riverside',
    'N-video-captions': 'Captions ; Submagic ; Veed.io ; I Love Captions ; EazyCaptions',
    'N-video-generate': 'Runway ; InVideo ; Luma Dream Machine ; HeyGen ; Synthesia',
    'N-video-repurpose': 'Munch ; OpusClip ; Vizard ; BityClips ; AiClips.co',
    'N-design-logo': 'LogoAI ; Looka ; Brandmark ; Designs.ai ; AI Logo Maker',
    'N-design-image': 'Stockimg AI ; Midjourney ; Leonardo AI ; Ideogram ; Adobe Firefly',
    'N-design-social': 'Microsoft Designer ; Canva ; Kittl ; VistaCreate ; Placeit',
    'N-design-photo': 'Fotor ; Claid.ai ; Pixlr ; Flair AI ; Pebblely', // Remove.bg demoted dead 27 Dec 2026 — Fotor now #1, Pebblely takes #5
    'N-research-papers': 'Connected Papers ; Research Rabbit ; Elicit ; Consensus ; Semantic Scholar',
    'N-research-summarize': 'ChatPDF ; AskYourPDF ; Humata ; Explainpaper ; Scholarcy',
    'N-research-search': 'Perplexity ; You.com ; Arc Search ; Arcmira: YouTube Transcript Search ; Brave Search',
    'N-research-notes': 'NotebookLM ; LibreAI ; Genei ; Perplexity ; Elicit',
  };
  const bad = [];
  for (const [id, q, cat, sub] of NICHE) {
    const got = search(q).results.map(x => x.name).join(' ; ');
    if (got !== EXPECTED_TOP5[id]) bad.push(id + ': got ' + got);
  }
  checkData('SA4', bad.length === 0,
    `top-5 regression across all 20 niche problems: ${bad.length === 0 ? 'identical to pre-change run' : bad.join(' | ')}`);
}

// --- P1-9 platform filters: applyPlatformFilter (post-filter, both lists) ---
// A tool matches iff its platforms array includes any selected value;
// null (not yet read) never matches. OR within the facet, AND with the
// price/free pool. No platform selected leaves the answer byte-identical.
{
  const VOCAB = new Set(['web', 'chrome', 'gmail', 'slack', 'api', 'ios', 'android', 'zapier', 'excel']);
  const rEx = search('Excel formula problem');
  const fApi = applyPlatformFilter(rEx, ['api']);
  checkData('P19a', fApi.count === 1 && fApi.results.length === 1 && fApi.results[0].name === 'GPTExcel' &&
    fApi.results.every(x => Array.isArray(x.platforms) && x.platforms.includes('api')) &&
    fApi.allGenuine.length === 4 && fApi.allGenuine.every(x => x.platforms.includes('api')) &&
    fApi.genuineCount === 1 && fApi.filledCount === 0,
    `'Excel formula problem' + API: 1 row (GPTExcel), allGenuine 4 — ${fApi.allGenuine.map(x => x.name).join(', ')}`);
  const fOr = applyPlatformFilter(rEx, ['api', 'chrome']);
  checkData('P19b', fOr.count === 2 && fOr.results.map(x => x.name).join('|') === 'GPTExcel|Claude' &&
    fOr.allGenuine.length === 5 &&
    fOr.results.every(x => x.platforms.includes('api') || x.platforms.includes('chrome')),
    `'Excel formula problem' + API|Chrome (OR): 2 rows (GPTExcel, Claude), allGenuine 5`);
  const rFree = search('Excel formula problem', { freeOnly: true });
  const fFreeApi = applyPlatformFilter(rFree, ['api']);
  checkData('P19c', fFreeApi.count === 2 && fFreeApi.results.every(x => x.free === true) &&
    fFreeApi.results.every(x => x.platforms.includes('api')),
    `platform + Actually-free (AND): ${fFreeApi.count} rows, all free===true and api — ${fFreeApi.results.map(x => x.name).join(', ')}`);
  const rPar = search('ParallelGPT');
  checkData('P19d', rPar.count === 1 && rPar.results[0].platforms === null &&
    applyPlatformFilter(rPar, ['api']).count === 0 &&
    applyPlatformFilter(rPar, ['api']).allGenuine.length === 0,
    `null-platform tool never matches: 'ParallelGPT' (platforms null) drops to 0 under API`);
  checkData('P19e', applyPlatformFilter(rEx, []) === rEx && applyPlatformFilter(rEx, null) === rEx,
    `empty / null selection returns the result unchanged (same object)`);
  const rClean = search('Clean messy data');
  const fCleanApi = applyPlatformFilter(rClean, ['api']);
  checkData('P19f', fCleanApi.count === 4 && fCleanApi.genuineCount === 2 && fCleanApi.filledCount === 2 &&
    fCleanApi.results.map(x => x.name).join('|') === 'SheetAI|AskCSV|Ajelix|Rows' &&
    fCleanApi.allGenuine.length === 2,
    `'Clean messy data' + API: 4 rows (2 exact + 2 related), allGenuine 2; genuine/filled counts recomputed from the filtered rows`);
  let shapeBad = 0;
  for (const q of ['Excel formula problem', 'Clean messy data', 'make a logo', 'build a website']) {
    const rr = search(q);
    for (const x of [...rr.results, ...rr.allGenuine]) {
      if (!(x.platforms === null || Array.isArray(x.platforms))) shapeBad++;
      if (Array.isArray(x.platforms) && x.platforms.some(v => !VOCAB.has(v))) shapeBad++;
      if ((x.platforms === null) !== (x.platformsCheckedAt === null || x.platformsCheckedAt === undefined)) shapeBad++;
      if (Array.isArray(x.platforms) && typeof x.platformsCheckedAt !== 'string') shapeBad++;
    }
  }
  checkData('P19g', shapeBad === 0,
    `platforms shape: every result/allGenuine entry carries platforms (array|null) + platformsCheckedAt (date|null), values inside the 9-value vocab, date null iff platforms null`);
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
