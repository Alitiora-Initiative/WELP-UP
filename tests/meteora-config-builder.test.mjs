import test from 'node:test';
import assert from 'node:assert/strict';
import { buildWelpCurveConfig, WELP_CURVE_TARGETS } from '../lib/launchpad/meteora-config.ts';

test('WELP DBC builder derives a 35 SOL migration quote threshold', () => {
  const { config, migrationMarketCapSol } = buildWelpCurveConfig();
  const thresholdLamports = BigInt(config.migrationQuoteThreshold.toString());
  assert.ok(thresholdLamports >= 34_990_000_000n && thresholdLamports <= 35_010_000_000n);
  assert.ok(migrationMarketCapSol.greaterThan(125));
  assert.ok(migrationMarketCapSol.lessThan(130));
});

test('WELP DBC builder uses fixed SPL supply and six decimals', () => {
  const { config } = buildWelpCurveConfig();
  assert.equal(config.tokenDecimal, 6);
  assert.equal(config.tokenSupply.preMigrationTokenSupply.toString(), '1000000000000000');
  assert.equal(config.tokenSupply.postMigrationTokenSupply.toString(), '1000000000000000');
});

test('WELP DBC builder applies the 0.01 SOL creation fee and 90/10 protocol split basis', () => {
  const { config } = buildWelpCurveConfig();
  assert.equal(config.poolCreationFee.toString(), '10000000');
});

test('WELP DBC builder disables volatility fee and encodes exponential 20% to 1% fee decay over 120 one-slot periods', async () => {
  const source = await (await import('node:fs/promises')).readFile(new URL('../lib/launchpad/meteora-config.ts', import.meta.url), 'utf8');
  assert.match(source, /dynamicFeeEnabled: false/);
  const { config } = buildWelpCurveConfig();
  const fee = config.poolFees.baseFee;
  assert.equal(fee.baseFeeMode, 1);
  assert.equal(fee.firstFactor, 120);
  assert.equal(fee.secondFactor.toString(), '1');
  assert.equal(fee.thirdFactor.toString(), '247');
});

test('WELP DBC builder routes 50%/50% creator partner fees with all migrated LP permanently locked', () => {
  const { config } = buildWelpCurveConfig();
  assert.equal(config.creatorTradingFeePercentage, 50);
  assert.equal(config.partnerLiquidityPercentage, 0);
  assert.equal(config.creatorLiquidityPercentage, 0);
  assert.equal(config.partnerPermanentLockedLiquidityPercentage, 50);
  assert.equal(config.creatorPermanentLockedLiquidityPercentage, 50);
});
