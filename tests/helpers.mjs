// Shared helpers for the end-to-end tests (node:test + Playwright library).
import { createRequire } from 'node:module';
import { createServer } from './server.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

export async function startEnv() {
  const server = createServer();
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
  const origin = 'http://127.0.0.1:' + server.address().port;
  const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
  const env = {
    origin, browser,
    async script(replies) { await fetch(origin + '/mock/__script', { method: 'POST', body: JSON.stringify(replies) }); },
    async searchResults(r) { await fetch(origin + '/mock/__search', { method: 'POST', body: JSON.stringify(r) }); },
    async log() { return (await fetch(origin + '/mock/__log')).json(); },
    async page(opts = {}) {
      const ctx = opts.context || await browser.newContext({ serviceWorkers: 'block', viewport: { width: 1200, height: 900 }, acceptDownloads: true, ...(opts.ctx || {}) });
      const page = await ctx.newPage();
      page.errors = [];
      page.on('pageerror', (e) => page.errors.push(e.message));
      await page.goto(origin + '/');
      await page.waitForFunction(() => typeof S !== 'undefined' && typeof send === 'function' && document.querySelector('#in'));
      await page.waitForTimeout(300);
      if (opts.provider !== false) await seedProvider(page, origin, opts.provider);
      return page;
    },
    async close() { await browser.close(); await new Promise((ok) => server.close(ok)); },
  };
  return env;
}

export async function seedProvider(page, origin, extra = {}) {
  await page.evaluate(({ origin, extra }) => {
    S.providers = [{ id: 'mock', name: 'Mock', url: origin + '/mock/v1', key: 'test-key', models: ['mock-model', 'mock-vision'], model: 'mock-model', ...extra }];
    S.active = 'mock';
    save(); if (typeof head === 'function') head();
  }, { origin, extra });
}

// Types a message, sends it and waits until the run is over.
export async function sendMsg(page, text, { timeout = 20000 } = {}) {
  await page.fill('#in', text);
  await page.click('#go');
  await page.waitForFunction(() => !document.querySelector('#go').classList.contains('stop') && typeof ctrl !== 'undefined' && !ctrl, null, { timeout });
  await page.waitForTimeout(150);
}

export const lastAssistant = (page) => page.evaluate(() => { const c = S.chats.find((x) => x.id === S.cur); const a = c?.msgs?.filter((m) => m.role === 'assistant').pop(); return a ? JSON.parse(JSON.stringify(a)) : null; });
export const curChat = (page) => page.evaluate(() => JSON.parse(JSON.stringify(S.chats.find((x) => x.id === S.cur) || null)));
