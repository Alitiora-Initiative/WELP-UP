import assert from 'node:assert/strict';
import test from 'node:test';
import {
  calculateMarketCapQuote,
  calculateQuoteUsd,
  formatBps,
  formatRawUnits,
  formatSol,
  grossTradingFeeShare,
  parseSolToLamports,
  priceFromSqrtPriceQ64,
  quoteReserveProgressBps,
} from '../lib/launchpad-economics.ts';

test('SOL amounts use exact lamports and reject precision beyond nine decimal places', () => {
  assert.equal(parseSolToLamports('0.01'), 10_000_000n);
  assert.equal(parseSolToLamports('35'), 35_000_000_000n);
  assert.equal(formatSol(35_000_000_000n), '35');
  assert.throws(() => parseSolToLamports('0.0000000001'), RangeError);
  assert.throws(() => parseSolToLamports('0'), RangeError);
});

test('raw token amounts and Q64.64 spot price retain integer precision', () => {
  assert.equal(formatRawUnits(1_234_567n, 6), '1.234567');
  assert.equal(priceFromSqrtPriceQ64(1n << 64n, 6, 9), '0.001');
  assert.equal(calculateQuoteUsd('0.001', 200), '0.2');
  assert.equal(calculateMarketCapQuote('0.001', 1_000_000_000_000_000n, 6), '1000000');
});

test('progress and creator/partner gross shares preserve the Meteora protocol fee split', () => {
  assert.equal(quoteReserveProgressBps(17_500_000_000n, 35_000_000_000n), 5_000);
  assert.deepEqual(grossTradingFeeShare(50), { protocolPercent: 20, creatorPercent: 40, partnerPercent: 40 });
  assert.equal(formatBps(100), '1.00%');
});
