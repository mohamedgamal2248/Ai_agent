import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, lastAssistant, sendMsg } from '../helpers.mjs';

let env;
before(async () => { env = await startEnv(); });
after(async () => { await env.close(); });

// 1x1 PNG
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

test('Meta: generate_image calls Muse Image and shows an image card', async () => {
  const page = await env.page({ provider: { url: '/api/meta/v1', name: 'Meta', models: ['muse-ember-1.1'], model: 'muse-ember-1.1' } });
  await page.evaluate(() => { S.pa = { ...(S.pa || {}), metaAuto: false }; save(); });
  await env.script([
    { tools: [{ name: 'generate_image', args: { prompt: 'a sunset over the Red Sea', aspect_ratio: '1:1', title: 'غروب' } }] },
    { json: { created: 1, data: [{ b64_json: PNG }] } },
    { text: 'الصورة جاهزة.' },
  ]);
  await sendMsg(page, 'ارسملي صورة غروب');
  const log = await env.log();
  const img = log.find((r) => r.path === 'images/generations');
  assert.ok(img, 'images/generations called');
  assert.equal(img.body.model, 'muse-image-1.0');
  assert.ok(img.meta, 'went through the /api/meta relay');
  await page.locator('figure.gimg').first().waitFor({ timeout: 5000 });
  const a = await lastAssistant(page);
  assert.ok(a.reqs.some((r) => r.model === 'muse-image-1.0'), 'image cost recorded');
  assert.deepEqual(page.errors, []);
  await page.close();
});

test('ask_user: the panel shows options and the choice goes back to the model', async () => {
  const page = await env.page();
  await env.script([
    { tools: [{ name: 'ask_user', args: { questions: [{ question: 'أنهي مدينة؟', header: 'المدينة', options: [{ label: 'القاهرة' }, { label: 'الإسكندرية' }] }] } }] },
    { text: 'الطقس في الإسكندرية حلو.' },
  ]);
  await page.fill('#in', 'الطقس عامل إيه؟');
  await page.click('#go');
  await page.locator('#askPanel .askopt').nth(1).waitFor({ timeout: 5000 });
  await page.locator('#askPanel .askopt').nth(1).click();
  await page.waitForFunction(() => !document.querySelector('#go').classList.contains('stop') && !ctrl, null, { timeout: 8000 });
  const log = await env.log();
  const tool = log[1].body.messages.find((m) => m.role === 'tool');
  assert.match(tool.content, /الإسكندرية/);
  assert.equal((await lastAssistant(page)).content, 'الطقس في الإسكندرية حلو.');
  assert.deepEqual(page.errors, []);
  await page.close();
});
