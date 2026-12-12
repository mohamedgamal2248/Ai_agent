/* AiWay core: one agent run. No DOM.
   Everything a run needs lives on this object instead of page globals: its abort controller, budget,
   usage, and the list of events. The events are saved with the assistant message (message.run), so a page
   reload in the middle of a run still shows which steps finished. */
(function (G) {
  const C = G.AiCore || (G.AiCore = {});
  const MAX_EVENTS = 200;
  const rid = () => 'run_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

  class Run {
    /* budget: {steps, tokens, costUSD}; 0 or missing means no limit for that measure (steps defaults to 8). */
    constructor({ id, chatId, budget = {} } = {}) {
      this.id = id || rid(); this.chatId = chatId || null;
      this.budget = { steps: budget.steps || 8, tokens: budget.tokens || 0, costUSD: budget.costUSD || 0 };
      this.ctrl = typeof AbortController === 'function' ? new AbortController() : null;
      this.status = 'running'; this.started = Date.now(); this.ended = 0;
      this.steps = 0; this.usage = { in: 0, out: 0, costUSD: 0 }; this.events = []; this.stopReason = '';
      this.listeners = new Set();
    }
    get signal() { return this.ctrl?.signal; }
    on(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
    emit(type, data = {}) {
      const e = { t: Date.now(), type, ...data };
      this.events.push(e); if (this.events.length > MAX_EVENTS) this.events.splice(1, this.events.length - MAX_EVENTS);
      for (const fn of this.listeners) { try { fn(e, this); } catch {} }
      return e;
    }
    /* u: a usage record with in/out (or input/output) tokens and cost/estimatedCost in USD. */
    addUsage(u) {
      if (!u) return;
      this.usage.in += Number(u.in ?? u.input ?? u.prompt_tokens) || 0;
      this.usage.out += Number(u.out ?? u.output ?? u.completion_tokens) || 0;
      this.usage.costUSD += Number(u.cost ?? u.estimatedCost) || 0;
    }
    /* Returns why the run must stop now, or ''. */
    overBudget() {
      const b = this.budget, u = this.usage;
      if (b.steps && this.steps >= b.steps) return 'وصل لحد الخطوات (' + b.steps + ')';
      if (b.tokens && u.in + u.out >= b.tokens) return 'وصل لحد التوكنز (' + b.tokens.toLocaleString('en') + ')';
      if (b.costUSD && u.costUSD >= b.costUSD) return 'وصل لحد التكلفة ($' + b.costUSD + ')';
      return '';
    }
    finish(status, reason = '') { this.status = status; this.ended = Date.now(); if (reason) this.stopReason = reason; this.emit('end', { status, reason }); }
    abort() { try { this.ctrl?.abort(); } catch {} }
    toJSON() {
      return { id: this.id, status: this.status, started: this.started, ended: this.ended, steps: this.steps,
        usage: { ...this.usage }, budget: { ...this.budget }, stopReason: this.stopReason, events: this.events.slice(-MAX_EVENTS) };
    }
  }

  /* Short Arabic text of the steps that finished, from saved events. */
  C.runStepsText = function runStepsText(run) {
    const tools = (run?.events || []).filter((e) => e.type === 'tool');
    if (!tools.length) return '';
    return tools.slice(-12).map((e) => (e.ok ? '✓ ' : '✗ ') + e.name + (e.path ? ' · ' + String(e.path).slice(0, 60) : '')).join('\n');
  };
  /* After a reload: any run still marked 'running' was cut off. Mark it, and give an empty reply a useful text.
     Returns how many messages changed. */
  C.recoverInterrupted = function recoverInterrupted(chats) {
    let n = 0;
    for (const c of chats || []) for (const m of c.msgs || []) {
      if (m.role !== 'assistant' || m.run?.status !== 'running') continue;
      m.run.status = 'interrupted'; m.run.ended = m.run.ended || Date.now(); n++;
      if (!String(m.content || '').trim()) {
        const steps = C.runStepsText(m.run);
        m.content = 'اتقطع التشغيل قبل ما يخلص (الصفحة اتقفلت أو اتعملها تحديث).' + (steps ? '\n\nالخطوات اللي خلصت:\n' + steps.split('\n').map((x) => '- ' + x).join('\n') : '') + '\n\nابعت «كمّل» عشان يكمّل من هنا.';
      }
    }
    return n;
  };
  /* The extra request made when a budget ends the run: a real summary instead of a fixed failure line. */
  C.summaryPrompt = function summaryPrompt(reason) {
    return '[النظام] ' + reason + '، فوقّف استدعاء الأدوات. اكتب الرد النهائي للمستخدم دلوقتي من غير أي أدوات: '
      + 'إيه اللي اتعمل فعلاً ونتيجته، وإيه اللي لسه ما خلصش، والخطوة الجاية المقترحة. ما تدّعيش إن حاجة خلصت لو ما خلصتش.';
  };
  C.Run = Run;
})(globalThis);
