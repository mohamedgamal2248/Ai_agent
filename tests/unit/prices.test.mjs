import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const ctx = {};
vm.createContext(ctx);
vm.runInContext(readFileSync(new URL('../../js/prices.js', import.meta.url), 'utf8') + ';globalThis.PRICING=PRICING;globalThis.pricingFree=pricingFree;', ctx);
const { PRICING, pricingFree } = ctx;

test('every token price is [input, output, cached] with non-negative numbers', () => {
  for (const [m, p] of Object.entries(PRICING.tokens)) {
    assert.equal(p.length, 3, m);
    assert.ok(p.every((x) => Number.isFinite(x) && x >= 0), m);
    assert.ok(p[2] <= p[0], m + ': cached input should not cost more than input');
  }
});

test('free promotion applies only through Meta and only before its end date', () => {
  const before = Date.parse('2026-12-10T00:00:00Z'), after = Date.parse('2026-12-17T00:00:00Z');
  assert.ok(pricingFree('muse-ember-1.1', true, before));
  assert.ok(pricingFree('meta/muse-ember-1.1', true, before), 'provider prefix ignored');
  assert.equal(pricingFree('muse-ember-1.1', false, before), null, 'not free through other providers');
  assert.equal(pricingFree('muse-ember-1.1', true, after), null, 'ends on time');
  assert.equal(pricingFree('muse-spark-1.3', true, before), null);
});

test('every free promotion has a valid end date and a priced model', () => {
  for (const f of PRICING.free) {
    assert.ok(Number.isFinite(Date.parse(f.until)), f.model);
    assert.ok(PRICING.tokens[f.model], f.model + ' has a regular price for after the promotion');
  }
});
