import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, sendMsg } from '../helpers.mjs';

let env;
before(async () => { env = await startEnv(); });
after(async () => { await env.close(); });

const settle = (page) => page.evaluate(async () => { await new Promise((r) => setTimeout(r, 150)); await STORE.queue; });
const rows = (page, store) => page.evaluate(async (store) => { const db = await STORE.db(); return new Promise((ok) => { const q = db.transaction(store).objectStore(store).getAll(); q.onsuccess = () => ok(JSON.parse(JSON.stringify(q.result))); }); }, store);
const kv = (page, key) => page.evaluate(async (key) => { const db = await STORE.db(); return new Promise((ok) => { const q = db.transaction('kv').objectStore('kv').get(key); q.onsuccess = () => ok(JSON.parse(JSON.stringify(q.result ?? null))); }); }, key);

// Writes a synthetic old-format state into the legacy record and wipes the new store, so the next load migrates.
async function seedLegacy(page, state) {
  await page.evaluate(async (v) => {
    const db = await openDB();
    await new Promise((ok) => { const t = db.transaction('state', 'readwrite'); t.objectStore('state').put(v, 'app'); t.oncomplete = ok; });
    (await STORE.db()).close();
    await new Promise((ok) => { const r = indexedDB.deleteDatabase('AiWayData'); r.onsuccess = r.onerror = r.onblocked = ok; });
  }, state);
}

test('a new message writes a few rows, an unchanged save writes nothing', async () => {
  const page = await env.page();
  // ten existing chats with history
  await page.evaluate(() => {
    for (let i = 0; i < 10; i++) S.chats.push({ id: 'c' + i, title: 'chat ' + i, msgs: Array.from({ length: 20 }, (_, k) => ({ role: k % 2 ? 'assistant' : 'user', content: 'message ' + k + ' of chat ' + i })) });
    save();
  });
  await settle(page);
  const before = await page.evaluate(() => ({ ...STORE.stats }));
  await env.script([{ text: 'رد جديد' }]);
  await sendMsg(page, 'سؤال جديد');
  await settle(page);
  const mid = await page.evaluate(() => ({ ...STORE.stats }));
  const written = mid.writes - before.writes;
  assert.ok(written > 0 && written <= 12, 'only a handful of rows written for a new message, got ' + written);
  await page.evaluate(() => dbSet(S));
  await settle(page);
  const after = await page.evaluate(() => ({ ...STORE.stats }));
  assert.equal(after.writes, mid.writes, 'saving an unchanged state writes nothing');
  await page.close();
});

test('API keys are kept out of the settings row and come back after reload', async () => {
  const page = await env.page();
  await page.evaluate(() => { S.jina = { ...(S.jina || {}), key: 'jina-secret-1' }; save(); });
  await settle(page);
  const settings = await kv(page, 'settings');
  assert.ok(!JSON.stringify(settings).includes('test-key'), 'provider key not in settings');
  assert.ok(!JSON.stringify(settings).includes('jina-secret-1'), 'search key not in settings');
  const secrets = await kv(page, 'secrets');
  assert.ok(Object.values(secrets).includes('test-key'));
  assert.ok(Object.values(secrets).includes('jina-secret-1'));
  await page.reload();
  await page.waitForFunction(() => typeof S !== 'undefined' && S.providers?.length);
  assert.deepEqual(await page.evaluate(() => [S.providers[0].key, S.jina.key]), ['test-key', 'jina-secret-1']);
  await page.close();
});

test('deleting a chat removes its rows', async () => {
  const page = await env.page();
  await page.evaluate(() => { S.chats.push({ id: 'gone', title: 'x', msgs: [{ role: 'user', content: 'a' }, { role: 'assistant', content: 'b' }] }, { id: 'kept', title: 'y', msgs: [{ role: 'user', content: 'c' }] }); save(); });
  await settle(page);
  await page.evaluate(() => { S.chats = S.chats.filter((c) => c.id !== 'gone'); save(); });
  await settle(page);
  const msgs = await rows(page, 'messages');
  assert.ok(!msgs.some((m) => m.chat_id === 'gone'));
  assert.ok(msgs.some((m) => m.chat_id === 'kept'));
  assert.ok(!(await rows(page, 'chats')).some((c) => c.id === 'gone'));
  await page.close();
});

test('a large old state migrates completely and the old record is left untouched', async () => {
  const page = await env.page({ provider: false });
  const legacy = await page.evaluate(() => {
    const v = JSON.parse(JSON.stringify(S));
    v.providers = [{ id: 'p1', name: 'P', url: 'https://example.com/v1', key: 'legacy-key', models: ['m'], model: 'm' }];
    v.active = 'p1';
    v.chats = Array.from({ length: 150 }, (_, i) => ({ id: 'L' + i, title: 'محادثة ' + i, msgs: Array.from({ length: 30 }, (_, k) => ({ role: k % 2 ? 'assistant' : 'user', content: 'نص ' + i + '-' + k + ' '.repeat(k), reqs: k % 2 ? [{ in: 10, out: 5 }] : undefined })) }));
    v.cur = 'L3';
    return v;
  });
  await seedLegacy(page, legacy);
  await page.reload();
  await page.waitForFunction(() => typeof S !== 'undefined' && S.chats?.length === 150, null, { timeout: 15000 });
  const got = await page.evaluate(() => ({ n: S.chats.reduce((s, c) => s + c.msgs.length, 0), order: S.chats.slice(0, 3).map((c) => c.id), key: S.providers[0].key, sample: S.chats[77].msgs[13].content, cur: S.cur }));
  assert.equal(got.n, 4500);
  assert.deepEqual(got.order, ['L0', 'L1', 'L2'], 'chat order kept');
  assert.equal(got.key, 'legacy-key');
  assert.equal(got.sample, legacy.chats[77].msgs[13].content);
  assert.equal(got.cur, 'L3');
  const mig = await kv(page, 'migration');
  assert.equal(mig.chats, 150);
  assert.equal(mig.msgs, 4500);
  const old = await page.evaluate(async () => { const db = await openDB(); return new Promise((ok) => { const q = db.transaction('state').objectStore('state').get('app'); q.onsuccess = () => ok(q.result.chats.length); }); });
  assert.equal(old, 150, 'old record still there as the rollback copy');
  // a second load reads the new store and does not migrate again
  await page.evaluate(() => { S.chats[0].title = 'اتعدلت'; save(); });
  await settle(page);
  await page.reload();
  await page.waitForFunction(() => typeof S !== 'undefined' && S.chats?.length === 150);
  assert.equal(await page.evaluate(() => S.chats[0].title), 'اتعدلت');
  await page.close();
});

test('rollback restores the data from before the storage update', async () => {
  const page = await env.page({ provider: false });
  const legacy = await page.evaluate(() => { const v = JSON.parse(JSON.stringify(S)); v.chats = [{ id: 'old1', title: 'قبل التحديث', msgs: [{ role: 'user', content: 'قديم' }] }]; return v; });
  await seedLegacy(page, legacy);
  await page.reload();
  await page.waitForFunction(() => typeof S !== 'undefined' && S.chats?.some((c) => c.id === 'old1'));
  await page.evaluate(() => { S.chats = [{ id: 'new1', title: 'بعد', msgs: [] }]; save(); });
  await settle(page);
  await page.evaluate(() => storeRollback());
  await page.reload();
  await page.waitForFunction(() => typeof S !== 'undefined' && Array.isArray(S.chats));
  assert.deepEqual(await page.evaluate(() => S.chats.map((c) => c.id)), ['old1']);
  await page.close();
});
