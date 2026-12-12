// Test server: serves the site from the repo root and fakes an OpenAI-compatible provider at /mock/v1,
// on the same origin so the page needs no CORS. Each test queues the replies it wants with
// POST /mock/__script and reads what the page sent with GET /mock/__log.
//
// A scripted reply is one of:
//   { text: "..." }                                 streamed assistant text
//   { tools: [{ name, args }], text?: "..." }       streamed tool calls (optional text before them)
//   { status: 429, body?: {...}, retryAfter?: 1 }   an HTTP error
//   { hang: true }                                  never answers (for abort tests)
//   { json: {...} }                                 a raw JSON body (non-stream endpoints)
// Requests with no reply queued get { text: "OK" }.
import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json',
  '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.wasm': 'application/wasm', '.woff2': 'font/woff2',
};

export function createServer() {
  let queue = [];
  const log = [];
  let searchResults = null;

  const readBody = (req) => new Promise((ok) => { const c = []; req.on('data', (d) => c.push(d)); req.on('end', () => ok(Buffer.concat(c).toString('utf8'))); });

  function sse(res, reply, model) {
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store' });
    const id = 'chatcmpl-' + log.length;
    const send = (delta, finish = null, extra = {}) => res.write('data: ' + JSON.stringify({ id, object: 'chat.completion.chunk', model, choices: [{ index: 0, delta, finish_reason: finish }], ...extra }) + '\n\n');
    send({ role: 'assistant' });
    if (reply.text) for (const part of String(reply.text).match(/[\s\S]{1,12}/g)) send({ content: part });
    if (reply.tools) {
      reply.tools.forEach((t, i) => {
        const args = JSON.stringify(t.args || {});
        send({ tool_calls: [{ index: i, id: 'call_' + log.length + '_' + i, type: 'function', function: { name: t.name, arguments: '' } }] });
        for (const part of args.match(/[\s\S]{1,20}/g) || ['']) send({ tool_calls: [{ index: i, function: { arguments: part } }] });
      });
    }
    send({}, reply.tools ? 'tool_calls' : 'stop');
    res.write('data: ' + JSON.stringify({ id, object: 'chat.completion.chunk', model, choices: [], usage: { prompt_tokens: 100, completion_tokens: 20, total_tokens: 120, ...(reply.cost != null ? { cost: reply.cost } : {}) } }) + '\n\n');
    res.write('data: [DONE]\n\n');
    res.end();
  }

  function json(res, code, body, headers = {}) {
    res.writeHead(code, { 'Content-Type': 'application/json', ...headers });
    res.end(JSON.stringify(body));
  }

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://x');
    const p = url.pathname;
    try {
      if (p === '/mock/__script' && req.method === 'POST') { queue = JSON.parse(await readBody(req) || '[]'); log.length = 0; return json(res, 200, { ok: true }); }
      if (p === '/mock/__search' && req.method === 'POST') { searchResults = JSON.parse(await readBody(req) || 'null'); return json(res, 200, { ok: true }); }
      if (p === '/mock/__log') return json(res, 200, log);
      if (p === '/mock/v1/models') return json(res, 200, { object: 'list', data: [{ id: 'mock-model' }, { id: 'mock-vision' }] });
      if (p.startsWith('/mock/v1/') || p.startsWith('/api/meta/v1/')) {
        const raw = req.method === 'POST' ? await readBody(req) : '';
        let body = {};
        try { body = raw ? JSON.parse(raw) : {}; } catch {}
        log.push({ path: p.replace(/^\/(mock|api\/meta)\/v1\//, ''), meta: p.startsWith('/api/meta'), auth: req.headers.authorization || '', body });
        const reply = queue.length ? queue.shift() : { text: 'OK' };
        if (reply.hang) { req.on('close', () => {}); return; }
        if (reply.status) return json(res, reply.status, reply.body || { error: { message: 'scripted ' + reply.status } }, reply.retryAfter != null ? { 'Retry-After': String(reply.retryAfter) } : {});
        if (reply.json) return json(res, 200, reply.json);
        if (body.stream) return sse(res, reply, body.model || 'mock-model');
        const message = { role: 'assistant', content: reply.text || '' };
        if (reply.tools) message.tool_calls = reply.tools.map((t, i) => ({ id: 'call_' + i, type: 'function', function: { name: t.name, arguments: JSON.stringify(t.args || {}) } }));
        return json(res, 200, { id: 'x', object: 'chat.completion', model: body.model, choices: [{ index: 0, message, finish_reason: reply.tools ? 'tool_calls' : 'stop' }], usage: { prompt_tokens: 100, completion_tokens: 20, total_tokens: 120 } });
      }
      if (p === '/api/search') {
        const q = url.searchParams.get('q') || '';
        const results = searchResults || [{ title: 'Result for ' + q, url: 'https://example.com/a', description: 'About ' + q }, { title: 'Second ' + q, url: 'https://example.com/b', description: 'More ' + q }];
        return json(res, 200, { query: q, source: 'mock', results });
      }
      // static files
      let file = normalize(join(ROOT, decodeURIComponent(p === '/' ? '/index.html' : p)));
      if (!file.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
      const st = await stat(file).catch(() => null);
      if (!st || !st.isFile()) { res.writeHead(404); return res.end('not found'); }
      res.writeHead(200, { 'Content-Type': TYPES[extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
      res.end(await readFile(file));
    } catch (e) {
      res.writeHead(500); res.end(String(e));
    }
  });
  return server;
}

if (import.meta.url === 'file://' + process.argv[1]) {
  const port = +process.env.PORT || 8817;
  createServer().listen(port, () => console.log('test server on http://localhost:' + port));
}
