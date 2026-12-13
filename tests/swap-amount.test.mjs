import assert from 'node:assert/strict';
import test from 'node:test';
import { MAX_RAW_SWAP_AMOUNT, validateRawSwapAmount } from '../lib/swap-amount.ts';

test('accepts small and large positive raw amounts without a product-level SOL cap', () => {
  assert.equal(validateRawSwapAmount('1'), null);
  assert.equal(validateRawSwapAmount('1000000'), null);
  assert.equal(validateRawSwapAmount('20000000'), null);
  assert.equal(validateRawSwapAmount('100000000000'), null);
  assert.equal(validateRawSwapAmount('1000000000000000'), null);
});

test('accepts the full unsigned 64-bit raw amount range', () => {
  assert.equal(validateRawSwapAmount(MAX_RAW_SWAP_AMOUNT.toString()), null);
});

test('rejects empty, malformed, zero, negative and out-of-range amounts', () => {
  assert.match(validateRawSwapAmount('') ?? '', /valid positive amount/);
  assert.match(validateRawSwapAmount('1.5') ?? '', /valid positive amount/);
  assert.match(validateRawSwapAmount('-1') ?? '', /valid positive amount/);
  assert.match(validateRawSwapAmount('0') ?? '', /greater than zero/);
  assert.match(validateRawSwapAmount((MAX_RAW_SWAP_AMOUNT + 1n).toString()) ?? '', /u64 representation/);
});
