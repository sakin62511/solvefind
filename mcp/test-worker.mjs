// SolveFind MCP — Worker-adapter test (acceptance 5–6 logic).
// Runs mcp/worker.js in plain Node with stubbed Cache API + fetch, so
// the snapshot cache / stale-cache / 503 paths can be tested WITHOUT a
// Cloudflare account or a deployed Worker. Dev-only harness, not shipped.
// Usage: node mcp/test-worker.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.join(ROOT, '..');
const SNAP_TEXT = fs.readFileSync(path.join(REPO, 'verified-tools.json'), 'utf8');
const SNAP = JSON.parse(SNAP_TEXT);

let pass = 0, fail = 0;
function check(name, ok, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ' — ' + detail : ''}`);
  ok ? pass++ : fail++;
}

// --- Minimal Cache API stub (Map-backed, Response-shaped) ---
function makeCache() {
  const store = new Map();
  return {
    async match(req) {
      const hit = store.get(req.url);
      return hit ? new Response(hit.body, { headers: { 'Content-Type': 'application/json' } }) : undefined;
    },
    async put(req, res) { store.set(req.url, { body: await res.text() }); },
    _store: store,
  };
}

async function runWorker({ fetchImpl, cache }) {
  globalThis.caches = { default: cache };
  globalThis.fetch = fetchImpl;
  // Fresh import per run so the module-level memoryCache resets.
  const mod = await import(`./worker.js?run=${Math.random()}`);
  const ctx = { waitUntil: p => { if (p && p.catch) p.catch(() => {}); } };
  return async (path_, opts = {}) => {
    const req = new Request(`https://solvefind-mcp.test${path_}`, opts);
    return mod.default.fetch(req, {}, ctx);
  };
}

async function mcpCall(doFetch, method, params) {
  const res = await doFetch('/mcp', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
  });
  return { status: res.status, body: await res.json() };
}

const happyFetch = async () => new Response(SNAP_TEXT, { headers: { 'Content-Type': 'application/json' } });
const failingFetch = async () => { throw new Error('network down (simulated)'); };

// 1. Happy path: empty cache + live fetch -> /health + search work.
{
  const doFetch = await runWorker({ fetchImpl: happyFetch, cache: makeCache() });
  const h = await doFetch('/health');
  const hj = await h.json();
  check('worker happy path: /health 200 + verified 733', h.status === 200 && hj.verified === 733 && hj.snapshot === SNAP.generated, `verified=${hj.verified}`);
  const { body } = await mcpCall(doFetch, 'tools/call', { name: 'search_tools', arguments: { query: 'Excel formula problem' } });
  const names = JSON.parse(body.result.content[0].text).results.map(t => t.name);
  check('worker happy path: Excel Verified-5 matches reference order',
    JSON.stringify(names) === JSON.stringify(['GPTExcel', 'Formula Bot', 'ChatGPT', 'Claude', 'AI Excel Translator']), names.join(' | '));
}

// 2. Fetch blocked WITH a cached copy -> stale cache served, search works.
{
  const cache = makeCache();
  const doFetch1 = await runWorker({ fetchImpl: happyFetch, cache });
  await doFetch1('/health'); // populates the cache
  const doFetch2 = await runWorker({ fetchImpl: failingFetch, cache });
  const h = await doFetch2('/health');
  const hj = await h.json();
  check('fetch blocked + cache present: /health still serves snapshot', h.status === 200 && hj.verified === 733);
  const { body } = await mcpCall(doFetch2, 'tools/call', { name: 'get_tool', arguments: { url: 'https://gptexcel.uk/' } });
  check('fetch blocked + cache present: get_tool still answers', body.result?.structuredContent?.name === 'GPTExcel');
}

// 3. Fetch blocked with NO cache -> 503, never fabricated tools.
{
  const doFetch = await runWorker({ fetchImpl: failingFetch, cache: makeCache() });
  const h = await doFetch('/health');
  const hj = await h.json();
  check('fetch blocked + no cache: /health is 503, not a fake snapshot',
    h.status === 503 && hj.error === 'snapshot_unavailable', `status=${h.status}`);
  const res = await doFetch('/mcp', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'search_tools', arguments: { query: 'Excel formula problem' } } }),
  });
  const bj = await res.json();
  check('fetch blocked + no cache: /mcp is 503 with no tool list',
    res.status === 503 && !JSON.stringify(bj).includes('GPTExcel'), `status=${res.status}`);
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
