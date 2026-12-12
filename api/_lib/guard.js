// Request guards shared by the API functions (files under api/_lib are not deployed as routes).
// The rate limiter lives in instance memory: it slows bursts that reach one warm instance, but it is
// not a global limit across instances. A shared store (KV / Supabase) replaces it in Phase 4.

const BUCKETS = new Map(); // key -> { n, reset }
const STREAMS = new Map(); // ip -> open streams

export function clientIp(req) {
  const xf = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
  return xf || String(req.headers['x-real-ip'] || req.socket?.remoteAddress || 'unknown');
}

// Refuse calls made by other websites from a browser. Non-browser clients send neither header
// and are left to the rate limit, which is the real control.
export function sameSite(req) {
  const site = String(req.headers['sec-fetch-site'] || '');
  if (site === 'cross-site') return false;
  const origin = req.headers.origin;
  if (!origin || origin === 'null') return site !== 'cross-site';
  let host;
  try { host = new URL(origin).host; } catch { return false; }
  const self = String(req.headers['x-forwarded-host'] || req.headers.host || '');
  return host === self || /^localhost(:\d+)?$|^127\.0\.0\.1(:\d+)?$/.test(host);
}

// Fixed window: at most `limit` calls per `windowMs` for this key.
export function rateLimit(key, limit, windowMs) {
  const now = Date.now();
  let b = BUCKETS.get(key);
  if (!b || b.reset <= now) { b = { n: 0, reset: now + windowMs }; BUCKETS.set(key, b); }
  b.n++;
  if (BUCKETS.size > 5000) for (const [k, v] of BUCKETS) if (v.reset <= now) BUCKETS.delete(k);
  return { ok: b.n <= limit, retryAfter: Math.ceil((b.reset - now) / 1000) };
}

export function openStream(ip, max) {
  const n = STREAMS.get(ip) || 0;
  if (n >= max) return null;
  STREAMS.set(ip, n + 1);
  let done = false;
  return () => { if (done) return; done = true; const m = (STREAMS.get(ip) || 1) - 1; if (m > 0) STREAMS.set(ip, m); else STREAMS.delete(ip); };
}

// Applies the origin check and the rate limit; sends the error response and returns false when refused.
export function guard(req, res, { name, limit, windowMs = 60_000 }) {
  if (!sameSite(req)) { res.status(403).json({ error: { message: 'Cross-site requests are not allowed' } }); return false; }
  const ip = clientIp(req);
  const r = rateLimit(name + ':' + ip, limit, windowMs);
  if (!r.ok) { res.setHeader('Retry-After', String(r.retryAfter)); res.status(429).json({ error: { message: 'Too many requests, retry in ' + r.retryAfter + 's' } }); return false; }
  return ip;
}
