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
  'সাবটাইটেল':'subtitles','থাম্বনেইল':'thumbnail','ব্যাখ্যা':'explain',
  'পিডিএফ':'pdf','ব্যাকগ্রাউন্ড':'background','সরানো':'remove',
  'সোশ্যাল':'social','পোস্ট':'post'
};
const STOPWORDS = new Set(['problem','problems','issue','issues','ai','tool','tools','best','help','please','my','the','a','an','for','to','with','how','i','need','want','can','you','me','any','good','top','free','somossha']);
const CAT_KW = {
  excel: ['excel','spreadsheet','sheets','formula','csv','workbook','pivot','data','chart','dashboard'],
  website: ['website','web','webpage','wordpress','webflow','html','landing','site','seo'],
  video: ['video','reels','shorts','captions','subtitle','clip','youtube','tiktok'],
  design: ['design','logo','image','photo','graphic','brand','illustration','poster','thumbnail','background','presentation','slides','deck'],
  research: ['research','paper','academic','citation','scholar','survey','literature','study','pdf','note','summar','search']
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
  'video|captions': ['caption','subtitle','transcript','transcribe','speech','audio'],
  'video|generate': ['generat','text to video','avatar'],
  'video|repurpose': ['repurpose','clip','viral','podcast'],
  'design|logo': ['logo','brand'],
  'design|image': ['image','illustration','art','generat'],
  'design|social': ['social','instagram','post','thumbnail','poster','presentation','slides','deck','slide'],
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
  'notebooklm': ['prompt','notes','pdf'],
  // Canva is the presentation/slides tool — its one-line description only
  // says 'presentations' once, so slides/deck queries need the tag to lead.
  'canva': ['presentation','slides','deck','slide']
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
// Token/keyword match: exact, or a PREFIX match (plurals/compounds like
// 'papers' ~ 'paper', 'summarize' ~ 'summar'). Substring-anywhere matching
// misrouted badly: 'research' contains 'search', 'sit' matched 'site',
// 'build' matched 'ui', 'transcribe' matched 'transcript', and
// 'transcribe' matched the name fragment 'scribe' (S12).
function matchToken(tok, kw) {
  if (tok === kw) return true;
  if (kw.length >= 3 && tok.startsWith(kw)) return true;
  if (tok.length >= 4 && kw.startsWith(tok)) return true;
  return false;
}
function detectCategory(tokens) {
  let best = null, bestScore = 0;
  for (const [cat, kws] of Object.entries(CAT_KW)) {
    let s = 0;
    for (const tok of tokens) if (kws.some(k => matchToken(tok, k))) s++;
    if (s > bestScore) { bestScore = s; best = cat; }
  }
  return bestScore > 0 ? best : null;
}
function detectSub(cat, tokens, raw) {
  if (!cat) return null;
  // The category's own name word ('research', 'video', 'excel') names the
  // category, not a sub-intent — it must not drive sub detection. Only the
  // bare name words are skipped; real intent words that also sit in CAT_KW
  // ('pdf', 'logo', 'background', 'captions') still count toward the sub.
  const CAT_NAME_WORDS = { excel: ['excel'], website: ['website', 'web', 'site'], video: ['video'], design: ['design'], research: ['research'] };
  const nameWords = new Set(CAT_NAME_WORDS[cat] || []);
  const subTokens = tokens.filter(t => !nameWords.has(t));
  let best = null, bestScore = 0, bestKwLen = 0;
  for (const [key, kws] of Object.entries(SUB_KW)) {
    const [c, sub] = key.split('|');
    if (c !== cat) continue;
    let s = 0, maxLen = 0;
    // Exact keyword match counts double — a generic verb's substring match
    // ('generate' ~ 'generat') must not beat an exact intent word
    // ('logo' for the logo sub-intent, BN05).
    for (const tok of subTokens) {
      for (const k of kws) {
        if (k.includes(' ')) continue;
        if (tok === k) { s += 2; if (k.length > maxLen) maxLen = k.length; }
        else if (matchToken(tok, k)) { s += 1; if (k.length > maxLen) maxLen = k.length; }
      }
    }
    // Multi-word keywords ('text to video', 'no code') must match as a phrase
    // in the raw query — never as a substring of one token ('video' in
    // 'text to video' used to misroute 'video repurpose' to generate).
    for (const k of kws) if (k.includes(' ') && raw.includes(k)) { s += 2; if (k.length > maxLen) maxLen = k.length; }
    // On a tie, the sub-intent whose matched keyword is longest (most
    // specific) wins — e.g. 'background' (photo) beats 'image' (image)
    // for 'ছবির ব্যাকগ্রাউন্ড সরানো' (BN02).
    if (s > bestScore || (s === bestScore && s > 0 && maxLen > bestKwLen)) { bestScore = s; best = sub; bestKwLen = maxLen; }
  }
  return bestScore > 0 ? best : null;
}
// Qualification: a tool may only appear in the Verified-5 if it genuinely
// matches the query. Description/best-only matches do NOT qualify — that
// weak match is what fabricated results like Remove.bg for
// 'remove noise from audio' (S06), AskYourPDF for 'translate document'
// (S07) and Sora for 'speech to text transcribe audio' (S12).
// A tool qualifies if ANY of:
//  (a) its category is the query's detected category, or
//  (b) its name contains a query token, corroborated by a topical token, or
//  (c) one of its general tags matches a query token.
// For (b): a bare generic verb must not drag in an unrelated tool —
// 'remove' alone must not qualify Remove.bg for an audio query. So a name
// match only qualifies when the query has no topical token at all (a pure
// name lookup like 'canva') or the tool also matches a topical token
// (a known single-word category/sub keyword, or a general tag)
// in its name or tags.
const SINGLE_KW = [...Object.values(CAT_KW).flat(), ...Object.values(SUB_KW).flat()].filter(k => !k.includes(' '));
function isTopical(tok) {
  return SINGLE_KW.some(k => matchToken(tok, k)) ||
    Object.values(GENERAL_TAGS).flat().some(g => g === tok);
}
function qualifies(t, tokens, cat) {
  if (cat && t.category === cat) return true;
  const tags = GENERAL_TAGS[t.name.toLowerCase()] || [];
  const nameWords = t.name.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
  // Substring matches only count when both sides are at least 3 chars and
  // share a PREFIX — a 1-2 letter name fragment ('io' in Veed.io, 'a' in
  // Make-A-Video, 'r'/'o'/'b' in R.O.B.) matched almost every query and
  // fabricated results for nonsense queries like 'asdfghjkl' (X01), and
  // a suffix match ('transcribe' ~ 'scribe') fabricated S12.
  const nameHas = tok => nameWords.some(w => w === tok || (w.length >= 3 && tok.length >= 3 && (w.startsWith(tok) || tok.startsWith(w))));
  const tagHas = tok => tags.some(g => g === tok);
  if (tokens.some(tagHas)) return true;
  if (tokens.some(nameHas)) {
    const topical = tokens.filter(isTopical);
    if (topical.length === 0) return true;
    if (topical.some(tok => nameHas(tok) || tagHas(tok))) return true;
  }
  return false;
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
  const scored = pool.map((t, idx) => {
    let s = 0;
    if (cat && t.category === cat) s += 10;
    if (sub && t.sub === sub) s += 8;
    // The name is scored separately (+2 below), so it is NOT part of `hay`
    // — otherwise a token in the name counted twice and a generic verb
    // embedded in a name ('create' in VistaCreate) outranked the genuinely
    // best tool for 'create a deck' (S08c, Canva-led).
    const hay = (t.desc + ' ' + t.best).toLowerCase();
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
    return { t, s, idx };
  });
  // Deterministic order: score desc, flagship first on ties, then catalog
  // order. (The old comparator returned -1 whenever `a` was a flagship,
  // which is non-transitive and shuffled equal-score tools arbitrarily.)
  scored.sort((a, b) => b.s - a.s || ((b.t.source === 'flagship') - (a.t.source === 'flagship')) || (a.idx - b.idx));
  // Only genuinely qualifying tools may appear — description-only matches
  // are scored for ranking but never qualify on their own.
  const top = scored.filter(x => qualifies(x.t, tokens, cat)).slice(0, 5);
  return { query, tokens, category: cat, sub, count: top.length, total: 5, results: top.map(x => ({ name: x.t.name, url: x.t.url, category: x.t.category, sub: x.t.sub, free: x.t.free, score: x.s, desc: x.t.desc, checked: x.t.checked })) };
}
if (require.main === module) {
  const q = process.argv.slice(2).join(' ') || 'Excel formula problem';
  const freeOnly = process.argv.includes('--free');
  console.log(JSON.stringify(search(q, { freeOnly }), null, 1));
}
module.exports = { search, tokenize, detectCategory, detectSub };
