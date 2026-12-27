// SolveFind MCP server — core logic (pure, no I/O).
// P2-16 (beat-taaft/p2-16-mcp-server-impl.md §4).
// READ-ONLY: search + read tools only. No vote, no save, no report, no
// admin, no write of any kind exists in this file.
//
// Search algorithm: a faithful port of the website's reference search
// (repo search.js — same tokenize / detectCategory / detectSub /
// isGenuine / scoring / fill / host-dedupe), operating on the
// verified-tools.json snapshot instead of tools.json, so the Verified-5
// the MCP server returns is the same Verified-5 the website returns.
// EXTENSION vs search.js: the 4 P0-1 categories (travel, language,
// business, email) + 3 new subs (design|background, business|resume,
// research|pdf) are routed here per beat-taaft/p0-taxonomy-decisions.md.
// The repo search.js does not route them yet, so for those problems the
// MCP server is the first surface with working routing; the scoring and
// qualification rules are unchanged.
// DELIBERATE DIFFERENCE vs search.js: free_only here means "fresh free
// badge" (free === true AND _free_fresh), per the brief §4 + P0-3 stale
// rule. search.js filters on free === true alone; the MCP server
// additionally excludes the 5 stale-free tools (no pricingCheckedAt).
//
// Snapshot entries carry internal ranking inputs (_best, _source,
// _free_fresh). serializeTool() strips them: every MCP response carries
// exactly the §4 tool-object shape — never a vote count, never an
// unverified tool, never an invented description.

export const SERVER_NAME = 'solvefind-mcp';
export const SERVER_VERSION = '1.0.0';
export const PROTOCOL_VERSION = '2025-06-18';
export const SNAPSHOT_URL =
  'https://raw.githubusercontent.com/sakin62511/solvefind/main/verified-tools.json';
export const RATE_LIMIT_PER_MINUTE = 30;
export const RATE_LIMIT_PER_DAY = 1000;

