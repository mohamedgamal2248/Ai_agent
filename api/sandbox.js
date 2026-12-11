// AiWay — Vercel Sandbox API
// POST /api/sandbox  { action, name|sandboxId, ...data }
// Header: x-aiway-secret = AIWAY_SANDBOX_SECRET
//
// Actions used by index.html:
//   create, status, sync, run, powershell, preview, chromium-install, chromium, stop
import { Sandbox } from '@vercel/sandbox';
import { timingSafeEqual, randomBytes } from 'node:crypto';

const WORKDIR = '/vercel/sandbox';
const PREVIEW_PORT = 3000;
const SANDBOX_TIMEOUT_MS = 45 * 60 * 1000; // Hobby maximum
const COMMAND_TIMEOUT_MS = 240 * 1000; // stay under the function maxDuration (300s)
const OUTPUT_LIMIT = 12000;
const MAX_FILES = 2000;
const MAX_TOTAL_BYTES = 4 * 1024 * 1024;
const PW_DIR = '/tmp/aiway-pw';
const PW_VERSION = '1.66.0';

const NAME_RE = /^[a-zA-Z0-9][a-zA-Z0-9_-]{2,62}$/;

// ---------- helpers ----------
class HttpError extends Error {
  constructor(status, message, code, detail) {
    super(message);
    this.status = status;
    this.code = code;
    this.detail = detail;
  }
}

const tail = (s, n = OUTPUT_LIMIT) => {
  s = String(s ?? '');
  return s.length > n ? '…[truncated]\n' + s.slice(-n) : s;
};

const shellQuote = (s) => "'" + String(s).replace(/'/g, `'\\''`) + "'";

function checkSecret(req) {
  const expected = process.env.AIWAY_SANDBOX_SECRET || '';
  const given = String(req.headers['x-aiway-secret'] || '');
  if (expected.length < 24) {
    throw new HttpError(500, 'AIWAY_SANDBOX_SECRET is missing or shorter than 24 characters in the deployment environment', 'SECRET_NOT_CONFIGURED');
  }
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) {
    throw new HttpError(401, 'Unauthorized', 'UNAUTHORIZED');
  }
}

function readBody(req) {
  let body = req.body;
  if (typeof body === 'string') {
    try { body = JSON.parse(body); } catch { throw new HttpError(400, 'Invalid JSON body', 'BAD_JSON'); }
  }
  if (!body || typeof body !== 'object') throw new HttpError(400, 'Missing JSON body', 'BAD_JSON');
  return body;
}

function sandboxName(body, required = true) {
  const name = body.name || body.sandboxId;
  if (!name) {
    if (required) throw new HttpError(404, 'No sandbox name provided', 'SANDBOX_NOT_FOUND');
    return null;
  }
  if (!NAME_RE.test(String(name))) throw new HttpError(422, 'Invalid sandbox name', 'INVALID_SANDBOX_ID');
  return String(name);
}

// Translate SDK errors into a status/code the frontend understands
function mapError(e) {
  if (e instanceof HttpError) return e;
  const status = e?.response?.status;
  const json = e?.json || {};
  const apiCode = String(json?.error?.code || json?.code || e?.code || '');
  const msg = String(json?.error?.message || json?.message || e?.message || e);
  if (status === 404 || /not_found/i.test(apiCode)) {
    const code = /snapshot/i.test(apiCode) ? 'SNAPSHOT_NOT_FOUND' : 'SANDBOX_NOT_FOUND';
    return new HttpError(404, 'Sandbox not found', code, msg);
  }
  if (status === 410 || /stopped|gone|expired/i.test(apiCode)) {
    return new HttpError(410, 'Sandbox stopped', 'SANDBOX_STOPPED', msg);
  }
  if (status === 429) return new HttpError(429, 'Rate limited by Vercel Sandbox', 'RATE_LIMITED', msg);
  if (status === 401 || status === 403) {
    return new HttpError(502, 'Vercel Sandbox authentication failed (check OIDC / project access)', 'SANDBOX_AUTH', msg);
  }
  if (status && status >= 400 && status < 500) return new HttpError(status, 'Sandbox request failed', apiCode || 'SANDBOX_ERROR', msg);
  return new HttpError(500, 'Sandbox error', apiCode || 'SANDBOX_ERROR', msg);
}

async function getSandbox(name) {
  return Sandbox.get({ name });
}

async function sh(sandbox, script, { timeoutMs = COMMAND_TIMEOUT_MS, sudo = false, cwd = WORKDIR, env } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const r = await sandbox.runCommand({
      cmd: 'bash',
      args: ['-lc', script],
      cwd,
      sudo,
      env,
      signal: controller.signal,
    });
    const [stdout, stderr] = await Promise.all([r.stdout(), r.stderr()]);
    return { exitCode: r.exitCode, stdout: tail(stdout), stderr: tail(stderr) };
  } catch (e) {
    if (controller.signal.aborted) {
      return { exitCode: 124, stdout: '', stderr: `Command timed out after ${Math.round(timeoutMs / 1000)}s`, timedOut: true };
    }
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

function cleanPath(p) {
  const path = String(p || '').replace(/\\/g, '/').replace(/^\.?\/+/, '');
  if (!path || path.startsWith('/') || path.split('/').some((seg) => seg === '..' || seg === '')) {
    throw new HttpError(400, `Invalid file path: ${p}`, 'BAD_PATH');
  }
  if (/(^|\/)(\.git|node_modules)(\/|$)/.test(path) || /(^|\/)\.env(\.|$)/.test(path)) return null;
  return path;
}

async function previewStatus(sandbox) {
  const r = await sh(
    sandbox,
    `curl -s -o /dev/null -w '%{http_code}' --max-time 3 http://127.0.0.1:${PREVIEW_PORT}/ || true`,
    { timeoutMs: 10000 }
  );
  const code = parseInt(r.stdout.trim(), 10) || 0;
  return { code, up: code > 0 && code < 500 };
}

