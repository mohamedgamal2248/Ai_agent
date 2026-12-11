// Free web search for AiWay (no API key): DuckDuckGo HTML results, with Bing HTML as a fallback.
// GET /api/search?q=...&n=6&df=d|w|m|y  ->  { query, source, results:[{title,url,description}] }
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36';
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'", '#x27': "'", nbsp: ' ', apos: "'" };
const text = (s) => String(s || '')
  .replace(/<[^>]+>/g, '')
  .replace(/&(#x[0-9a-f]+|#\d+|[a-z0-9]+);/gi, (m, e) => {
    if (ENT[e.toLowerCase()] !== undefined) return ENT[e.toLowerCase()];
    if (e[0] === '#') { const n = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10); return Number.isFinite(n) ? String.fromCodePoint(n) : m; }
    return m;
  })
  .replace(/\s+/g, ' ')
  .trim();
const okUrl = (u) => /^https?:\/\//i.test(u) && !/duckduckgo\.com\/y\.js|bing\.com\/aclick/i.test(u);

export function parseDuck(html) {
  const out = [];
  const blocks = String(html).split(/<div[^>]+class="[^"]*\bresult\b[^"]*"/i).slice(1);
  for (const b of blocks) {
    if (/result--ad\b/i.test(b.slice(0, 200))) continue;
    const a = b.match(/<a[^>]+class="[^"]*result__a[^"]*"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/i);
    if (!a) continue;
    let url = a[1].replace(/&amp;/g, '&');
    const ud = url.match(/[?&]uddg=([^&]+)/);
    if (ud) url = decodeURIComponent(ud[1]);
    if (url.startsWith('//')) url = 'https:' + url;
    const sn = b.match(/class="[^"]*result__snippet[^"]*"[^>]*>([\s\S]*?)<\/(?:a|div|td)>/i);
    if (okUrl(url)) out.push({ title: text(a[2]), url, description: text(sn?.[1]) });
  }
  return out;
}

export function parseBing(html) {
  const out = [];
  for (const b of String(html).split(/<li class="b_algo"/i).slice(1)) {
    const a = b.match(/<h2[^>]*>\s*<a[^>]+href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/i);
    if (!a) continue;
    let url = a[1].replace(/&amp;/g, '&');
    const u = url.match(/[?&]u=a1([^&]+)/); // bing.com/ck/a redirect
    if (u) { try { url = Buffer.from(u[1].replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8'); } catch {} }
    const p = b.match(/<p[^>]*>([\s\S]*?)<\/p>/i) || b.match(/class="b_lineclamp\d?"[^>]*>([\s\S]*?)<\/(?:p|div)>/i);
    if (okUrl(url)) out.push({ title: text(a[2]), url, description: text(p?.[1]) });
  }
  return out;
}

async function get(url, init = {}) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), 9000);
  try {
    const r = await fetch(url, { ...init, signal: ctl.signal, headers: { 'User-Agent': UA, 'Accept-Language': 'ar,en;q=0.8', Accept: 'text/html', ...(init.headers || {}) } });
    return r.ok ? await r.text() : '';
  } catch { return ''; } finally { clearTimeout(t); }
}

export default async function handler(req, res) {
  if (req.method !== 'GET') { res.status(405).json({ error: 'GET only' }); return; }
  const q = String(req.query.q || '').trim().slice(0, 300);
  const n = Math.max(1, Math.min(10, parseInt(req.query.n, 10) || 6));
  const df = ['d', 'w', 'm', 'y'].includes(req.query.df) ? req.query.df : '';
  if (!q) { res.status(400).json({ error: 'q is required' }); return; }
  let results = [], source = 'duckduckgo';
  const body = new URLSearchParams({ q, kl: 'wt-wt', ...(df ? { df } : {}) });
  results = parseDuck(await get('https://html.duckduckgo.com/html/', { method: 'POST', body, headers: { 'Content-Type': 'application/x-www-form-urlencoded' } }));
  if (!results.length) {
    source = 'bing';
    const fr = { d: 'ex1%3a%22ez1%22', w: 'ex1%3a%22ez2%22', m: 'ex1%3a%22ez3%22' }[df];
    results = parseBing(await get('https://www.bing.com/search?q=' + encodeURIComponent(q) + '&count=' + n + (fr ? '&filters=' + fr : '')));
  }
  const seen = new Set();
  results = results.filter((r) => { const k = r.url.replace(/[#?].*$/, ''); if (seen.has(k)) return false; seen.add(k); return true; }).slice(0, n);
  res.setHeader('Cache-Control', 'public, s-maxage=600, stale-while-revalidate=3600');
  if (!results.length) { res.status(502).json({ error: 'no results from search engines', query: q }); return; }
  res.status(200).json({ query: q, source, results });
}
