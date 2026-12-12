import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, sendMsg } from '../helpers.mjs';

let env;
before(async () => { env = await startEnv(); });
after(async () => { await env.close(); });

// Reads the raw saved state, bypassing the dbGet wrapper.
// Rebuilds the saved state from the raw rows of AiWayData (no attachment hydration).
const rawState = (page) => page.evaluate(async () => {
  const db = await STORE.db();
  const [chats, msgs] = await new Promise((ok) => { const tx = db.transaction(['chats', 'messages']); const a = tx.objectStore('chats').getAll(), b = tx.objectStore('messages').getAll(); tx.oncomplete = () => ok([a.result, b.result]); });
  return JSON.parse(JSON.stringify({ chats: chats.map((c) => ({ ...c, msgs: msgs.filter((m) => m.chat_id === c.id).sort((x, y) => x.seq - y.seq).map((m) => m.data) })) }));
});
const flush = (page) => page.evaluate(async () => { await dbSet(S); });

test('large attachments are stored once outside the state record and come back on reload', async () => {
  const page = await env.page();
  const big = 'سطر من ملف نصي طويل. '.repeat(600);
  await page.evaluate((t) => { pend.push({ name: 'notes.txt', type: 'text', data: t }); }, big);
  await env.script([{ text: 'قريت الملف.' }]);
  await sendMsg(page, 'لخص الملف');
  await flush(page);
  const raw = await rawState(page);
  const f = raw.chats.flatMap((c) => c.msgs.flatMap((m) => m.files || []))[0];
  assert.ok(f.ref, 'saved message keeps a ref');
  assert.equal(f.data, undefined, 'no inline data in the state record');
  assert.ok(JSON.stringify(raw).length < big.length, 'state record is smaller than the attachment');
  assert.equal(await page.evaluate(() => S.chats[0].msgs[0].files[0].data.length), big.length, 'still in memory');

  await page.reload();
  await page.waitForFunction(() => typeof S !== 'undefined' && S.chats?.length > 0);
  assert.equal(await page.evaluate(() => S.chats[0].msgs[0].files[0].data), big, 'restored on load');

  // the restored attachment is still sent to the model
  await env.script([{ text: 'تمام.' }]);
  await page.evaluate(() => { S.providers[0].url = location.origin + '/mock/v1'; });
  await sendMsg(page, 'وكمان؟');
  const log = await env.log();
  assert.match(JSON.stringify(log[0].body.messages), /سطر من ملف نصي طويل/);
  await page.close();
});

test('an old state with inline attachments loads, then moves them out on save', async () => {
  const page = await env.page();
  const big = 'x'.repeat(10000);
  await page.evaluate(async (big) => {
    const v = JSON.parse(JSON.stringify(S));
    v.chats = [{ id: 'old', title: 'قديم', msgs: [{ role: 'user', content: 'hi', files: [{ name: 'a.txt', type: 'text', data: big }] }, { role: 'assistant', content: 'ok' }] }];
    v.cur = 'old';
    const db = await openDB();
    await new Promise((ok) => { const t = db.transaction('state', 'readwrite'); t.objectStore('state').put(v, 'app'); t.oncomplete = ok; });
    const nd = await STORE.db(); nd.close();
    await new Promise((ok) => { const r = indexedDB.deleteDatabase('AiWayData'); r.onsuccess = r.onerror = r.onblocked = ok; });
  }, big);
  await page.reload();
  await page.waitForFunction(() => typeof S !== 'undefined' && S.chats?.some((c) => c.id === 'old'));
  assert.equal(await page.evaluate(() => S.chats.find((c) => c.id === 'old').msgs[0].files[0].data.length), 10000);
  await flush(page);
  const raw = await rawState(page);
  const f = raw.chats.find((c) => c.id === 'old').msgs[0].files[0];
  assert.ok(f.ref && f.data === undefined, 'migrated out on first save');
  await page.close();
});

test('small attachments stay inline', async () => {
  const page = await env.page();
  await page.evaluate(() => { pend.push({ name: 's.txt', type: 'text', data: 'short' }); });
  await env.script([{ text: 'ok' }]);
  await sendMsg(page, 'x');
  await flush(page);
  const f = (await rawState(page)).chats[0].msgs[0].files[0];
  assert.equal(f.data, 'short');
  assert.equal(f.ref, undefined);
  await page.close();
});

test('backup export still contains attachment content', async () => {
  const page = await env.page();
  const big = 'محتوى مرفق للنسخة. '.repeat(400);
  await page.evaluate((t) => { pend.push({ name: 'b.txt', type: 'text', data: t }); }, big);
  await env.script([{ text: 'ok' }]);
  await sendMsg(page, 'احفظ');
  await flush(page);
  await page.evaluate(() => openSet());
  await page.waitForSelector('#exportAll', { state: 'attached' });
  const dl = page.waitForEvent('download');
  await page.evaluate(() => document.querySelector('#exportAll').click());
  const json = JSON.parse(Buffer.concat(await (await (await dl).createReadStream()).toArray()).toString('utf8'));
  const f = json.state.chats.flatMap((c) => c.msgs.flatMap((m) => m.files || []))[0];
  assert.equal(f.data, big);
  await page.close();
});