async function startPreview(sandbox, command) {
  if (!command || typeof command !== 'string') throw new HttpError(400, 'Missing preview command', 'BAD_COMMAND');
  // stop previous server, then start the new one in its own process group
  const script = `
set -e
if [ -f /tmp/aiway-preview.pid ]; then kill -- -$(cat /tmp/aiway-preview.pid) 2>/dev/null || true; rm -f /tmp/aiway-preview.pid; fi
(command -v fuser >/dev/null && fuser -k ${PREVIEW_PORT}/tcp >/dev/null 2>&1) || true
cd ${WORKDIR}
export PORT=${PREVIEW_PORT} HOST=0.0.0.0
setsid nohup bash -lc ${shellQuote(command)} > /tmp/aiway-preview.log 2>&1 < /dev/null &
echo $! > /tmp/aiway-preview.pid
`;
  await sh(sandbox, script, { timeoutMs: 20000 });
  // wait for the port (max ~90s)
  const deadline = Date.now() + 90000;
  let status = { code: 0, up: false };
  while (Date.now() < deadline) {
    status = await previewStatus(sandbox);
    if (status.up) break;
    const alive = await sh(sandbox, 'kill -0 $(cat /tmp/aiway-preview.pid) 2>/dev/null && echo alive || echo dead', { timeoutMs: 8000 });
    if (alive.stdout.includes('dead')) break;
    await new Promise((r) => setTimeout(r, 2000));
  }
  const log = await sh(sandbox, 'tail -c 4000 /tmp/aiway-preview.log 2>/dev/null || true', { timeoutMs: 8000 });
  return { ...status, log: log.stdout };
}

async function ensureChromium(sandbox) {
  const script = `
set -e
if [ -f ${PW_DIR}/.ready ]; then echo ready; exit 0; fi
mkdir -p ${PW_DIR} && cd ${PW_DIR}
[ -f package.json ] || npm init -y >/dev/null
npm i --no-audit --no-fund playwright@${PW_VERSION} >/dev/null
sudo env PATH="$PATH" npx playwright install-deps chromium >/dev/null 2>&1 || true
npx playwright install chromium
touch .ready
echo installed
`;
  return sh(sandbox, script, { timeoutMs: COMMAND_TIMEOUT_MS });
}

