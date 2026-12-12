/* AiWay core: the agent loop with no DOM. Used by the Node tests and the evaluation runner today,
   and by the server runner later (phase 5). The page's loop in js/llm.js shares its pieces (adapter, registry,
   Run, budgets, final summary) and keeps its extra screen work and code-mode gates.

   runLoop(run, {messages, tools, callModel, onText, toolFilter, hooks})
     callModel(messages, {tools, signal, onText, step}) → {content, tool_calls?, usage?}
     tools: a ToolRegistry (or any {schemas(filter), call(name, args, {signal})}); tools whose effect is 'read'
            run in parallel when the model asks for several at once.
     hooks (all optional; this is how the page draws the run without the loop knowing about the page):
       beforeStep(messages, run)              refresh the system prompt, trim context
       afterModel(message, run)               after each model reply
       runTool(toolCall, {signal}) → result   replaces tools.call (the page adds approvals and rules)
       afterTool({tc, args, ok, out, index}, run)   before the result goes back to the model; may return {name, path}
       afterRound(message, run)               after all tools of one reply ran
   Returns {content, status: 'done'|'stopped'|'aborted'|'failed', stopReason}. */
(function (G) {
  const C = G.AiCore || (G.AiCore = {});
  const argsOf = (tc) => { try { return JSON.parse(tc.function.arguments || '{}'); } catch { return null; } };

  C.runLoop = async function runLoop(run, { messages, tools, callModel, onText = () => {}, toolFilter = () => true, hooks = {} }) {
    const schemas = () => (tools ? tools.schemas((t) => toolFilter(t.name)) : []);
    run.emit('start', { budget: run.budget });
    try {
      for (;;) {
        const why = run.overBudget();
        if (why) return await finalSummary(run, messages, callModel, why, onText);
        if (run.signal?.aborted) throw Object.assign(Error('Aborted'), { name: 'AbortError' });
        run.steps++;
        await hooks.beforeStep?.(messages, run);
        const m = await callModel(messages, { tools: schemas(), signal: run.signal, onText, step: run.steps });
        run.addUsage(m.usage); run.emit('model', { step: run.steps, usage: m.usage || null, calls: (m.tool_calls || []).length });
        await hooks.afterModel?.(m, run);
        if (!m.tool_calls?.length) {
          const content = String(m.content || '').trim() || 'لم يصل رد من النموذج.';
          run.finish('done'); return { content, status: 'done', stopReason: '' };
        }
        messages.push({ role: 'assistant', content: m.content || null, tool_calls: m.tool_calls });
        const calls = m.tool_calls;
        const parallel = calls.length > 1 && calls.every((c) => C.isParallelSafe(c.function.name));
        const exec = (tc) => {
          if (hooks.runTool) return hooks.runTool(tc, { signal: run.signal });
          const a = argsOf(tc);
          if (a === null) return Promise.reject(Error('arguments ليست JSON صالحاً'));
          if (!toolFilter(tc.function.name)) return Promise.reject(Error('أداة غير متاحة: ' + tc.function.name));
          return tools.call(tc.function.name, a, { signal: run.signal });
        };
        const pending = parallel ? calls.map((tc) => exec(tc).then((v) => ({ v }), (e) => ({ e }))) : null;
        for (let i = 0; i < calls.length; i++) {
          const tc = calls[i]; let out, ok = true;
          try { if (pending) { const r = await pending[i]; if (r.e) throw r.e; out = r.v; } else out = await exec(tc); }
          catch (e) { if (e?.name === 'AbortError') throw e; ok = false; out = { error: e.message }; }
          const a = argsOf(tc) || {};
          const label = await hooks.afterTool?.({ tc, args: a, ok, out, index: i }, run); // may return {name, path} for the saved step
          run.emit('tool', { name: label?.name || tc.function.name, ok, path: label?.path ?? (a.path || a.query || a.url || ''), error: ok ? '' : String(out.error).slice(0, 200) });
          messages.push({ role: 'tool', tool_call_id: tc.id, name: tc.function.name, content: JSON.stringify(out) });
        }
        await hooks.afterRound?.(m, run);
      }
    } catch (e) {
      if (e?.name === 'AbortError') { run.finish('aborted'); return { content: '', status: 'aborted', stopReason: 'اتوقف' }; }
      run.finish('failed', e.message); return { content: 'تعذّر الاتصال: ' + e.message, status: 'failed', stopReason: e.message };
    }
  };

  /* One last request with no tools, so the user gets a real answer about what was done. */
  async function finalSummary(run, messages, callModel, reason, onText) {
    run.emit('limit', { reason });
    let content = '';
    try {
      const m = await callModel([...messages, { role: 'user', content: C.summaryPrompt(reason) }], { tools: [], signal: run.signal, onText });
      run.addUsage(m.usage); content = String(m.content || '').trim();
      run.emit('summary', { ok: !!content });
    } catch (e) { if (e?.name === 'AbortError') throw e; run.emit('summary', { ok: false, error: e.message }); }
    if (!content) content = reason + '. ' + (C.runStepsText(run) ? 'الخطوات اللي خلصت:\n' + C.runStepsText(run) : '');
    run.finish('stopped', reason);
    return { content, status: 'stopped', stopReason: reason };
  }
  C.finalSummary = finalSummary;
})(globalThis);
