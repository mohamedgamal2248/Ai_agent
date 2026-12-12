import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, sendMsg, lastAssistant } from '../helpers.mjs';

let env;
before(async () => { env = await startEnv(); });
after(async () => { await env.close(); });

const ts = (q) => ({ tools: [{ name: 'tool_search', args: { query: q } }] });

test('the page loads core/ and uses the model window instead of 400K', async () => {
  const page = await env.page();
  const r = await page.evaluate(() => ({ core: typeof AiCore?.runLoop, mock: autoContextTokens(), claude: AiCore.historyBudget('anthropic/claude-sonnet-4.5') }));
  assert.equal(r.core, 'function');
  assert.ok(r.mock < 128000, 'unknown model uses the cautious default');
  assert.ok(r.claude < 200000);
  await page.close();
});

test('at the step limit the reply is a real summary and the run is saved with its steps', async () => {
  const page = await env.page();
  await page.evaluate(() => { S.searchOn = false; save(); });
  await env.script([ts('a'), ts('b'), ts('c'), ts('d'), ts('e'), { text: 'دورت خمس مرات ولسه ما لقيتش الأداة المناسبة.' }]);
  await sendMsg(page, 'دوّر على أداة');
  const a = await lastAssistant(page);
  assert.equal(a.content, 'دورت خمس مرات ولسه ما لقيتش الأداة المناسبة.');
  assert.equal(a.run.status, 'stopped');
  assert.match(a.run.stopReason, /حد الخطوات \(5\)/);
  assert.equal(a.run.events.filter((e) => e.type === 'tool').length, 5);
  const log = await (await fetch(env.origin + '/mock/__log')).json();
  assert.equal(log.length, 6);
  assert.equal(log[5].body.tools, undefined, 'the summary request has no tools');
  await page.close();
});

test('the cost limit from settings stops the run after the step that passed it', async () => {
  const page = await env.page();
  await page.evaluate(() => { S.runBudget = { costUSD: 0.005 }; save(); });
  await env.script([{ ...ts('x'), cost: 0.01 }, { text: 'وقفت عشان التكلفة.' }]);
  await sendMsg(page, 'جرّب');
  const a = await lastAssistant(page);
  assert.equal(a.content, 'وقفت عشان التكلفة.');
  assert.match(a.run.stopReason, /التكلفة/);
  await page.evaluate(() => { S.runBudget = {}; save(); });
  await page.close();
});

test('a reload in the middle of a run keeps the finished steps', async () => {
  const page = await env.page();
  await env.script([ts('first'), { hang: true }]);
  await page.fill('#in', 'مهمة طويلة');
  await page.click('#go');
  await page.waitForFunction(() => { const c = S.chats.find((x) => x.id === S.cur); return c?.msgs?.at(-1)?.run?.events?.some((e) => e.type === 'tool'); });
  await page.evaluate(() => dbSet(S));
  await page.evaluate(() => STORE.queue);
  await page.reload();
  await page.waitForFunction(() => typeof S !== 'undefined' && S.chats?.length);
  const a = await lastAssistant(page);
  assert.equal(a.run.status, 'interrupted');
  assert.match(a.content, /اتقطع التشغيل/);
  assert.match(a.content, /✓ tool_search · first/);
  assert.match(await page.textContent('#msgs'), /اتقطع التشغيل/);
  await page.close();
});

test('a normal reply is saved as a finished run', async () => {
  const page = await env.page();
  await env.script([{ text: 'أهلاً' }]);
  await sendMsg(page, 'هاي');
  const a = await lastAssistant(page);
  assert.equal(a.run.status, 'done');
  assert.deepEqual(a.run.events.map((e) => e.type), ['start', 'model', 'end'], 'chat mode goes through core/loop.js (only it emits start)');
  await page.close();
});

test('there is one loop: even a saved "code" mode goes through core', async () => {
  const page = await env.page();
  await page.evaluate(() => { S.mode = 'code'; save(); });
  await env.script([{ text: 'تمام' }]);
  await sendMsg(page, 'اشرح let و const');
  const a = await lastAssistant(page);
  assert.equal(a.run.status, 'done');
  assert.equal(a.run.events[0].type, 'start');
  await page.evaluate(() => { S.mode = 'chat'; save(); });
  await page.close();
});
