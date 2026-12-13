import Decimal from 'decimal.js';
import {
  ActivationType,
  BaseFeeMode,
  buildCurveWithMarketCap,
  CollectFeeMode,
  MigrationFeeOption,
  MigrationOption,
  TokenAuthorityOption,
  TokenDecimal,
  TokenType,
} from '@meteora-ag/dynamic-bonding-curve-sdk';

export const WELP_CURVE_TARGETS = Object.freeze({
  initialMarketCapSol: new Decimal('18'),
  migrationQuoteThresholdSol: new Decimal('35'),
  migrationMarketCapSol: new Decimal('128.52428275864426'),
  totalSupply: 1_000_000_000,
  baseDecimals: 6,
  poolCreationFeeSol: '0.01',
  startFeeBps: 2_000,
  endFeeBps: 100,
  feePeriods: 120,
  periodFrequencySlots: 1,
  reductionFactor: 247,
  creatorTradingFeePercent: 50,
  partnerPermanentLockedLiquidityPercent: 50,
  creatorPermanentLockedLiquidityPercent: 50,
});

/** Build and verify the exact WELP DBC ConfigParameters before any transaction. */
export function buildWelpCurveConfig() {
  const targets = WELP_CURVE_TARGETS;
  const config = buildCurveWithMarketCap({
    token: {
      tokenType: TokenType.SPLToken,
      tokenBaseDecimal: TokenDecimal.SIX,
      tokenQuoteDecimal: 9,
      tokenAuthorityOption: TokenAuthorityOption.Immutable,
      totalTokenSupply: targets.totalSupply,
      leftover: 0,
    },
    fee: {
      baseFeeParams: {
        baseFeeMode: BaseFeeMode.FeeSchedulerExponential,
        feeSchedulerParam: {
          startingFeeBps: targets.startFeeBps,
          endingFeeBps: targets.endFeeBps,
          numberOfPeriod: targets.feePeriods,
          totalDuration: targets.feePeriods * targets.periodFrequencySlots,
        },
      },
      dynamicFeeEnabled: false,
      collectFeeMode: CollectFeeMode.QuoteToken,
      creatorTradingFeePercentage: targets.creatorTradingFeePercent,
      poolCreationFee: Number(targets.poolCreationFeeSol),
      enableFirstSwapWithMinFee: false,
    },
    migration: {
      migrationOption: MigrationOption.MET_DAMM_V2,
      migrationFeeOption: MigrationFeeOption.FixedBps200,
      migrationFee: { feePercentage: 0, creatorFeePercentage: 0 },
    },
    liquidityDistribution: {
      partnerLiquidityPercentage: 0,
      partnerPermanentLockedLiquidityPercentage: targets.partnerPermanentLockedLiquidityPercent,
      creatorLiquidityPercentage: 0,
      creatorPermanentLockedLiquidityPercentage: targets.creatorPermanentLockedLiquidityPercent,
    },
    lockedVesting: {
      totalLockedVestingAmount: 0,
      numberOfVestingPeriod: 0,
      cliffUnlockAmount: 0,
      totalVestingDuration: 0,
      cliffDurationFromMigrationTime: 0,
    },
    activationType: ActivationType.Slot,
    initialMarketCap: targets.initialMarketCapSol.toNumber(),
    migrationMarketCap: targets.migrationMarketCapSol.toNumber(),
  });

  const expectedThreshold = targets.migrationQuoteThresholdSol.mul(1_000_000_000);
  const actualThreshold = new Decimal(config.migrationQuoteThreshold.toString());
  if (actualThreshold.minus(expectedThreshold).abs().gt(10_000_000)) {
    throw new Error(
      'The SDK-derived migration threshold does not match 35 SOL: ' +
      actualThreshold.div(1_000_000_000).toFixed(9) + ' SOL.',
    );
  }

  if (config.poolCreationFee.toString() !== '10000000') {
    throw new Error('The SDK did not encode the 0.01 SOL pool creation fee.');
  }
  if (config.poolFees.dynamicFee !== null) {\n    throw new Error('The WELP anti-sniper profile must not add the separate volatility-based dynamic fee.');\n  }\n  const fee = config.poolFees.baseFee;
  if (
    fee.baseFeeMode !== BaseFeeMode.FeeSchedulerExponential ||
    fee.firstFactor !== targets.feePeriods ||
    fee.secondFactor.toString() !== String(targets.periodFrequencySlots) ||
    fee.thirdFactor.toString() !== String(targets.reductionFactor)
  ) {
    throw new Error('The SDK-derived exponential fee schedule differs from the reviewed 120-slot / 247-factor target.');
  }
  if (
    config.creatorTradingFeePercentage !== targets.creatorTradingFeePercent ||
    config.partnerLiquidityPercentage !== 0 ||
    config.creatorLiquidityPercentage !== 0 ||
    config.partnerPermanentLockedLiquidityPercentage !== targets.partnerPermanentLockedLiquidityPercent ||
    config.creatorPermanentLockedLiquidityPercentage !== targets.creatorPermanentLockedLiquidityPercent
  ) {
    throw new Error('The SDK config does not encode a 50/50 creator/partner fee split and 100% permanent LP lock.');
  }
  if (!config.tokenSupply) {
    throw new Error('The SDK curve builder did not return a fixed-token-supply record.');
  }
  if (
    config.tokenDecimal !== TokenDecimal.SIX ||
    config.tokenSupply.preMigrationTokenSupply.toString() !== '1000000000000000' ||
    config.tokenSupply.postMigrationTokenSupply.toString() !== '1000000000000000' ||
    config.migrationOption !== MigrationOption.MET_DAMM_V2 ||
    config.collectFeeMode !== CollectFeeMode.QuoteToken
  ) {
    throw new Error('The SDK config does not match the fixed-supply SPL / six-decimal / quote-fee / DAMM v2 profile.');
  }

  return {
    config,
    migrationMarketCapSol: targets.migrationMarketCapSol,
  };
}
