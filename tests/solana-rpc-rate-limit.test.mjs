import assert from 'node:assert/strict';
import test from 'node:test';
import { defaultRpcRetryDelayMs, parseRetryAfterMs } from '../lib/server/rpc-retry.ts';

test('Retry-After seconds are converted to milliseconds', () => {
  assert.equal(parseRetryAfterMs('2'), 2_000);
  assert.equal(parseRetryAfterMs('0.5'), 500);
});

test('Retry-After HTTP dates are converted relative to the current time', () => {
  const now = Date.parse('2026-12-15T10:00:00.000Z');
  assert.equal(parseRetryAfterMs('Tue, 15 Dec 2026 10:00:03 GMT', now), 3_000);
});

test('invalid Retry-After values are ignored', () => {
  assert.equal(parseRetryAfterMs('later', 0), null);
  assert.equal(parseRetryAfterMs(null, 0), null);
});

test('default retry delays grow but stay capped', () => {
  assert.equal(defaultRpcRetryDelayMs(0), 400);
  assert.equal(defaultRpcRetryDelayMs(1), 800);
  assert.equal(defaultRpcRetryDelayMs(4), 2_000);
});
