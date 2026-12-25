// SolveFind search probes — regression suite for the qualify-rule fix.
// Run: node probe-verify.js
// S01-S12 / BN01-BN10 are the QA probe queries (S06/S07/S12 were the
// fabricated Verified-5 cases). Niche problems = the 20 problems on the
// site (4 sub-intents x 5 categories) — each must return exactly 5.
const { search } = require('./search.js');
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
check('S06', 'remove noise from audio', empty); // was: Remove.bg, Timebolt, Gling, AskYourPDF, Inciteful
check('S07', 'translate document', empty); // only translators in catalog: AI Excel Translator, Veed.io — neither matches by name/category
check('S08', 'make a presentation', (r, names) => r.count === 5 && r.category === 'design' && r.sub === 'social' && names[0] === 'Canva');
check('S09', 'remove background from photo', (r) => allSub('design', 'photo')(r) && r.results.some(x => x.name === 'Remove.bg'));
check('S10', 'find research papers', nSub(5, 'research', 'papers'));
check('S11', 'automate repetitive Excel work', nSub(5, 'excel', 'automate'));
check('S12', 'speech to text transcribe audio', empty); // no transcription tools in catalog — stay honest-empty
// S08 variants
check('S08b', 'make slides for a talk', (r, names) => r.count === 5 && r.category === 'design' && r.sub === 'social' && names[0] === 'Canva');
check('S08c', 'create a deck', (r, names) => r.count === 5 && r.category === 'design' && r.sub === 'social' && names[0] === 'Canva');
// S04 variant
check('S04b', 'ask questions from a pdf', (r) => r.count === 5 && r.category === 'research');
// mapping fires only with a video token — 'transcribe my video' routes to captions
check('S12b', 'transcribe my video', nSub(5, 'video', 'captions'));
// SF-07 (26 Dec 2026): 'audio' no longer qualifies caption tools — a noise
// problem must not return a caption Verified-5. The sub-intent stays
// undetected (honest same-category fill); real speech-to-text still routes.
check('NOISE1', 'remove noise from video audio', (r) => r.count === 5 && r.category === 'video' && r.sub === null);
check('NOISE2', 'speech to text from my video', nSub(5, 'video', 'captions'));
// pure name lookup still works
check('NAME1', 'canva', (r, names) => r.count >= 1 && names[0] === 'Canva');
check('NAME2', 'chatgpt', (r, names) => r.count >= 1 && names[0] === 'ChatGPT');
// site example chip: prompt help routes to the general AI assistants
check('CHIP1', 'prompt engineering problem', (r, names) => r.count === 5 && names.includes('ChatGPT') && names.includes('Claude'));
check('DOC1', 'summarize a document', nSub(5, 'research', 'summarize'));

// --- BN01-BN10 (Bangla QA probes) ---
check('BN01', 'এক্সেল ফর্মুলা সমস্যা', nSub(5, 'excel', 'formula'));
check('BN02', 'ছবির ব্যাকগ্রাউন্ড সরানো', (r) => allSub('design', 'photo')(r) && r.results.some(x => x.name === 'Remove.bg'));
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
// Audio / translate intents have no category: Bangla must stay honestly
// empty exactly like the English S06/S07 probes, never fabricated.
check('BN13', 'অডিও থেকে নয়েজ সরাতে চাই', empty);
check('BN14', 'ডকুমেন্ট অনুবাদ করতে চাই', empty);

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
check('SF04b', 'automate repetitive Excel work', (r) => r.count === 5 && r.genuineCount === 5 && r.filledCount === 0 &&
  ['Coefficient', 'Numerous.ai'].every(n => r.results.slice(0, 2).map(x => x.name).includes(n)));
// Note on SF04b: only 2 excel|automate tools exist, but the other 3 slots
// are genuine too — AI Excel Translator / Excel Master / Excelformularizer
// are Excel tools whose NAMES contain the topical token 'excel', so they
// qualify by the name path, not by category fill. The 2 automate tools
// still lead (sub-intent bonus).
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
  checkData('SF19b', r2.count >= 1 && r2.results.every(x => x.free === true),
    `freeOnly logo: n=${r2.count}, all free=${r2.results.every(x => x.free === true)}`);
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
{
  const store = createVoteStore(baseFromVotesJson(TOOLS, VOTES));
  checkData('SF13a', store.totalVotes() === 0 && VOTES.tools.length === TOOLS.length && VOTES.tools.every(v => v === 0),
    `votes.json seed honest: ${VOTES.tools.length} entries, all zero, totalVotes=${store.totalVotes()}`);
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

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
