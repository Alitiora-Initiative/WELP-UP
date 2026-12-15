import assert from 'node:assert/strict';
import test from 'node:test';
import {
  calculateQuoteUsd,
  calculateFeeWindow,
  formatScheduledFeePercent,
  formatExponentialFeePercent,
  formatBps,
  formatRawUnits,
  formatSol,
  grossTradingFeeShare,
  parseSolToLamports,
  priceFromSqrtPriceQ64,
  calculateMarketCapQuote,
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


test('anti-sniper fee window follows actual timestamp seconds', () => {
  assert.deepEqual(calculateFeeWindow(1_000n, 1_000n, 60, 1n), {
    active: true,
    periodsRemaining: 60,
    secondsRemaining: 60,
  });
  assert.deepEqual(calculateFeeWindow(1_030n, 1_000n, 60, 1n), {
    active: true,
    periodsRemaining: 30,
    secondsRemaining: 30,
  });
  assert.equal(calculateFeeWindow(1_060n, 1_000n, 60, 1n).active, false);
  assert.equal(calculateFeeWindow(900n, 1_000n, 60, 1n).secondsRemaining, 60);
});

test('linear and exponential fee displays use their matching scheduler math', () => {
  assert.equal(formatScheduledFeePercent(100_000_000n, 10_000_000, 0, 0, 500), '10.0000');
  assert.equal(formatScheduledFeePercent(100_000_000n, 10_000_000, 2, 0, 500), '8.0000');
  assert.equal(formatScheduledFeePercent(100_000_000n, 10_000_000, 5, 0, 500), '5.0000');
  assert.equal(formatScheduledFeePercent(200_000_000n, 246, 120, 1, 100), '1.0068');
});

test('exponential helper retains exact fixed-point formatting', () => {
  assert.equal(formatExponentialFeePercent(200_000_000n, 247, 0), '20.0000');
  assert.equal(formatExponentialFeePercent(200_000_000n, 247, 120), '0.9945');
  assert.equal(formatExponentialFeePercent(200_000_000n, 246, 120), '1.0068');
});


test('configured square-root prices reproduce the requested initial and graduation valuations', () => {
  const supply = 1_000_000_000_000_000n;
  const startPrice = priceFromSqrtPriceQ64(78_262_906_951_996_693n, 6, 9);
  const graduationPrice = priceFromSqrtPriceQ64(209_128_063_979_771_569n, 6, 9);
  const initialFdv = Number(calculateMarketCapQuote(startPrice, supply, 6));
  const graduationFdv = Number(calculateMarketCapQuote(graduationPrice, supply, 6));
  assert.ok(Math.abs(initialFdv - 18) < 0.01, 'initial FDV should be within 0.01 SOL of 18 SOL');
  assert.ok(Math.abs(graduationFdv - 128.5243) < 0.01, 'graduation FDV should be within 0.01 SOL of 128.5243 SOL');
});
