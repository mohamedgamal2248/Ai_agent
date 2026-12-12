/* AiWay core: provider adapters. No DOM.
   An adapter turns one model request into the provider's HTTP format and turns the reply (JSON or a stream)
   back into one assistant message: {role, content, tool_calls?, finish}. Every adapter has the same shape:
     id, matches(provider), endpoint(provider), headers(provider), buildBody(req), readStream(body, on), fromJSON(json, req)
   Today there is one adapter for the OpenAI chat-completions format (OpenAI, OpenRouter, Meta via /api/meta,
   Gemini's OpenAI endpoint, and most others). Native Anthropic and Gemini adapters plug in the same way later. */
(function (G) {
  const C = G.AiCore || (G.AiCore = {});
  const REASONING_MODEL = /^(openai\/)?(o[1-9]|gpt-5|gpt-6)/i;

  /* Text tool mode, for models without native function calling: calls are written as <tool_call>{json}</tool_call>. */
  C.parseTextCalls = function parseTextCalls(t) {
    const calls = []; let n = 0;
    const text = String(t || '').replace(/<tool_call>\s*([\s\S]*?)\s*(?:<\/tool_call>|$)/g, (_, body) => {
      let j = null; body = body.replace(/^```(?:json)?\s*|\s*```$/g, '');
      try { j = JSON.parse(body); } catch {}
      const name = j?.name || (body.match(/"name"\s*:\s*"(\w+)"/) || [])[1] || 'unknown';
      const ar = j ? (j.arguments ?? j.args ?? {}) : body;
      calls.push({ id: 'tc_' + Date.now().toString(36) + (n++), type: 'function', function: { name, arguments: typeof ar === 'string' ? ar : JSON.stringify(ar) } });
      return '';
    }).trim();
    return { text, calls };
  };
  C.toTextMsgs = function toTextMsgs(ms) {
    const out = [];
    for (const m of ms) {
      let x;
      if (m.role === 'assistant' && m.tool_calls?.length) x = { role: 'assistant', content: (m.content || '') + '\n' + m.tool_calls.map((c) => '<tool_call>{"name":"' + c.function.name + '","arguments":' + (c.function.arguments || '{}') + '}</tool_call>').join('\n') };
      else if (m.role === 'tool') x = { role: 'user', content: '<tool_result name="' + m.name + '">' + m.content + '</tool_result>' };
      else x = { role: m.role, content: m.content };
      const l = out[out.length - 1];
      if (l && x.role === 'user' && l.role === 'user' && typeof l.content === 'string' && typeof x.content === 'string') l.content += '\n' + x.content;
      else out.push(x);
    }
    return out;
  };
  /* One finished message, in the same shape whatever the mode. */
  C.finishMessage = function finishMessage(m, textMode) {
    if (textMode) { const t = C.parseTextCalls(m.content || ''); return { role: 'assistant', content: t.text, tool_calls: t.calls.length ? t.calls : undefined }; }
    (m.tool_calls || []).forEach((c) => { if (c.function && typeof c.function.arguments === 'object') c.function.arguments = JSON.stringify(c.function.arguments); });
    return m;
  };

  const openai = {
    id: 'openai-chat',
    matches: () => true,
    endpoint: (p) => String(p.url || '').replace(/\/+$/, '') + '/chat/completions',
    headers: (p) => ({ 'Content-Type': 'application/json', Authorization: 'Bearer ' + p.key }),
    /* req: {url, model, messages, stream, mode: none|auto|req|text, tools, force, effort, effortSetting, code, noReason, noUsage} */
    buildBody(req) {
      const b = { model: req.model, messages: req.mode === 'text' ? C.toTextMsgs(req.messages) : req.messages, stream: !!req.stream, temperature: req.code ? 0.2 : 0.6 };
      if (/openrouter\.ai/i.test(req.url || '')) {
        if (!req.noReason) b.reasoning = { effort: req.effort };
        if (REASONING_MODEL.test(req.model)) delete b.temperature;
      } else if (req.effortSetting !== 'off' && /openai\.com/i.test(req.url || '') && REASONING_MODEL.test(req.model)) {
        b.reasoning_effort = req.effort === 'minimal' ? 'low' : req.effort; delete b.temperature;
      }
      if (req.stream && !req.noUsage) b.stream_options = { include_usage: true };
      if (req.mode === 'req' || req.mode === 'auto') { b.tools = req.tools; b.tool_choice = req.mode === 'req' ? req.force : 'auto'; }
      return b;
    },
    fromJSON(j, req) {
      if (j.error) throw Error(j.error.message || 'API error');
      return C.finishMessage(j.choices?.[0]?.message || { role: 'assistant', content: '' }, req?.mode === 'text');
    },
    /* Reads an SSE body. on: {text(chunk), tools(list), reasoning(text), usage(u), id(id), first(), knownTool(name)}.
       In text tool mode the visible text stops at the first <tool_call so the raw call never flashes on screen. */
    async readStream(body, on = {}, textMode = false) {
      const rd = body.getReader(), dec = new TextDecoder(), list = [], byId = {}, byIdx = {};
      let buf = '', content = '', shown = 0, fin = '', first = false;
      const mk = (id) => { const c = { id, type: 'function', function: { name: '', arguments: '' } }; list.push(c); return c; };
      const slot = (x) => {
        const ix = x.index ?? 0;
        if (x.id && byId[x.id]) return byId[x.id];
        if (x.id) { const c = mk(x.id); byId[x.id] = c; byIdx[ix] = c; return c; }
        return byIdx[ix] || (byIdx[ix] = mk('call_' + list.length));
      };
      const feed = () => {
        let cut = content.indexOf('<tool_call');
        if (cut < 0) { const j = content.lastIndexOf('<'); if (j >= 0 && '<tool_call'.startsWith(content.slice(j))) cut = j; }
        const vis = cut < 0 ? content : content.slice(0, cut);
        if (vis.length > shown) { on.text?.(vis.slice(shown)); shown = vis.length; }
        if (cut >= 0 && content.startsWith('<tool_call', cut)) {
          const tail = content.slice(cut), nm = (tail.match(/"name"\s*:\s*"(\w+)"/) || [])[1], ai = tail.indexOf('"arguments"');
          if (nm) on.tools?.([{ function: { name: nm, arguments: ai >= 0 ? tail.slice(ai + 11) : '' } }]);
        }
      };
      for (;;) {
        const { done, value } = await rd.read(); if (done) break;
        buf += dec.decode(value, { stream: true }); const ls = buf.split('\n'); buf = ls.pop();
        for (const l of ls) {
          const t = l.trim(); if (!t.startsWith('data:')) continue;
          const sd = t.slice(5).trim(); if (sd === '[DONE]') continue;
          let pk; try { pk = JSON.parse(sd); } catch { continue; }
          if (pk.error) throw Error(pk.error.message || 'Streaming API error');
          if (pk.usage) on.usage?.(pk.usage);
          if (pk.id) on.id?.(pk.id);
          const ch = pk.choices?.[0], d = ch?.delta || {};
          if (ch?.finish_reason) fin = ch.finish_reason;
          if (!first && (d.content || d.tool_calls?.length || d.reasoning || d.reasoning_content)) { first = true; on.first?.(); }
          if (d.reasoning_content || d.reasoning) on.reasoning?.(String(d.reasoning_content || d.reasoning));
          if (d.content) { content += d.content; if (textMode) feed(); else on.text?.(d.content); }
          for (const x of d.tool_calls || []) {
            const c = slot(x), f = x.function || {};
            if (f.name) { if (!c.function.name) c.function.name = f.name; else if (f.name !== c.function.name && !on.knownTool?.(c.function.name)) c.function.name += f.name; }
            if (f.arguments != null) c.function.arguments += typeof f.arguments === 'string' ? f.arguments : JSON.stringify(f.arguments);
          }
          if (!textMode && d.tool_calls?.length) on.tools?.(list);
        }
      }
      if (textMode) { const m = C.finishMessage({ content }, true); m.finish = fin; return m; }
      const live = list.filter((c) => c.function.name);
      return { role: 'assistant', content, tool_calls: live.length ? live : undefined, finish: fin };
    },
  };

  /* A complete request with no page state: used by the headless loop (Node tests, evaluation, server later).
     p: {url, key, model}. Returns the message plus its usage. */
  C.chat = async function chat(p, messages, { tools = [], signal, onText, fetchFn = G.fetch, stream = true, effort = 'low' } = {}) {
    const ad = C.adapterFor(p), mode = tools.length ? 'auto' : 'none';
    const req = { url: p.url, model: p.model, messages, stream, mode, tools, effort, effortSetting: 'auto' };
    const r = await fetchFn(ad.endpoint(p), { method: 'POST', signal, headers: ad.headers(p), body: JSON.stringify(ad.buildBody(req)) });
    if (!r.ok) { const t = await r.text(); C.capsFromError?.(p.model, t); throw Error(r.status + ' ' + t.slice(0, 300)); }
    let usage = null;
    if (!stream || (r.headers.get('content-type') || '').includes('application/json')) { const j = await r.json(); const m = ad.fromJSON(j, req); m.usage = j.usage || null; return m; }
    const m = await ad.readStream(r.body, { text: onText, usage: (u) => { usage = u; } }, false);
    m.usage = usage; return m;
  };

  const adapters = [openai];
  C.registerAdapter = (a) => adapters.unshift(a);
  C.adapterFor = (p) => adapters.find((a) => a.matches(p || {})) || openai;
  C.adapters = adapters;
})(globalThis);
