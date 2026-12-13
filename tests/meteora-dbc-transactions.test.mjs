import assert from 'node:assert/strict';
import test from 'node:test';
import {
  formatLamports,
  parseSolToLamports,
  validateMeteoraSlippageBps,
} from '../lib/meteora-dbc-transactions.ts';

test('SOL input is converted to lamports without floating-point arithmetic', () => {
  assert.equal(parseSolToLamports('0.000000001'), 1n);
  assert.equal(parseSolToLamports('1.234567891'), 1_234_567_891n);
  assert.equal(parseSolToLamports('12'), 12_000_000_000n);
  assert.equal(formatLamports(1_234_567_891n), '1.234567891');
});

test('SOL parser accepts large u64 values without an application buy ceiling', () => {
  assert.equal(parseSolToLamports('18446744073.709551615'), (1n << 64n) - 1n);
  assert.throws(() => parseSolToLamports('18446744073.709551616'), /u64/);
});

test('SOL parser rejects malformed, negative and over-precision inputs', () => {
  for (const value of ['', '-1', '+1', '1e-3', '1.0000000001', '01', '1.']) {
    assert.throws(() => parseSolToLamports(value));
  }
  assert.throws(() => parseSolToLamports('0'), /positive/);
  assert.equal(parseSolToLamports('0', true), 0n);
});

test('slippage is constrained to the documented 0.5%–25% execution range', () => {
  assert.equal(validateMeteoraSlippageBps(50), 50);
  assert.equal(validateMeteoraSlippageBps(2_500), 2_500);
  assert.throws(() => validateMeteoraSlippageBps(49));
  assert.throws(() => validateMeteoraSlippageBps(2_501));
});
