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

export function parseDuckLite(html) {
  const out = [], h = String(html);
  const re = /<a([^>]*class=['"]result-link['"][^>]*)>([\s\S]*?)<\/a>/gi;
  let m;
  while ((m = re.exec(h))) {
    const href = (m[1].match(/href=['"]([^'"]+)['"]/i) || [])[1];
    if (!href) continue;
    let url = href.replace(/&amp;/g, '&');
    const ud = url.match(/[?&]uddg=([^&]+)/);
    if (ud) url = decodeURIComponent(ud[1]);
    if (url.startsWith('//')) url = 'https:' + url;
    const rest = h.slice(re.lastIndex, re.lastIndex + 3000);
    const sn = rest.match(/class=['"]result-snippet['"][^>]*>([\s\S]*?)<\/td>/i);
    if (okUrl(url)) out.push({ title: text(m[2]), url, description: text(sn?.[1]) });
  }
  return out;
}

export function parseMojeek(html) {
  const out = [];
  for (const b of String(html).split(/<li[^>]*>\s*<a[^>]+class="ob"/i).slice(1)) {
    const u = b.match(/href="([^"]+)"/i);
    const t = b.match(/<h2[^>]*>\s*<a[^>]*>([\s\S]*?)<\/a>/i);
    const d = b.match(/<p class="s"[^>]*>([\s\S]*?)<\/p>/i);
    if (u && okUrl(u[1])) out.push({ title: text(t?.[1] || u[1]), url: u[1].replace(/&amp;/g, '&'), description: text(d?.[1]) });
  }
  return out;
}

const STATUS = {};
async function get(url, init = {}) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), 9000);
  const host = new URL(url).hostname;
  try {
    const r = await fetch(url, { ...init, signal: ctl.signal, headers: { 'User-Agent': UA, 'Accept-Language': 'ar,en;q=0.8', Accept: 'text/html,application/json', ...(init.headers || {}) } });
    STATUS[host] = r.status;
    return r.ok ? await r.text() : '';
  } catch (e) { STATUS[host] = 'error'; return ''; } finally { clearTimeout(t); }
}

// Keep only results that actually mention the query (engines sometimes serve generic pages to servers).
export function relevant(results, q) {
  const norm = (x) => String(x || '').toLowerCase().normalize('NFKC').replace(/[\u064B-\u065F]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي');
  const toks = [...new Set(norm(q).split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 2 && !/^(the|and|for|with|what|how|من|في|على|عن|الى|إلى|ما|هو|هي)$/.test(w)))];
  if (!toks.length) return results;
  const need = Math.max(1, Math.ceil(toks.length * 0.5));
  return results.filter((r) => { const h = norm(r.title + ' ' + r.description + ' ' + decodeURIComponent(r.url)); return toks.filter((w) => h.includes(w) || h.includes(w.replace(/^ال/, ''))).length >= need; });
}

async function wiki(q, ar, n) {
  const lang = ar ? 'ar' : 'en';
  const j = await get('https://' + lang + '.wikipedia.org/w/api.php?action=query&list=search&format=json&utf8=1&srlimit=' + Math.min(3, n) + '&srsearch=' + encodeURIComponent(q));
  try { return (JSON.parse(j).query?.search || []).map((x) => ({ title: x.title + ' — Wikipedia', url: 'https://' + lang + '.wikipedia.org/wiki/' + encodeURIComponent(x.title.replace(/ /g, '_')), description: text(x.snippet) })); } catch { return []; }
}

export default async function handler(req, res) {
  if (req.method !== 'GET') { res.status(405).json({ error: 'GET only' }); return; }
  const q = String(req.query.q || '').trim().slice(0, 300);
  const n = Math.max(1, Math.min(10, parseInt(req.query.n, 10) || 6));
  const df = ['d', 'w', 'm', 'y'].includes(req.query.df) ? req.query.df : '';
  if (!q) { res.status(400).json({ error: 'q is required' }); return; }
  const ar = /[\u0600-\u06FF]/.test(q);
  const form = { 'Content-Type': 'application/x-www-form-urlencoded' };
  const fr = { d: 'ex1%3a%22ez1%22', w: 'ex1%3a%22ez2%22', m: 'ex1%3a%22ez3%22' }[df];
  const engines = [
    ['duckduckgo', async () => parseDuck(await get('https://html.duckduckgo.com/html/', { method: 'POST', body: new URLSearchParams({ q, kl: ar ? 'xa-ar' : 'wt-wt', ...(df ? { df } : {}) }), headers: form }))],
    ['duckduckgo-lite', async () => parseDuckLite(await get('https://lite.duckduckgo.com/lite/', { method: 'POST', body: new URLSearchParams({ q, kl: ar ? 'xa-ar' : 'wt-wt', ...(df ? { df } : {}) }), headers: form }))],
    ['mojeek', async () => parseMojeek(await get('https://www.mojeek.com/search?q=' + encodeURIComponent(q) + (df ? '&since=' + { d: 'day', w: 'week', m: 'month', y: 'year' }[df] : '')))],
    ['bing', async () => parseBing(await get('https://www.bing.com/search?q=' + encodeURIComponent(q) + '&count=' + n + (ar ? '&setlang=ar' : '&setlang=en') + (fr ? '&filters=' + fr : '')))],
  ];
  let results = [], source = '';
  const debug = {};
  for (const [name, run] of engines) {
    const r = relevant(await run(), q);
    debug[name] = r.length;
    if (r.length >= Math.min(3, n)) { results = r; source = name; break; }
    if (r.length > results.length) { results = r; source = name; }
  }
  if (results.length < n) { const w = await wiki(q, ar, n); debug.wikipedia = w.length; if (w.length) { results = results.concat(w); source = source ? source + '+wikipedia' : 'wikipedia'; } }
  debug.status = STATUS;
  const seen = new Set();
  results = results.filter((r) => { const k = r.url.replace(/[#?].*$/, ''); if (seen.has(k)) return false; seen.add(k); return true; }).slice(0, n);
  res.setHeader('Cache-Control', 'public, s-maxage=600, stale-while-revalidate=3600');
  if (!results.length) { res.status(502).json({ error: 'no results from search engines', query: q }); return; }
  res.status(200).json({ query: q, source, results, ...(req.query.debug ? { debug } : {}) });
}
