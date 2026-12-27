// STALE — live website search (solvefind v37) already has background/PDF/CV intents + travel/language/business/email. Do not use for generation; verify against the live export.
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
  'পেপার':'paper','চার্ট':'chart','ড্যাশবোর্ড':'dashboard','সারাংশ':'summarise',
  'তৈরি':'generate','বানাতে':'build','বানানো':'build','ঠিক':'fix','তথ্য':'data',
  'অনুসন্ধান':'search','লেখা':'writing','কোড':'code','প্রম্পট':'prompt',
  'সাবটাইটেল':'subtitles','থাম্বনেইল':'thumbnail','ব্যাখ্যা':'explain',
  'পিডিএফ':'pdf','ব্যাকগ্রাউন্ড':'background','সরানো':'remove',
  'সোশ্যাল':'social','পোস্ট':'post',
  // SF-06 (26 Dec 2026): measured Bangla gaps — 'এসইও' and 'পরিষ্কার' had no
  // mapping, so 'ওয়েবসাইটের এসইও' returned a fill of website tools (no SEO
  // sub-intent) and 'স্প্রেডশিটের ডেটা পরিষ্কার' missed excel|clean entirely.
  // 'অডিও'/'নয়েজ'/'অনুবাদ'/'স্পিচ'/'টেক্সট'/'ডকুমেন্ট' map to the English
  // words so Bangla behaves exactly like English: those intents have no
  // category, so they stay honestly empty (S06/S07/S12), never fabricated.
  'এসইও':'seo','পরিষ্কার':'clean','ডেটা':'data','ডকুমেন্ট':'document',
  'অডিও':'audio','নয়েজ':'noise','অনুবাদ':'translate','স্পিচ':'speech','টেক্সট':'text'
};
const STOPWORDS = new Set(['problem','problems','issue','issues','ai','tool','tools','best','help','please','my','the','a','an','for','to','with','how','i','need','want','can','you','me','any','good','top','free','somossha']);
const CAT_KW = {
  excel: ['excel','spreadsheet','sheets','formula','csv','workbook','pivot','messy','chart','dashboard'],
  website: ['website','web','webpage','wordpress','webflow','html','landing','site','seo'],
  video: ['video','reels','shorts','captions','subtitle','clip','youtube','tiktok','speech','transcribe','transcript'],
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
  // 'audio' stays a captions keyword for real transcription queries
  // (S12b, NOISE2) — but see the 'noise' guard in detectSub: a noise-removal
  // query must never select the captions sub-intent.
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
// Perf P3: hoisted module constants — the per-search Set + flattened tag
// list used to be rebuilt inside nameTagHelpers/isTopical on every call.
const TLD_WORDS = new Set(['com', 'org', 'net', 'io', 'ai', 'co', 'me', 'tv', 'app', 'dev', 'xyz', 'online', 'site', 'info', 'blog', 'pro', 'web']);
const GENERAL_TAG_VALUES = Object.values(GENERAL_TAGS).flat();
// P1-7: the answer size is a parameter, default 5 — if the owner picks
// 10, only this changes (the answer becomes the Verified-10, the
// show-all button appears only when genuine > 10, the expansion still
// renders up to 20). Used everywhere the answer size was a literal 5.
const VERIFIED_COUNT = 5;
const ROMAN_BANGLA_MAP = {
  // Romanised Bangla (SF-15): visitors type Bangla in Latin letters.
  // Applied as whole-word replacement before tokenizing. Words that carry
  // no search meaning map to '' and are dropped; 'somossha' (problem) is
  // the one that matters — it must survive as 'problem' so a bare
  // 'excel somossha' is recognised as an Excel problem, not gibberish.
  'somossha': 'problem', 'somossa': 'problem', 'sommosha': 'problem',
  'amar': 'my', 'amake': 'me', 'amader': 'our', 'tomar': 'your',
  'kaj': 'work', 'korche': '', 'korchena': '', 'korte': 'do', 'korbo': 'do',
  'chai': 'want', 'chaai': 'want', 'hobe': '', 'hocche': '', 'hoche': '',
  'parchi': 'can', 'parchina': 'cannot', 'parina': 'cannot',
  'ekta': 'a', 'kivabe': 'how', 'kothay': 'where', 'kobe': 'when',
  'banate': 'build', 'banano': 'build', 'banabo': 'build',
  'dite': 'give', 'thik': 'fix', 'shikhte': 'learn', 'likhte': 'write',
  'jonno': 'for', 'theke': 'from', 'ache': '',
  'somadhan': 'solution', 'dorkar': 'need',
  'bhalo': 'good', 'kharap': 'bad', 'notun': 'new', 'purono': 'old',
};
function translateBangla(q) {
  let out = q;
  for (const [bn, en] of Object.entries(BANGLA_MAP)) out = out.split(bn).join(en ? ' ' + en + ' ' : ' ');
  // Romanised Bangla: whole-word replacement on the lowercased query.
  const low = out.toLowerCase();
  out = low.replace(/\b[a-z]+\b/g, w => (w in ROMAN_BANGLA_MAP ? (ROMAN_BANGLA_MAP[w] ? ' ' + ROMAN_BANGLA_MAP[w] + ' ' : ' ') : w));
  return out;
}
function tokenize(q) {
  const t = translateBangla(q.toLowerCase()).replace(/[^a-z0-9\s]/g, ' ');
  return t.split(/\s+/).filter(w => w && !STOPWORDS.has(w));
}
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
    // SF-07 (26 Dec 2026): 'audio' is a captions keyword, so without this
    // guard 'remove noise from video audio' selected video|captions and
    // returned caption tools as GENUINE matches — a noise problem is not a
    // captions problem. Noise queries leave the sub-intent undetected and
    // fall to honest same-category fill (NOISE1). 'transcribe'/'speech'
    // still route real speech-to-text queries (S12b, NOISE2).
    if (key === 'video|captions' && tokens.some(t => t.includes('noise'))) continue;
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
// Qualification — two tiers (SF-04).
// Tier 1 (GENUINE): the tool genuinely matches the query —
//   (a) its category AND sub-intent match the detected ones, or
//   (b) a query token matches its name or general tags, with the same
//       corroboration rule as before (a bare generic verb must not drag in
//       an unrelated tool — 'remove' alone must not qualify Remove.bg).
// Tier 2 (FILL): only when fewer than 5 genuine tools exist, the best
//   remaining tools from the SAME category fill the Verified-5 — and the
//   result reports genuineCount/filledCount so the UI can say so honestly
//   ("3 exact matches + 2 related Excel tools") instead of pretending all
//   5 are exact matches. Fill never happens without a detected category,
//   so S06/S07/S12 stay honestly empty.
// Description/best-only matches are scored for ranking but never qualify
// on their own — that weak match fabricated results like Remove.bg for
// 'remove noise from audio' (S06).
// A tool qualifies if ANY of:
//  (a) its category is the query's detected category AND its sub-intent
//      matches the detected sub-intent, or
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
    GENERAL_TAG_VALUES.some(g => g === tok);
}
function nameTagHelpers(t) {
  const tags = GENERAL_TAGS[t.name.toLowerCase()] || [];
  // Name words, minus TLD/domain fragments: 'Nano Banana.org' split into
  // ['nano','banana','org'], and 'org' prefix-matched the token 'organize',
  // which fabricated a genuine match for 'organize my notes'. A domain
  // suffix is not a word in the tool's name. 'web' is excluded too (S-P3):
  // the 3-letter token 'web' used to match 'website' in 'Deepfakes Web'.
  const nameWords = t.name.toLowerCase().split(/[^a-z0-9]+/).filter(w => w && !TLD_WORDS.has(w));
  // S-P9: a name word only matches exactly, or as a PREFIX of the token
  // (token starts with the name word) — both sides at least 4 chars.
  // The old w.startsWith(tok) branch let 'canva' match 'canvas' in
  // 'Content Canvas' (a false positive) and let 'web' match 'website'.
  const nameHas = tok => nameWords.some(w => w === tok || (w.length >= 4 && tok.length >= 4 && tok.startsWith(w)));
  const tagHas = tok => tags.some(g => g === tok);
  return { nameHas, tagHas };
}
function isGenuine(t, tokens, cat, sub) {
  // S-P5: a noise-removal query is never a genuine match for a tool that
  // does not itself do noise work. No noise tool exists in the catalog
  // today, so this yields the honest empty state; it self-heals if one
  // is ever catalogued. Checked FIRST so the S-P10 bare-category rule
  // below cannot resurrect noise queries as video tools.
  if (tokens.some(tok => tok.includes('noise')) && !(((t.desc || '') + ' ' + (t.best || '')).toLowerCase().includes('noise'))) return false;
  // S-P10: bare category query (no sub-intent) — category match alone is
  // genuine. The fill tier disappears for bare queries; ranking is purely
  // by score (GPTExcel #1 for bare 'Excel', Perplexity #1 for 'research').
  if (cat && !sub && t.category === cat) return true;
  if (cat && sub && t.category === cat && t.sub === sub) return true;
  const { nameHas, tagHas } = nameTagHelpers(t);
  if (tokens.some(tagHas)) return true;
  if (tokens.some(nameHas)) {
    const topical = tokens.filter(isTopical);
    if (topical.length === 0) return true;
    if (topical.some(tok => nameHas(tok) || tagHas(tok))) return true;
  }
  return false;
}
// REVERTED SF-14 (owner 26 Dec: "আগের মতো করো — সরাসরি result দেখাবে"):
// "এক্সেল সমস্যা" was only an example, never a spec. Bare category
// queries go back to the pre-89981c4 behaviour: default to the category's
// default sub-intent and return its Verified-5 directly (Excel → formula).
// SUB_CHOICES is kept only as data (niche labels reference the examples);
// the choice screen no longer triggers.
const PROBLEM_WORDS = ['problem','problems','issue','issues','broken','error','errors','fix','fixing','crash','slow','not working','wrong','help'];
const DEFAULT_SUB_ON_PROBLEM = { website: 'fix', excel: 'formula', video: 'edit', design: 'photo', research: 'search' };
const SUB_CHOICES = {
  excel: [
    { sub: 'formula', label: 'Write a formula', example: 'Excel formula problem' },
    { sub: 'clean', label: 'Clean messy data', example: 'Clean messy data' },
    { sub: 'dashboard', label: 'Charts & dashboards', example: 'Excel dashboard chart' },
    { sub: 'automate', label: 'Automate repetitive work', example: 'automate repetitive Excel work' },
  ],
  website: [
    { sub: 'build', label: 'Build a website', example: 'build a website' },
    { sub: 'fix', label: 'Fix my website', example: 'fix my broken website' },
    { sub: 'seo', label: 'SEO & ranking', example: 'website SEO ranking' },
    { sub: 'design', label: 'Design / redesign', example: 'redesign my website' },
  ],
  video: [
    { sub: 'edit', label: 'Edit a video', example: 'edit a video' },
    { sub: 'captions', label: 'Captions & subtitles', example: 'add captions to video' },
    { sub: 'generate', label: 'Generate a video', example: 'generate video from text' },
    { sub: 'repurpose', label: 'Repurpose into clips', example: 'repurpose video into clips' },
  ],
  design: [
    { sub: 'logo', label: 'Make a logo', example: 'make a logo' },
    { sub: 'image', label: 'Generate an image', example: 'generate an image' },
    { sub: 'social', label: 'Social media design', example: 'design social media post' },
    { sub: 'photo', label: 'Edit a photo', example: 'remove background from photo' },
  ],
  research: [
    { sub: 'papers', label: 'Find research papers', example: 'find research papers' },
    { sub: 'summarize', label: 'Summarise a document', example: 'summarize a pdf' },
    { sub: 'search', label: 'Search with sources', example: 'search for answers' },
    { sub: 'notes', label: 'Organise my notes', example: 'organize my notes' },
  ],
};
// Shareable answer link (26 Dec 2026, "Verified-5 Live" rebuild): the
// answer is the distributable asset — every Verified-5 gets a public URL
// (?q=<query>) that re-runs the same search on load. Pure function, so
// the probe suite can verify the round-trip without a browser.
function answerLink(query, base) {
  const b = String(base == null ? '' : base).replace(/[?#].*$/, '');
  return (b.endsWith('/') ? b : b + '/') + '?q=' + encodeURIComponent(query);
}
function search(query, opts = {}) {
  const tokens = tokenize(query);
  const freeOnly = !!opts.freeOnly;
  const cat = detectCategory(tokens);
  let sub = detectSub(cat, tokens, query.toLowerCase());
  // Bare category query ("Excel problem", "video problem", "excel somossha"):
  // default to the category's default sub-intent (pre-89981c4 behaviour,
  // restored per owner decision 26 Dec) and return its Verified-5 directly.
  if (cat && !sub) {
    const raw = translateBangla(query.toLowerCase());
    if (PROBLEM_WORDS.some(w => raw.includes(w))) sub = DEFAULT_SUB_ON_PROBLEM[cat] || null;
  }
  const wantsFree = query.toLowerCase().includes('free'); // 'free' is a stopword, so tokens never contain it
  // SF-01: only verified tools may appear in a Verified-5. A tool whose
  // stored status is not 200 and which no browser fetch proved alive
  // carries verified === false and is excluded here (it stays in the
  // catalog file for browse views, but never badged, never in a Verified-5).
  const pool = TOOLS.filter(t => t.verified !== false && (!freeOnly || t.free === true));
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
  // Tier 1 first (genuine matches), then same-category fill only when fewer
  // than 5 genuine tools exist. Fill never runs without a detected
  // category, so nonsense / no-match queries stay honestly empty.
  const genuine = scored.filter(x => isGenuine(x.t, tokens, cat, sub));
  let top = genuine.slice(0, VERIFIED_COUNT);
  let filled = [];
  if (top.length < VERIFIED_COUNT && cat) {
    const inTop = new Set(top.map(x => x.t.url));
    filled = scored.filter(x => x.t.category === cat && !inTop.has(x.t.url)).slice(0, VERIFIED_COUNT - top.length);
    top = top.concat(filled);
  }
  // S-P4: no genuine tool at all means no answer — never present 5 fill
  // tools as a Verified-5 for a problem nothing genuinely solves
  // ('data' / 'data recovery' used to return 5 Excel fill tools).
  if (genuine.length === 0) {
    return { query, tokens, category: cat, sub, ambiguous: false, count: 0, total: VERIFIED_COUNT,
             genuineCount: 0, filledCount: 0, results: [], allGenuine: [] };
  }
  // S-P11: one Verified-5, one hostname — drop later duplicates of a host
  // already used (www. normalised), backfilling from the same category so
  // the five stay five ('website problem' had github.com twice).
  const genuineUrls = new Set(genuine.map(x => x.t.url));
  {
    const hostOf = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch (e) { return u; } };
    const seenHosts = new Set();
    const deduped = [];
    for (const x of top) { const h = hostOf(x.t.url); if (seenHosts.has(h)) continue; seenHosts.add(h); deduped.push(x); }
    if (deduped.length < VERIFIED_COUNT && cat) {
      const usedUrls = new Set(deduped.map(x => x.t.url));
      for (const x of scored) {
        if (deduped.length >= VERIFIED_COUNT) break;
        if (x.t.category !== cat || usedUrls.has(x.t.url) || seenHosts.has(hostOf(x.t.url))) continue;
        usedUrls.add(x.t.url); seenHosts.add(hostOf(x.t.url)); deduped.push(x);
      }
    }
    top = deduped;
  }
  // P1-7: the full deduped genuine list in rank order — the "Show all
  // verified matches" expansion. Same host rule as S-P11, WITHOUT fill
  // backfill and WITHOUT the S-P11 backfill tools (those are fill, not
  // genuine). `top` above is untouched, so the Verified-5 and its order
  // are byte-identical to before. allGenuine is never re-sorted by votes.
  const genuineDeduped = [];
  {
    const hostOf = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch (e) { return u; } };
    const seenHosts = new Set();
    for (const x of genuine) { const h = hostOf(x.t.url); if (seenHosts.has(h)) continue; seenHosts.add(h); genuineDeduped.push(x); }
  }
  const allGenuine = genuineDeduped.map(x => ({ name: x.t.name, url: x.t.url, category: x.t.category, sub: x.t.sub, free: x.t.free, score: x.s, desc: x.t.desc, checked: x.t.checked, verified: x.t.verified !== false, genuine: true, platforms: x.t.platforms || null, platformsCheckedAt: x.t.platformsCheckedAt || null }));
  const genuineCount = top.filter(x => genuineUrls.has(x.t.url)).length;
  // P1-6: per-result genuine flag so the comparison view can mark filled
  // ("related") slots without guessing from position — under Most-voted
  // sort the fill rows move. Additive only: no change to results, count,
  // genuineCount, filledCount, or ranking. (Live port mirrors this.)
  let results = top.map(x => ({ name: x.t.name, url: x.t.url, category: x.t.category, sub: x.t.sub, free: x.t.free, score: x.s, desc: x.t.desc, checked: x.t.checked, verified: x.t.verified !== false, genuine: genuineUrls.has(x.t.url), platforms: x.t.platforms || null, platformsCheckedAt: x.t.platformsCheckedAt || null }));
  // SF-13: community votes (optional voteStore from votes.js). Votes never
  // change WHICH 5 tools are shown — 'most-voted' only re-ranks the same 5,
  // and the Community pick badge goes to the top-voted result when any
  // votes exist (ties keep Best-match order).
  // P0-4: ranking is by the Wilson lower bound (voteStore.wilson), not the
  // raw count — one vote can never crown a tool. Display stays raw.
  const voteStore = opts.voteStore || null;
  if (voteStore) {
    const wilsonOf = voteStore.wilson
      ? (u => voteStore.wilson(u))
      : (u => voteStore.count(u));
    results.forEach(r => { r.votes = voteStore.count(r.url); });
    const voted = results.filter(r => r.votes > 0);
    if (voted.length) {
      const pick = voted.reduce((a, b) => (wilsonOf(b.url) > wilsonOf(a.url) ? b : a), voted[0]);
      pick.communityPick = true;
    }
    if (opts.sort === 'most-voted') {
      results = results.map((r, i) => ({ r, i }))
        .sort((a, b) => wilsonOf(b.r.url) - wilsonOf(a.r.url) || a.i - b.i)
        .map(x => x.r);
    }
  }
  return { query, tokens, category: cat, sub, ambiguous: false, count: results.length, total: VERIFIED_COUNT,
           genuineCount, filledCount: top.length - genuineCount,
           results, allGenuine };
}
// P1-9 platform filter — post-filter on a search() result, same shape
// as the live artifact's applyPriceFilter pattern: it filters BOTH
// r.results and r.allGenuine by the same rule and recomputes count +
// genuineCount/filledCount from the filtered rows (so the whybox stays
// honest about how many Related slots survive the filter). A tool
// matches iff its platforms array includes any selected value; null
// (not yet read) never matches. Empty selection returns the result
// unchanged. Pure function — no re-run of search(), no ranking change,
// never adds a tool to the Verified-5.
function applyPlatformFilter(r, selected) {
  if (!selected || !selected.length) return r;
  const keep = t => Array.isArray(t.platforms) && selected.some(v => t.platforms.includes(v));
  const keepResults = (r.results || []).filter(keep);
  const keepGenuine = (r.allGenuine || []).filter(keep);
  const fill = keepResults.filter(t => t.genuine === false).length;
  return Object.assign({}, r, {
    results: keepResults, count: keepResults.length, allGenuine: keepGenuine,
    genuineCount: keepResults.length - fill, filledCount: fill,
  });
}
if (require.main === module) {
  const q = process.argv.slice(2).join(' ') || 'Excel formula problem';
  const freeOnly = process.argv.includes('--free');
  console.log(JSON.stringify(search(q, { freeOnly }), null, 1));
}
module.exports = { search, tokenize, detectCategory, detectSub, isGenuine, SUB_CHOICES, answerLink, applyPlatformFilter };
