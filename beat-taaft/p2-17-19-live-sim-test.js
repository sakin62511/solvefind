#!/usr/bin/env node
// p2-17-19-live-sim-test.js — simulate the P2-17/P2-19 live patch (hash views,
// discovery links, staleness banner, JSON-LD) without a browser.
//
// Loads the REAL live catalog + search port from the live export, then the
// guides/task JS block extracted from the PATCHED file, with a stub DOM and
// stub rowHtml/renderResults that mimic the live ones' shape (rank, limits
// line, <details class="steps">). fetchJson reads the real guides.json /
// task-pages.json from the repo.
//
// Run: node beat-taaft/p2-17-19-live-sim-test.js
// Exit 0 = all pass.
const fs = require('fs');
const vm = require('vm');

const ROOT = '/home/hatch/workspace/solvefind';
const PATCHED = '/tmp/solvefind-p2-17-19-patched.html';

let pass = 0, fail = 0;
function check(id, ok, detail = '') {
  if (ok) { pass++; console.log(`PASS ${id}` + (detail ? ` | ${detail}` : '')); }
  else { fail++; console.log(`FAIL ${id}` + (detail ? ` | ${detail}` : '')); }
}

// --- extract scripts from the patched file
function extractScripts(html) {
  const out = []; let i = 0;
  while (true) {
    const s = html.indexOf('<script', i); if (s === -1) break;
    const gt = html.indexOf('>', s); const e = html.indexOf('</script>', gt);
    if (e === -1) break;
    out.push(html.slice(gt + 1, e)); i = e + 9;
  }
  return out;
}
const patched = fs.readFileSync(PATCHED, 'utf8');
const scripts = extractScripts(patched);
const catalogSrc = scripts.find(s => s.includes('window.SOLVEFIND_TOOLS=['));
const searchSrc = scripts.find(s => s.includes('SolveFind — "Verified-5 Live" rebuild'));
const appSrc = scripts[3];
const g0 = appSrc.indexOf('/* ---------- guides + task pages (P2-17 / P2-19) ----------');
const g1 = appSrc.indexOf('/* ---------- chips + bento ---------- */');
if (g0 === -1 || g1 === -1 || g1 <= g0) { console.log('FAIL guides block not found in patched app script'); process.exit(2); }
const guidesJs = appSrc.slice(g0, g1);

// --- stub DOM
const headChildren = [];
const els = {};
function makeEl(id) {
  const el = {
    id, innerHTML: '', textContent: '',
    setAttribute() {}, addEventListener() {},
    remove() { const i = headChildren.indexOf(el); if (i !== -1) headChildren.splice(i, 1); },
    scrollIntoView() {}, appendChild(c) { headChildren.push(c); },
    insertAdjacentHTML(pos, html) {
      if (pos === 'afterbegin') this.innerHTML = html + this.innerHTML;
      else this.innerHTML += html;
    },
  };
  return el;
}
['resultsArea', 'demoBadge', 'demoTitle', 'q', 'demo', 'freeToggle'].forEach(id => { els[id] = makeEl(id); });
const documentStub = {
  querySelector: s => els[s.replace('#', '')] || null,
  querySelectorAll: () => [],
  getElementById: id => (id === 'guideJsonLd' ? (headChildren.find(c => c.id === 'guideJsonLd') || null) : els[id] || null),
  createElement: () => makeEl('script-el'),
  head: { appendChild(c) { headChildren.push(c); } },
  addEventListener() {},
};
const sandbox = {
  els, makeEl, headChildren, fs,
  window: { matchMedia: () => ({ matches: false }), crypto: { getRandomValues: b => { for (let i = 0; i < b.length; i++) b[i] = i; } }, addEventListener() {} },
  document: documentStub,
  localStorage: { _m: {}, getItem(k) { return this._m[k] ?? null; }, setItem(k, v) { this._m[k] = String(v); } },
  console, setTimeout, clearTimeout,
  fetch: async () => { throw new Error('no fetch'); },
  AbortController, URL,
  location: { hash: '', search: '' },
};
sandbox.window.window = sandbox.window;
vm.createContext(sandbox);
// minimal globals the guides block needs that the app script normally defines
vm.runInContext(`
  const resultsArea = els.resultsArea, demoBadge = els.demoBadge, demoTitle = els.demoTitle, qInput = els.q;
  const state = { query: '', demo: false, price: 'all', freeOnly: false, platforms: [], compareOpen: false, showAllOpen: false };
  const badgeFor = t => '<span class="badge">' + (t.free === true ? 'Actually free — checked 26 Dec 2026' : t.free === false ? 'Paid — checked 26 Dec 2026' : 'Pricing not verified') + '</span>';
  const applyPriceFilter = r => r;
  const rowHtml = (t, i) => '<li class="row"><h3>' + esc(t.name) + '</h3><p>' + esc(t.desc || '') + '</p><p>Best for: ' + esc(t.best || '') + '</p><p class="limits">Watch out: ' + esc(t.limits || '') + '</p><details class="steps"><summary>How to solve it</summary><ol>' + (t.steps || []).map(s => '<li>' + esc(s) + '</li>').join('') + '</ol></details></li>';
  const renderResults = (shown, mode) => { resultsArea.innerHTML = '<ol class="rows demo-swap">' + shown.results.map((t, i) => rowHtml(t, i)).join('') + '</ol>'; };
  const fetchJson = async (urls) => {
    for (const u of urls) {
      const name = u.split('/').pop();
      if (name === 'guides.json') return JSON.parse(fs.readFileSync('${ROOT}/guides.json', 'utf8'));
      if (name === 'task-pages.json') return JSON.parse(fs.readFileSync('${ROOT}/task-pages.json', 'utf8'));
    }
    return null;
  };
`, sandbox);
vm.runInContext(catalogSrc, sandbox, { filename: 'live-catalog.js' });
vm.runInContext(searchSrc, sandbox, { filename: 'live-search.js' });
vm.runInContext('TOOLS = window.SOLVEFIND_TOOLS.slice()', sandbox);
vm.runInContext(guidesJs, sandbox, { filename: 'guides-block.js' });

