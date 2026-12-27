// SolveFind MCP — smoke test (P2-16 acceptance criteria 1–4, 7-part).
// Starts mcp/local-server.mjs on a test port and exercises the live
// HTTP + JSON-RPC surface. Ground truth is INDEPENDENT of the server:
//   - Excel Verified-5: repo search.js (the website's reference search)
//   - trip / CRM Verified-5: tools.json itself (catalog of record)
//   - stale-free exclusion: tools.json pricingCheckedAt
//   - not_found: a verified === false URL from tools.json
//   - write rejection: unknown tool names + source grep (no vote/save/
//     admin/write path exists anywhere in the server code)
// Usage: node mcp/test-mcp.mjs
// Exit 0 = all checks pass. Prints PASS/FAIL per check.
import { spawn, execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.join(ROOT, '..');
const PORT = 18787;
const BASE = `http://localhost:${PORT}`;
const TOOLS = JSON.parse(fs.readFileSync(path.join(REPO, 'tools.json'), 'utf8'));
const SNAP = JSON.parse(fs.readFileSync(path.join(REPO, 'verified-tools.json'), 'utf8'));

let pass = 0, fail = 0;
const results = [];
function check(name, ok, detail = '') {
  results.push(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ' — ' + detail : ''}`);
  ok ? pass++ : fail++;
}
const names = r => (r.results || []).map(t => t.name);
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function rpc(method, params, id = 1) {
  const res = await fetch(`${BASE}/mcp`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id, method, params }),
  });
  return { status: res.status, body: await res.json() };
}
async function callTool(name, args) {
  const { body } = await rpc('tools/call', { name, arguments: args });
  if (body.error) return { rpcError: body.error };
  const c = body.result.content[0];
  return { isError: !!body.result.isError, text: c.text, payload: safeJson(c.text) };
}
function safeJson(s) { try { return JSON.parse(s); } catch { return null; } }

async function main() {
  const server = spawn('node', [path.join(ROOT, 'local-server.mjs'), String(PORT)], { stdio: 'ignore' });
  try {
    // Wait for /health.
    let up = false;
    for (let i = 0; i < 30 && !up; i++) {
      try { const r = await fetch(`${BASE}/health`); up = r.ok; } catch { await sleep(200); }
    }
    check('server starts and /health answers', up);
    if (!up) throw new Error('server did not start');

    const health = await (await fetch(`${BASE}/health`)).json();
    check('/health reports snapshot + verified count', health.ok === true && health.verified === 733 && health.snapshot === SNAP.generated, `verified=${health.verified}`);
    const home = await (await fetch(`${BASE}/`)).text();
    check('GET / is a human-readable page, not a dead end', home.includes('SolveFind MCP') && home.includes('/mcp'));

    // initialize + tools/list
    const init = await rpc('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'smoke-test', version: '0' } });
    check('initialize returns serverInfo', init.body.result?.serverInfo?.name === 'solvefind-mcp');
    const list = await rpc('tools/list', {});
    const toolNames = (list.body.result?.tools || []).map(t => t.name).sort();
    check('tools/list exposes exactly the 4 read-only tools', JSON.stringify(toolNames) === JSON.stringify(['get_tool', 'get_verified_five', 'list_categories', 'search_tools']), toolNames.join(','));

    // --- Probe 1: Excel formula problem vs repo search.js (acceptance 1)
    const ref = JSON.parse(execSync(`node ${path.join(REPO, 'search.js')} "Excel formula problem"`, { encoding: 'utf8' }));
    const refNames = ref.results.map(r => r.name);
    const excel = await callTool('search_tools', { query: 'Excel formula problem' });
    check('Excel: same 5 tools, same order as website reference search', JSON.stringify(names(excel.payload)) === JSON.stringify(refNames), names(excel.payload).join(' | '));
    check('Excel: all 5 genuine, no fill', excel.payload.genuine_count === 5 && excel.payload.filled_count === 0 && !('note' in excel.payload));
    check('Excel: total_verified_matches is the genuine count', excel.payload.total_verified_matches === ref.allGenuine.length, String(excel.payload.total_verified_matches));
    check('Excel: every result is verified-alive in tools.json', excel.payload.results.every(t => { const c = TOOLS.find(x => x.url === t.url); return c && c.verified === true; }));
    check('Excel: tool objects carry exactly the §4 shape, no internal fields', excel.payload.results.every(t => {
      const keys = Object.keys(t).sort();
      return JSON.stringify(keys) === JSON.stringify(['best_for', 'category', 'checked_at', 'desc', 'free', 'free_label', 'limits', 'name', 'pricing_checked_at', 'related', 'steps', 'sub', 'url', 'verified_alive']);
    }));
    check('Excel: no vote/save/admin data anywhere in a result', !JSON.stringify(excel.payload).match(/"votes"|"saves"|passphrase|admin/i));

    // get_verified_five alias
    const five = await callTool('get_verified_five', { problem: 'Excel formula problem' });
    check('get_verified_five == search_tools limit 5', JSON.stringify(names(five.payload)) === JSON.stringify(refNames));

    // --- Probe 2: plan a trip (new P0-1 category; repo search.js cannot route it)
    const trip = await callTool('search_tools', { query: 'plan a trip' });
    const tripCatalog = TOOLS.filter(t => t.verified === true && t.category === 'travel' && t.sub === 'trip-planning');
    check('Trip: 5 results, all travel|trip-planning, all genuine, no fill',
      trip.payload.results.length === 5 && trip.payload.genuine_count === 5 && trip.payload.filled_count === 0 &&
      trip.payload.results.every(t => t.category === 'travel' && t.sub === 'trip-planning' && t.related === false),
      names(trip.payload).join(' | '));
    check('Trip: results are a subset of the 6 catalog trip tools (none invented)',
      trip.payload.results.every(t => tripCatalog.some(c => c.url === t.url)), `catalog has ${tripCatalog.length}`);
    check('Trip: total_verified_matches is the genuine count (6)', trip.payload.total_verified_matches === 6, String(trip.payload.total_verified_matches));

    // --- Probe 3: find a free CRM (new P0-1 category)
    const crm = await callTool('search_tools', { query: 'find a free CRM' });
    const crmCatalog = TOOLS.filter(t => t.verified === true && t.category === 'business' && t.sub === 'crm');
    check('CRM: 5 results, all business|crm, all genuine, no fill',
      crm.payload.results.length === 5 && crm.payload.genuine_count === 5 && crm.payload.filled_count === 0 &&
      crm.payload.results.every(t => t.category === 'business' && t.sub === 'crm' && t.related === false),
      names(crm.payload).join(' | '));
    check('CRM: results are a subset of the 7 catalog CRM tools (none invented)',
      crm.payload.results.every(t => crmCatalog.some(c => c.url === t.url)), `catalog has ${crmCatalog.length}`);

    // --- Acceptance 2: free_only excludes stale-free tools
    const staleFree = TOOLS.filter(t => t.verified === true && t.free === true && !t.pricingCheckedAt).map(t => t.name);
    check('Stale-free set is the known 5 (no pricingCheckedAt)', JSON.stringify(staleFree.sort()) === JSON.stringify(['Canva', 'Elicit', 'Julius AI', 'Leonardo AI', 'Replit']));
    const freeExcel = await callTool('search_tools', { query: 'Excel formula problem', free_only: true });
    check('free_only Excel: only fresh-free tools returned',
      freeExcel.payload.results.length > 0 && freeExcel.payload.results.every(t => t.free === true && t.free_label.startsWith('Actually free')),
      names(freeExcel.payload).join(' | '));
    const freeTrip = await callTool('search_tools', { query: 'plan a trip', free_only: true });
    const freeCrm = await callTool('search_tools', { query: 'find a free CRM', free_only: true });
    const freeDesign = await callTool('search_tools', { query: 'make a logo', free_only: true });
    const allFreeNames = [...names(freeExcel.payload), ...names(freeTrip.payload), ...names(freeCrm.payload), ...names(freeDesign.payload)];
    check('free_only never returns a stale-free tool', !allFreeNames.some(n => staleFree.includes(n)), `checked ${allFreeNames.length} free results`);

    // --- Acceptance 3: get_tool not_found for an unverified tool
    const unverified = TOOLS.find(t => t.verified === false);
    const nf = await callTool('get_tool', { url: unverified.url });
    check('get_tool for an unverified URL returns not_found, never a record',
      nf.isError === true && nf.text.includes('not_found') && nf.payload === null, unverified.url);
    const nfName = await callTool('get_tool', { name: 'This Tool Does Not Exist 12345' });
    check('get_tool for an unknown name returns not_found', nfName.isError === true && nfName.text.includes('not_found'));
    const one = await callTool('get_tool', { url: 'https://gptexcel.uk/' });
    check('get_tool by URL returns the verified tool with full §4 shape',
      one.payload?.name === 'GPTExcel' && one.payload.verified_alive === true && Array.isArray(one.payload.steps) && one.payload.steps.length > 0);
    const oneByName = await callTool('get_tool', { name: 'gptexcel' });
    check('get_tool by name (case-insensitive) works', oneByName.payload?.name === 'GPTExcel');

    // --- list_categories: counts computed, sum to 733
    const cats = await callTool('list_categories', {});
    const catSum = cats.payload.categories.reduce((a, c) => a + c.verified_alive_count, 0);
    check('list_categories counts sum to 733', catSum === 733 && cats.payload.total_verified === 733, `sum=${catSum}`);
    check('list_categories has all 9 categories', cats.payload.categories.length === 9, cats.payload.categories.map(c => `${c.category}:${c.verified_alive_count}`).join(', '));
    const nicheExpect = { 'plan a trip': 6, 'learn a language': 7, 'find a free CRM': 7, 'automate emails': 7, 'remove background from a photo': 7, 'build a CV / resume': 6, 'compress, merge or convert a PDF': 6 };
    check('list_categories niches match the catalog counts',
      cats.payload.niches.every(n => nicheExpect[n.problem] === n.verified_alive_count), JSON.stringify(cats.payload.niches.map(n => n.verified_alive_count)));

    // --- Acceptance 4: no write operation exists or is accepted
    const writeNames = ['vote', 'save', 'unsave', 'report', 'admin', 'delete_tool', 'add_tool', 'update_tool', 'submit_vote', 'record_vote'];
    let writeRejected = true;
    for (const w of writeNames) {
      const r = await callTool(w, { url: 'https://gptexcel.uk/' });
      if (!(r.isError && r.text.includes('method not found'))) { writeRejected = false; console.log(`  write name accepted?! ${w}: ${r.text}`); }
    }
    check('tools/call for every write-sounding name returns "method not found"', writeRejected);
    const badMethod = await rpc('tools/delete', {});
    check('unknown JSON-RPC method returns -32601', badMethod.body.error?.code === -32601);
    const src = fs.readFileSync(path.join(ROOT, 'core.mjs'), 'utf8') + fs.readFileSync(path.join(ROOT, 'worker.js'), 'utf8');
    check('server source defines no vote/save/admin tool and has no SQL write or outbound POST',
      !/name:\s*['"](vote|save|admin|report|delete|update|add)/i.test(src) &&
      !/INSERT INTO|DELETE FROM|UPDATE\s+\w+\s+SET/i.test(src) &&
      !/method:\s*['"]POST['"]/i.test(src));
    const snapKeys = new Set(); SNAP.tools.forEach(t => Object.keys(t).forEach(k => snapKeys.add(k)));
    check('snapshot carries no vote/save/admin/passphrase field', ![...snapKeys].some(k => /vote|save|admin|pass/i.test(k)));

    // Notifications get no reply (202, empty).
    const notif = await fetch(`${BASE}/mcp`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }) });
    check('notification returns 202 with no body', notif.status === 202);
  } finally {
    server.kill();
  }
  console.log(results.join('\n'));
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
}

main().catch(e => { console.error('TEST CRASH:', e); process.exit(2); });
