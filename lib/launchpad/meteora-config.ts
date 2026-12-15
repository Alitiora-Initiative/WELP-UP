import BN from 'bn.js';
import Decimal from 'decimal.js';
import {
  ActivationType,
  BaseFeeMode,
  buildCurveWithMarketCap,
  calculateFeeSchedulerEndingBaseFeeBps,
  getFeeSchedulerParams,
  CollectFeeMode,
  getLockedVestingParams,
  getPercentageSupplyOnMigration,
  MigrationFeeOption,
  MigrationOption,
  TokenAuthorityOption,
  TokenDecimal,
  TokenType,
} from '@meteora-ag/dynamic-bonding-curve-sdk';

export type WelpLaunchTier = 'blitz' | 'titan';
export type WelpTokenDecimals = 6 | 7 | 8 | 9;
export type WelpAntiSniperDecayMode = 'linear' | 'exponential';
export type WelpAntiSniperDurationSeconds = 60 | 120 | 180 | 240 | 300;
export type WelpAntiSniperSettings = {
  durationSeconds: WelpAntiSniperDurationSeconds;
  decayMode: WelpAntiSniperDecayMode;
  /** Creator-selected maximum ending fee in basis points. */
  endingFeeBps: number;
  /** Internal SDK target recovered from an immutable on-chain PoolConfig. */
  schedulerTargetFeeBps?: number;
  /** Internal period frequency recovered from an immutable on-chain PoolConfig. */
  periodFrequencySeconds?: number;
};

export const DEFAULT_ANTI_SNIPER_SETTINGS: WelpAntiSniperSettings = Object.freeze({
  durationSeconds: 180,
  decayMode: 'exponential',
  endingFeeBps: 100,
});

export const WELP_LAUNCH_TIERS = Object.freeze({
  blitz: Object.freeze({
    initialMarketCapSol: '18',
    migrationMarketCapSol: '35',
    migrationQuoteThresholdLamports: '14617236932',
    migrationSupplyPercent: 41.76353409424863,
    maxTokenSupply: 1_000_000_000,
  }),
  titan: Object.freeze({
    initialMarketCapSol: '28',
    migrationMarketCapSol: '85',
    migrationQuoteThresholdLamports: '30995538807',
    migrationSupplyPercent: 36.46533977298574,
    maxTokenSupply: 1_000_000_000,
    fixedTokenSupply: 1_000_000_000,
  }),
});

export const WELP_CURVE_TARGETS = Object.freeze({
  poolCreationFeeLamports: '10000000',
  partnerPoolCreationFeeLamports: '9000000',
  meteoraPoolCreationFeeLamports: '1000000',
  antiSniperStartingFeeBps: 9_900,
  antiSniperMinEndingFeeBps: 100,
  antiSniperMaxEndingFeeBps: 1_500,
  antiSniperPeriodFrequencySeconds: 1,
  creatorTradingFeePercent: 50,
  partnerPermanentLockedLiquidityPercent: 50,
  creatorPermanentLockedLiquidityPercent: 50,
});

const ALLOWED_DECIMALS = new Set<number>([
  TokenDecimal.SIX,
  TokenDecimal.SEVEN,
  TokenDecimal.EIGHT,
  TokenDecimal.NINE,
]);

export type BuildWelpCurveConfigOptions = {
  tier?: WelpLaunchTier;
  totalTokenSupply?: number;
  tokenDecimals?: WelpTokenDecimals;
  antiSniper?: WelpAntiSniperSettings;
  /** WELP's per-pool launch fee is 0.01 SOL. */
  poolCreationFeeSol?: 0.01;
};

/**
 * Build one immutable Meteora PoolConfig for a particular tier, token supply
 * and base-token decimal choice. Different Blitz supply/decimal selections
 * produce different PoolConfig values and must not share an incompatible
 * on-chain config. SOL quote decimals are always 9.
 */