const AUDIT_SCRIPT = String.raw`
import { chromium } from 'playwright';
import { writeFileSync } from 'node:fs';
const { url, steps = [] } = JSON.parse(process.env.AIWAY_AUDIT || '{}');
const report = { url, checks: [], consoleErrors: [], pageErrors: [], failedRequests: [] };
const add = (label, passed, details = '') => report.checks.push({ label, passed: !!passed, details: String(details).slice(0, 400) });
let browser;
try {
  browser = await chromium.launch({ args: ['--no-sandbox'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  page.on('console', (m) => { if (m.type() === 'error') report.consoleErrors.push(m.text().slice(0, 300)); });
  page.on('pageerror', (e) => report.pageErrors.push(String(e.message || e).slice(0, 300)));
  page.on('requestfailed', (r) => report.failedRequests.push(r.url().slice(0, 200) + ' ' + (r.failure()?.errorText || '')));
  const resp = await page.goto(url, { waitUntil: 'networkidle', timeout: 30000 }).catch((e) => { report.error = String(e.message || e); return null; });
  add('تحميل الصفحة', resp && resp.status() < 400, resp ? 'HTTP ' + resp.status() : (report.error || 'no response'));
  if (resp) {
    const info = await page.evaluate(() => {
      const de = document.documentElement;
      const broken = [...document.images].filter((i) => i.complete && i.naturalWidth === 0).map((i) => i.src).slice(0, 10);
      return {
        title: document.title,
        textLength: (document.body?.innerText || '').trim().length,
        overflowX: de.scrollWidth > de.clientWidth + 2,
        scrollWidth: de.scrollWidth, clientWidth: de.clientWidth,
        broken,
      };
    });
    add('محتوى ظاهر', info.textLength > 0, 'title="' + info.title + '" text=' + info.textLength + ' chars');
    add('بدون تجاوز أفقي', !info.overflowX, info.scrollWidth + 'px / ' + info.clientWidth + 'px');
    add('الصور سليمة', info.broken.length === 0, info.broken.length ? info.broken.join(', ') : 'OK');
    for (const [i, s] of steps.slice(0, 8).entries()) {
      const label = 'خطوة ' + (i + 1) + ': ' + s.action + ' ' + (s.selector || '');
      try {
        const loc = s.selector ? page.locator(s.selector).first() : null;
        if (s.action === 'click') { await loc.click({ timeout: 5000 }); await page.waitForTimeout(400); add(label, true, 'clicked'); }
        else if (s.action === 'fill') { await loc.fill(String(s.value ?? s.text ?? ''), { timeout: 5000 }); add(label, true, 'filled'); }
        else if (s.action === 'check') { await loc.check({ timeout: 5000 }); add(label, true, 'checked'); }
        else if (s.action === 'assertVisible') { const v = await loc.isVisible(); add(label, v, v ? 'visible' : 'not visible'); }
        else if (s.action === 'assertText') {
          const t = s.selector ? await loc.innerText({ timeout: 5000 }) : await page.innerText('body');
          const ok = t.includes(String(s.text ?? s.value ?? '')); add(label, ok, ok ? 'found' : 'text not found');
        } else add(label, false, 'unknown action');
      } catch (e) { add(label, false, String(e.message || e).split('\n')[0]); }
    }
    add('أخطاء JavaScript', report.pageErrors.length === 0, report.pageErrors.length ? report.pageErrors.slice(0, 3).join(' | ') : 'none');
    add('أخطاء Console', report.consoleErrors.length === 0, report.consoleErrors.length ? report.consoleErrors.slice(0, 3).join(' | ') : 'none');
    await page.screenshot({ path: '/tmp/aiway-shot.png', fullPage: false });
  }
} catch (e) {
  report.error = String(e.message || e);
} finally {
  if (browser) await browser.close().catch(() => {});
}
report.ok = !report.error && report.checks.every((c) => c.passed);
writeFileSync('/tmp/aiway-report.json', JSON.stringify(report));
console.log(JSON.stringify({ ok: report.ok }));
`;

