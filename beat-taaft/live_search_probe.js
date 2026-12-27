#!/usr/bin/env node
// live_search_probe.js — run the LIVE artifact's own search against its own
// inlined catalog, in Node, with no browser.
//
// Why: the repo search.js is stale (pre-fix-round, pre-intents, no
// travel/language/business/email categories). The live export at
// ~/workspace/ts-spaces/solvefind/index.html carries the current search
// port (intents for background-removal / PDF-tools / CV-resume) and the
// current catalog (738 tools, 733 verified). Live is the source of truth,
// so the P2-17/P2-19 generators and verifiers call this, not repo search.js.
//
// Usage:
//   node live_search_probe.js "Excel formula problem" "Plan a trip"
//   node live_search_probe.js --all   # every guide/task/category query
// Prints one JSON object per line: {query, category, sub, intent, count,
// genuineCount, filledCount, results:[{name,url,category,sub,free,
// pricingCheckedAt,checked,desc,best,limits,steps,genuine}]}
// Exit 0 even when a query returns 0 (honest-empty is a valid answer);
// exit 2 on harness failure (live file unreadable, scripts not found).
const fs = require('fs');
const vm = require('vm');

const LIVE = '/home/hatch/workspace/ts-spaces/solvefind/index.html';
const QUERIES = {
  'excel-formula-problem': 'Excel formula problem',
  'remove-background': 'Remove image background',
  'cv-resume': 'Make a CV / resume',
  'pdf-tools': 'Compress / merge / convert a PDF',
  'plan-a-trip': 'Plan a trip',
  'learn-a-language': 'Learn a language',
  'free-crm': 'Find a free CRM',
  'automate-emails': 'Automate emails',
  'write-a-cover-letter': 'Write a cover letter',
  'translate-a-document': 'Translate a document',
  'record-my-screen': 'Record my screen',
  'remove-noise-from-audio': 'Remove noise from audio',
  'category-excel': 'Excel formula problem',
  'category-website': 'Website problem',
  'category-video': 'Video editing problem',
  'category-design': 'Design problem',
  'category-research': 'Research problem',
};

function extractScripts(html) {
  const scripts = [];
  let i = 0;
  while (true) {
    const s = html.indexOf('<script', i);
    if (s === -1) break;
    const gt = html.indexOf('>', s);
    const e = html.indexOf('</script>', gt);
    if (e === -1) break;
    scripts.push(html.slice(gt + 1, e));
    i = e + 9;
  }
  return scripts;
}

let html;
try { html = fs.readFileSync(LIVE, 'utf8'); }
catch (e) { console.error('cannot read live export: ' + e.message); process.exit(2); }
const scripts = extractScripts(html);
const catalogSrc = scripts.find(s => s.includes('window.SOLVEFIND_TOOLS=['));
const searchSrc = scripts.find(s => s.includes('SolveFind — "Verified-5 Live" rebuild'));
if (!catalogSrc || !searchSrc) { console.error('live catalog/search scripts not found in export'); process.exit(2); }

const sandbox = {
  window: { matchMedia: () => ({ matches: false }), crypto: { getRandomValues: b => { for (let i = 0; i < b.length; i++) b[i] = i; } } },
  localStorage: { _m: {}, getItem(k) { return this._m[k] ?? null; }, setItem(k, v) { this._m[k] = String(v); } },
  console, setTimeout, clearTimeout,
  fetch: async () => { throw new Error('no fetch in probe'); },
  AbortController, URL,
};
sandbox.window.window = sandbox.window;
vm.createContext(sandbox);
vm.runInContext(catalogSrc, sandbox, { filename: 'live-catalog.js' });
vm.runInContext(searchSrc, sandbox, { filename: 'live-search.js' });
vm.runInContext('TOOLS = window.SOLVEFIND_TOOLS.slice()', sandbox);

const args = process.argv.slice(2);
let queries;
if (args.includes('--all')) queries = Object.values(QUERIES);
else if (args.includes('--slugs')) queries = args.filter(a => !a.startsWith('--')).map(s => QUERIES[s]).filter(Boolean);
else queries = args.filter(a => !a.startsWith('--'));
if (!queries.length) { console.error('usage: live_search_probe.js [--all|--slugs slug...] <query...>'); process.exit(2); }

for (const q of queries) {
  const r = vm.runInContext('search(' + JSON.stringify(q) + ')', sandbox);
  const out = {
    query: r.query, category: r.category, sub: r.sub, intent: r.intent,
    count: r.count, total: r.total, genuineCount: r.genuineCount, filledCount: r.filledCount,
    allGenuineCount: (r.allGenuine || []).length,
    results: r.results.map(t => ({
      name: t.name, url: t.url, category: t.category, sub: t.sub,
      free: t.free, pricingCheckedAt: t.pricingCheckedAt || null,
      pricingUrl: t.pricingUrl || null, checked: t.checked, checked_at: t.checked_at || null,
      verified_via: t.verified_via || null, genuine: t.genuine !== false,
      desc: t.desc || '', best: t.best || '', limits: t.limits || '',
      steps: t.steps || [], platforms: t.platforms || null,
    })),
  };
  console.log(JSON.stringify(out));
}
