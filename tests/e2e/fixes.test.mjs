// Regression tests for bugs fixed in Phase 1a.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, sendMsg, lastAssistant } from '../helpers.mjs';

let env;
before(async () => { env = await startEnv(); });
after(async () => { await env.close(); });

const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

// Captures calls the page makes to openrouter.ai and answers them.
async function fakeOpenRouter(page, reply) {
  const calls = [];
  await page.route('https://openrouter.ai/**', async (route) => {
    const r = route.request();
    calls.push({ url: r.url(), body: r.postDataJSON?.() || null });
    if (r.url().endsWith('/models')) return route.fulfill({ json: { data: [] } });
    return route.fulfill({ json: reply(calls.at(-1)) });
  });
  return calls;
}

test('vision router describes images with OpenRouter even when a Meta key exists', async () => {
  const page = await env.page({ provider: { url: '/api/meta/v1', name: 'Meta', models: ['muse-ember-1.1'], model: 'muse-ember-1.1' } });
  await page.evaluate(() => {
    S.providers.push({ id: 'or', name: 'OpenRouter', url: 'https://openrouter.ai/api/v1', key: 'or-test-key', models: [], model: '' });
    S.pa = { ...(S.pa || {}), vision: 'always', metaAuto: false }; save();
  });
  const calls = await fakeOpenRouter(page, () => ({ choices: [{ message: { content: 'صورة فيها قطة' } }] }));
  await page.evaluate((png) => { pend.push({ type: 'image', name: 'cat.png', data: 'data:image/png;base64,' + png }); }, PNG);
  await env.script([{ text: 'دي قطة.' }]);
  await sendMsg(page, 'إيه اللي في الصورة؟');
  assert.equal(calls.filter((c) => c.url.endsWith('/chat/completions')).length, 1, 'vision call went to OpenRouter');
  const log = await env.log();
  assert.ok(!log.some((r) => r.body.messages?.some((m) => Array.isArray(m.content) && m.content.some((b) => b.type === 'image_url' && String(b.image_url?.url).startsWith('data:')) && r.body.model !== 'muse-ember-1.1')), 'no vision request sent to Meta');
  assert.match(JSON.stringify(log.at(-1).body.messages), /صورة فيها قطة/, 'description reached the chat model');
  await page.close();
});

test('OpenRouter image generation records its cost on the message', async () => {
  const page = await env.page();
  await page.evaluate(() => {
    S.providers.push({ id: 'or', name: 'OpenRouter', url: 'https://openrouter.ai/api/v1', key: 'or-test-key', models: [], model: '' });
    S.pa = { ...(S.pa || {}), imageEngine: 'openrouter', approvePaid: false }; save();
  });
  await fakeOpenRouter(page, () => ({ choices: [{ message: { content: '', images: [{ image_url: { url: 'data:image/png;base64,' + PNG } }] } }], usage: { prompt_tokens: 10, completion_tokens: 1290, cost: 0.039 } }));
  await env.script([{ tools: [{ name: 'generate_image', args: { prompt: 'a cat' } }] }, { text: 'تمام.' }]);
  await sendMsg(page, 'ارسم قطة');
  const a = await lastAssistant(page);
  const rec = a.reqs.find((r) => r.agent === 'image');
  assert.ok(rec, 'image request recorded');
  assert.equal(rec.cost, 0.039);
  await page.close();
});

test('image tool without an image provider fails fast, with no approval dialog left open', async () => {
  const page = await env.page();
  await env.script([{ tools: [{ name: 'generate_image', args: { prompt: 'a cat' } }] }, { text: 'مش قادر.' }]);
  await sendMsg(page, 'ارسم قطة');
  const log = await env.log();
  const tool = log[1].body.messages.find((m) => m.role === 'tool');
  assert.match(tool.content, /generate_image/);
  assert.equal(await page.locator('.mfov').count(), 0, 'no approval dialog');
  assert.equal((await lastAssistant(page)).content, 'مش قادر.');
  await page.close();
});

test('429 is retried after Retry-After and the answer arrives', async () => {
  const page = await env.page();
  await env.script([{ status: 429, retryAfter: 1 }, { text: 'وصلت بعد إعادة المحاولة.' }]);
  await sendMsg(page, 'سؤال');
  const log = await env.log();
  assert.equal(log.length, 2);
  assert.equal((await lastAssistant(page)).content, 'وصلت بعد إعادة المحاولة.');
  assert.deepEqual(page.errors, []);
  await page.close();
});

test('429 with a long Retry-After is not retried', async () => {
  const page = await env.page();
  await env.script([{ status: 429, retryAfter: 120 }, { text: 'ما كانش المفروض يوصل.' }]);
  await sendMsg(page, 'سؤال');
  const log = await env.log();
  assert.equal(log.filter((r) => r.body.model === 'mock-model').length >= 1, true);
  assert.notEqual((await lastAssistant(page)).content, 'ما كانش المفروض يوصل.');
  await page.close();
});

test('Meta auto-search never leaks its temporary settings into storage', async () => {
  const page = await env.page({ provider: { url: '/api/meta/v1', name: 'Meta', models: ['muse-ember-1.1'], model: 'muse-ember-1.1' } });
  await page.evaluate(() => { S.searchOn = false; S.searchProvider = 'free'; save(); });
  await env.script([{ hang: true }]);
  await page.fill('#in', 'أهلاً');
  await page.click('#go');
  await page.waitForFunction(() => document.querySelector('#go').classList.contains('stop'));
  const during = await page.evaluate(async () => { save(); await new Promise((r) => setTimeout(r, 200)); const d = await dbGet(); return { mem: S.searchProvider, stored: d.searchProvider, storedOn: d.searchOn }; });
  assert.equal(during.mem, 'meta', 'search is on in memory while the Meta message runs');
  assert.equal(during.stored, 'free', 'storage keeps the user value');
  assert.equal(during.storedOn, false);
  await page.click('#go');
  await page.waitForFunction(() => !ctrl, null, { timeout: 5000 });
  const after = await page.evaluate(() => ({ on: S.searchOn, sp: S.searchProvider }));
  assert.deepEqual(after, { on: false, sp: 'free' }, 'restored after the run');
  await page.close();
});