// ---------------------------------------------------------------- search
const BANGLA_MAP = {
  'এক্সেল': 'excel', 'স্প্রেডশিট': 'spreadsheet', 'ফর্মুলা': 'formula', 'ফরমুলা': 'formula',
  'ওয়েবসাইট': 'website', 'সাইট': 'website', 'ভিডিও': 'video', 'এডিট': 'edit', 'এডিটিং': 'edit',
  'ডিজাইন': 'design', 'গ্রাফিক': 'graphic', 'গবেষণা': 'research', 'রিসার্চ': 'research',
  'সমস্যা': 'problem', 'সাহায্য': '', 'ছবি': 'image', 'লোগো': 'logo', 'ক্যাপশন': 'captions',
  'পেপার': 'paper', 'চার্ট': 'chart', 'ড্যাশবোর্ড': 'dashboard', 'সারাংশ': 'summarise',
  'তৈরি': 'generate', 'বানাতে': 'build', 'বানানো': 'build', 'ঠিক': 'fix', 'তথ্য': 'data',
  'অনুসন্ধান': 'search', 'লেখা': 'writing', 'কোড': 'code', 'প্রম্পট': 'prompt',
  'সাবটাইটেল': 'subtitles', 'থাম্বনেইল': 'thumbnail', 'ব্যাখ্যা': 'explain',
  'পিডিএফ': 'pdf', 'ব্যাকগ্রাউন্ড': 'background', 'সরানো': 'remove',
  'সোশ্যাল': 'social', 'পোস্ট': 'post',
  'এসইও': 'seo', 'পরিষ্কার': 'clean', 'ডেটা': 'data', 'ডকুমেন্ট': 'document',
  'অডিও': 'audio', 'নয়েজ': 'noise', 'অনুবাদ': 'translate', 'স্পিচ': 'speech', 'টেক্সট': 'text',
};
const STOPWORDS = new Set(['problem', 'problems', 'issue', 'issues', 'ai', 'tool', 'tools', 'best', 'help', 'please', 'my', 'the', 'a', 'an', 'for', 'to', 'with', 'how', 'i', 'need', 'want', 'can', 'you', 'me', 'any', 'good', 'top', 'free', 'somossha']);
const CAT_KW = {
  excel: ['excel', 'spreadsheet', 'sheets', 'formula', 'csv', 'workbook', 'pivot', 'messy', 'chart', 'dashboard'],
  website: ['website', 'web', 'webpage', 'wordpress', 'webflow', 'html', 'landing', 'site', 'seo'],
  video: ['video', 'reels', 'shorts', 'captions', 'subtitle', 'clip', 'youtube', 'tiktok', 'speech', 'transcribe', 'transcript'],
  design: ['design', 'logo', 'image', 'photo', 'graphic', 'brand', 'illustration', 'poster', 'thumbnail', 'background', 'presentation', 'slides', 'deck'],
  research: ['research', 'paper', 'academic', 'citation', 'scholar', 'survey', 'literature', 'study', 'pdf', 'note', 'summar', 'search'],
  // P0-1 categories (taxonomy-decisions.md): the problem names the category.
  travel: ['trip', 'travel', 'itinerary', 'vacation', 'holiday', 'journey', 'tour'],
  language: ['language', 'learn', 'spanish', 'french', 'duolingo', 'speak', 'vocabulary'],
  business: ['crm', 'customer', 'sales', 'pipeline', 'client', 'resume', 'cv', 'business'],
  email: ['email', 'mail', 'inbox', 'newsletter'],
};
const SUB_KW = {
  'excel|formula': ['formula', 'vlookup', 'sumif'],
  'excel|clean': ['clean', 'csv', 'duplicat', 'messy', 'organise', 'organize'],
  'excel|dashboard': ['dashboard', 'chart', 'visualization', 'report', 'forecast'],
  'excel|automate': ['automat', 'workflow', 'repetitiv', 'sync'],
  'website|build': ['build', 'builder', 'create', 'launch', 'no-code', 'no code'],
  'website|fix': ['fix', 'debug', 'error', 'bug', 'broken', 'troubleshoot'],
  'website|seo': ['seo', 'rank', 'keyword'],
  'website|design': ['design', 'redesign', 'mockup', 'ui', 'ux'],
  'video|edit': ['edit', 'cut', 'trim'],
  'video|captions': ['caption', 'subtitle', 'transcript', 'transcribe', 'speech', 'audio'],
  'video|generate': ['generat', 'text to video', 'avatar'],
  'video|repurpose': ['repurpose', 'clip', 'viral', 'podcast'],
  'design|logo': ['logo', 'brand'],
  'design|image': ['image', 'illustration', 'art', 'generat'],
  'design|social': ['social', 'instagram', 'post', 'thumbnail', 'poster', 'presentation', 'slides', 'deck', 'slide'],
  'design|photo': ['photo', 'background', 'enhanc', 'upscale'],
  'design|background': ['background', 'remove background'],
  'research|papers': ['paper', 'literature', 'citation', 'academic', 'scholar'],
  'research|summarize': ['summar', 'explain', 'pdf', 'document'],
  'research|search': ['search', 'answer', 'question', 'evidence'],
  'research|notes': ['note', 'organis', 'organize', 'knowledge'],
  'research|pdf': ['pdf', 'compress', 'merge', 'convert'],
  'travel|trip-planning': ['trip', 'travel', 'itinerary', 'vacation', 'holiday', 'plan', 'journey'],
  'language|learn': ['learn', 'language', 'speak', 'practice', 'spanish', 'french'],
  'business|crm': ['crm', 'customer', 'sales', 'pipeline', 'client'],
  'business|resume': ['resume', 'cv', 'curriculum'],
  'email|automation': ['automat', 'email', 'newsletter', 'inbox', 'workflow'],
};
const GENERAL_TAGS = {
  'chatgpt': ['prompt', 'chatbot', 'writing', 'code', 'chat', 'assistant', 'general'],
  'claude': ['prompt', 'chatbot', 'writing', 'code', 'chat', 'assistant', 'general'],
  'gemini': ['prompt', 'chatbot', 'writing', 'code', 'chat', 'assistant', 'general'],
  'perplexity': ['prompt', 'search', 'answer', 'chat', 'general'],
  'you.com': ['prompt', 'search', 'answer', 'chat', 'general'],
  'copilot': ['prompt', 'code'],
  'notebooklm': ['prompt', 'notes', 'pdf'],
  'canva': ['presentation', 'slides', 'deck', 'slide'],
};
const TLD_WORDS = new Set(['com', 'org', 'net', 'io', 'ai', 'co', 'me', 'tv', 'app', 'dev', 'xyz', 'online', 'site', 'info', 'blog', 'pro', 'web']);
const GENERAL_TAG_VALUES = Object.values(GENERAL_TAGS).flat();
const ROMAN_BANGLA_MAP = {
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
const PROBLEM_WORDS = ['problem', 'problems', 'issue', 'issues', 'broken', 'error', 'errors', 'fix', 'fixing', 'crash', 'slow', 'not working', 'wrong', 'help'];
const DEFAULT_SUB_ON_PROBLEM = {
  website: 'fix', excel: 'formula', video: 'edit', design: 'photo', research: 'search',
  travel: 'trip-planning', language: 'learn', business: 'crm', email: 'automation',
};

function translateBangla(q) {
  let out = q;
  for (const [bn, en] of Object.entries(BANGLA_MAP)) out = out.split(bn).join(en ? ' ' + en + ' ' : ' ');
  const low = out.toLowerCase();
  out = low.replace(/\b[a-z]+\b/g, w => (w in ROMAN_BANGLA_MAP ? (ROMAN_BANGLA_MAP[w] ? ' ' + ROMAN_BANGLA_MAP[w] + ' ' : ' ') : w));
  return out;
}
function tokenize(q) {
  const t = translateBangla(q.toLowerCase()).replace(/[^a-z0-9\s]/g, ' ');
  return t.split(/\s+/).filter(w => w && !STOPWORDS.has(w));
}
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
  const CAT_NAME_WORDS = {
    excel: ['excel'], website: ['website', 'web', 'site'], video: ['video'],
    design: ['design'], research: ['research'],
    travel: ['travel', 'trip'], language: ['language'], business: ['business'], email: ['email', 'mail'],
  };
  const nameWords = new Set(CAT_NAME_WORDS[cat] || []);
  const subTokens = tokens.filter(t => !nameWords.has(t));
  let best = null, bestScore = 0, bestKwLen = 0;
  for (const [key, kws] of Object.entries(SUB_KW)) {
    const [c, sub] = key.split('|');
    if (c !== cat) continue;
    if (key === 'video|captions' && tokens.some(t => t.includes('noise'))) continue;
    let s = 0, maxLen = 0;
    for (const tok of subTokens) {
      for (const k of kws) {
        if (k.includes(' ')) continue;
        if (tok === k) { s += 2; if (k.length > maxLen) maxLen = k.length; }
        else if (matchToken(tok, k)) { s += 1; if (k.length > maxLen) maxLen = k.length; }
      }
    }
    for (const k of kws) if (k.includes(' ') && raw.includes(k)) { s += 2; if (k.length > maxLen) maxLen = k.length; }
    if (s > bestScore || (s === bestScore && s > 0 && maxLen > bestKwLen)) { bestScore = s; best = sub; bestKwLen = maxLen; }
  }
  return bestScore > 0 ? best : null;
}
const SINGLE_KW = [...Object.values(CAT_KW).flat(), ...Object.values(SUB_KW).flat()].filter(k => !k.includes(' '));
function isTopical(tok) {
  return SINGLE_KW.some(k => matchToken(tok, k)) ||
    GENERAL_TAG_VALUES.some(g => g === tok);
}
function nameTagHelpers(t) {
  const tags = GENERAL_TAGS[t.name.toLowerCase()] || [];
  const nameWords = t.name.toLowerCase().split(/[^a-z0-9]+/).filter(w => w && !TLD_WORDS.has(w));
  const nameHas = tok => nameWords.some(w => w === tok || (w.length >= 4 && tok.length >= 4 && tok.startsWith(w)));
  const tagHas = tok => tags.some(g => g === tok);
  return { nameHas, tagHas };
}
function isGenuine(t, tokens, cat, sub) {
  if (tokens.some(tok => tok.includes('noise')) && !(((t.desc || '') + ' ' + (t._best || '')).toLowerCase().includes('noise'))) return false;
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
function hostOf(u) {
  try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return u; }
}

