import test from 'node:test';
import assert from 'node:assert/strict';
import { advancePriceAlerts, isValidPriceAlert } from '../lib/launchpad-price-alerts.ts';

const alert = { mint: 'coin-a', targetUsd: 2, lastPriceUsd: 1.5, triggered: false };

test('validates persisted alerts and rejects malformed values', () => {
  assert.equal(isValidPriceAlert(alert), true);
  assert.equal(isValidPriceAlert({ ...alert, targetUsd: Infinity }), false);
  assert.equal(isValidPriceAlert({ ...alert, mint: '' }), false);
});

test('fires once when a valid live price crosses upward through the target', () => {
  const result = advancePriceAlerts([alert], new Map([['coin-a', 2.01]]));
  assert.deepEqual(result.crossedMints, ['coin-a']);
  assert.deepEqual(result.alerts[0], { ...alert, lastPriceUsd: 2.01, triggered: true });
});

test('does not trigger on a downward move, missing price, or after the alert fired', () => {
  assert.deepEqual(advancePriceAlerts([alert], new Map([['coin-a', 1.25]])).crossedMints, []);
  assert.deepEqual(advancePriceAlerts([alert], new Map()).crossedMints, []);
  assert.deepEqual(advancePriceAlerts([{ ...alert, triggered: true }], new Map([['coin-a', 3]])).crossedMints, []);
});
