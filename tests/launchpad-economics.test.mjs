import assert from 'node:assert/strict';
import test from 'node:test';
import {
  calculateQuoteUsd,
  calculateFeeWindow,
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


test('anti-sniper fee window counts actual slot periods and estimates wall-clock time', () => {
  assert.deepEqual(calculateFeeWindow(500n, 500n, 120, 1n), {
    active: true,
    periodsRemaining: 120,
    slotsRemaining: 120,
    secondsEstimate: 48,
  });
  assert.deepEqual(calculateFeeWindow(560n, 500n, 120, 1n), {
    active: true,
    periodsRemaining: 60,
    slotsRemaining: 60,
    secondsEstimate: 24,
  });
  assert.equal(calculateFeeWindow(620n, 500n, 120, 1n).active, false);
  assert.equal(calculateFeeWindow(100n, 500n, 120, 1n).slotsRemaining, 120);
});

test('exponential fee curve approaches but does not claim an exact 1 percent floor', () => {
  assert.equal(formatExponentialFeePercent(200_000_000n, 247, 0), '20.0000');
  assert.equal(formatExponentialFeePercent(200_000_000n, 247, 120), '0.9945');
  assert.equal(formatExponentialFeePercent(200_000_000n, 246, 120), '1.0068');
});


test('configured square-root prices reproduce the requested initial and graduation valuations', () => {
  const supply = 1_000_000_000_000_000n;
  const startPrice = priceFromSqrtPriceQ64(78_262_906_951_996_693n, 6, 9);
  const graduationPrice = priceFromSqrtPriceQ64(209_128_063_979_771_570n, 6, 9);
  const initialFdv = Number(calculateMarketCapQuote(startPrice, supply, 6));
  const graduationFdv = Number(calculateMarketCapQuote(graduationPrice, supply, 6));
  assert.ok(Math.abs(initialFdv - 18) < 0.01, 'initial FDV should be within 0.01 SOL of 18 SOL');
  assert.ok(Math.abs(graduationFdv - 128.52428275864426) < 0.01, 'graduation FDV should match the 35 SOL quote-threshold profile');
});