// The website's Verified-5, over the snapshot pool. limit 1..10 (default 5).
// Returns the website search.js result shape (results carry genuine flags;
// the MCP handlers below serialise it into the §4 tool-object shape).
export function searchVerified(snapshotTools, query, opts = {}) {
  const limit = Math.min(10, Math.max(1, opts.limit || 5));
  const freeOnly = !!opts.freeOnly;
  const categoryFilter = opts.category || null;
  const tokens = tokenize(query);
  const cat = detectCategory(tokens);
  let sub = detectSub(cat, tokens, query.toLowerCase());
  if (cat && !sub) {
    const raw = translateBangla(query.toLowerCase());
    if (PROBLEM_WORDS.some(w => raw.includes(w))) sub = DEFAULT_SUB_ON_PROBLEM[cat] || null;
  }
  const wantsFree = query.toLowerCase().includes('free');
  // Pool: verified-alive only (the snapshot holds nothing else). free_only
  // means a FRESH free badge (P0-3 stale rule) — not free === true alone.
  // A category parameter restricts the pool to that category.
  const pool = snapshotTools.filter(t =>
    (!freeOnly || (t.free === true && t._free_fresh === true)) &&
    (!categoryFilter || t.category === categoryFilter));
  const scored = pool.map((t, idx) => {
    let s = 0;
    if (cat && t.category === cat) s += 10;
    if (sub && t.sub === sub) s += 8;
    const hay = ((t.desc || '') + ' ' + (t._best || '')).toLowerCase();
    const tags = GENERAL_TAGS[t.name.toLowerCase()] || [];
    for (const tok of tokens) {
      if (t.name.toLowerCase().includes(tok)) s += 2;
      if (hay.includes(tok)) s += 1;
      if (tags.some(g => g === tok || g.includes(tok) || tok.includes(g))) s += 2;
    }
    const base = s;
    if (base > 0 && t._source === 'flagship') s += 5;
    if (wantsFree && t.free === true) s += 1;
    return { t, s, idx };
  });
  scored.sort((a, b) => b.s - a.s || ((b.t._source === 'flagship') - (a.t._source === 'flagship')) || (a.idx - b.idx));
  const genuine = scored.filter(x => isGenuine(x.t, tokens, cat, sub));
  let top = genuine.slice(0, limit);
  if (top.length < limit && cat) {
    const inTop = new Set(top.map(x => x.t.url));
    const filled = scored.filter(x => x.t.category === cat && !inTop.has(x.t.url)).slice(0, limit - top.length);
    top = top.concat(filled);
  }
  if (genuine.length === 0) {
    return { query, tokens, category: cat, sub, count: 0, total: limit,
             genuineCount: 0, filledCount: 0, results: [], allGenuine: [] };
  }
  const genuineUrls = new Set(genuine.map(x => x.t.url));
  {
    const seenHosts = new Set();
    const deduped = [];
    for (const x of top) { const h = hostOf(x.t.url); if (seenHosts.has(h)) continue; seenHosts.add(h); deduped.push(x); }
    if (deduped.length < limit && cat) {
      const usedUrls = new Set(deduped.map(x => x.t.url));
      for (const x of scored) {
        if (deduped.length >= limit) break;
        if (x.t.category !== cat || usedUrls.has(x.t.url) || seenHosts.has(hostOf(x.t.url))) continue;
        usedUrls.add(x.t.url); seenHosts.add(hostOf(x.t.url)); deduped.push(x);
      }
    }
    top = deduped;
  }
  const genuineDeduped = [];
  {
    const seenHosts = new Set();
    for (const x of genuine) { const h = hostOf(x.t.url); if (seenHosts.has(h)) continue; seenHosts.add(h); genuineDeduped.push(x); }
  }
  const genuineCount = top.filter(x => genuineUrls.has(x.t.url)).length;
  const results = top.map(x => ({ tool: x.t, genuine: genuineUrls.has(x.t.url), score: x.s }));
  const allGenuine = genuineDeduped.map(x => ({ tool: x.t, genuine: true, score: x.s }));
  return { query, tokens, category: cat, sub, count: results.length, total: limit,
           genuineCount, filledCount: top.length - genuineCount,
           results, allGenuine };
}

