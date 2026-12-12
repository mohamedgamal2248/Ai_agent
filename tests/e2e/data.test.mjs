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

test('importing a backup merges chats by id instead of wiping local ones', async () => {
  const page = await env.page();
  await page.evaluate(() => { S.chats.push({ id: 'local', title: 'محلية', msgs: [{ role: 'user', content: 'محلي' }] }, { id: 'shared', title: 'مشتركة', msgs: [{ role: 'user', content: 'قصيرة' }] }); save(); });
  const backup = await page.evaluate(() => ({ format: 'aiway-backup', version: 2, memories: [], state: { ...JSON.parse(JSON.stringify(S)), chats: [
    { id: 'shared', title: 'مشتركة', msgs: [{ role: 'user', content: 'قصيرة' }, { role: 'assistant', content: 'أطول من النسخة المحلية' }] },
    { id: 'fromfile', title: 'من الملف', msgs: [{ role: 'user', content: 'جديدة' }] }] } }));
  const dir = await mkdtemp(join(tmpdir(), 'aiway-'));
  const path = join(dir, 'b.json');
  await writeFile(path, JSON.stringify(backup));
  await page.evaluate(() => openSet());
  await page.waitForSelector('#importFile', { state: 'attached' });
  await page.setInputFiles('#importFile', path);
  await page.waitForEvent('load');
  await page.waitForFunction(() => typeof S !== 'undefined' && S.chats?.length >= 3);
  const ids = await page.evaluate(() => Object.fromEntries(S.chats.map((c) => [c.id, c.msgs.length])));
  assert.equal(ids.local, 1, 'local chat kept');
  assert.equal(ids.shared, 2, 'longer imported copy wins');
  assert.equal(ids.fromfile, 1, 'new chat added');
  await page.close();
});

test('the rollback button appears only after a real migration', async () => {
  const page = await env.page();
  await page.evaluate(() => openSet());
  await page.waitForSelector('#rollbackBox', { state: 'attached' });
  await page.waitForTimeout(200);
  assert.equal(await page.evaluate(() => document.querySelector('#rollbackBox').hidden), true);
  await page.evaluate(async () => { const db = await STORE.db(); await new Promise((ok) => { const t = db.transaction('kv', 'readwrite'); t.objectStore('kv').put({ from: 'TradeChatLocalDB/state/app', at: 1 }, 'migration'); t.oncomplete = ok; }); setA(); });
  await page.waitForFunction(() => document.querySelector('#rollbackBox').hidden === false);
  await page.close();
});
