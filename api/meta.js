// Same-origin relay to the Meta Model API (Muse models), so the browser never depends on api.meta.ai CORS.
// /api/meta/v1/<path> is rewritten here (vercel.json). The user's own key arrives in the Authorization header
// and is forwarded as-is; nothing is stored or logged.
import { guard, openStream } from './_lib/guard.js';

const UPSTREAM = 'https://api.meta.ai/v1/';
const ALLOWED = /^(models|models\/[\w.:-]+|chat\/completions|responses|images\/generations)$/;
const MAX_BODY = 4 * 1024 * 1024; // Vercel caps request bodies near 4.5 MB anyway
const HEAD_TIMEOUT = 90_000;      // upstream must start answering within this
const IDLE_TIMEOUT = 120_000;     // and must not go silent mid-stream for longer than this

export default async function handler(req, res) {
  const path = String(req.query.path || '').replace(/^\/+|\/+$/g, '');
  if (!ALLOWED.test(path)) { res.status(404).json({ error: { message: 'Unsupported path: ' + path } }); return; }
  if (!['GET', 'POST'].includes(req.method)) { res.status(405).json({ error: { message: 'GET or POST only' } }); return; }
  if (!/^Bearer \S{8,}$/.test(String(req.headers.authorization || ''))) { res.status(401).json({ error: { message: 'Missing API key (Authorization: Bearer ...)' } }); return; }
  const ip = guard(req, res, { name: 'meta', limit: 60 });
  if (!ip) return;
  let body;
  if (req.method === 'POST') {
    body = typeof req.body === 'string' || Buffer.isBuffer(req.body) ? req.body : JSON.stringify(req.body ?? {});
    if (Buffer.byteLength(body) > MAX_BODY) { res.status(413).json({ error: { message: 'Request body too large' } }); return; }
  }
  const release = openStream(ip, 4);
  if (!release) { res.status(429).json({ error: { message: 'Too many open requests from this device' } }); return; }
  const ctl = new AbortController();
  let timer = setTimeout(() => ctl.abort(), HEAD_TIMEOUT);
  const bump = () => { clearTimeout(timer); timer = setTimeout(() => ctl.abort(), IDLE_TIMEOUT); };
  res.on('close', () => ctl.abort()); // the browser went away: stop paying upstream
  try {
    let r;
    try {
      r = await fetch(UPSTREAM + path, {
        method: req.method,
        signal: ctl.signal,
        headers: { Authorization: req.headers.authorization, 'Content-Type': 'application/json', Accept: req.headers.accept || 'application/json, text/event-stream' },
        body,
      });
    } catch (e) {
      const msg = ctl.signal.aborted ? 'Meta API timed out' : 'Meta API unreachable: ' + String(e?.message || e).slice(0, 200);
      if (!res.headersSent) res.status(504).json({ error: { message: msg } });
      return;
    }
    res.status(r.status);
    for (const h of ['content-type', 'retry-after', 'x-request-id']) { const v = r.headers.get(h); if (v) res.setHeader(h, v); }
    res.setHeader('Cache-Control', 'no-store');
    if (!r.body) { res.end(); return; }
    bump();
    try { for await (const chunk of r.body) { bump(); res.write(chunk); } } catch {}
    res.end();
  } finally {
    clearTimeout(timer);
    release();
  }
}
