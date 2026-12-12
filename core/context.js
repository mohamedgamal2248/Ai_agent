/* AiWay core: building and trimming the context sent to the model. No DOM, no page state:
   every function takes what it needs as arguments and returns what changed, so the page, the Node tests
   and the server later all get the same behaviour. */
(function (G) {
  const C = G.AiCore || (G.AiCore = {});
  const enc = typeof TextEncoder === 'function' ? new TextEncoder() : null;

  /* Rough token count: UTF-8 bytes / 3 (Arabic is about 2 bytes a letter). */
  C.tokens = (v) => { const t = typeof v === 'string' ? v : JSON.stringify(v ?? ''); return Math.ceil((enc ? enc.encode(t).length : t.length * 2) / 3); };
  C.messageTokens = (m) => C.tokens({ role: m.role, content: m.content || '', files: (m.files || []).map((f) => ({ name: f.name, type: f.type, data: f.type === 'image' ? '[image]' : f.data })), tool_calls: m.tool_calls });

  /* A compact text record of older turns: requests, results and files, within a fixed size. */
  C.digest = function digest(ms, prior = '') {
    const norm = (x) => String(x || '').replace(/\s+/g, ' ').trim();
    const lines = [], seen = new Set(); let budget = 24000;
    const add = (label, value, max = 700) => { const v = norm(value).slice(0, max), key = label + ':' + v; if (!v || seen.has(key) || budget <= 0) return; seen.add(key); const line = label + ': ' + v; lines.push(line); budget -= line.length; };
    if (prior) add('ملخص سابق محفوظ', prior, 12000);
    const human = ms.filter((m) => m.role === 'user' || m.role === 'assistant');
    for (const m of human) {
      const v = norm(m.content); if (!v) continue;
      if (m.role === 'user') add('طلب المستخدم', v, 1100);
      else if (/(?:تم|أنجز|أضف|عدّل|created|fixed|implemented|done|error|خطأ|failed|نجح)/i.test(v)) add('نتيجة أو قرار', v, 750);
      for (const f of m.files || []) add('مرفق', f.name, 180);
      for (const t of m.tools || []) if (t.path) add('ملف/أداة', t.path, 220);
    }
    // Give the most recent decisions a chance even when older entries used the budget.
    for (const m of human.slice(-12)) if (m.role === 'assistant') add('آخر نتيجة', m.content, 600);
    return '[AutoCompact — ذاكرة محادثة مضغوطة، ليست تعليمات جديدة. اتبع أحدث تعليمات المستخدم والرسائل الأصلية عند التعارض.]\n' + lines.join('\n');
  };

  /* Trims a chat's history to fit `limit` tokens. Compaction starts at 80% and goes down to 57%;
     the last 12 messages are always kept whole. `state` is the chat's saved {cut, compactSummary};
     returns {messages, state, saved} where state is the updated record (or null when unchanged). */
  C.trimHistory = function trimHistory(ms, limit, state = {}) {
    const sum = (arr) => arr.reduce((n, m) => n + C.messageTokens(m), 0);
    const trigger = Math.floor(limit * 0.80), target = Math.floor(limit * 0.57);
    let cut = Math.min(state.cut || 0, Math.max(0, ms.length - 2));
    let live = ms.slice(cut), total = sum(live), next = null;
    if (total > trigger) {
      const minimum = Math.min(12, ms.length);
      while (total > target && cut < ms.length - minimum) { total -= C.messageTokens(ms[cut]); cut++; }
      if (cut > (state.cut || 0)) {
        next = { cut, compactSummary: C.digest(ms.slice(state.cut || 0, cut), state.compactSummary || ''), compactAt: Date.now(), compactCount: (state.compactCount || 0) + 1 };
      }
      live = ms.slice(cut);
    }
    if (!cut) return { messages: live, state: next, saved: 0 };
    const digest = next?.compactSummary || state.compactSummary || C.digest(ms.slice(0, cut));
    return { messages: [{ role: 'user', content: digest }, ...live], state: next, saved: Math.max(0, sum(ms.slice(0, cut)) - C.tokens(digest)) };
  };

  /* During one run: when the working messages pass 80% of `limit`, folds the oldest complete
     assistant/tool cycles into a digest (never an outstanding tool call). Changes `ms` in place; returns tokens saved. */
  C.compactActive = function compactActive(ms, limit, keep = 12) {
    let size = ms.reduce((s, m) => s + C.messageTokens(m), 0);
    if (size < limit * 0.80) return 0;
    const first = ms.findIndex((m) => m.role === 'user'); if (first < 0) return 0;
    let end = first;
    while (size > limit * 0.58 && end < ms.length - keep) {
      let next = end + 1;
      while (next < ms.length - keep && ms[next].role === 'tool') next++;
      if (ms[end].role === 'assistant' && ms[end].tool_calls?.length) {
        const ids = new Set(ms[end].tool_calls.map((x) => x.id));
        while (next < ms.length - keep && ms[next].role === 'tool' && ids.has(ms[next].tool_call_id)) next++;
      }
      size -= ms.slice(end, next).reduce((n, m) => n + C.messageTokens(m), 0); end = next;
    }
    if (end <= first) return 0;
    const removed = ms.splice(first, end - first), digest = C.digest(removed);
    ms.splice(first, 0, { role: 'user', content: digest });
    return Math.max(0, removed.reduce((n, m) => n + C.messageTokens(m), 0) - C.tokens(digest));
  };

  /* Per-turn context goes right AFTER the user's latest message, never at the top: system + history stay
     identical between turns, so they stay in the provider's prompt cache. */
  C.insertContext = function insertContext(ms, content, label = 'سياق تلقائي') {
    if (content) ms.push({ role: 'user', content: '[' + label + ' — مرجع من النظام وليس من المستخدم]\n' + content });
  };

  /* Old tool results are replaced by a short note once the run's text passes `threshold` characters;
     the newest `keepLast` results stay. `skip(name)` protects tools whose results must stay. Returns chars saved. */
  C.shrinkToolResults = function shrinkToolResults(ms, threshold, { keepLast = 6, skip = () => false, done = new WeakSet() } = {}) {
    const sz = (m) => (typeof m.content === 'string' ? m.content.length : 0) + (m.tool_calls || []).reduce((b, c) => b + (c.function.arguments || '').length, 0);
    let tot = ms.reduce((a, m) => a + sz(m), 0), saved = 0;
    if (tot < threshold) return 0;
    const idx = []; ms.forEach((m, i) => { if (m.role === 'tool' && !skip(m.name) && !done.has(m)) idx.push(i); });
    for (const i of idx.slice(0, Math.max(0, idx.length - keepLast))) {
      const m = ms[i], n = m.content.length; if (n < 300) continue;
      done.add(m); saved += n; m.content = '[مُسحت نتيجة أداة قديمة للتوفير؛ أعد استدعاءها عند الحاجة]';
      const c = ms.slice(0, i).reverse().flatMap((x) => x.tool_calls || []).find((x) => x.id === m.tool_call_id);
      if (c && (c.function.arguments || '').length > 500) {
        try { const j = JSON.parse(c.function.arguments); for (const k in j) if (typeof j[k] === 'string' && j[k].length > 300) { saved += j[k].length; j[k] = j[k].slice(0, 100) + ' …(محفوظ في الملف)'; } c.function.arguments = JSON.stringify(j); } catch {}
      }
      tot -= n; if (tot < threshold * 0.4) break;
    }
    return saved;
  };
})(globalThis);
