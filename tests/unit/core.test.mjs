// core/ runs in Node with no DOM: these tests load it directly and talk to the same mock provider as the e2e tests.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import '../../core/caps.js';
import '../../core/context.js';
import '../../core/provider.js';
import '../../core/registry.js';
import '../../core/run.js';
import '../../core/loop.js';
import { createServer } from '../server.mjs';

const C = globalThis.AiCore;
let srv, origin;
before(async () => { srv = createServer(); await new Promise((ok) => srv.listen(0, '127.0.0.1', ok)); origin = 'http://127.0.0.1:' + srv.address().port; });
after(() => srv.close());
const script = (replies) => fetch(origin + '/mock/__script', { method: 'POST', body: JSON.stringify(replies) });
const mockLog = async () => (await fetch(origin + '/mock/__log')).json();
const P = () => ({ url: origin + '/mock/v1', key: 'test-key', model: 'mock-model' });

test('core has no DOM dependency', () => {
  assert.equal(typeof globalThis.document, 'undefined');
  for (const k of ['caps', 'adapterFor', 'ToolRegistry', 'Run', 'runLoop']) assert.equal(typeof C[k], 'function', k);
});

test('model capabilities replace the fixed 400K window', () => {
  assert.equal(C.caps('anthropic/claude-sonnet-4.5').ctx, 200000);
  assert.equal(C.caps('google/gemini-2.5-pro').ctx, 1048576);
  assert.equal(C.caps('some-unknown-model').ctx, 128000, 'unknown models get a cautious default');
  C.capsLearn('some-unknown-model', { ctx: 32768, source: 'openrouter' });
  assert.equal(C.caps('some-unknown-model').ctx, 32768, 'learned numbers win');
  assert.equal(C.capsFromError('other-model', "This model's maximum context length is 65536 tokens"), 65536);
  assert.equal(C.caps('other-model').ctx, 65536);
  assert.ok(C.historyBudget('anthropic/claude-sonnet-4.5') < 200000);
});

test('adapter builds the same request body as before', () => {
  const ad = C.adapterFor({ url: 'https://openrouter.ai/api/v1' });
  const b = ad.buildBody({ url: 'https://openrouter.ai/api/v1', model: 'openai/gpt-5.4', messages: [{ role: 'user', content: 'hi' }], stream: true, mode: 'auto', tools: [{ type: 'function', function: { name: 'x' } }], effort: 'low' });
  assert.deepEqual(b.reasoning, { effort: 'low' });
  assert.equal(b.temperature, undefined, 'no temperature for reasoning models');
  assert.equal(b.tool_choice, 'auto');
  assert.deepEqual(b.stream_options, { include_usage: true });
  const t = ad.buildBody({ url: 'https://x/v1', model: 'm', messages: [{ role: 'assistant', content: '', tool_calls: [{ function: { name: 'a', arguments: '{}' } }] }, { role: 'tool', name: 'a', content: '1' }], mode: 'text', code: true });
  assert.equal(t.temperature, 0.2);
  assert.match(t.messages[0].content, /<tool_call>/);
  assert.equal(t.tools, undefined);
});

test('stream parser assembles text, tool calls and usage', async () => {
  await script([{ tools: [{ name: 'web_search', args: { query: 'أخبار' } }, { name: 'weather', args: { city: 'Cairo' } }], text: 'بدور' }]);
  let text = '', usage = null;
  const m = await C.chat(P(), [{ role: 'user', content: 'x' }], { tools: [{ type: 'function', function: { name: 'web_search' } }], onText: (t) => { text += t; } });
  assert.equal(text, 'بدور');
  assert.deepEqual(m.tool_calls.map((c) => [c.function.name, JSON.parse(c.function.arguments)]), [['web_search', { query: 'أخبار' }], ['weather', { city: 'Cairo' }]]);
  usage = m.usage; assert.equal(usage.prompt_tokens, 100);
  const parsed = C.parseTextCalls('قبل <tool_call>{"name":"memory_save","arguments":{"text":"x"}}</tool_call>');
  assert.equal(parsed.text, 'قبل');
  assert.equal(parsed.calls[0].function.name, 'memory_save');
});

test('registry: metadata, timeout, parallel-safe only for read tools', async () => {
  assert.equal(C.toolMeta('web_search').effect, 'read');
  assert.equal(C.toolMeta('write_file').effect, 'write');
  assert.equal(C.toolMeta('mcp_gmail_send').effect, 'external');
  assert.equal(C.toolMeta('totally_new_tool').effect, 'write', 'unknown tools are treated as writes');
  assert.equal(C.isParallelSafe('ask_user'), false);
  const R = new C.ToolRegistry().register('slow', { schema: null, fn: () => new Promise(() => {}), timeoutMs: 50 });
  await assert.rejects(R.call('slow', {}), /مهلة/);
  const ac = new AbortController();
  const R2 = new C.ToolRegistry().register('hang', { fn: () => new Promise(() => {}), timeoutMs: 0 });
  const p = R2.call('hang', {}, { signal: ac.signal }); ac.abort();
  await assert.rejects(p, (e) => e.name === 'AbortError');
});

