// Evaluation run against a REAL model: checks that the agent picks the right tools and answers.
// Not part of `npm test` (it costs money and needs a key). Usage:
//   AIWAY_EVAL_URL=https://openrouter.ai/api/v1 AIWAY_EVAL_KEY=... AIWAY_EVAL_MODEL=... node tests/eval/run.mjs [id ...]
// AIWAY_EVAL_URL=mock runs against the local mock provider (checks the runner itself; answers are just 'OK').
// Optional: AIWAY_EVAL_IMAGE=1 includes the image task (paid). Writes tests/eval/reports/<model>-<time>.json
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { startEnv } from '../helpers.mjs';

const { AIWAY_EVAL_URL: url, AIWAY_EVAL_KEY: key, AIWAY_EVAL_MODEL: model } = process.env;
if (!url || !key || !model) { console.error('Set AIWAY_EVAL_URL, AIWAY_EVAL_KEY and AIWAY_EVAL_MODEL'); process.exit(2); }
const only = process.argv.slice(2);
const tasks = JSON.parse(readFileSync(new URL('./tasks.json', import.meta.url), 'utf8'))
  .filter((t) => !only.length || only.includes(t.id))
  .filter((t) => t.needs !== 'image' || process.env.AIWAY_EVAL_IMAGE);

const env = await startEnv();
const provUrl = url === 'mock' ? env.origin + '/mock/v1' : url;
const results = [];
for (const t of tasks) {
  const page = await env.page({ provider: { url: provUrl, key, models: [model], model, name: 'Eval' } });
  await page.evaluate((search) => { S.searchOn = !!search; S.searchProvider = 'free'; S.pa = { ...(S.pa || {}), approvePaid: false }; save(); }, t.search);
  const t0 = Date.now();
  let error = '';
  try {
    await page.fill('#in', t.prompt);
    await page.click('#go');
    // clarifying questions are skipped so the run can finish; the question itself still counts as ask_user
    const until = Date.now() + 120000;
    while (Date.now() < until) {
      if (await page.evaluate(() => !document.querySelector('#go').classList.contains('stop') && !ctrl)) break;
      const skip = page.locator('#askPanel [data-skip]');
      if (await skip.count()) await skip.first().click().catch(() => {});
      await page.waitForTimeout(500);
    }
  } catch (e) { error = e.message; }
  const a = await page.evaluate(() => {
    const c = S.chats.find((x) => x.id === S.cur);
    const m = c?.msgs?.filter((x) => x.role === 'assistant').pop();
    return m ? { content: m.content || '', tools: (m.tools || []).map((x) => x.name || x.n || x), acts: (m.acts || []).map((x) => x.n || x.name || ''), reqs: m.reqs || [], asks: m.asks || [] } : null;
  });
  const files = await page.locator('.ofile, .ofimg').count();
  const used = new Set([...(a?.tools || []), ...(a?.acts || [])].map(String).filter(Boolean));
  if (a?.asks?.length) used.add('ask_user');
  const e = t.expect || {}, fails = [];
  const preSearched = a?.reqs?.some((r) => r.agent === 'search' || r.queries);
  if (e.anyTool && !e.anyTool.some((n) => used.has(n)) && !(e.orPreSearch && preSearched)) fails.push('expected one of ' + e.anyTool.join('/') + ', used ' + ([...used].join(',') || 'none'));
  if (e.noTools && used.size) fails.push('expected no tools, used ' + [...used].join(','));
  if (e.answer && !new RegExp(e.answer).test(a?.content || '')) fails.push('answer does not match /' + e.answer + '/');
  if (e.file && !files) fails.push('no file card');
  if (error) fails.push('error: ' + error);
  const cost = (a?.reqs || []).reduce((s, r) => s + (Number.isFinite(r.cost) ? r.cost : Number.isFinite(r.estimatedCost) ? r.estimatedCost : 0), 0);
  results.push({ id: t.id, ok: !fails.length, fails, tools: [...used], ms: Date.now() - t0, cost, answer: (a?.content || '').slice(0, 300) });
  console.log((fails.length ? 'FAIL ' : 'pass ') + t.id + (fails.length ? '  - ' + fails.join('; ') : '') + '  [' + [...used].join(',') + ']');
  await page.close();
}
await env.close();
const passed = results.filter((r) => r.ok).length;
console.log(`\n${passed}/${results.length} passed, cost about $${results.reduce((s, r) => s + r.cost, 0).toFixed(4)}`);
mkdirSync(new URL('./reports/', import.meta.url), { recursive: true });
const file = new URL(`./reports/${model.replace(/[^\w.-]+/g, '_')}-${new Date().toISOString().replace(/[:.]/g, '-')}.json`, import.meta.url);
writeFileSync(file, JSON.stringify({ model, url, passed, total: results.length, results }, null, 2));
console.log('report: ' + file.pathname);
