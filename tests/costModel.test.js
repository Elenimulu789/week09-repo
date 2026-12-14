import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateCosts, defaultLevers } from '../src/costModel.js';

test('default bill matches the audited line items', () => {
  const result = calculateCosts();
  assert.equal(result.baseline, 1403.46);
  assert.equal(result.optimized, 1403.46);
  assert.equal(result.savings, 0);
  assert.equal(result.baselinePerTenThousandRequests, 1403.46 / 1500);
});

for (const [id, expected] of Object.entries({
  rightSizeCompute: 225.43, computeSavingsPlan: 145.77, useS3Endpoint: 76.03,
  useLifecycle: 31.10, useCdn: 88.92, rdsReserved: 77.96,
})) {
  test(id + ' matches independently checked savings', () => {
    assert.equal(calculateCosts(undefined, { [id]: true }).savings, expected);
  });
}

test('all levers reconcile to the baseline and preserve AWS resources', () => {
  const all = Object.fromEntries(Object.keys(defaultLevers).map(id => [id, true]));
  const result = calculateCosts(undefined, all);
  assert.equal(result.optimized, 831.09);
  assert.equal(result.savings, 572.37);
  assert.equal(Math.round((result.optimized + result.savings) * 100), 140346);
  assert.equal(result.items.find(item => item.id === 'rdsStorage').optimized, 115);
  assert.equal(result.items.find(item => item.id === 'natHours').optimized, 32.85);
  assert.equal(result.items.find(item => item.id === 'cpuCredits').optimized, 17.52);
});

test('zero requests, negative traffic, empty fields and maximum inputs remain finite', () => {
  const empty = calculateCosts({ apiRequests: 0, natProcessedTb: -3, mediaEgressTb: '', s3PutRequests: -50 });
  assert.equal(empty.costPerTenThousandRequests, null);
  assert.equal(empty.items.find(item => item.id === 'natProcessing').baseline, 0);
  assert.equal(empty.items.find(item => item.id === 'internet').baseline, 0);
  assert.ok(Number.isFinite(calculateCosts({ apiRequests: 100_000_000, natProcessedTb: 10000 }).optimized));
});

test('cost increases are represented as negative savings', () => {
  const result = calculateCosts({ lifecycleSharePct: 0, lifecycleRetrievalGb: 0, iaGetSharePct: 0 }, {useLifecycle: true});
  assert.equal(result.savings, -0.10);
});
