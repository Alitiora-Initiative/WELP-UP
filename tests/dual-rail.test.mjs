import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateLeanBudget,
  calculateRawBaseUnits,
  decimalExplanation,
  formatRawBaseUnits,
  getLaunchRailAvailability,
  LAUNCH_SUPPLY_PRESETS,
  METEORA_DBC_DECIMALS,
} from '../lib/launchpad/dual-rail.ts';

test('exact SPL base units are calculated with BigInt across WELP supply boundaries', () => {
  assert.equal(calculateRawBaseUnits('1', 0), 1n);
  assert.equal(calculateRawBaseUnits('200000000', 6), 200_000_000_000_000n);
  assert.equal(calculateRawBaseUnits('1000000000', 9), 1_000_000_000_000_000_000n);
  assert.equal(formatRawBaseUnits('200000000', 6), '200,000,000,000,000');
});

test('invalid supply and precision fail before a transaction can be built', () => {
  for (const supply of ['0', '-1', '1.5', '1000000001', '1e6', '']) {
    assert.throws(() => calculateRawBaseUnits(supply, 6), RangeError);
  }
  for (const decimals of [-1, 10, 1.2, Number.NaN]) {
    assert.throws(() => calculateRawBaseUnits('1000', decimals), RangeError);
  }
});

test('Meteora DBC precision is constrained to 6 through 9 decimals', () => {
  assert.deepEqual(METEORA_DBC_DECIMALS, { min: 6, max: 9 });
  assert.equal(getLaunchRailAvailability('meteora-dbc', 5).state, 'unsupported-precision');
  assert.equal(getLaunchRailAvailability('meteora-dbc', 6).state, 'integration-pending');
  assert.equal(getLaunchRailAvailability('meteora-dbc', 9).state, 'integration-pending');
  assert.equal(getLaunchRailAvailability('meteora-dbc', 0).available, false);
});

test('Raydium rail remains unavailable until its SDK and platform config are integrated', () => {
  const status = getLaunchRailAvailability('raydium-launchlab', 6);
  assert.equal(status.available, false);
  assert.equal(status.state, 'integration-pending');
  assert.match(status.reason, /SDK builder/);
});

test('budget estimates use a live positive SOL/USD input rather than a baked exchange rate', () => {
  const budget = calculateLeanBudget(50);
  assert.equal(budget.totalUsd, 100);
  assert.deepEqual(budget.allocations.map((x) => x.usd), [80, 10, 10]);
  assert.deepEqual(budget.allocations.map((x) => x.sol), [1.6, 0.2, 0.2]);
  assert.throws(() => calculateLeanBudget(0), RangeError);
  assert.throws(() => calculateLeanBudget(Number.NaN), RangeError);
});

test('supply presets and decimal labels match the Launch Studio controls', () => {
  assert.deepEqual(LAUNCH_SUPPLY_PRESETS.map((item) => item.value), [
    '1000000', '21000000', '100000000', '200000000', '1000000000',
  ]);
  assert.match(decimalExplanation(0), /indivisible/);
  assert.match(decimalExplanation(6), /SPL token/);
  assert.match(decimalExplanation(9), /maximum/);
});
