// SolveFind MCP — local dev/test server (Node, no dependencies).
// Loads verified-tools.json from disk and serves the same JSON-RPC
// surface as the Cloudflare Worker (mcp/worker.js). NOT the deployment
// target — it exists so the server can be smoke-tested without any
// account, and so the coordinator can verify behaviour before deploy.
//
//   node mcp/local-server.mjs [port]   (default 8787)
//   GET  /        human-readable page
//   GET  /health {"ok":true,"snapshot":"<generated>","verified":733}
//   POST /mcp    MCP Streamable HTTP (JSON-RPC 2.0)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  SERVER_NAME, SERVER_VERSION, handleJsonRpc, createRateLimiter,
} from './core.mjs';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const SNAPSHOT_PATH = path.join(ROOT, '..', 'verified-tools.json');
const PORT = Number(process.argv[2] || process.env.PORT || 8787);

let snapshot;
try {
  snapshot = JSON.parse(fs.readFileSync(SNAPSHOT_PATH, 'utf8'));
} catch (e) {
  console.error(`cannot read ${SNAPSHOT_PATH}: ${e.message}`);
  console.error('Run: python3 build_verified_snapshot.py');
  process.exit(1);
}
if (!snapshot.tools || snapshot.verified_count !== snapshot.tools.length) {
  console.error('snapshot inconsistent: verified_count != tools.length');
  process.exit(1);
}

const checkRate = createRateLimiter();

const server = http.createServer((req, res) => {
  const ip = req.socket.remoteAddress || 'unknown';
  const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  res.setHeader('Access-Control-Allow-Origin', '*');

  if (req.method === 'GET' && url.pathname === '/') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(`<!doctype html><title>SolveFind MCP</title><h1>SolveFind MCP — read-only</h1>`
      + `<p>Search SolveFind's verified-alive tools. No key. No writes.</p>`
      + `<p>Endpoint: <code>POST /mcp</code> (MCP Streamable HTTP, JSON-RPC 2.0). `
      + `Tools: <code>search_tools</code>, <code>get_tool</code>, <code>list_categories</code>, <code>get_verified_five</code>.</p>`
      + `<p>Snapshot: ${snapshot.generated} · ${snapshot.verified_count} verified tools.</p>`);
    return;
  }
  if (req.method === 'GET' && url.pathname === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: true, snapshot: snapshot.generated, verified: snapshot.verified_count }));
    return;
  }
  if (req.method !== 'POST' || url.pathname !== '/mcp') {
    res.writeHead(404, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'not_found' }));
    return;
  }
  const rate = checkRate(ip);
  if (!rate.allowed) {
    res.writeHead(429, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'rate_limited', retry_after_seconds: rate.retryAfterSeconds }));
    return;
  }
  let body = '';
  req.on('data', c => { body += c; if (body.length > 1_000_000) req.destroy(); });
  req.on('end', () => {
    let msg;
    try { msg = JSON.parse(body); } catch {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }));
      return;
    }
    const reply = handleJsonRpc(snapshot, msg);
    if (reply === null) { res.writeHead(202); res.end(); return; } // notification
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(reply));
  });
});

server.listen(PORT, () => {
  console.log(`${SERVER_NAME} v${SERVER_VERSION} listening on http://localhost:${PORT}/mcp`);
  console.log(`snapshot ${snapshot.generated} · ${snapshot.verified_count} verified tools`);
});
