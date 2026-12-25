// SolveFind search probes — regression suite for the qualify-rule fix.
// Run: node probe-verify.js
// S01-S12 / BN01-BN10 are the QA probe queries (S06/S07/S12 were the
// fabricated Verified-5 cases). Niche problems = the 20 problems on the
// site (4 sub-intents x 5 categories) — each must return exactly 5.
const { search } = require('./search.js');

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

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
