import assert from 'node:assert/strict';
import test from 'node:test';
import { calculateFeeSchedulerEndingBaseFeeBps } from '@meteora-ag/dynamic-bonding-curve-sdk';
import {
  buildWelpCurveConfig,
  WELP_LAUNCH_TIERS,
} from '../lib/launchpad/meteora-config.ts';

test('Meteora SDK derives the 18-to-35 SOL Blitz FDV pair', () => {
  const built = buildWelpCurveConfig({ tier: 'blitz' });
  assert.equal(built.initialMarketCapSol.toString(), '18');
  assert.equal(built.migrationMarketCapSol.toString(), '35');
  assert.equal(built.config.migrationQuoteThreshold.toString(), '14617236932');
  assert.ok(Math.abs(built.migrationSupplyPercent - 41.76353409424863) < 1e-12);
});

test('Meteora SDK derives the 28-to-85 SOL Titan FDV pair', () => {
  const built = buildWelpCurveConfig({ tier: 'titan' });
  assert.equal(built.initialMarketCapSol.toString(), '28');
  assert.equal(built.migrationMarketCapSol.toString(), '85');
  assert.equal(built.config.migrationQuoteThreshold.toString(), '30995538807');
  assert.ok(Math.abs(built.migrationSupplyPercent - 36.46533977298574) < 1e-12);
});

test('Blitz supports creator-selected supplies and Meteora-supported decimals 6 through 9', () => {
  for (const tokenDecimals of [6, 7, 8, 9]) {
    for (const totalTokenSupply of [100_000_000, 500_000_000, 1_000_000_000]) {
      const built = buildWelpCurveConfig({ tier: 'blitz', totalTokenSupply, tokenDecimals });
      const expectedRaw = BigInt(totalTokenSupply) * (10n ** BigInt(tokenDecimals));
      assert.equal(built.config.tokenDecimal, tokenDecimals);
      assert.equal(built.config.tokenSupply.preMigrationTokenSupply.toString(), expectedRaw.toString());
      assert.equal(built.config.tokenSupply.postMigrationTokenSupply.toString(), expectedRaw.toString());
      assert.equal(built.config.migrationQuoteThreshold.toString(), '14617236932');
      assert.ok(Math.abs(built.migrationSupplyPercent - 41.76353409424863) < 1e-12);
    }
  }
});

test('Titan retains the exact SDK-derived quote threshold at every Meteora-supported decimal choice', () => {
  for (const tokenDecimals of [6, 7, 8, 9]) {
    const built = buildWelpCurveConfig({ tier: 'titan', totalTokenSupply: 1_000_000_000, tokenDecimals });
    assert.equal(built.config.migrationQuoteThreshold.toString(), '30995538807');
    assert.equal(built.config.tokenDecimal, tokenDecimals);
    assert.ok(Math.abs(built.migrationSupplyPercent - 36.46533977298574) < 1e-12);
  }
});

test('Titan supply is fixed at one billion tokens', () => {
  assert.throws(
    () => buildWelpCurveConfig({ tier: 'titan', totalTokenSupply: 500_000_000 }),
    /Titan requires exactly 1,000,000,000 tokens/,
  );
});

test('Meteora decimal and supply limits reject unsupported selections', () => {
  assert.throws(
    () => buildWelpCurveConfig({ tier: 'blitz', totalTokenSupply: 0 }),
    /positive whole-token amount/,
  );
  assert.throws(
    () => buildWelpCurveConfig({ tier: 'blitz', totalTokenSupply: 1_000_000_001 }),
    /cannot exceed 1,000,000,000/,
  );
  for (const tokenDecimals of [1, 5, 10]) {
    assert.throws(
      () => buildWelpCurveConfig({ tier: 'blitz', tokenDecimals }),
      /decimals 6, 7, 8 or 9/,
    );
  }
});

test('WELP launch tiers retain exact quote-reserve targets', () => {
  assert.equal(WELP_LAUNCH_TIERS.blitz.migrationQuoteThresholdLamports, '14617236932');
  assert.equal(WELP_LAUNCH_TIERS.titan.migrationQuoteThresholdLamports, '30995538807');
});

test('new pool creation fee is 0.001 SOL with the declared 90/10 partner/protocol split', () => {
  const { config, poolCreationFeeSplit } = buildWelpCurveConfig();
  assert.equal(config.poolCreationFee.toString(), '1000000');
  assert.equal(poolCreationFeeSplit.partnerLamports, '900000');
  assert.equal(poolCreationFeeSplit.meteoraLamports, '100000');
  assert.equal(
    BigInt(poolCreationFeeSplit.partnerLamports) + BigInt(poolCreationFeeSplit.meteoraLamports),
    BigInt(config.poolCreationFee.toString()),
  );
});

test('legacy 0.01 SOL Devnet configs can still be rebuilt for verification', () => {
  const { config, poolCreationFeeSplit } = buildWelpCurveConfig({ poolCreationFeeSol: 0.01 });
  assert.equal(config.poolCreationFee.toString(), '10000000');
  assert.equal(poolCreationFeeSplit.partnerLamports, '9000000');
  assert.equal(poolCreationFeeSplit.meteoraLamports, '1000000');
});

test('DBC exponential fee schedule is 20% to approximately 1% over 120 one-slot periods', () => {
  const { config } = buildWelpCurveConfig();
  const fee = config.poolFees.baseFee;
  assert.equal(fee.baseFeeMode, 1);
  assert.equal(fee.firstFactor, 120);
  assert.equal(fee.secondFactor.toString(), '1');
  assert.equal(fee.thirdFactor.toString(), '246');
  assert.equal(fee.cliffFeeNumerator.toString(), '200000000');
  assert.equal(
    calculateFeeSchedulerEndingBaseFeeBps(
      Number(fee.cliffFeeNumerator.toString()),
      fee.firstFactor,
      Number(fee.secondFactor.toString()),
      Number(fee.thirdFactor.toString()),
      fee.baseFeeMode,
    ),
    100,
    'the Meteora SDK terminal fee floors to 100 bps after 120 periods',
  );
});

test('quote trading fees split 50/50 after protocol fees and DAMM v2 fee is 1%', () => {
  const { config } = buildWelpCurveConfig();
  assert.equal(config.creatorTradingFeePercentage, 50);
  assert.equal(config.partnerPermanentLockedLiquidityPercentage, 50);
  assert.equal(config.creatorPermanentLockedLiquidityPercentage, 50);
  assert.equal(config.migrationOption, 1);
  assert.equal(config.migrationFeeOption, 2);
  assert.equal(config.migrationFee.feePercentage, 0);
  assert.equal(config.migratedPoolFee.poolFeeBps, 0);
  assert.equal(config.collectFeeMode, 0);
  assert.equal(config.tokenDecimal, 6);
  assert.equal(config.tokenSupply.preMigrationTokenSupply.toString(), '1000000000000000');
  assert.equal(config.tokenSupply.postMigrationTokenSupply.toString(), '1000000000000000');
});
