/* AiWay core: what each model can do. No DOM; loads as a classic script in the page and as a module in Node.
   ctx = context window in tokens, out = max output tokens, vision = accepts images, tools = native function calling.
   `checked: false` marks values taken from public model cards and not re-verified here; real numbers learned
   at run time (OpenRouter's /models list, or a provider error that states the limit) override the table. */
(function (G) {
  const C = G.AiCore || (G.AiCore = {});
  const DEFAULT = { ctx: 128000, out: 8192, vision: false, tools: true, checked: false, source: 'default' };
  // First match wins, so specific patterns come before general ones.
  const TABLE = [
    [/muse-ember/i, { ctx: 400000, out: 32000, vision: true, source: 'AiWay before 2a (long-context pricing starts at 200K)' }],
    [/muse-(spark|wonder)/i, { ctx: 400000, out: 32000, vision: true, source: 'AiWay before 2a' }],
    [/claude-(opus|sonnet)-[45]|claude-sonnet-4|claude-opus-4/i, { ctx: 200000, out: 64000, vision: true, source: 'Anthropic model card' }],
    [/claude/i, { ctx: 200000, out: 8192, vision: true, source: 'Anthropic model card' }],
    [/gpt-5|gpt-6/i, { ctx: 400000, out: 128000, vision: true, source: 'OpenAI model card' }],
    [/gpt-4\.1/i, { ctx: 1047576, out: 32768, vision: true, source: 'OpenAI model card' }],
    [/gpt-4o/i, { ctx: 128000, out: 16384, vision: true, source: 'OpenAI model card' }],
    [/(^|\/)o[1-9](-|$)/i, { ctx: 200000, out: 100000, vision: true, source: 'OpenAI model card' }],
    [/gemini-(2\.5|3)/i, { ctx: 1048576, out: 65536, vision: true, source: 'Google model card' }],
    [/gemini/i, { ctx: 1048576, out: 8192, vision: true, source: 'Google model card' }],
    [/llama-4-scout/i, { ctx: 1000000, out: 16384, vision: true, source: 'Meta model card (providers often serve less)' }],
    [/llama-4/i, { ctx: 1000000, out: 16384, vision: true, source: 'Meta model card (providers often serve less)' }],
    [/llama-3/i, { ctx: 128000, out: 8192, vision: false, source: 'Meta model card' }],
    [/deepseek/i, { ctx: 128000, out: 8192, vision: false, source: 'DeepSeek docs' }],
    [/qwen3/i, { ctx: 131072, out: 16384, vision: false, source: 'Qwen model card' }],
    [/kimi-k2/i, { ctx: 262144, out: 16384, vision: false, source: 'Moonshot model card' }],
    [/grok-4/i, { ctx: 256000, out: 16384, vision: true, source: 'xAI docs' }],
    [/mistral|mixtral|codestral/i, { ctx: 128000, out: 8192, vision: false, source: 'Mistral docs' }],
    [/openrouter\/free/i, { ctx: 128000, out: 8192, vision: false, source: 'router; the real model varies' }],
  ];
  const learned = new Map();
  const key = (m) => String(m || '').toLowerCase().trim();

  /* Capabilities of a model id (with or without a "vendor/" prefix). */
  C.caps = function caps(model) {
    const k = key(model);
    const hit = TABLE.find(([re]) => re.test(k));
    return { ...DEFAULT, ...(hit ? hit[1] : {}), ...(learned.get(k) || {}), model: k };
  };
  /* Record numbers seen at run time, e.g. from OpenRouter's model list. They win over the table. */
  C.capsLearn = function capsLearn(model, info) {
    const k = key(model); if (!k || !info) return;
    const clean = {};
    for (const f of ['ctx', 'out']) if (Number(info[f]) > 0) clean[f] = Math.floor(Number(info[f]));
    for (const f of ['vision', 'tools']) if (typeof info[f] === 'boolean') clean[f] = info[f];
    if (Object.keys(clean).length) learned.set(k, { ...(learned.get(k) || {}), ...clean, checked: true, source: info.source || 'learned' });
  };
  /* Reads "maximum context length is 131072 tokens" style errors, so the next request fits. */
  C.capsFromError = function capsFromError(model, text) {
    const m = String(text || '').match(/(?:maximum context length|context (?:length|window)|max(?:imum)? (?:input )?tokens?)[^0-9]{0,40}(\d{4,8})/i);
    if (m) { C.capsLearn(model, { ctx: Number(m[1]), source: 'provider error' }); return Number(m[1]); }
    return null;
  };
  /* Token budget for the conversation itself: the window minus room for the answer and the system prompt. */
  C.historyBudget = function historyBudget(model) {
    const c = C.caps(model);
    return Math.max(16000, c.ctx - Math.min(c.out, Math.floor(c.ctx / 4)) - 6000);
  };
  C.CAPS_TABLE = TABLE;
})(globalThis);