function registry() {
  const calls = [];
  const R = new C.ToolRegistry();
  const fd = (name) => ({ type: 'function', function: { name, parameters: { type: 'object', properties: {} } } });
  R.register('web_search', { schema: fd('web_search'), fn: async (a) => { calls.push(['web_search', a.query, Date.now()]); await new Promise((r) => setTimeout(r, 60)); return { results: [{ title: a.query }] }; } });
  R.register('memory_save', { schema: fd('memory_save'), fn: async (a) => { calls.push(['memory_save', a.text]); return { ok: true }; } });
  return { R, calls };
}

test('headless loop: tools then a final answer, events recorded', async () => {
  const { R, calls } = registry();
  await script([{ tools: [{ name: 'memory_save', args: { text: 'بيحب القهوة' } }] }, { text: 'تمام، افتكرت.' }]);
  const run = new C.Run({ budget: { steps: 5 } });
  const res = await C.runLoop(run, { messages: [{ role: 'user', content: 'افتكر إني بحب القهوة' }], tools: R, callModel: (ms, o) => C.chat(P(), ms, o) });
  assert.equal(res.status, 'done');
  assert.equal(res.content, 'تمام، افتكرت.');
  assert.deepEqual(calls, [['memory_save', 'بيحب القهوة']]);
  const j = run.toJSON();
  assert.deepEqual(j.events.map((e) => e.type), ['start', 'model', 'tool', 'model', 'end']);
  assert.equal(j.usage.in, 200);
  const log = await mockLog();
  assert.equal(log[1].body.messages.at(-1).role, 'tool');
});

test('two read tools in one turn run in parallel', async () => {
  const { R, calls } = registry();
  await script([{ tools: [{ name: 'web_search', args: { query: 'a' } }, { name: 'web_search', args: { query: 'b' } }] }, { text: 'done' }]);
  const run = new C.Run();
  await C.runLoop(run, { messages: [{ role: 'user', content: 'x' }], tools: R, callModel: (ms, o) => C.chat(P(), ms, o) });
  assert.equal(calls.length, 2);
  assert.ok(Math.abs(calls[0][2] - calls[1][2]) < 40, 'both started together');
});

test('at the step limit the run ends with a real summary, not a fixed failure line', async () => {
  const { R } = registry();
  await script([
    { tools: [{ name: 'web_search', args: { query: '1' } }] },
    { tools: [{ name: 'web_search', args: { query: '2' } }] },
    { text: 'بحثت مرتين ولسه محتاج مصدر تالت.' },
  ]);
  const run = new C.Run({ budget: { steps: 2 } });
  const res = await C.runLoop(run, { messages: [{ role: 'user', content: 'x' }], tools: R, callModel: (ms, o) => C.chat(P(), ms, o) });
  assert.equal(res.status, 'stopped');
  assert.equal(res.content, 'بحثت مرتين ولسه محتاج مصدر تالت.');
  const log = await mockLog();
  assert.equal(log.length, 3);
  assert.equal(log[2].body.tools, undefined, 'the summary request offers no tools');
  assert.match(log[2].body.messages.at(-1).content, /حد الخطوات/);
});

test('cost and token budgets stop the run too', () => {
  const r = new C.Run({ budget: { costUSD: 0.01, tokens: 1000 } });
  r.addUsage({ in: 100, out: 50, estimatedCost: 0.002 }); assert.equal(r.overBudget(), '');
  r.addUsage({ in: 900, out: 0 }); assert.match(r.overBudget(), /التوكنز/);
  const r2 = new C.Run({ budget: { costUSD: 0.01 } }); r2.addUsage({ cost: 0.02 }); assert.match(r2.overBudget(), /التكلفة/);
});

test('a run cut off by a reload is marked and keeps its finished steps', () => {
  const run = new C.Run(); run.emit('tool', { name: 'web_search', ok: true, path: 'سعر الدولار' }); run.emit('tool', { name: 'write_file', ok: false, path: 'a.md' });
  const chats = [{ msgs: [{ role: 'user', content: 'x' }, { role: 'assistant', content: '', run: run.toJSON() }] }];
  assert.equal(C.recoverInterrupted(chats), 1);
  const m = chats[0].msgs[1];
  assert.equal(m.run.status, 'interrupted');
  assert.match(m.content, /✓ web_search · سعر الدولار/);
  assert.match(m.content, /✗ write_file/);
  assert.equal(C.recoverInterrupted(chats), 0, 'only once');
});

