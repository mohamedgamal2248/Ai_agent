import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { writeFile, mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { startEnv, sendMsg, seedProvider } from '../helpers.mjs';

let env;
before(async () => { env = await startEnv(); });
after(async () => { await env.close(); });

test('chats survive a reload', async () => {
  const page = await env.page();
  await env.script([{ text: 'رد محفوظ' }]);
  await sendMsg(page, 'رسالة للحفظ');
  await page.waitForTimeout(400);
  await page.reload();
  await page.waitForFunction(() => typeof S !== 'undefined' && S.chats?.length > 0, null, { timeout: 5000 });
  const msgs = await page.evaluate(() => S.chats.flatMap((c) => c.msgs.map((m) => m.content)));
  assert.ok(msgs.includes('رد محفوظ'));
  await page.close();
});

test('backup export then import into a fresh browser restores chats and memories', async () => {
  const page = await env.page();
  await env.script([{ tools: [{ name: 'memory_save', args: { text: 'بيشتغل مهندس', kind: 'fact' } }] }, { text: 'رد للنسخة' }]);
  await sendMsg(page, 'أنا مهندس');
  await page.evaluate(() => openSet());
  await page.waitForSelector('#exportAll', { state: 'attached' });
  const dl = page.waitForEvent('download');
  await page.evaluate(() => document.querySelector('#exportAll').click());
  const file = await dl;
  const json = JSON.parse(Buffer.concat(await (await file.createReadStream()).toArray()).toString('utf8'));
  assert.equal(json.format, 'aiway-backup');
  assert.ok(!JSON.stringify(json).includes('test-key'), 'API keys are not exported by default');
  await page.close();

  const dir = await mkdtemp(join(tmpdir(), 'aiway-'));
  const path = join(dir, 'backup.json');
  await writeFile(path, JSON.stringify(json));
  const fresh = await env.page({ provider: false });
  await fresh.evaluate(() => openSet());
  await fresh.waitForSelector('#importFile', { state: 'attached' });
  fresh.on('dialog', (d) => d.accept());
  await fresh.setInputFiles('#importFile', path);
  await fresh.waitForFunction(() => S.chats?.some((c) => c.msgs.some((m) => m.content === 'رد للنسخة')), null, { timeout: 5000 });
  const mems = await fresh.evaluate(async () => (await memAll()).map((m) => m.text));
  assert.ok(mems.some((t) => t.includes('مهندس')), 'memories restored');
  await fresh.close();
});
