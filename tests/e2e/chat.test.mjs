import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, sendMsg, lastAssistant } from '../helpers.mjs';

let env;
before(async () => { env = await startEnv(); });
after(async () => { await env.close(); });

test('plain message streams an answer and records usage', async () => {
  const page = await env.page();
  await env.script([{ text: 'أهلاً! أنا هنا.' }]);
  await sendMsg(page, 'مرحبا');
  const a = await lastAssistant(page);
  assert.equal(a.content, 'أهلاً! أنا هنا.');
  const log = await env.log();
  assert.equal(log.length, 1);
  assert.equal(log[0].path, 'chat/completions');
  assert.equal(log[0].auth, 'Bearer test-key');
  assert.equal(log[0].body.stream, true);
  assert.equal(log[0].body.messages[0].role, 'system');
  assert.ok(log[0].body.messages.some((m) => m.role === 'user' && String(m.content).includes('مرحبا')));
  assert.ok(a.reqs?.length >= 1, 'usage recorded on the message');
  assert.deepEqual(page.errors, []);
  await page.close();
});

test('cost estimates come from js/prices.js', async () => {
  const page = await env.page();
  const r = await page.evaluate(() => {
    const p = { url: 'https://api.openai.com/v1', model: 'gpt-5.4' };
    const est = costEstimate({ in: 1_000_000, out: 1_000_000, cr: 0 }, p, 'gpt-5.4');
    return { est, spark: costPrice({ url: '/api/meta/v1' }, 'muse-spark-1.3'), same: COST_PRICES['gpt-5.4'] === PRICING.tokens['gpt-5.4'] };
  });
  assert.equal(r.est, 17.5);
  assert.deepEqual([r.spark.input, r.spark.output], [1.25, 4.25]);
  assert.ok(r.same);
  await page.close();
});
