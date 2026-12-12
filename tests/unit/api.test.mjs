import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sameSite, rateLimit } from '../../api/_lib/guard.js';
import meta from '../../api/meta.js';

const H = (h) => ({ headers: { host: 'ai-agent-sooty-chi.vercel.app', ...h } });
const mkRes = () => { const r = { code: 0, h: {}, chunks: [], headersSent: false, on() {}, status(c) { r.code = c; return r; }, json(j) { r.body = j; r.headersSent = true; return r; }, setHeader(k, v) { r.h[k] = v; }, write(c) { r.chunks.push(Buffer.from(c).toString()); }, end() { r.ended = true; } }; return r; };
const req = (o) => ({ method: 'POST', query: { path: 'chat/completions' }, body: {}, ...o, headers: { host: 'x', authorization: 'Bearer test-key-123', ...(o.headers || {}) } });

test('sameSite allows our origin and header-less clients, refuses other sites', () => {
  assert.ok(sameSite(H({ origin: 'https://ai-agent-sooty-chi.vercel.app', 'sec-fetch-site': 'same-origin' })));
  assert.ok(sameSite(H({})));
  assert.ok(!sameSite(H({ origin: 'https://evil.example' })));
  assert.ok(!sameSite(H({ 'sec-fetch-site': 'cross-site' })));
});

test('rateLimit refuses calls past the limit in a window', () => {
  let last;
  for (let i = 0; i < 31; i++) last = rateLimit('t:1.2.3.4', 30, 60000);
  assert.equal(last.ok, false);
  assert.ok(last.retryAfter > 0);
});

test('meta relay forwards to the Meta API and streams the body back', async () => {
  const orig = globalThis.fetch;
  let seen;
  globalThis.fetch = async (u, o) => { seen = { u, auth: o.headers.Authorization }; return new Response('data: ok\n\n', { headers: { 'content-type': 'text/event-stream' } }); };
  try {
    const res = mkRes();
    await meta(req({ headers: { origin: 'https://x' } }), res);
    assert.equal(res.code, 200);
    assert.equal(res.chunks.join(''), 'data: ok\n\n');
    assert.equal(seen.u, 'https://api.meta.ai/v1/chat/completions');
    assert.equal(seen.auth, 'Bearer test-key-123');
  } finally { globalThis.fetch = orig; }
});

test('meta relay refuses foreign origins, unknown paths, missing keys and huge bodies', async () => {
  let res = mkRes(); await meta(req({ headers: { origin: 'https://evil.example' } }), res); assert.equal(res.code, 403);
  res = mkRes(); await meta(req({ query: { path: 'files' } }), res); assert.equal(res.code, 404);
  res = mkRes(); await meta({ ...req({}), headers: { host: 'x' } }, res); assert.equal(res.code, 401);
  res = mkRes(); await meta(req({ body: 'x'.repeat(5 * 1024 * 1024) }), res); assert.equal(res.code, 413);
});
