import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, sendMsg, lastAssistant } from '../helpers.mjs';

let env;
before(async () => { env = await startEnv(); });
after(async () => { await env.close(); });

const toolNames = (req) => (req.body.tools || []).map((t) => t.function?.name);

test('tool loop: memory_save runs, its result goes back, the final answer is shown', async () => {
  const page = await env.page();
  await env.script([
    { tools: [{ name: 'memory_save', args: { text: 'المستخدم بيحب القهوة', kind: 'preference' } }] },
    { text: 'تمام، افتكرت.' },
  ]);
  await sendMsg(page, 'افتكر إني بحب القهوة');
  const log = await env.log();
  assert.equal(log.length, 2);
  const toolMsg = log[1].body.messages.find((m) => m.role === 'tool');
  assert.ok(toolMsg, 'second request carries the tool result');
  assert.equal((await lastAssistant(page)).content, 'تمام، افتكرت.');
  const mems = await page.evaluate(async () => (await memAll()).map((m) => m.text));
  assert.ok(mems.some((t) => t.includes('القهوة')), 'memory persisted');
  assert.deepEqual(page.errors, []);
  await page.close();
});

test('lazy tools: only tool_search is sent until the model asks for more', async () => {
  const page = await env.page();
  await env.script([
    { tools: [{ name: 'tool_search', args: { query: 'weather forecast' } }] },
    { text: 'جاهز.' },
  ]);
  await sendMsg(page, 'ممكن تساعدني؟');
  const log = await env.log();
  assert.ok(toolNames(log[0]).includes('tool_search'));
  assert.ok(!toolNames(log[0]).includes('weather'), 'weather not sent before tool_search');
  assert.ok(toolNames(log[1]).includes('weather'), 'weather loaded for the next round');
  await page.close();
});

test('text-tool fallback: a provider that rejects tools still gets tool calls through text', async () => {
  const page = await env.page();
  await env.script([
    { status: 400, body: { error: { message: 'tools are not supported by this model' } } },
    { text: 'هسجلها.<tool_call>{"name":"memory_save","arguments":{"text":"اسم كلبي ريكس","kind":"fact"}}</tool_call>' },
    { text: 'اتسجلت.' },
  ]);
  await sendMsg(page, 'اسم كلبي ريكس، افتكره');
  const log = await env.log();
  assert.equal(log.length, 3);
  assert.ok(!log[1].body.tools, 'text mode sends no native tools');
  assert.ok(log[2].body.messages.some((m) => m.role === 'user' && String(m.content).includes('<tool_result')), 'tool result sent as text');
  assert.equal((await lastAssistant(page)).content, 'اتسجلت.');
  await page.close();
});

test('create_document makes a downloadable file card', async () => {
  const page = await env.page();
  await env.script([
    { tools: [{ name: 'create_document', args: { format: 'md', filename: 'ملاحظات', content: '# عنوان\n\n- بند أول\n- بند تاني' } }] },
    { text: 'الملف جاهز.' },
  ]);
  await sendMsg(page, 'اعملي ملف ملاحظات');
  const card = page.locator('.ofile, .ofimg').last();
  await card.waitFor({ timeout: 5000 });
  assert.match(await card.innerText(), /ملاحظات\.md/);
  const dl = page.waitForEvent('download');
  await card.locator('[data-odl]').click();
  const file = await dl;
  const text = await (await file.createReadStream()).toArray().then((c) => Buffer.concat(c).toString('utf8'));
  assert.match(text, /بند تاني/);
  assert.deepEqual(page.errors, []);
  await page.close();
});

test('stop button aborts a hanging request', async () => {
  const page = await env.page();
  await env.script([{ hang: true }]);
  await page.fill('#in', 'سؤال طويل');
  await page.click('#go');
  await page.waitForFunction(() => document.querySelector('#go').classList.contains('stop'));
  await page.waitForTimeout(300);
  await page.click('#go');
  await page.waitForFunction(() => !document.querySelector('#go').classList.contains('stop') && !ctrl, null, { timeout: 5000 });
  const a = await lastAssistant(page);
  assert.ok(a, 'assistant message kept');
  assert.deepEqual(page.errors, []);
  await page.close();
});

test('free web search runs before answering and its results reach the model', async () => {
  const page = await env.page();
  await page.evaluate(() => { S.searchOn = true; S.searchProvider = 'free'; save(); });
  await env.searchResults([{ title: 'سعر الذهب اليوم', url: 'https://example.com/gold', description: 'عيار 21 بسعر 4000 جنيه' }]);
  await env.script([{ text: 'سعر الذهب حوالي 4000 جنيه.' }]);
  await sendMsg(page, 'كام سعر الذهب النهارده؟');
  const log = await env.log();
  const all = JSON.stringify(log.map((r) => r.body.messages));
  assert.match(all, /4000 جنيه/, 'search result injected into the prompt');
  assert.deepEqual(page.errors, []);
  await page.close();
});