// ---------------------------------------------------------------- output
// Exactly the §4 tool-object shape. Internal ranking fields (_best,
// _source, _free_fresh) and scores never leave the server.
export function serializeTool(t, related) {
  return {
    name: t.name,
    url: t.url,
    category: t.category,
    sub: t.sub || null,
    desc: t.desc || '',
    best_for: t.best_for || '',
    free: t.free === null ? null : !!t.free,
    free_label: t.free_label || 'Pricing not verified',
    pricing_checked_at: t.pricing_checked_at || null,
    verified_alive: true,
    checked_at: t.checked_at || null,
    limits: t.limits || '',
    steps: Array.isArray(t.steps) ? t.steps : [],
    related: !!related,
  };
}

const CATEGORY_DESCRIPTIONS = {
  excel: 'Spreadsheet help — formulas, cleaning, charts and automation.',
  website: 'Build, fix, design and rank a website.',
  video: 'Edit, caption, generate and repurpose video.',
  design: 'Logos, images, social posts and photo editing.',
  research: 'Find papers, summarise documents and search with sources.',
  travel: 'Plan a trip — itineraries and travel planning.',
  language: 'Learn a language — speaking, vocabulary and practice.',
  business: 'Business tools — CRM and CV / resume builders.',
  email: 'Automate email — campaigns, newsletters and sequences.',
};
// P0-1 problem niches (taxonomy-decisions.md). The problem→category/sub
// mapping is the taxonomy; every count is computed from the snapshot.
const NICHES = [
  { problem: 'plan a trip', category: 'travel', sub: 'trip-planning' },
  { problem: 'learn a language', category: 'language', sub: 'learn' },
  { problem: 'find a free CRM', category: 'business', sub: 'crm' },
  { problem: 'automate emails', category: 'email', sub: 'automation' },
  { problem: 'remove background from a photo', category: 'design', sub: 'background' },
  { problem: 'build a CV / resume', category: 'business', sub: 'resume' },
  { problem: 'compress, merge or convert a PDF', category: 'research', sub: 'pdf' },
];