const run = (code) => vm.runInContext(code, sandbox);
const area = () => run('resultsArea.innerHTML');
const jsonLd = () => {
  const el = headChildren.find(c => c.id === 'guideJsonLd');
  return el ? JSON.parse(el.textContent) : null;
};

(async () => {
  await run('loadGuidesData()');
  check('T01 guides+tasks data loaded', run('guidesData && guidesData.guides.length === 8 && taskData && taskData.pages.length === 13'));

  // --- guide view: Excel
  run(`location.hash = '#/guides/excel-formula-problem'; routeHash();`);
  const excel = area();
  const order = ['GPTExcel', 'ChatGPT', 'Better Analyst', 'Claude', 'AI Excel Translator'];
  check('T02 guide renders live five in order',
    order.every((n, i) => excel.indexOf(n) !== -1 && (i === 0 || excel.indexOf(n) > excel.indexOf(order[i - 1]))),
    order.join(' > '));
  check('T03 guide shows Last updated 27 Dec 2026', excel.includes('Last updated 27 Dec 2026'));
  check('T04 guide opens #1/#2 steps, leaves #3-5 closed',
    (excel.match(/<details class="steps" open>/g) || []).length === 2);
  check('T05 guide has Watch out + What it costs + Questions',
    excel.includes('<h2>Watch out</h2>') && excel.includes('<h2>What it costs</h2>') && excel.includes('<h2>Questions</h2>'));
  check('T06 guide links task page + live answer',
    excel.includes('#/tasks/excel-formula-problem') && excel.includes('/?q=Excel%20formula%20problem'));
  const ld = jsonLd();
  check('T07 guide JSON-LD HowTo, dateModified == last_updated',
    ld && ld['@type'] === 'HowTo' && ld.dateModified === '2026-12-27' && ld.datePublished === '2026-12-27');
  const gptSteps = JSON.parse(fs.readFileSync(`${ROOT}/tools.json`, 'utf8'))
    .find(t => t.url === 'https://gptexcel.uk/').steps;
  check('T08 guide JSON-LD steps == GPTExcel catalog steps verbatim',
    ld && JSON.stringify(ld.step.map(s => s.text)) === JSON.stringify(gptSteps));
  check('T09 guide JSON-LD offers only on fresh-free (4 of 5)',
    ld && ld.tool.filter(t => t.offers).length === 4 && !ld.tool.find(t => t.name === 'AI Excel Translator').offers);
  check('T10 no staleness banner when fingerprint matches', !excel.includes('stale-banner'));

  // --- staleness: tamper the stored fingerprint, re-render
  run(`guidesData.guides.find(g => g.slug === 'excel-formula-problem').verified_five_fingerprint = 'tampered'; routeHash();`);
  check('T11 staleness banner appears with exact copy',
    area().includes('This guide&rsquo;s answer changed since it was last updated on 27 Dec 2026 — the tools below are the current verified answer.'));
  check('T12 stale guide still renders the current five',
    area().includes('GPTExcel') && area().includes('AI Excel Translator'));
  run(`guidesData.guides.find(g => g.slug === 'excel-formula-problem').verified_five_fingerprint = guidesData.guides.find(g => g.slug === 'excel-formula-problem').verified_five_fingerprint;`);
  await run('loadGuidesData()'); // reload restores the true fingerprint (fetchJson wins)

  // --- price redaction: Mailmodo $149/month must not leak into the email guide
  run(`location.hash = '#/guides/automate-emails'; routeHash();`);
  check('T13 email guide redacts $149/month (no $ amount in view)',
    !area().includes('$149') && !area().includes('$') && area().includes('a paid plan'));

  // --- task page: PDF
  run(`location.hash = '#/tasks/pdf-tools'; routeHash();`);
  const pdf = area();
  check('T14 task page renders live five in order',
    ['iLovePDF', 'PDFCandy', 'PDF Converter', 'TopPDF', 'UPDF'].every((n, i, a) => pdf.indexOf(n) !== -1 && (i === 0 || pdf.indexOf(n) > pdf.indexOf(a[i - 1]))));
  check('T15 task page shows Answer last checked + live answer link',
    pdf.includes('Answer last checked') && pdf.includes('/?q=Compress%20%2F%20merge%20%2F%20convert%20a%20PDF'));
  check('T16 task page links all 7 other task pages',
    ['excel-formula-problem', 'remove-background', 'cv-resume', 'plan-a-trip', 'learn-a-language', 'free-crm', 'automate-emails']
      .every(s => pdf.includes('#/tasks/' + s)));
  check('T17 task page links the guide', pdf.includes('#/guides/pdf-tools'));
  const tld = jsonLd();
  check('T18 task JSON-LD CollectionPage + FAQPage (guide FAQ reused)',
    tld && Array.isArray(tld['@graph']) && tld['@graph'][0]['@type'] === 'CollectionPage'
    && tld['@graph'][1]['@type'] === 'FAQPage' && tld['@graph'][1].mainEntity.length === 3
    && tld['@graph'][0].mainEntity.itemListElement[0].name === 'iLovePDF');
  check('T19 task page has no staleness banner when fingerprint matches', !pdf.includes('stale-banner'));

  // --- task staleness
  run(`taskData.pages.find(p => p.slug === 'pdf-tools').verified_five_fingerprint = 'tampered'; routeHash();`);
  check('T20 task staleness banner appears with exact copy',
    area().includes('This page&rsquo;s answer changed since it was last generated on 27 Dec 2026 — the tools below are the current verified answer.'));

  // --- guides index + discovery links
  run(`location.hash = '#/guides'; routeHash();`);
  check('T21 guides index lists all 8 with last-updated dates',
    area().includes('Guides') && JSON.parse(fs.readFileSync(`${ROOT}/guides.json`, 'utf8')).guides
      .every(g => area().includes('#/guides/' + g.slug) && area().includes('27 Dec 2026')));
  check('T22 discovery: Excel query links guide + task page',
    (() => { const s = run(`guideTaskLinksHtml('Excel formula problem')`); return s.includes('#/guides/excel-formula-problem') && s.includes('#/tasks/excel-formula-problem'); })());
  check('T23 discovery: tile query "write a CV" links the CV guide (alias)',
    run(`guideTaskLinksHtml('write a CV')`).includes('#/guides/cv-resume'));
  check('T24 discovery: unrelated query links nothing',
    run(`guideTaskLinksHtml('make a logo')`) === '');
  check('T25 unknown hash returns false (boot falls through)',
    run(`location.hash = '#/guides/no-such-guide'; routeHash();`) === false);

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('FAIL harness error: ' + (e && e.stack || e)); process.exit(2); });