test('abort stops the loop', async () => {
  const { R } = registry();
  await script([{ hang: true }]);
  const run = new C.Run();
  const p = C.runLoop(run, { messages: [{ role: 'user', content: 'x' }], tools: R, callModel: (ms, o) => C.chat(P(), ms, o) });
  setTimeout(() => run.abort(), 100);
  const res = await p;
  assert.equal(res.status, 'aborted');
});

test('tools that share a runtime never run in parallel', () => {
  for (const n of ['sub_agent', 'python', 'run_code']) assert.equal(C.isParallelSafe(n), false, n);
  for (const n of ['web_search', 'open_page', 'read_file', 'memory_search']) assert.equal(C.isParallelSafe(n), true, n);
});

test('context: history is trimmed to the model window, recent turns kept, digest saved', () => {
  const big = 'نص طويل '.repeat(400);
  const ms = Array.from({ length: 60 }, (_, i) => ({ role: i % 2 ? 'assistant' : 'user', content: (i % 2 ? 'تم ' : 'طلب ' + i + ' ') + big }));
  const limit = 20000;
  const r = C.trimHistory(ms, limit, {});
  assert.ok(r.state && r.state.cut > 0, 'compaction happened');
  assert.match(r.messages[0].content, /^\[AutoCompact/);
  assert.deepEqual(r.messages.slice(-12), ms.slice(-12), 'last 12 messages kept whole');
  assert.equal(r.messages.length, 13, 'these 12 are bigger than the window, so only the digest + 12 remain');
  const roomy = C.trimHistory(ms, 60000, {});
  assert.ok(roomy.messages.slice(1).reduce((n, m) => n + C.messageTokens(m), 0) <= 60000 * 0.57 + 2100, 'trimmed down to about 57%');
  const again = C.trimHistory(ms, limit, r.state);
  assert.equal(again.state, null, 'nothing new to compact on the next turn');
  assert.equal(again.messages[0].content, r.state.compactSummary);
  assert.equal(C.trimHistory(ms.slice(0, 4), limit, {}).messages.length, 4, 'small chats untouched');
});

test('context: compactActive never splits a tool call from its result', () => {
  const big = 'x'.repeat(6000);
  const ms = [{ role: 'system', content: 's' }, { role: 'user', content: 'q' }];
  for (let i = 0; i < 20; i++) ms.push({ role: 'assistant', content: '', tool_calls: [{ id: 'c' + i, function: { name: 'web_search', arguments: '{}' } }] }, { role: 'tool', tool_call_id: 'c' + i, name: 'web_search', content: big });
  const saved = C.compactActive(ms, 20000);
  assert.ok(saved > 0);
  ms.forEach((m, i) => { if (m.role === 'tool') assert.ok(ms.slice(0, i).some((x) => x.tool_calls?.some((c) => c.id === m.tool_call_id)), 'orphan tool result at ' + i); });
});

test('context: old tool results shrink, the newest stay', () => {
  const ms = Array.from({ length: 10 }, (_, i) => ({ role: 'tool', name: i === 0 ? 'todo_write' : 'web_search', tool_call_id: 't' + i, content: 'y'.repeat(10000) }));
  const saved = C.shrinkToolResults(ms, 50000, { skip: (n) => n === 'todo_write' });
  assert.ok(saved > 0);
  assert.equal(ms[0].content.length, 10000, 'protected tool kept');
  assert.match(ms[1].content, /مُسحت/);
  assert.equal(ms[9].content.length, 10000, 'newest kept');
});

test('loop hooks: the page can draw every step and override tool calls', async () => {
  await script([{ tools: [{ name: 'web_search', args: { query: 'q' } }] }, { text: 'خلاص' }]);
  const seen = [];
  const run = new C.Run();
  const res = await C.runLoop(run, {
    messages: [{ role: 'system', content: 'old' }, { role: 'user', content: 'x' }],
    tools: { schemas: () => [{ type: 'function', function: { name: 'web_search' } }] },
    callModel: (ms, o) => { seen.push('model:' + o.step); return C.chat(P(), ms, o); },
    hooks: {
      beforeStep: (ms) => { ms[0].content = 'fresh'; seen.push('before'); },
      afterModel: (m) => seen.push('after:' + (m.tool_calls ? 'tools' : 'text')),
      runTool: async (tc) => { seen.push('run:' + tc.function.name); return { results: [] }; },
      afterTool: ({ tc, ok }) => { seen.push('tool:' + ok); return { name: 'بحث', path: 'q-label' }; },
      afterRound: () => seen.push('round'),
    },
  });
  assert.equal(res.content, 'خلاص');
  assert.deepEqual(seen, ['before', 'model:1', 'after:tools', 'run:web_search', 'tool:true', 'round', 'before', 'model:2', 'after:text']);
  const ev = run.events.find((e) => e.type === 'tool');
  assert.deepEqual([ev.name, ev.path], ['بحث', 'q-label']);
  const log = await mockLog();
  assert.equal(log[0].body.messages[0].content, 'fresh');
});
