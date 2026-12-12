import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startEnv, sendMsg, lastAssistant } from '../helpers.mjs';

let env;
before(async () => { env = await startEnv(); });
after(async () => { await env.close(); });

const PAYLOADS = [
  '<img src=x onerror="window.__xss=1">',
  '<script>window.__xss=1</script>',
  '[اضغط](javascript:window.__xss=1)',
  '[اضغط](https://a.example/"onmouseover="window.__xss=1)',
  '| a | b |\n|---|---|\n| <svg onload="window.__xss=1"> | x |',
  '# <iframe src="javascript:window.__xss=1"></iframe>',
  '> <a href="javascript:window.__xss=1">x</a>',
  '```html\n<img src=x onerror="window.__xss=1">\n```',
];

test('model output cannot run script', async () => {
  const page = await env.page();
  for (const p of PAYLOADS) {
    // inspect the parsed DOM, not the string: escaped text may legitimately contain "<a href=javascript:...>" as characters
    const bad = await page.evaluate((p) => {
      const d = document.createElement('div'); d.innerHTML = md(p);
      const out = [];
      d.querySelectorAll('*').forEach((n) => {
        if (/^(SCRIPT|IFRAME|SVG|OBJECT|EMBED)$/i.test(n.tagName)) out.push('tag ' + n.tagName);
        for (const a of n.attributes) {
          if (/^on/i.test(a.name)) out.push('attr ' + a.name);
          if (/^(href|src)$/i.test(a.name) && /^\s*javascript:/i.test(a.value)) out.push('js url');
        }
      });
      return out;
    }, p);
    assert.deepEqual(bad, [], 'payload: ' + p);
  }
  await env.script([{ text: PAYLOADS.join('\n\n') }]);
  await sendMsg(page, 'جرّب');
  await page.waitForTimeout(300);
  await page.hover('.bub a').catch(() => {});
  assert.equal(await page.evaluate(() => window.__xss), undefined);
  assert.ok((await lastAssistant(page))?.content?.includes('اضغط'));
  await page.close();
});

test('remote images in a reply load only after a click, without a referrer', async () => {
  const page = await env.page();
  const hits = [];
  await page.route('https://img.example/**', (r) => { hits.push(r.request()); r.fulfill({ status: 200, contentType: 'image/png', body: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64') }); });
  await env.script([{ text: 'دي الصورة:\n\n![قطة](https://img.example/cat.png)' }]);
  await sendMsg(page, 'هات صورة');
  await page.waitForSelector('.bub [data-act=loadimg]');
  await page.waitForTimeout(300);
  assert.equal(hits.length, 0, 'nothing fetched before the click');
  assert.match(await page.textContent('.bub [data-act=loadimg]'), /img\.example/);
  await page.click('.bub [data-act=loadimg]');
  await page.waitForSelector('.bub .rimg img');
  assert.equal(hits.length, 1);
  assert.equal(hits[0].headers()['referer'], undefined, 'no referrer sent');
  await page.close();
});

test('raw remote <img> in output is dropped, code blocks and links still work', async () => {
  const page = await env.page();
  const html = await page.evaluate(() => md('نص [رابط](https://example.com/x) و `code`\n\n```js\nconst a = "<b>";\n```'));
  assert.match(html, /<a href="https:\/\/example.com\/x"[^>]*rel="noopener noreferrer"/);
  assert.match(html, /data-cb="copy"/);
  assert.match(html, /&lt;b&gt;/);
  const dropped = await page.evaluate(() => sanitizeHTML('<p>a<img src="https://track.example/p.gif">b<img src="data:image/png;base64,AAAA"></p>'));
  assert.ok(!dropped.includes('track.example'));
  assert.ok(dropped.includes('data:image/png'));
  await page.close();
});
