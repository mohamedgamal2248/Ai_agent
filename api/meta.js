// Same-origin relay to the Meta Model API (Muse models), so the browser never depends on api.meta.ai CORS.
// /api/meta/v1/<path> is rewritten here (vercel.json). The user's own key arrives in the Authorization header
// and is forwarded as-is; nothing is stored or logged.
const UPSTREAM = 'https://api.meta.ai/v1/';
const ALLOWED = /^(models|models\/[\w.:-]+|chat\/completions|responses|images\/generations)$/;

export default async function handler(req, res) {
  const path = String(req.query.path || '').replace(/^\/+|\/+$/g, '');
  if (!ALLOWED.test(path)) { res.status(404).json({ error: { message: 'Unsupported path: ' + path } }); return; }
  if (!['GET', 'POST'].includes(req.method)) { res.status(405).json({ error: { message: 'GET or POST only' } }); return; }
  if (!req.headers.authorization) { res.status(401).json({ error: { message: 'Missing API key (Authorization: Bearer ...)' } }); return; }
  let body;
  if (req.method === 'POST') body = typeof req.body === 'string' || Buffer.isBuffer(req.body) ? req.body : JSON.stringify(req.body ?? {});
  let r;
  try {
    r = await fetch(UPSTREAM + path, {
      method: req.method,
      headers: { Authorization: req.headers.authorization, 'Content-Type': 'application/json', Accept: req.headers.accept || 'application/json, text/event-stream' },
      body,
    });
  } catch (e) {
    res.status(502).json({ error: { message: 'Meta API unreachable: ' + String(e?.message || e).slice(0, 200) } });
    return;
  }
  res.status(r.status);
  for (const h of ['content-type', 'retry-after', 'x-request-id']) { const v = r.headers.get(h); if (v) res.setHeader(h, v); }
  res.setHeader('Cache-Control', 'no-store');
  if (!r.body) { res.end(); return; }
  for await (const chunk of r.body) res.write(chunk);
  res.end();
}