function searchResultPayload(r) {
  const payload = {
    query: r.query,
    category: r.category,
    sub: r.sub,
    results: r.results.map(x => serializeTool(x.tool, !x.genuine)),
    total_verified_matches: r.allGenuine.length,
    genuine_count: r.genuineCount,
    filled_count: r.filledCount,
  };
  if (r.filledCount > 0) {
    payload.note = `${r.filledCount} of ${r.count} ${r.filledCount === 1 ? 'is a related' : 'are related'} ${r.category} ${r.filledCount === 1 ? 'tool' : 'tools'}, not an exact match — marked related: true.`;
  }
  return payload;
}

function normUrl(u) {
  try {
    const p = new URL(String(u).trim().toLowerCase());
    return p.hostname.replace(/^www\./, '') + p.pathname.replace(/\/$/, '');
  } catch { return String(u).trim().toLowerCase().replace(/\/$/, ''); }
}

// ---------------------------------------------------------------- tools
export const TOOL_DEFS = [
  {
    name: 'search_tools',
    description: 'Search SolveFind\'s verified-alive tools by problem, in plain words. Returns only tools checked alive — never the unverified catalog. Read-only.',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'The problem in plain words, e.g. "Excel formula problem".' },
        limit: { type: 'integer', description: 'Max tools to return (default 5, max 10).', default: 5 },
        free_only: { type: 'boolean', description: 'Only tools with a fresh "Actually free" badge (default false).', default: false },
        category: { type: 'string', description: 'Optional category to restrict the search to.' },
      },
      required: ['query'],
    },
  },
  {
    name: 'get_tool',
    description: 'Get one verified-alive tool by its canonical URL or name. Returns not_found when the tool is not verified-alive — never a made-up record. Read-only.',
    inputSchema: {
      type: 'object',
      properties: {
        url: { type: 'string', description: "The tool's canonical URL." },
        name: { type: 'string', description: "The tool's name (used when no url is given)." },
      },
    },
  },
  {
    name: 'list_categories',
    description: 'List SolveFind\'s verified categories with their verified-alive counts, plus the problem niches added by the coverage expansion. Counts are computed from the snapshot. Read-only.',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'get_verified_five',
    description: 'The Verified-5 for a problem, by name: same as search_tools with limit fixed at 5. Read-only.',
    inputSchema: {
      type: 'object',
      properties: {
        problem: { type: 'string', description: 'The problem in plain words.' },
      },
      required: ['problem'],
    },
  },
];