export function buildWelpCurveConfig(options: BuildWelpCurveConfigOptions = {}) {
  const tier = options.tier ?? 'blitz';
  const profile = WELP_LAUNCH_TIERS[tier];
  if (!profile) throw new RangeError('Choose a supported WELP launch tier.');

  const totalTokenSupply = options.totalTokenSupply ?? 1_000_000_000;
  const tokenDecimals = options.tokenDecimals ?? TokenDecimal.SIX;
  const poolCreationFeeSol = options.poolCreationFeeSol ?? 0.01;
  const antiSniper = options.antiSniper ?? DEFAULT_ANTI_SNIPER_SETTINGS;
  const allowedDurations = new Set<number>([60, 120, 180, 240, 300]);
  if (!allowedDurations.has(antiSniper.durationSeconds)) {
    throw new RangeError('Anti-sniper duration must be between 1 and 5 minutes in whole-minute steps.');
  }
  if (antiSniper.decayMode !== 'linear' && antiSniper.decayMode !== 'exponential') {
    throw new RangeError('Choose linear or exponential anti-sniper decay.');
  }
  if (
    !Number.isSafeInteger(antiSniper.endingFeeBps)
    || antiSniper.endingFeeBps < WELP_CURVE_TARGETS.antiSniperMinEndingFeeBps
    || antiSniper.endingFeeBps > WELP_CURVE_TARGETS.antiSniperMaxEndingFeeBps
  ) {
    throw new RangeError('The anti-sniper ending fee must be between 1% and 15%.');
  }

  if (!Number.isSafeInteger(totalTokenSupply) || totalTokenSupply <= 0) {
    throw new RangeError('Token supply must be a positive whole-token amount.');
  }
  if (totalTokenSupply > profile.maxTokenSupply) {
    throw new RangeError('Token supply cannot exceed 1,000,000,000 tokens.');
  }
  if (tier === 'titan' && totalTokenSupply !== 1_000_000_000) {
    throw new RangeError('Titan requires exactly 1,000,000,000 tokens.');
  }
  if (poolCreationFeeSol !== 0.01) {
    throw new RangeError('WELP uses a fixed 0.01 SOL pool-creation fee.');
  }
  if (!ALLOWED_DECIMALS.has(tokenDecimals)) {
    throw new RangeError('Meteora DBC supports base-token decimals 6, 7, 8 or 9; SOL quote decimals stay at 9.');
  }

  const initialMarketCapSol = new Decimal(profile.initialMarketCapSol);
  const migrationMarketCapSol = new Decimal(profile.migrationMarketCapSol);
  const schedulerMode = antiSniper.decayMode === 'linear'
    ? BaseFeeMode.FeeSchedulerLinear
    : BaseFeeMode.FeeSchedulerExponential;
  const totalDuration = antiSniper.durationSeconds;
  const allowedPeriodFrequencies = antiSniper.periodFrequencySeconds !== undefined
    ? [antiSniper.periodFrequencySeconds]
    : [1, 2, 3, 4, 5, 6, 8, 10, 12, 15, 20, 30, 60];
  let numberOfPeriods = 0;
  let periodFrequencySeconds = 0;
  let schedulerTargetFeeBps = antiSniper.schedulerTargetFeeBps ?? antiSniper.endingFeeBps;
  let sdkFeeSchedule: ReturnType<typeof getFeeSchedulerParams> | undefined;
  let actualEndingFeeBps = 0;

  for (const frequencySeconds of allowedPeriodFrequencies) {
    if (
      !Number.isSafeInteger(frequencySeconds)
      || frequencySeconds <= 0
      || totalDuration % frequencySeconds !== 0
    ) continue;
    const periods = totalDuration / frequencySeconds;
    if (periods < 2) continue;

    const targetCandidates = antiSniper.schedulerTargetFeeBps !== undefined
      ? [antiSniper.schedulerTargetFeeBps]
      : Array.from(
          { length: antiSniper.endingFeeBps - 24 },
          (_, index) => antiSniper.endingFeeBps - index,
        );

    for (const candidate of targetCandidates) {
      if (!Number.isSafeInteger(candidate) || candidate < 25 || candidate > antiSniper.endingFeeBps) continue;
      try {
        const candidateSchedule = getFeeSchedulerParams(
          WELP_CURVE_TARGETS.antiSniperStartingFeeBps,
          candidate,
          schedulerMode,
          periods,
          totalDuration,
        );
        const candidateEndingFeeBps = calculateFeeSchedulerEndingBaseFeeBps(
          Number(candidateSchedule.cliffFeeNumerator.toString()),
          candidateSchedule.firstFactor,
          Number(candidateSchedule.secondFactor.toString()),
          Number(candidateSchedule.thirdFactor.toString()),
          candidateSchedule.baseFeeMode,
        );
        if (
          candidateEndingFeeBps >= 100
          && candidateEndingFeeBps <= antiSniper.endingFeeBps
          && Number(candidateSchedule.secondFactor.toString()) === frequencySeconds
        ) {
          sdkFeeSchedule = candidateSchedule;
          schedulerTargetFeeBps = candidate;
          actualEndingFeeBps = candidateEndingFeeBps;
          numberOfPeriods = periods;
          periodFrequencySeconds = frequencySeconds;
          break;
        }
      } catch {
        // A candidate rejected by Meteora is not a valid schedule.
      }
    }
    if (sdkFeeSchedule) break;
  }

  if (!sdkFeeSchedule) {
    throw new Error('Meteora SDK cannot express this ending-fee cap at the selected duration. Choose another duration or ending fee.');
  }
  if (
    antiSniper.schedulerTargetFeeBps !== undefined
    && antiSniper.periodFrequencySeconds !== undefined
    && schedulerTargetFeeBps !== antiSniper.schedulerTargetFeeBps
  ) {
    throw new Error('The recovered Meteora scheduler target did not match the original on-chain configuration.');
  }

  const config = buildCurveWithMarketCap({
    token: {
      tokenType: TokenType.SPLToken,
      tokenBaseDecimal: tokenDecimals as TokenDecimal,
      tokenQuoteDecimal: 9,
      tokenAuthorityOption: TokenAuthorityOption.Immutable,
      totalTokenSupply,
      leftover: 0,
    },
    fee: {
      baseFeeParams: {
        baseFeeMode: schedulerMode,
        feeSchedulerParam: {
          startingFeeBps: WELP_CURVE_TARGETS.antiSniperStartingFeeBps,
          endingFeeBps: schedulerTargetFeeBps,
          numberOfPeriod: numberOfPeriods,
          totalDuration,
        },
      },
      dynamicFeeEnabled: false,
      collectFeeMode: CollectFeeMode.QuoteToken,
      creatorTradingFeePercentage: WELP_CURVE_TARGETS.creatorTradingFeePercent,
      poolCreationFee: poolCreationFeeSol,
      enableFirstSwapWithMinFee: false,
    },
    migration: {
      migrationOption: MigrationOption.MET_DAMM_V2,
      migrationFeeOption: MigrationFeeOption.FixedBps100,
      migrationFee: { feePercentage: 0, creatorFeePercentage: 0 },
    },
    liquidityDistribution: {
      partnerLiquidityPercentage: 0,
      partnerPermanentLockedLiquidityPercentage: WELP_CURVE_TARGETS.partnerPermanentLockedLiquidityPercent,
      creatorLiquidityPercentage: 0,
      creatorPermanentLockedLiquidityPercentage: WELP_CURVE_TARGETS.creatorPermanentLockedLiquidityPercent,
    },
    lockedVesting: {
      totalLockedVestingAmount: 0,
      numberOfVestingPeriod: 0,
      cliffUnlockAmount: 0,
      totalVestingDuration: 0,
      cliffDurationFromMigrationTime: 0,
    },
    activationType: ActivationType.Timestamp,
    initialMarketCap: initialMarketCapSol.toNumber(),
    migrationMarketCap: migrationMarketCapSol.toNumber(),
  });

  // Never overwrite the SDK-derived threshold. The builder must independently
  // produce the exact quote reserve requested by the tier.
  const expectedThreshold = new BN(profile.migrationQuoteThresholdLamports);
  if (!config.migrationQuoteThreshold.eq(expectedThreshold)) {
    throw new Error(
      tier.toUpperCase() + ' SDK-derived migration quote threshold is ' +
      config.migrationQuoteThreshold.toString() + ' lamports; expected exactly ' +
      expectedThreshold.toString() + '.',
    );
  }

  const expectedSupplyRaw = new BN(String(totalTokenSupply)).mul(new BN(10).pow(new BN(tokenDecimals)));
  if (
    !config.tokenSupply ||
    !config.tokenSupply.preMigrationTokenSupply.eq(expectedSupplyRaw) ||
    !config.tokenSupply.postMigrationTokenSupply.eq(expectedSupplyRaw)
  ) {
    throw new Error('The SDK did not preserve the exact requested token supply for both pre- and post-migration.');
  }

  const lockedVesting = getLockedVestingParams(0, 0, 0, 0, 0, tokenDecimals as TokenDecimal);
  const migrationSupplyPercent = getPercentageSupplyOnMigration(
    initialMarketCapSol,
    migrationMarketCapSol,
    lockedVesting,
    new BN(0),
    config.tokenSupply.preMigrationTokenSupply,
    0,
  );
  if (Math.abs(migrationSupplyPercent - profile.migrationSupplyPercent) > 1e-10) {
    throw new Error(
      'The SDK curve migrates ' + migrationSupplyPercent +
      '% of the token supply; expected ' + profile.migrationSupplyPercent + '%.',
    );
  }

  const fee = config.poolFees.baseFee;
  if (
    fee.baseFeeMode !== sdkFeeSchedule.baseFeeMode
    || fee.firstFactor !== sdkFeeSchedule.firstFactor
    || fee.secondFactor.toString() !== sdkFeeSchedule.secondFactor.toString()
    || fee.thirdFactor.toString() !== sdkFeeSchedule.thirdFactor.toString()
    || fee.cliffFeeNumerator.toString() !== sdkFeeSchedule.cliffFeeNumerator.toString()
  ) {
    throw new Error('The anti-sniper schedule must exactly match the selected Meteora SDK time-based configuration.');
  }
  const sdkEndingFeeBps = calculateFeeSchedulerEndingBaseFeeBps(
    Number(fee.cliffFeeNumerator.toString()),
    fee.firstFactor,
    Number(fee.secondFactor.toString()),
    Number(fee.thirdFactor.toString()),
    fee.baseFeeMode,
  );
  if (
    sdkEndingFeeBps !== actualEndingFeeBps
    || sdkEndingFeeBps < 100
    || sdkEndingFeeBps > antiSniper.endingFeeBps
  ) {
    throw new Error('Meteora SDK scheduler ending fee exceeds or differs from the creator-selected fee cap.');
  }
  if (
    config.creatorTradingFeePercentage !== WELP_CURVE_TARGETS.creatorTradingFeePercent
    || config.partnerLiquidityPercentage !== 0
    || config.creatorLiquidityPercentage !== 0
    || config.partnerPermanentLockedLiquidityPercentage !== WELP_CURVE_TARGETS.partnerPermanentLockedLiquidityPercent
    || config.creatorPermanentLockedLiquidityPercentage !== WELP_CURVE_TARGETS.creatorPermanentLockedLiquidityPercent
  ) {
    throw new Error('The SDK config does not encode the 50/50 creator/partner fee and permanent LP allocation.');
  }
  if (
    config.tokenDecimal !== tokenDecimals
    || config.activationType !== ActivationType.Timestamp
    || config.migrationOption !== MigrationOption.MET_DAMM_V2
    || config.migrationFeeOption !== MigrationFeeOption.FixedBps100
    || config.migrationFee.feePercentage !== 0
    || config.collectFeeMode !== CollectFeeMode.QuoteToken
  ) {
    throw new Error('The SDK config does not match the requested decimal, 1% DAMM v2 fee, zero migration fee and QuoteToken profile.');
  }
  const expectedPoolCreationFeeLamports = new Decimal(poolCreationFeeSol).mul(1_000_000_000).toFixed(0);
  if (config.poolCreationFee.toString() !== expectedPoolCreationFeeLamports) {
    throw new Error('The SDK did not encode the selected WELP pool-creation fee.');
  }
  if (
    Number(WELP_CURVE_TARGETS.partnerPoolCreationFeeLamports) + Number(WELP_CURVE_TARGETS.meteoraPoolCreationFeeLamports)
    !== Number(WELP_CURVE_TARGETS.poolCreationFeeLamports)
  ) {
    throw new Error('The documented partner/Meteora pool-creation fee allocation must add to the selected pool-creation fee.');
  }

  return {
    tier,
    config,
    initialMarketCapSol,
    migrationMarketCapSol,
    migrationQuoteThresholdLamports: profile.migrationQuoteThresholdLamports,
    migrationSupplyPercent,
    totalTokenSupply,
    tokenDecimals,
    antiSniper: {
      startingFeeBps: WELP_CURVE_TARGETS.antiSniperStartingFeeBps,
      endingFeeBps: antiSniper.endingFeeBps,
      actualEndingFeeBps,
      schedulerTargetFeeBps,
      durationSeconds: antiSniper.durationSeconds,
      decayMode: antiSniper.decayMode,
      numberOfPeriods,
      periodFrequencySeconds,
    },
    poolCreationFeeSplit: {
      partnerLamports: WELP_CURVE_TARGETS.partnerPoolCreationFeeLamports,
      meteoraLamports: WELP_CURVE_TARGETS.meteoraPoolCreationFeeLamports,
    },
  };
}