// ---------- actions ----------
const actions = {
  async create(body) {
    let name = body.name || body.sandboxId;
    if (!name || !NAME_RE.test(String(name))) name = 'aiway-' + randomBytes(6).toString('hex');
    const sandbox = await Sandbox.create({
      name,
      ports: [PREVIEW_PORT],
      timeout: SANDBOX_TIMEOUT_MS,
      resources: { vcpus: 2 },
      persistent: true,
    });
    const probe = await sh(sandbox, 'node -v && npm -v', { timeoutMs: 30000 });
    return { ok: true, name: sandbox.name, sandboxId: sandbox.name, status: sandbox.status, probe };
  },

  async status(body) {
    const sandbox = await getSandbox(sandboxName(body));
    return {
      ok: true,
      name: sandbox.name,
      sandboxId: sandbox.name,
      status: sandbox.status,
      expiresAt: sandbox.expiresAt || null,
    };
  },

  async sync(body) {
    const files = Array.isArray(body.files) ? body.files : [];
    if (files.length > MAX_FILES) throw new HttpError(413, `Too many files (max ${MAX_FILES})`, 'TOO_MANY_FILES');
    let total = 0;
    const writes = [];
    for (const f of files) {
      const path = cleanPath(f?.path);
      if (!path) continue;
      const content = Buffer.from(String(f?.content ?? ''), 'utf8');
      total += content.length;
      if (total > MAX_TOTAL_BYTES) throw new HttpError(413, 'Workspace too large to sync', 'PAYLOAD_TOO_LARGE');
      writes.push({ path: `${WORKDIR}/${path}`, content });
    }
    const sandbox = await getSandbox(sandboxName(body));
    for (let i = 0; i < writes.length; i += 100) {
      await sandbox.writeFiles(writes.slice(i, i + 100));
    }
    return { ok: true, count: writes.length, bytes: total };
  },

  async run(body) {
    const command = String(body.command || '').trim();
    if (!command) throw new HttpError(400, 'Missing command', 'BAD_COMMAND');
    const sandbox = await getSandbox(sandboxName(body));
    const r = await sh(sandbox, command);
    return { ok: r.exitCode === 0, ...r };
  },

  async powershell(body) {
    const sandbox = await getSandbox(sandboxName(body));
    const check = await sh(sandbox, 'command -v pwsh && pwsh -NoLogo -NoProfile -Command \'$PSVersionTable.PSVersion.ToString()\'', { timeoutMs: 30000 });
    const installed = check.exitCode === 0;
    if (!body.script) {
      return { ok: installed, installed, exitCode: installed ? 0 : 127, stdout: check.stdout, stderr: installed ? '' : 'pwsh is not installed in this sandbox' };
    }
    if (!installed) {
      return { ok: false, installed: false, exitCode: 127, stdout: '', stderr: 'pwsh is not installed in this sandbox' };
    }
    const r = await sh(sandbox, `pwsh -NoLogo -NoProfile -NonInteractive -Command ${shellQuote(body.script)}`);
    return { ok: r.exitCode === 0, installed: true, ...r };
  },

  async preview(body) {
    const sandbox = await getSandbox(sandboxName(body));
    const s = await startPreview(sandbox, body.command);
    let url = '';
    try { url = sandbox.domain(PREVIEW_PORT); } catch { /* port not exposed */ }
    return {
      ok: s.up && !!url,
      ready: s.up,
      url,
      httpStatus: s.code,
      log: s.log,
      error: s.up ? undefined : (url ? 'Server did not respond on port 3000' : 'Port 3000 is not exposed on this sandbox'),
    };
  },

  async 'chromium-install'(body) {
    const sandbox = await getSandbox(sandboxName(body));
    const r = await ensureChromium(sandbox);
    return { ok: r.exitCode === 0, ...r };
  },

  async chromium(body) {
    const sandbox = await getSandbox(sandboxName(body));
    const setup = await ensureChromium(sandbox);
    if (setup.exitCode !== 0) return { ok: false, stage: 'setup', ...setup };

    let s = await previewStatus(sandbox);
    if (!s.up && body.previewCommand) s = await startPreview(sandbox, body.previewCommand);
    if (!s.up) {
      return { ok: false, exitCode: 1, error: 'Preview server is not running on port 3000. Run cloud_preview first.', report: { checks: [{ label: 'سيرفر المعاينة', passed: false, details: 'port 3000 not responding' }] } };
    }

    let url = String(body.url || `http://127.0.0.1:${PREVIEW_PORT}`);
    if (!/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?(\/|$)/.test(url)) url = `http://127.0.0.1:${PREVIEW_PORT}`;
    const steps = Array.isArray(body.steps) ? body.steps.slice(0, 8) : [];

    await sandbox.writeFiles([{ path: `${PW_DIR}/audit.mjs`, content: Buffer.from(AUDIT_SCRIPT) }]);
    const run = await sh(sandbox, `rm -f /tmp/aiway-shot.png /tmp/aiway-report.json; cd ${PW_DIR} && node audit.mjs`, {
      timeoutMs: 120000,
      env: { AIWAY_AUDIT: JSON.stringify({ url, steps }) },
    });

    const reportBuf = await sandbox.readFileToBuffer({ path: '/tmp/aiway-report.json' }).catch(() => null);
    let report;
    try { report = JSON.parse(String(reportBuf || '')); } catch { report = { error: run.stderr || 'Audit failed', checks: [] }; }
    const shot = await sandbox.readFileToBuffer({ path: '/tmp/aiway-shot.png' }).catch(() => null);
    return {
      ok: !!report.ok,
      exitCode: report.ok ? 0 : 1,
      report,
      screenshot: shot ? 'data:image/png;base64,' + shot.toString('base64') : undefined,
      stderr: run.exitCode === 0 ? undefined : run.stderr,
    };
  },

  async stop(body) {
    const sandbox = await getSandbox(sandboxName(body));
    await sandbox.stop();
    return { ok: true, stopped: true };
  },
};

// ---------- handler ----------
export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ ok: false, error: 'Method not allowed' });
  }
  try {
    checkSecret(req);
    const body = readBody(req);
    const fn = actions[body.action];
    if (!fn) throw new HttpError(400, `Unknown action: ${body.action}`, 'BAD_ACTION');
    const out = await fn(body);
    return res.status(200).json(out);
  } catch (err) {
    const e = mapError(err);
    if (e.status >= 500) console.error('[sandbox]', e.code, e.message, e.detail || '');
    return res.status(e.status || 500).json({ ok: false, error: e.message, code: e.code, detail: e.detail });
  }
}