export function callTool(snapshot, name, args = {}) {
  const tools = snapshot.tools || [];
  switch (name) {
    case 'search_tools': {
      if (typeof args.query !== 'string' || !args.query.trim()) {
        return { isError: true, text: 'search_tools needs a "query" string — the problem in plain words.' };
      }
      const r = searchVerified(tools, args.query, {
        limit: args.limit, freeOnly: args.free_only, category: args.category,
      });
      return { isError: false, payload: searchResultPayload(r) };
    }
    case 'get_verified_five': {
      if (typeof args.problem !== 'string' || !args.problem.trim()) {
        return { isError: true, text: 'get_verified_five needs a "problem" string.' };
      }
      const r = searchVerified(tools, args.problem, { limit: 5 });
      return { isError: false, payload: searchResultPayload(r) };
    }
    case 'get_tool': {
      let found = null;
      if (typeof args.url === 'string' && args.url.trim()) {
        const want = normUrl(args.url);
        found = tools.find(t => normUrl(t.url) === want) || null;
      } else if (typeof args.name === 'string' && args.name.trim()) {
        const want = args.name.trim().toLowerCase();
        found = tools.find(t => t.name.toLowerCase() === want) || null;
      } else {
        return { isError: true, text: 'get_tool needs a "url" or a "name".' };
      }
      if (!found) {
        const id = args.url || args.name;
        return { isError: true, text: `not_found: "${id}" is not a verified-alive tool in SolveFind. It may be unverified, dead, or not in the catalog — no record is returned for it.` };
      }
      return { isError: false, payload: serializeTool(found, false) };
    }
    case 'list_categories': {
      const counts = {};
      for (const t of tools) counts[t.category] = (counts[t.category] || 0) + 1;
      const categories = Object.entries(counts)
        .sort((a, b) => b[1] - a[1])
        .map(([category, count]) => ({
          category, verified_alive_count: count,
          description: CATEGORY_DESCRIPTIONS[category] || '',
        }));
      const niches = NICHES.map(n => ({
        problem: n.problem, category: n.category, sub: n.sub,
        verified_alive_count: tools.filter(t => t.category === n.category && t.sub === n.sub).length,
      }));
      return { isError: false, payload: { total_verified: tools.length, categories, niches } };
    }
    default:
      // There is no vote / save / admin / write tool on this server.
      // Any other name — including a write-sounding one — lands here.
      return { isError: true, text: `method not found: "${name}" is not a SolveFind MCP tool. This server is read-only: search_tools, get_tool, list_categories and get_verified_five are the only tools, and none of them can write anything.` };
  }
}

// ---------------------------------------------------------------- JSON-RPC
// snapshot: the parsed verified-tools.json object.
// Returns a JSON-RPC response object, or null for notifications (no reply).
export function handleJsonRpc(snapshot, msg) {
  const id = msg && typeof msg === 'object' ? ('id' in msg ? msg.id : null) : null;
  const ok = result => ({ jsonrpc: '2.0', id, result });
  const err = (code, message) => ({ jsonrpc: '2.0', id, error: { code, message } });
  if (!msg || typeof msg !== 'object' || Array.isArray(msg) || typeof msg.method !== 'string') {
    return err(-32600, 'Invalid Request: expected a JSON-RPC 2.0 object with a method.');
  }
  const method = msg.method;
  if (method.startsWith('notifications/')) return null;
  switch (method) {
    case 'initialize': {
      const requested = msg.params && typeof msg.params.protocolVersion === 'string'
        ? msg.params.protocolVersion : PROTOCOL_VERSION;
      return ok({
        protocolVersion: requested,
        capabilities: { tools: {} },
        serverInfo: { name: SERVER_NAME, version: SERVER_VERSION },
      });
    }
    case 'ping':
      return ok({});
    case 'tools/list':
      return ok({ tools: TOOL_DEFS });
    case 'tools/call': {
      const params = msg.params || {};
      const name = params.name;
      if (typeof name !== 'string' || !name) return err(-32602, 'Invalid params: tools/call needs a tool "name".');
      const out = callTool(snapshot, name, params.arguments || {});
      if (out.isError && !out.payload) {
        // Tool-level error (bad args / not_found / unknown tool): MCP
        // carries it as a result with isError, not a JSON-RPC error, so
        // the caller sees the plain message.
        return ok({ content: [{ type: 'text', text: out.text }], isError: true });
      }
      return ok({
        content: [{ type: 'text', text: JSON.stringify(out.payload) }],
        structuredContent: out.payload,
      });
    }
    default:
      return err(-32601, `Method not found: ${method}`);
  }
}

// ------------------------------------------------------- rate limiting
// Abuse protection only (never a paywall): 30 req/min + 1,000 req/day
// per IP. In-memory per process/isolate — best effort on Workers, where
// isolates are short-lived; the 429 contract is what callers rely on.
export function createRateLimiter() {
  const buckets = new Map(); // ip -> { minute, minuteCount, day, dayCount }
  return function check(ip) {
    const now = Date.now();
    const minute = Math.floor(now / 60000);
    const day = Math.floor(now / 86400000);
    let b = buckets.get(ip);
    if (!b || b.day !== day) b = { minute, minuteCount: 0, day, dayCount: 0 };
    if (b.minute !== minute) { b.minute = minute; b.minuteCount = 0; }
    b.minuteCount += 1;
    b.dayCount += 1;
    buckets.set(ip, b);
    if (b.minuteCount > RATE_LIMIT_PER_MINUTE || b.dayCount > RATE_LIMIT_PER_DAY) {
      return { allowed: false, retryAfterSeconds: 60 };
    }
    return { allowed: true };
  };
}
