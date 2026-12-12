/* AiWay core: one tool registry. No DOM.
   Every tool declares, besides its schema:
     effect:  'read'     looks things up, changes nothing that matters (safe to run in parallel, no approval)
              'write'    changes the user's data or files
              'external' acts outside AiWay or spends money (sends, buys, generates paid media, runs MCP tools)
              'interact' waits for the user (ask_user) — never run in parallel
     runs:    'client' | 'server' | 'both'   where it can run (the server loop of phase 5 uses only server/both)
     costUSD: rough cost per call when the tool itself is paid (0 otherwise)
     timeoutMs: the call fails after this long */
(function (G) {
  const C = G.AiCore || (G.AiCore = {});
  const T = (effect, runs, timeoutMs = 60000, costUSD = 0) => ({ effect, runs, timeoutMs, costUSD });
  // Metadata for the tools AiWay ships. A tool missing here is treated as 'write' + 'client' (the cautious default).
  const META = {
    web_search: T('read', 'both', 45000), open_page: T('read', 'both', 45000), weather: T('read', 'both', 20000),
    memory_search: T('read', 'both', 15000), chat_search: T('read', 'client', 15000), tool_search: T('read', 'both', 5000),
    load_skill: T('read', 'both', 10000), read_file: T('read', 'client', 15000), search_files: T('read', 'client', 20000),
    list_files: T('read', 'client', 10000), task_state: T('read', 'client', 10000), sub_agent: T('read', 'client', 300000),
    python: T('read', 'client', 300000), run_code: T('read', 'client', 120000), verify_code: T('read', 'client', 120000),
    programmatic_tools: T('read', 'client', 120000), tool_batch: T('read', 'client', 120000), chromium_check: T('read', 'client', 120000),
    todo_write: T('write', 'both', 5000), memory_save: T('write', 'both', 15000), memory_forget: T('write', 'both', 15000),
    reminders: T('write', 'client', 10000), skill_create: T('write', 'both', 15000), skill_file: T('write', 'both', 15000),
    write_file: T('write', 'client', 30000), edit_file: T('write', 'client', 30000), insert_lines: T('write', 'client', 30000),
    delete_file: T('write', 'client', 15000), move_file: T('write', 'client', 15000), create_document: T('write', 'client', 120000),
    generate_image: T('external', 'both', 180000, 0.01),
    cloud_terminal: T('external', 'server', 300000), cloud_test: T('external', 'server', 300000), cloud_preview: T('external', 'server', 120000),
    cloud_powershell: T('external', 'server', 300000), cloud_chromium: T('external', 'server', 300000), cloud_chromium_install: T('external', 'server', 300000),
    ask_user: T('interact', 'client', 0),
  };
  const DEFAULT = T('write', 'client', 120000);
  // Read tools that share one runtime or the model connection: they still run one at a time.
  const SERIAL = new Set(['sub_agent', 'python', 'run_code', 'verify_code', 'programmatic_tools', 'tool_batch', 'chromium_check']);

  class ToolRegistry {
    constructor() { this.tools = new Map(); }
    /* def: {schema, fn, effect?, runs?, timeoutMs?, costUSD?} — missing fields come from META, then the default. */
    register(name, def) { this.tools.set(name, { ...C.toolMeta(name), ...def, name }); return this; }
    get(name) { return this.tools.get(name) || null; }
    names() { return [...this.tools.keys()]; }
    schemas(filter = () => true) { return [...this.tools.values()].filter(filter).map((t) => t.schema).filter(Boolean); }
    /* Runs a tool with its timeout and the run's abort signal. Throws on unknown tool, timeout or abort. */
    async call(name, args, { signal } = {}) {
      const t = this.get(name); if (!t || typeof t.fn !== 'function') throw Error('أداة غير متاحة: ' + name);
      return C.withTimeout(() => t.fn(args, { signal }), t.timeoutMs, signal, name);
    }
  }

  C.toolMeta = (name) => ({ ...DEFAULT, ...(META[name] || (String(name).startsWith('mcp_') ? T('external', 'client', 120000) : {})) });
  C.isParallelSafe = (name) => C.toolMeta(name).effect === 'read' && !SERIAL.has(name);
  /* timeoutMs 0 means no limit (tools that wait for the user). */
  C.withTimeout = function withTimeout(start, timeoutMs, signal, label = 'tool') {
    if (signal?.aborted) return Promise.reject(Object.assign(Error('Aborted'), { name: 'AbortError' }));
    return new Promise((resolve, reject) => {
      let timer = 0;
      const onAbort = () => { clearTimeout(timer); reject(Object.assign(Error('Aborted'), { name: 'AbortError' })); };
      if (timeoutMs > 0) timer = setTimeout(() => { signal?.removeEventListener?.('abort', onAbort); reject(Object.assign(Error('انتهت مهلة الأداة ' + label + ' (' + Math.round(timeoutMs / 1000) + ' ث)'), { name: 'ToolTimeout' })); }, timeoutMs);
      signal?.addEventListener?.('abort', onAbort, { once: true });
      Promise.resolve().then(start).then(
        (v) => { clearTimeout(timer); signal?.removeEventListener?.('abort', onAbort); resolve(v); },
        (e) => { clearTimeout(timer); signal?.removeEventListener?.('abort', onAbort); reject(e); });
    });
  };
  C.ToolRegistry = ToolRegistry;
  C.TOOL_META = META;
})(globalThis);
