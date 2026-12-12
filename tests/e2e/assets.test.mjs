import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startEnv } from '../helpers.mjs';

let env;
before(async () => { env = await startEnv(); });
after(async () => { await env.close(); });

// Smallest valid one-page PDF with the text "Hello AiWay".
function tinyPdf() {
  const objs = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 144] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    null,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];
  const stream = 'BT /F1 18 Tf 20 60 Td (Hello AiWay) Tj ET';
  objs[3] = '<< /Length ' + stream.length + ' >>\nstream\n' + stream + '\nendstream';
  let out = '%PDF-1.4\n';
  const offs = [];
  objs.forEach((o, i) => { offs.push(out.length); out += (i + 1) + ' 0 obj\n' + o + '\nendobj\n'; });
  const x = out.length;
  out += 'xref\n0 ' + (objs.length + 1) + '\n0000000000 65535 f \n' + offs.map((o) => String(o).padStart(10, '0') + ' 00000 n \n').join('');
  out += 'trailer\n<< /Size ' + (objs.length + 1) + ' /Root 1 0 R >>\nstartxref\n' + x + '\n%%EOF';
  return out;
}

test('fonts and pdf.js load from the site, not from third-party hosts', async () => {
  const ctx = await env.browser.newContext({ serviceWorkers: 'block' });
  const external = [];
  ctx.on('request', (r) => { const u = new URL(r.url()); if (!/^(127\.0\.0\.1|localhost)$/.test(u.hostname) && u.protocol.startsWith('http')) external.push(u.hostname); });
  const page = await env.page({ context: ctx });
  await page.evaluate(() => document.fonts.ready);
  const fontOk = await page.evaluate(async () => { await document.fonts.load('400 16px "IBM Plex Sans Arabic"', 'مرحبا'); return document.fonts.check('400 16px "IBM Plex Sans Arabic"', 'مرحبا'); });
  assert.ok(fontOk, 'Arabic font loaded');
  const text = await page.evaluate(async (pdf) => pdfText(new File([pdf], 'a.pdf', { type: 'application/pdf' })), tinyPdf());
  assert.match(text, /Hello AiWay/);
  assert.deepEqual([...new Set(external)], [], 'no third-party requests');
  await ctx.close();
});
