// Same evaluation tasks, run through the headless core loop (core/loop.js) in Node instead of the page.
// The system prompt and tool schemas come from the page, so both loops see the same instructions; tools here
// are stubs that return a canned result, so this measures tool choice and the loop itself, not tool quality.
// Usage (same variables as run.mjs):
//   AIWAY_EVAL_URL=... AIWAY_EVAL_KEY=... AIWAY_EVAL_MODEL=... node tests/eval/core.mjs [--compare reports/<page-report>.json] [id ...]
// AIWAY_EVAL_URL=mock checks the runner against the local mock provider.
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import '../../core/caps.js';
import '../../core/provider.js';
import '../../core/registry.js';
import '../../core/run.js';
import '../../core/loop.js';
import { startEnv } from '../helpers.mjs';

const C = globalThis.AiCore;
const { AIWAY_EVAL_URL: url, AIWAY_EVAL_KEY: key, AIWAY_EVAL_MODEL: model } = process.env;
if (!url || !key || !model) { console.error('Set AIWAY_EVAL_URL, AIWAY_EVAL_KEY and AIWAY_EVAL_MODEL'); process.exit(2); }
const argv = process.argv.slice(2);
const ci = argv.indexOf('--compare');
const compare = ci >= 0 ? JSON.parse(readFileSync(argv.splice(ci, 2)[1], 'utf8')) : null;
const tasks = JSON.parse(readFileSync(new URL('./tasks.json', import.meta.url), 'utf8'))
  .filter((t) => !argv.length || argv.includes(t.id)).filter((t) => t.needs !== 'image');

const env = await startEnv();
const provUrl = url === 'mock' ? env.origin + '/mock/v1' : url;
const P = { url: provUrl, key, model };
const page = await env.page({ provider: { url: provUrl, key, models: [model], model, name: 'Eval' } });
const STUB = {
  web_search: (a) => ({ query: a.query, results: [{ title: 'نتيجة تجريبية', url: 'https://example.com', description: 'Stub result for ' + a.query }] }),
  open_page: (a) => ({ url: a.url, text: 'Stub page text.' }),
  weather: () => ({ city: 'Cairo', now: { tempC: 24, text: 'مشمس' } }),
  memory_search: () => ({ results: [] }),
};
const results = [];
for (const t of tasks) {
  const ctx = await page.evaluate((t) => {
    S.searchOn = !!t.search; S.searchProvider = 'free';
    const c = { id: 'eval', msgs: [] }; try { route(t.prompt, c); } catch {}
    const ids = enabledToolIds().filter((id) => toolDefs[id]);
    return { system: sys(), schemas: ids.map((id) => cleanSchema(toolDefs[id])).filter(Boolean) };
  }, t);
  const used = [];
  const R = new C.ToolRegistry();
  for (const s of ctx.schemas) {
    const name = s.function.name;
    R.register(name, { schema: s, fn: async (a) => { used.push(name); return (STUB[name] || (() => ({ ok: true, note: 'stub' })))(a); } });
  }
  const run = new C.Run({ budget: { steps: 4 } });
  const t0 = Date.now();
  const res = await C.runLoop(run, { messages: [{ role: 'system', content: ctx.system }, { role: 'user', content: t.prompt }], tools: R, callModel: (ms, o) => C.chat(P, ms, o) });
  const e = t.expect || {}, fails = [];
  if (e.anyTool && !e.anyTool.some((n) => used.includes(n)) && !(e.orPreSearch && t.search)) fails.push('expected one of ' + e.anyTool.join('/') + ', used ' + (used.join(',') || 'none'));
  if (e.noTools && used.length) fails.push('expected no tools, used ' + used.join(','));
  if (res.status === 'failed') fails.push('error: ' + res.stopReason);
  const old = compare?.results?.find((r) => r.id === t.id);
  results.push({ id: t.id, ok: !fails.length, fails, tools: [...new Set(used)], status: res.status, ms: Date.now() - t0, cost: run.usage.costUSD, pageOk: old ? old.ok : null });
  console.log((fails.length ? 'FAIL ' : 'pass ') + t.id + (old ? (old.ok === !fails.length ? '  (same as page)' : '  (page: ' + (old.ok ? 'pass' : 'fail') + ')') : '') + '  [' + [...new Set(used)].join(',') + ']');
}
await page.close(); await env.close();
const passed = results.filter((r) => r.ok).length;
const same = compare ? results.filter((r) => r.pageOk !== null && r.pageOk === r.ok).length : null;
console.log(`\ncore: ${passed}/${results.length} passed` + (compare ? `, same verdict as the page loop on ${same}/${results.filter((r) => r.pageOk !== null).length}` : ''));
mkdirSync(new URL('./reports/', import.meta.url), { recursive: true });
const file = new URL(`./reports/core-${model.replace(/[^\w.-]+/g, '_')}-${new Date().toISOString().replace(/[:.]/g, '-')}.json`, import.meta.url);
writeFileSync(file, JSON.stringify({ loop: 'core', model, url, passed, total: results.length, results }, null, 2));
console.log('report: ' + file.pathname);
