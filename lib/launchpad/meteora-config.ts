import BN from 'bn.js';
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
  poolCreationFeeLamports: '10000000',
  partnerPoolCreationFeeLamports: '9000000',
  meteoraPoolCreationFeeLamports: '1000000',
  startFeeBps: 2_000,
  endFeeBps: 100,
  feePeriods: 120,
  periodFrequencySlots: 1,
  reductionFactor: 247,
  creatorTradingFeePercent: 50,
  partnerPermanentLockedLiquidityPercent: 50,
  creatorPermanentLockedLiquidityPercent: 50,
});

/** Build the DBC config and pin the reviewed fee scheduler values explicitly. */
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
      poolCreationFee: 0.01,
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

  // The SDK first derives the threshold from the reviewed migration FDV.
  // Confirm that derivation is within 0.01 SOL of 35 SOL before pinning the
  // public PoolConfig field to the exact 35,000,000,000-lamport threshold.
  const expectedThreshold = new Decimal('35000000000');
  const derivedThreshold = new Decimal(config.migrationQuoteThreshold.toString());
  if (derivedThreshold.minus(expectedThreshold).abs().gt(10_000_000)) {
    throw new Error(
      'The SDK-derived migration quote threshold is not within 0.01 SOL of 35 SOL: ' +
      derivedThreshold.div(1_000_000_000).toFixed(9) + ' SOL.',
    );
  }
  config.migrationQuoteThreshold = new BN('35000000000');

  // The SDK-rounded integer factor is overridden to the requested nearest
  // supported setting; 247 yields approximately 0.9945% after 120 periods.
  config.poolFees.baseFee.thirdFactor = new BN(String(targets.reductionFactor));
  const actualThreshold = new Decimal(config.migrationQuoteThreshold.toString());
  if (actualThreshold.minus(expectedThreshold).abs().gt(0)) {
    throw new Error('The final PoolConfig threshold must equal exactly 35 SOL.');
  }
  if (config.poolCreationFee.toString() !== targets.poolCreationFeeLamports) {
    throw new Error('The SDK did not encode the 0.01 SOL pool-creation fee.');
  }

  const fee = config.poolFees.baseFee;
  if (
    fee.baseFeeMode !== BaseFeeMode.FeeSchedulerExponential
    || fee.firstFactor !== targets.feePeriods
    || fee.secondFactor.toString() !== String(targets.periodFrequencySlots)
    || fee.thirdFactor.toString() !== String(targets.reductionFactor)
  ) {
    throw new Error('The exponential scheduler must be 20% to approximately 1% over 120 slots with factor 247.');
  }
  if (
    config.creatorTradingFeePercentage !== targets.creatorTradingFeePercent
    || config.partnerLiquidityPercentage !== 0
    || config.creatorLiquidityPercentage !== 0
    || config.partnerPermanentLockedLiquidityPercentage !== targets.partnerPermanentLockedLiquidityPercent
    || config.creatorPermanentLockedLiquidityPercentage !== targets.creatorPermanentLockedLiquidityPercent
  ) {
    throw new Error('The SDK config does not encode the 50/50 creator/partner fee and permanent LP allocation.');
  }
  if (!config.tokenSupply) throw new Error('The SDK curve builder did not return a fixed-token-supply record.');
  if (
    config.tokenDecimal !== TokenDecimal.SIX
    || config.tokenSupply.preMigrationTokenSupply.toString() !== '1000000000000000'
    || config.tokenSupply.postMigrationTokenSupply.toString() !== '1000000000000000'
    || config.migrationOption !== MigrationOption.MET_DAMM_V2
    || config.collectFeeMode !== CollectFeeMode.QuoteToken
  ) {
    throw new Error('The SDK config does not match the fixed-supply SPL / six-decimal / quote-fee / DAMM v2 profile.');
  }
  if (
    Number(targets.partnerPoolCreationFeeLamports) + Number(targets.meteoraPoolCreationFeeLamports)
    !== Number(targets.poolCreationFeeLamports)
  ) {
    throw new Error('The documented partner/Meteora pool-creation fee allocation must add to 0.01 SOL.');
  }

  return {
    config,
    migrationMarketCapSol: targets.migrationMarketCapSol,
    poolCreationFeeSplit: {
      partnerLamports: targets.partnerPoolCreationFeeLamports,
      meteoraLamports: targets.meteoraPoolCreationFeeLamports,
    },
  };
}
