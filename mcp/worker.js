// SolveFind MCP — Cloudflare Worker (free tier). DEPLOYMENT TARGET.
// P2-16 (beat-taaft/p2-16-mcp-server-impl.md §3).
//
//   POST /mcp    MCP Streamable HTTP (JSON-RPC 2.0)
//   GET  /       human-readable page
//   GET  /health {"ok":true,"snapshot":"<generated>","verified":<count>}
//
// Snapshot: fetched from the repo raw URL on each request and cached in
// the Workers Cache API with a 1-hour max TTL, so a promotion commit
// reaches the server within ~1 hour. If the fetch fails, the cached copy
// is served; with no cache and a failed fetch it returns 503 — never a
// fabricated tool list. No database, no credentials in the Worker.
// Rate limiting: 30 req/min + 1,000 req/day per IP (in-Worker counter,
// best effort per isolate — abuse protection only, never a paywall).
// Transport: MCP Streamable HTTP only. SSE transport is deprecated and
// is NOT built.
//
// Deploy (needs the owner's Cloudflare login tap — see mcp/README.md):
//   npx wrangler deploy
// Free tier only. If the free tier ever becomes insufficient the server
// degrades (tighter rate limit), it never gains a paid tier.
import {
  SERVER_NAME, SERVER_VERSION, SNAPSHOT_URL,
  handleJsonRpc, createRateLimiter,
} from './core.mjs';

const CACHE_TTL_SECONDS = 3600; // 1 hour max
const checkRate = createRateLimiter();
let memoryCache = null; // { snapshot, fetchedAt } — isolate-local fallback

async function loadSnapshot(env, ctx) {
  const cache = caches.default;
  const req = new Request(SNAPSHOT_URL);
  const cached = await cache.match(req);
  if (cached) {
    const snap = await cached.json();
    memoryCache = { snapshot: snap, fetchedAt: Date.now() };
    return snap;
  }
  try {
    const res = await fetch(req, { cf: { cacheTtl: CACHE_TTL_SECONDS } });
    if (!res.ok) throw new Error(`raw fetch HTTP ${res.status}`);
    const snap = await res.clone().json();
    if (!snap.tools || snap.verified_count !== snap.tools.length) {
      throw new Error('snapshot inconsistent: verified_count != tools.length');
    }
    memoryCache = { snapshot: snap, fetchedAt: Date.now() };
    ctx.waitUntil(cache.put(req, res));
    return snap;
  } catch (e) {
    // Stale cache, not an error: keep serving the last good snapshot.
    if (memoryCache) return memoryCache.snapshot;
    throw e;
  }
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const ip = request.headers.get('cf-connecting-ip') || 'unknown';

    if (request.method === 'GET' && url.pathname === '/') {
      return new Response(
        '<!doctype html><title>SolveFind MCP</title><h1>SolveFind MCP — read-only</h1>'
        + '<p>Search SolveFind\'s verified-alive tools. No key. No writes.</p>'
        + '<p>Endpoint: <code>POST /mcp</code> (MCP Streamable HTTP, JSON-RPC 2.0). '
        + 'Tools: <code>search_tools</code>, <code>get_tool</code>, <code>list_categories</code>, <code>get_verified_five</code>.</p>',
        { headers: { 'Content-Type': 'text/html; charset=utf-8' } },
      );
    }

    let snapshot;
    try {
      snapshot = await loadSnapshot(env, ctx);
    } catch {
      return new Response(
        JSON.stringify({ error: 'snapshot_unavailable', message: 'Verified-tools snapshot could not be fetched and no cached copy exists. Try again later — no tools are returned rather than a fabricated list.' }),
        { status: 503, headers: { 'Content-Type': 'application/json' } },
      );
    }

    if (request.method === 'GET' && url.pathname === '/health') {
      return Response.json({ ok: true, snapshot: snapshot.generated, verified: snapshot.verified_count });
    }
    if (request.method !== 'POST' || url.pathname !== '/mcp') {
      return Response.json({ error: 'not_found' }, { status: 404 });
    }

    const rate = checkRate(ip);
    if (!rate.allowed) {
      return Response.json(
        { error: 'rate_limited', retry_after_seconds: rate.retryAfterSeconds },
        { status: 429 },
      );
    }

    let msg;
    try {
      msg = await request.json();
    } catch {
      return Response.json({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } });
    }
    const reply = handleJsonRpc(snapshot, msg);
    if (reply === null) return new Response(null, { status: 202 }); // notification
    return Response.json(reply);
  },
};
