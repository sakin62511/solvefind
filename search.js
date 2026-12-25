// SolveFind reference search — same logic the site must implement.
// Node-testable: node search.js "Excel formula problem"
// Data: tools.json (array of {name,url,category,sub,free,desc,best,limits,steps,source,checked})
const fs = require('fs');
const TOOLS = JSON.parse(fs.readFileSync(__dirname + '/tools.json', 'utf8'));

const BANGLA_MAP = {
  'এক্সেল':'excel','স্প্রেডশিট':'spreadsheet','ফর্মুলা':'formula','ফরমুলা':'formula',
  'ওয়েবসাইট':'website','সাইট':'website','ভিডিও':'video','এডিট':'edit','এডিটিং':'edit',
  'ডিজাইন':'design','গ্রাফিক':'graphic','গবেষণা':'research','রিসার্চ':'research',
  'সমস্যা':'problem','সাহায্য':'','ছবি':'image','লোগো':'logo','ক্যাপশন':'captions',
  'পেপার':'paper','চার্ট':'chart','ড্যাশবোর্ড':'dashboard','সারাংশ':'summarize',
  'তৈরি':'generate','বানাতে':'build','বানানো':'build','ঠিক':'fix','তথ্য':'data',
  'অনুসন্ধান':'search','লেখা':'writing','কোড':'code','প্রম্পট':'prompt',
  'সাবটাইটেল':'subtitles','থাম্বনেইল':'thumbnail','ব্যাখ্যা':'explain'
};
const STOPWORDS = new Set(['problem','problems','issue','issues','ai','tool','tools','best','help','please','my','the','a','an','for','to','with','how','i','need','want','can','you','me','any','good','top','free','somossha']);
const CAT_KW = {
  excel: ['excel','spreadsheet','sheets','formula','csv','workbook','pivot'],
  website: ['website','web','webpage','wordpress','webflow','html','landing','site'],
  video: ['video','reels','shorts','captions','subtitle','clip','youtube','tiktok'],
  design: ['design','logo','image','photo','graphic','brand','illustration','poster','thumbnail'],
  research: ['research','paper','academic','citation','scholar','survey','literature','study']
};
const SUB_KW = {
  'excel|formula': ['formula','vlookup','sumif'],
  'excel|clean': ['clean','csv','duplicat','messy','organise','organize'],
  'excel|dashboard': ['dashboard','chart','visualization','report','forecast'],
  'excel|automate': ['automat','workflow','repetitiv','sync'],
  'website|build': ['build','builder','create','launch','no-code','no code'],
  'website|fix': ['fix','debug','error','bug','broken','troubleshoot'],
  'website|seo': ['seo','rank','keyword'],
  'website|design': ['design','redesign','mockup','ui','ux'],
  'video|edit': ['edit','cut','trim'],
  'video|captions': ['caption','subtitle','transcript'],
  'video|generate': ['generat','text to video','avatar'],
  'video|repurpose': ['repurpose','clip','viral','podcast'],
  'design|logo': ['logo','brand'],
  'design|image': ['image','illustration','art','generat'],
  'design|social': ['social','instagram','post','thumbnail','poster'],
  'design|photo': ['photo','background','enhanc','upscale'],
  'research|papers': ['paper','literature','citation','academic','scholar'],
  'research|summarize': ['summar','explain','pdf','document'],
  'research|search': ['search','answer','question','evidence'],
  'research|notes': ['note','organis','organize','knowledge']
};
const GENERAL_TAGS = { // extra searchable tags per flagship name (lowercase)
  'chatgpt': ['prompt','chatbot','writing','code','chat','assistant','general'],
  'claude': ['prompt','chatbot','writing','code','chat','assistant','general'],
  'gemini': ['prompt','chatbot','writing','code','chat','assistant','general'],
  'perplexity': ['prompt','search','answer','chat','general'],
  'you.com': ['prompt','search','answer','chat','general'],
  'copilot': ['prompt','code'],
  'notebooklm': ['prompt','notes','pdf']
};
function translateBangla(q) {
  let out = q;
  for (const [bn, en] of Object.entries(BANGLA_MAP)) out = out.split(bn).join(en ? ' ' + en + ' ' : ' ');
  return out;
}
function tokenize(q) {
  const t = translateBangla(q.toLowerCase()).replace(/[^a-z0-9\s]/g, ' ');
  return t.split(/\s+/).filter(w => w && !STOPWORDS.has(w));
}
const PROBLEM_WORDS = ['problem','problems','issue','issues','broken','error','errors','fix','fixing','crash','slow','not working','wrong','help'];
const DEFAULT_SUB_ON_PROBLEM = { website: 'fix', excel: 'formula', video: 'edit', design: 'photo', research: 'search' };
function detectCategory(tokens) {
  let best = null, bestScore = 0;
  for (const [cat, kws] of Object.entries(CAT_KW)) {
    let s = 0;
    for (const tok of tokens) if (kws.some(k => tok === k || tok.includes(k) || k.includes(tok))) s++;
    if (s > bestScore) { bestScore = s; best = cat; }
  }
  return bestScore > 0 ? best : null;
}
function detectSub(cat, tokens, raw) {
  if (!cat) return null;
  let best = null, bestScore = 0;
  for (const [key, kws] of Object.entries(SUB_KW)) {
    const [c, sub] = key.split('|');
    if (c !== cat) continue;
    let s = 0;
    // Single-word keywords: token match (exact or substring).
    for (const tok of tokens) if (kws.some(k => !k.includes(' ') && (tok === k || tok.includes(k) || k.includes(tok)))) s++;
    // Multi-word keywords ('text to video', 'no code') must match as a phrase
    // in the raw query — never as a substring of one token ('video' in
    // 'text to video' used to misroute 'video repurpose' to generate).
    for (const k of kws) if (k.includes(' ') && raw.includes(k)) s++;
    if (s > bestScore) { bestScore = s; best = sub; }
  }
  return bestScore > 0 ? best : null;
}
function search(query, opts = {}) {
  const tokens = tokenize(query);
  const freeOnly = !!opts.freeOnly;
  const cat = detectCategory(tokens);
  let sub = detectSub(cat, tokens, query.toLowerCase());
  if (cat && !sub) {
    const raw = translateBangla(query.toLowerCase());
    if (PROBLEM_WORDS.some(w => raw.includes(w))) sub = DEFAULT_SUB_ON_PROBLEM[cat] || null;
  }
  const wantsFree = query.toLowerCase().includes('free'); // 'free' is a stopword, so tokens never contain it
  const pool = TOOLS.filter(t => !freeOnly || t.free === true);
  const scored = pool.map(t => {
    let s = 0;
    if (cat && t.category === cat) s += 10;
    if (sub && t.sub === sub) s += 8;
    const hay = (t.name + ' ' + t.desc + ' ' + t.best).toLowerCase();
    const tags = GENERAL_TAGS[t.name.toLowerCase()] || [];
    for (const tok of tokens) {
      if (t.name.toLowerCase().includes(tok)) s += 2;
      if (hay.includes(tok)) s += 1;
      if (tags.some(g => g === tok || g.includes(tok) || tok.includes(g))) s += 2;
    }
    // Flagship boost only when the tool already matches the query — otherwise
    // every query (even gibberish or empty) returns the same 5 flagships and
    // the friendly empty state can never appear.
    const base = s;
    if (base > 0 && t.source === 'flagship') s += 5;
    if (wantsFree && t.free === true) s += 1;
    return { t, s };
  });
  scored.sort((a, b) => b.s - a.s || (a.t.source === 'flagship' ? -1 : 1));
  const top = scored.filter(x => x.s > 0).slice(0, 5);
  return { query, tokens, category: cat, sub, results: top.map(x => ({ name: x.t.name, url: x.t.url, category: x.t.category, sub: x.t.sub, free: x.t.free, score: x.s, desc: x.t.desc, checked: x.t.checked })) };
}
if (require.main === module) {
  const q = process.argv.slice(2).join(' ') || 'Excel formula problem';
  const freeOnly = process.argv.includes('--free');
  console.log(JSON.stringify(search(q, { freeOnly }), null, 1));
}
module.exports = { search, tokenize, detectCategory, detectSub };
