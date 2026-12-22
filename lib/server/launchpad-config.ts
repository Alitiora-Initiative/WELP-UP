import 'server-only';

import { Buffer } from 'node:buffer';
import {
  ActivationType,
  BaseFeeMode,
  calculateFeeSchedulerEndingBaseFeeBps,
  getFeeSchedulerParams,
  getMigrationBaseToken,
  getMigrationThresholdPrice,
} from '@meteora-ag/dynamic-bonding-curve-sdk';
import { WELP_CURVE_TARGETS, WELP_LAUNCH_TIERS, buildWelpCurveConfig, type WelpAntiSniperSettings } from '@/lib/launchpad/meteora-config';
import { calculateMarketCapQuote, priceFromSqrtPriceQ64 } from '@/lib/launchpad-economics';
import {
  decodeBase58,
  decodeMeteoraPoolConfig,
  formatBaseUnits,
  METEORA_DBC_PROGRAM_ID,
  METEORA_DBC_WSOL_MINT,
  METEORA_DBC_POOL_CONFIG_DATA_SIZE,
  METEORA_DBC_CONFIG_FEE_CLAIMER_OFFSET,
  METEORA_DBC_CONFIG_QUOTE_MINT_OFFSET,
  type MeteoraDbcPoolConfig,
} from '@/lib/meteora-dbc';
import {
  ACTIVE_CLUSTER,
  DEVNET_DBC_CONFIG,
  DEVNET_TITAN_DBC_CONFIG,
  getDbcConfigForTier,
  PARTNER_FEE_CLAIMER,
  type WelpLaunchTier,
} from '@/src/config/launchpad';
import { launchpadRpc, LaunchpadRpcError, isHeliusCredentialConfigured } from '@/lib/server/launchpad-rpc';
import { MAINNET_PARTNER_INITIALIZATION_HISTORY } from '@/src/config/mainnet-initialization-history';

type RpcAccountInfo = {
  owner: string;
  executable: boolean;
  data: [string, string];
};

type SnapshotErrorState =
  | 'not_configured'
  | 'invalid_address'
  | 'not_found'
  | 'invalid_account'
  | 'unsupported_config'
  | 'rpc_unavailable';

export type LaunchpadConfigSnapshot =
  | {
      ok: true;
      state: 'ready';
      tier: WelpLaunchTier;
      address: string;
      partnerFeeClaimer: string;
      config: MeteoraDbcPoolConfig;
      migrationQuoteThresholdSol: string;
      initialVirtualMarketCapSol: string;
      graduationMarketCapSol: string;
      launchTransactionsEnabled: false;
      blockers: string[];
    }
  | {
      ok: false;
      state: SnapshotErrorState;
      tier: WelpLaunchTier;
      error: string;
      address: string;
      partnerFeeClaimer: string;
      leftoverReceiver?: string;
      launchTransactionsEnabled: false;
      blockers: string[];
    };

export type LaunchpadConfigDiscovery = {
  snapshots: LaunchpadConfigSnapshot[];
  discoveryComplete: boolean;
  rejectedCandidates: Array<{ address: string; tier: WelpLaunchTier | null; error: string }>;
};

const transactionBlockers = [
  'The pool directory is read-only. Creator-owned Mainnet launches use a separate quote-first, simulated and wallet-approved flow; Mainnet DBC buys and sells are enabled for verified non-graduated pools; DBC fee claims remain disabled. A successful real-device Mainnet launch has not yet been recorded.',
  'The DAMM v2 migration builder and both resulting position/escrow accounts must be checked before the interface can claim permanent LP locking.',
];

function fail(
  tier: WelpLaunchTier,
  state: SnapshotErrorState,
  address: string,
  error: string,
  extra: string[] = [],
  leftoverReceiver?: string,
): LaunchpadConfigSnapshot {
  return {
    ok: false,
    state,
    tier,
    error,
    address,
    partnerFeeClaimer: ACTIVE_CLUSTER === 'devnet' ? '' : PARTNER_FEE_CLAIMER,
    ...(leftoverReceiver ? { leftoverReceiver } : {}),
    launchTransactionsEnabled: false,
    blockers: [...transactionBlockers, ...extra],
  };
}

function solToLamports(value: string | null): bigint | null {
  if (!value || !/^\d+(?:\.\d{1,9})?$/.test(value)) return null;
  const [whole, fraction = ''] = value.split('.');
  return BigInt(whole) * 1_000_000_000n + BigInt((fraction + '000000000').slice(0, 9));
}

function matchesSolTarget(actual: string | null, targetSol: string, toleranceBps = 1): boolean {
  const actualLamports = solToLamports(actual);
  const targetLamports = solToLamports(targetSol);
  if (actualLamports === null || actualLamports <= 0n || targetLamports === null || targetLamports <= 0n) return false;
  const difference = actualLamports > targetLamports
    ? actualLamports - targetLamports
    : targetLamports - actualLamports;
  return difference * 10_000n <= targetLamports * BigInt(toleranceBps);
}

function getConfiguredWholeTokenSupply(config: MeteoraDbcPoolConfig): number | null {
  if (config.fixedTokenSupplyFlag !== 1 || config.tokenDecimals < 0 || config.tokenDecimals > 18) return null;
  const divisor = 10n ** BigInt(config.tokenDecimals);
  if (config.preMigrationTokenSupplyRaw <= 0n || config.preMigrationTokenSupplyRaw % divisor !== 0n) return null;
  const wholeSupply = config.preMigrationTokenSupplyRaw / divisor;
  if (wholeSupply > BigInt(Number.MAX_SAFE_INTEGER)) return null;
  return Number(wholeSupply);
}

export function calculateConfiguredCurveMarketCaps(config: MeteoraDbcPoolConfig): {
  initialVirtualMarketCapSol: string | null;
  graduationMarketCapSol: string | null;
} {
  const supplyRaw = config.preMigrationTokenSupplyRaw;
  const initialPrice = priceFromSqrtPriceQ64(config.sqrtStartPriceRaw, config.tokenDecimals, 9);
  const graduationPrice = priceFromSqrtPriceQ64(config.migrationSqrtPriceRaw, config.tokenDecimals, 9);
  return {
    initialVirtualMarketCapSol: calculateMarketCapQuote(initialPrice, supplyRaw, config.tokenDecimals),
    graduationMarketCapSol: calculateMarketCapQuote(graduationPrice, supplyRaw, config.tokenDecimals),
  };
}

function isLegacyCertifiedDevnetConfig(address: string): boolean {
  return ACTIVE_CLUSTER === 'devnet'
    && (address === DEVNET_DBC_CONFIG || address === DEVNET_TITAN_DBC_CONFIG);
}

export function getDecodedAntiSniperSettings(config: MeteoraDbcPoolConfig): WelpAntiSniperSettings | null {
  if (config.activationType !== 1) return null;
  const mode = config.baseFee.mode === 0
    ? 'linear'
    : config.baseFee.mode === 1
      ? 'exponential'
      : null;
  if (!mode) return null;
  if (config.baseFee.cliffFeeNumerator % 100_000n !== 0n) return null;
  const startingFeeBps = Number(config.baseFee.cliffFeeNumerator / 100_000n);
  const periodFrequencySeconds = Number(config.baseFee.periodFrequency);
  const durationSeconds = config.baseFee.numberOfPeriods * periodFrequencySeconds;
  if (
    startingFeeBps !== WELP_CURVE_TARGETS.antiSniperStartingFeeBps
    || !Number.isSafeInteger(periodFrequencySeconds)
    || periodFrequencySeconds <= 0
    || ![60, 120, 180, 240, 300].includes(durationSeconds)
  ) return null;

  const endingFeeBps = calculateFeeSchedulerEndingBaseFeeBps(
    Number(config.baseFee.cliffFeeNumerator),
    config.baseFee.numberOfPeriods,
    periodFrequencySeconds,
    Number(config.baseFee.reductionFactor),
    config.baseFee.mode,
  );
  if (
    !Number.isSafeInteger(endingFeeBps)
    || endingFeeBps < WELP_CURVE_TARGETS.antiSniperMinEndingFeeBps
    || endingFeeBps > WELP_CURVE_TARGETS.antiSniperMaxEndingFeeBps
  ) return null;

  let schedulerTargetFeeBps: number | null = null;
  for (let candidate = endingFeeBps; candidate >= 25; candidate -= 1) {
    try {
      const expected = getFeeSchedulerParams(
        WELP_CURVE_TARGETS.antiSniperStartingFeeBps,
        candidate,
        mode === 'linear' ? BaseFeeMode.FeeSchedulerLinear : BaseFeeMode.FeeSchedulerExponential,
        config.baseFee.numberOfPeriods,
        durationSeconds,
      );
      if (
        expected.baseFeeMode === config.baseFee.mode
        && expected.firstFactor === config.baseFee.numberOfPeriods
        && BigInt(expected.secondFactor.toString()) === config.baseFee.periodFrequency
        && BigInt(expected.thirdFactor.toString()) === config.baseFee.reductionFactor
        && BigInt(expected.cliffFeeNumerator.toString()) === config.baseFee.cliffFeeNumerator
      ) {
        schedulerTargetFeeBps = candidate;
        break;
      }
    } catch {
      // This candidate does not produce a valid schedule for the pinned SDK.
    }
  }
  if (schedulerTargetFeeBps === null) return null;

  return {
    durationSeconds: durationSeconds as WelpAntiSniperSettings['durationSeconds'],
    decayMode: mode,
    endingFeeBps,
    schedulerTargetFeeBps,
    periodFrequencySeconds,
  };
}

function getSdkConfigMismatches(config: MeteoraDbcPoolConfig, tier: WelpLaunchTier, address: string): string[] {
  try {
    const totalTokenSupply = getConfiguredWholeTokenSupply(config);
    if (totalTokenSupply === null) {
      return ['The PoolConfig must contain a positive whole-token fixed supply so its mint authority can be permanently revoked.'];
    }

    const legacyDevnetConfig = isLegacyCertifiedDevnetConfig(address);
    const antiSniper = legacyDevnetConfig ? null : getDecodedAntiSniperSettings(config);
    if (!legacyDevnetConfig && !antiSniper) {
      return ['The decoded anti-sniper fee must start at 99%, use a 1–5 minute timestamp schedule, decay linearly or exponentially, and end between 1% and 15%.'];
    }
    const sdk = buildWelpCurveConfig({
      tier,
      totalTokenSupply,
      tokenDecimals: config.tokenDecimals as 6 | 7 | 8 | 9,
      ...(antiSniper ? { antiSniper } : {}),
      poolCreationFeeSol: 0.01,
    }).config;
    const expectedBaseFee = legacyDevnetConfig
      ? getFeeSchedulerParams(2_000, 100, BaseFeeMode.FeeSchedulerExponential, 120, 120)
      : sdk.poolFees.baseFee;
    const sdkTokenSupply = sdk.tokenSupply;
    if (!sdkTokenSupply) {
      return ['The pinned Meteora SDK did not produce token-supply parameters for this launch profile.'];
    }

    const migrationSqrtPrice = getMigrationThresholdPrice(
      sdk.migrationQuoteThreshold,
      sdk.sqrtStartPrice,
      sdk.curve,
    );
    const migrationBaseThreshold = getMigrationBaseToken(
      sdk.migrationQuoteThreshold,
      migrationSqrtPrice,
      sdk.migrationOption,
      sdk.migratedPoolFee.collectFeeMode,
    );
    const mismatches: string[] = [];

    if (config.migrationQuoteThresholdRaw !== BigInt(sdk.migrationQuoteThreshold.toString())) {
      mismatches.push('The decoded quote-reserve threshold differs from the exact Meteora SDK ' + tier.toUpperCase() + ' output.');
    }
    if (config.sqrtStartPriceRaw !== BigInt(sdk.sqrtStartPrice.toString())) {
      mismatches.push('The decoded start square-root price differs from the exact Meteora SDK ' + tier.toUpperCase() + ' output.');
    }
    if (config.migrationSqrtPriceRaw !== BigInt(migrationSqrtPrice.toString())) {
      mismatches.push('The decoded migration square-root price differs from the SDK quote-threshold price calculation.');
    }
    if (config.migrationBaseThresholdRaw !== BigInt(migrationBaseThreshold.toString())) {
      mismatches.push('The decoded base-token migration threshold differs from the SDK migration-price calculation.');
    }
    if (
      config.preMigrationTokenSupplyRaw !== BigInt(sdkTokenSupply.preMigrationTokenSupply.toString())
      || config.postMigrationTokenSupplyRaw !== BigInt(sdkTokenSupply.postMigrationTokenSupply.toString())
    ) {
      mismatches.push('The decoded pre-/post-migration raw supply differs from the exact Meteora SDK fixed-supply output.');
    }
    if (config.tokenDecimals !== sdk.tokenDecimal) {
      mismatches.push('The decoded base-token decimal count differs from the exact Meteora SDK output.');
    }

    const expectedCurve = sdk.curve;
    if (config.curve.length !== expectedCurve.length) {
      mismatches.push('The decoded liquidity curve has a different number of points from the Meteora SDK output.');
    } else if (config.curve.some((point, index) =>
      point.sqrtPriceRaw !== BigInt(expectedCurve[index].sqrtPrice.toString())
      || point.liquidityRaw !== BigInt(expectedCurve[index].liquidity.toString()))) {
      mismatches.push('One or more decoded liquidity-curve points differ from the exact Meteora SDK output.');
    }

    if (
      config.baseFee.mode !== expectedBaseFee.baseFeeMode
      || config.baseFee.cliffFeeNumerator !== BigInt(expectedBaseFee.cliffFeeNumerator.toString())
      || config.baseFee.periodFrequency !== BigInt(expectedBaseFee.secondFactor.toString())
      || config.baseFee.reductionFactor !== BigInt(expectedBaseFee.thirdFactor.toString())
      || config.baseFee.numberOfPeriods !== expectedBaseFee.firstFactor
      || config.activationType !== (legacyDevnetConfig ? ActivationType.Slot : ActivationType.Timestamp)
    ) {
      mismatches.push('The decoded base-fee schedule differs from the exact Meteora SDK output.');
    }
    if (
      config.poolCreationFeeRaw !== BigInt(sdk.poolCreationFee.toString())
      || config.migrationFeeOption !== sdk.migrationFeeOption
      || config.migratedPoolFeeBps !== sdk.migratedPoolFee.poolFeeBps
      || config.migratedCollectFeeMode !== sdk.migratedPoolFee.collectFeeMode
      || config.migratedDynamicFee !== sdk.migratedPoolFee.dynamicFee
      || config.migratedPoolBaseFeeMode !== sdk.migratedPoolBaseFeeMode
      || config.migratedCompoundingFeeBps !== sdk.compoundingFeeBps
    ) {
      mismatches.push('The decoded pool-creation or DAMM v2 fee settings differ from the exact Meteora SDK output.');
    }
    if (
      config.creatorTradingFeePercentage !== sdk.creatorTradingFeePercentage
      || config.partnerPermanentLockedLiquidityPercentage !== sdk.partnerPermanentLockedLiquidityPercentage
      || config.creatorPermanentLockedLiquidityPercentage !== sdk.creatorPermanentLockedLiquidityPercentage
      || config.partnerLiquidityPercentage !== sdk.partnerLiquidityPercentage
      || config.creatorLiquidityPercentage !== sdk.creatorLiquidityPercentage
    ) {
      mismatches.push('The decoded DBC fee/LP allocation differs from the exact Meteora SDK output.');
    }

    return mismatches;
  } catch (error) {
    return [error instanceof Error
      ? 'The pinned Meteora SDK could not build this ' + tier.toUpperCase() + ' profile: ' + error.message
      : 'The pinned Meteora SDK could not build this ' + tier.toUpperCase() + ' profile.'];
  }
}

async function getLaunchpadConfigSnapshotAtAddress(
  tier: WelpLaunchTier,
  addressInput: string,
): Promise<LaunchpadConfigSnapshot> {
  const address = addressInput.trim();
  const profile = WELP_LAUNCH_TIERS[tier];

  if (!address) {
    return fail(
      tier,
      'not_configured',
      address,
      'The ' + tier.toUpperCase() + ' PoolConfig address is empty for ' + ACTIVE_CLUSTER + '.',
    );
  }

  const addressBytes = decodeBase58(address);
  if (!addressBytes || addressBytes.length !== 32) {
    return fail(tier, 'invalid_address', address, 'The ' + tier.toUpperCase() + ' PoolConfig must be a valid 32-byte Solana public key.');
  }

  try {
    const response = await launchpadRpc<{ value: RpcAccountInfo | null }>(
      'getAccountInfo',
      [address, { encoding: 'base64', commitment: 'confirmed' }],
    );
    if (!response.value) {
      return fail(tier, 'not_found', address, 'The configured ' + tier.toUpperCase() + ' PoolConfig account does not exist on the selected RPC network.');
    }

    const account = response.value;
    if (account.executable || !Array.isArray(account.data) || typeof account.data[0] !== 'string') {
      return fail(tier, 'invalid_account', address, 'The configured address is not a readable Meteora DBC PoolConfig account.');
    }

    const config = decodeMeteoraPoolConfig(
      account.owner,
      new Uint8Array(Buffer.from(account.data[0], 'base64')),
    );
    if (!config || account.owner !== METEORA_DBC_PROGRAM_ID) {
      return fail(tier, 'invalid_account', address, 'Account owner, discriminator or layout does not match the published Meteora DBC PoolConfig.');
    }

    const effectiveClaimer = ACTIVE_CLUSTER === 'devnet' ? config.feeClaimer : (PARTNER_FEE_CLAIMER || config.feeClaimer);
    const legacyDevnetConfig = isLegacyCertifiedDevnetConfig(address);
    const unsupported: string[] = getSdkConfigMismatches(config, tier, address);
    const curveMarketCaps = calculateConfiguredCurveMarketCaps(config);
    const decimalsAllowed = [6, 7, 8, 9].includes(config.tokenDecimals);

    if (config.version !== 1) unsupported.push('The PoolConfig is not version 1; WELP requires the current create_config2-compatible config version.');
    if (config.quoteMint !== METEORA_DBC_WSOL_MINT) unsupported.push('The ' + tier.toUpperCase() + ' profile requires WSOL as quote mint.');
    if (config.migrationOption !== 1) unsupported.push('The PoolConfig does not migrate to DAMM v2.');
    if (config.migrationFeePercentage !== 0 || config.creatorMigrationFeePercentage !== 0) {
      unsupported.push('The PoolConfig applies an additional DBC migration fee; WELP requires zero migration fee.');
    }
    if (config.migrationFeeOption !== 2) unsupported.push('The PoolConfig does not select Meteora FixedBps100 for the 1.00% DAMM v2 fee tier.');
    if (config.sqrtStartPriceRaw <= 0n || config.migrationSqrtPriceRaw <= 0n) {
      unsupported.push('The PoolConfig is missing a valid starting or migration square-root price.');
    }
    if (config.curve.length === 0) unsupported.push('The PoolConfig has no non-empty liquidity distribution curve.');
    else {
      let priorPrice = config.sqrtStartPriceRaw;
      for (const [index, point] of config.curve.entries()) {
        if (point.sqrtPriceRaw <= priorPrice || point.liquidityRaw <= 0n) {
          unsupported.push('The PoolConfig liquidity curve contains a non-increasing price point or zero-liquidity segment at point ' + index + '.');
          break;
        }
        priorPrice = point.sqrtPriceRaw;
      }
    }
    if (config.enableFirstSwapWithMinFee !== 1) unsupported.push('The PoolConfig must enable Meteora’s minimum-fee first swap so the creator’s atomic launch buy is not charged the 99% opening anti-sniper fee.');
    if (
      config.migrationBaseThresholdRaw <= 0n
      || config.preMigrationTokenSupplyRaw <= 0n
      || config.migrationBaseThresholdRaw >= config.preMigrationTokenSupplyRaw
    ) {
      unsupported.push('The SDK-derived base-token migration threshold must be positive and smaller than the configured pre-migration supply.');
    }
    if (
      config.partnerLiquidityVesting.vestingPercentage !== 0
      || config.creatorLiquidityVesting.vestingPercentage !== 0
    ) {
      unsupported.push('The PoolConfig includes additional time-based vested LP allocations; WELP requires zero vested/claimable LP allocation.');
    }
    if (!matchesSolTarget(curveMarketCaps.initialVirtualMarketCapSol, profile.initialMarketCapSol)) {
      unsupported.push('The PoolConfig initial FDV does not match the ' + profile.initialMarketCapSol + ' SOL ' + tier.toUpperCase() + ' target within 1 basis point.');
    }
    if (!matchesSolTarget(curveMarketCaps.graduationMarketCapSol, profile.migrationMarketCapSol)) {
      unsupported.push('The PoolConfig graduation FDV does not match the ' + profile.migrationMarketCapSol + ' SOL ' + tier.toUpperCase() + ' target within 1 basis point.');
    }
    if (config.collectFeeMode !== 0) unsupported.push('The PoolConfig does not collect DBC fees exclusively in the quote token.');
    if (!legacyDevnetConfig && config.activationType !== ActivationType.Timestamp) unsupported.push('The PoolConfig anti-sniper schedule is not timestamp-activated.');
    if (!decimalsAllowed) unsupported.push('Meteora DBC supports base-token decimals 6, 7, 8 or 9 only.');
    if (config.tokenType !== 0) unsupported.push('The PoolConfig base token is not standard SPL Token.');
    if (config.quoteTokenFlag !== 0) unsupported.push('The configured WSOL quote mint is not using the standard SPL Token program.');
    if (config.transferFeeFlag !== 0 || config.transferFeeBasisPoints !== 0) {
      unsupported.push('The PoolConfig includes a base-token transfer fee; WELP requires a standard SPL token without transfer-fee extensions.');
    }
    if (config.fixedTokenSupplyFlag !== 1) unsupported.push('This launch profile requires a fixed token supply so Meteora can revoke mint authority with the exact whole-token supply.');
    if (
      config.preMigrationTokenSupplyRaw !== config.postMigrationTokenSupplyRaw
      || getConfiguredWholeTokenSupply(config) === null
    ) {
      unsupported.push('The PoolConfig pre- and post-migration supplies must match an exact positive whole-token supply.');
    }
    if (config.leftoverReceiver === '11111111111111111111111111111111') unsupported.push('Fixed supply requires a non-default leftover receiver in PoolConfig.');
    if (config.tokenUpdateAuthority !== 1) unsupported.push('The PoolConfig token metadata update authority is not set to immutable.');
    if (config.creatorTradingFeePercentage !== WELP_CURVE_TARGETS.creatorTradingFeePercent) {
      unsupported.push('The creator trading-fee share does not match the 50/50 split of DBC fees after Meteora protocol allocation.');
    }
    if (
      config.partnerPermanentLockedLiquidityPercentage !== WELP_CURVE_TARGETS.partnerPermanentLockedLiquidityPercent
      || config.creatorPermanentLockedLiquidityPercentage !== WELP_CURVE_TARGETS.creatorPermanentLockedLiquidityPercent
      || config.partnerLiquidityPercentage !== 0
      || config.creatorLiquidityPercentage !== 0
    ) {
      unsupported.push('The PoolConfig does not allocate all migrated LP as 50% partner-locked and 50% creator-locked, with zero unlocked allocation.');
    }
    if (config.poolCreationFeeRaw !== 10_000_000n) {
      unsupported.push('The PoolConfig pool-creation fee must be exactly 0.01 SOL for WELP.');
    }
    const decodedAntiSniper = legacyDevnetConfig ? null : getDecodedAntiSniperSettings(config);
    if ((!legacyDevnetConfig && !decodedAntiSniper) || config.baseFee.dynamicFeeInitialized !== 0) {
      unsupported.push('The PoolConfig must use the approved 99% timestamp-based anti-sniper schedule with a 1%–5% ending fee and disabled volatility fee.');
    }
    if (config.migrationQuoteThresholdRaw !== BigInt(profile.migrationQuoteThresholdLamports)) {
      unsupported.push('The PoolConfig quote-reserve threshold is not the exact SDK-derived ' + profile.migrationQuoteThresholdLamports + ' lamports for the ' + tier.toUpperCase() + ' FDV pair.');
    }
    if (ACTIVE_CLUSTER === 'mainnet-beta' && PARTNER_FEE_CLAIMER && PARTNER_FEE_CLAIMER !== config.feeClaimer) {
      unsupported.push('PARTNER_FEE_CLAIMER does not match the fee claimer decoded from PoolConfig.');
    }

    if (unsupported.length) {
      return fail(tier, 'unsupported_config', address, 'A valid PoolConfig exists, but it does not match the WELP ' + tier.toUpperCase() + ' launch specification.', unsupported, config.leftoverReceiver);
    }

    return {
      ok: true,
      state: 'ready',
      tier,
      address,
      partnerFeeClaimer: effectiveClaimer,
      config,
      migrationQuoteThresholdSol: formatBaseUnits(config.migrationQuoteThresholdRaw, 9),
      initialVirtualMarketCapSol: curveMarketCaps.initialVirtualMarketCapSol ?? '',
      graduationMarketCapSol: curveMarketCaps.graduationMarketCapSol ?? '',
      launchTransactionsEnabled: false,
      blockers: transactionBlockers,
    };
  } catch (error) {
    if (error instanceof LaunchpadRpcError) return fail(tier, 'rpc_unavailable', address, error.message);
    return fail(tier, 'rpc_unavailable', address, 'The ' + tier.toUpperCase() + ' DBC PoolConfig could not be verified against the selected RPC network.');
  }
}


/** Verify one of the fixed default config addresses for the requested tier. */
export async function getLaunchpadConfigSnapshot(
  tier: WelpLaunchTier = 'blitz',
): Promise<LaunchpadConfigSnapshot> {
  return getLaunchpadConfigSnapshotAtAddress(tier, getDbcConfigForTier(tier, ACTIVE_CLUSTER));
}

/**
 * Classify a partner-owned account by the tier's economic anchors even if
 * another immutable field (for example its fee scheduler) is unsupported.
 * This is intentionally broader than the exact SDK match: Titan initialization
 * must stop and disclose an existing candidate rather than silently create a
 * second account because its profile failed an exact-match check.
 */
function identifyPartnerTierCandidate(config: MeteoraDbcPoolConfig): WelpLaunchTier | null {
  if (ACTIVE_CLUSTER === 'mainnet-beta' && config.leftoverReceiver !== PARTNER_FEE_CLAIMER) return null;
  const marketCaps = calculateConfiguredCurveMarketCaps(config);
  for (const tier of ['blitz', 'titan'] as const) {
    const profile = WELP_LAUNCH_TIERS[tier];
    if (
      config.migrationQuoteThresholdRaw === BigInt(profile.migrationQuoteThresholdLamports)
      && matchesSolTarget(marketCaps.initialVirtualMarketCapSol, profile.initialMarketCapSol)
      && matchesSolTarget(marketCaps.graduationMarketCapSol, profile.migrationMarketCapSol)
    ) {
      return tier;
    }
  }
  return null;
}

/**
 * Discover compatible creator-owned WELP configs. Supply and decimals are
 * immutable in Meteora DBC; each creator-selected Blitz profile has its own
 * PoolConfig and must be decoded before its pools may be indexed.
 */
type ConfigAccount = { pubkey: string; account: { owner: string; executable: boolean; data: [string, string] } };
type ConfigPage = { accounts?: ConfigAccount[]; paginationKey?: string | null; totalResults?: number };
let candidateAddressCache: { key: string; expiresAt: number; addresses: string[] } | null = null;
const CANDIDATE_DISCOVERY_TTL_MS = 15_000;

export async function discoverWelpLaunchpadConfigState(): Promise<LaunchpadConfigDiscovery> {
  // The finalized partner receipts are the canonical address references for
  // the two shared Mainnet configs. Empty legacy environment constants must
  // never make an initialized account appear absent.
  const defaults = ACTIVE_CLUSTER === 'mainnet-beta'
    ? await Promise.all([
        getLaunchpadConfigSnapshotAtAddress('blitz', MAINNET_PARTNER_INITIALIZATION_HISTORY.blitz.configAddress),
        getLaunchpadConfigSnapshotAtAddress('titan', MAINNET_PARTNER_INITIALIZATION_HISTORY.titan.configAddress),
      ])
    : await Promise.all([
        getLaunchpadConfigSnapshot('blitz'),
        getLaunchpadConfigSnapshot('titan'),
      ]);

  // Dynamic creator-owned configs share the partner fee claimer but each
  // creator owns its immutable PoolConfig. Use Helius' cursor-paginated V2 RPC
  // when it is available; never silently truncate the account set.
  const discoveryFeeClaimer = ACTIVE_CLUSTER === 'devnet'
    ? defaults.find((snapshot): snapshot is Extract<LaunchpadConfigSnapshot, { ok: true }> => snapshot.ok)?.config.feeClaimer ?? ''
    : PARTNER_FEE_CLAIMER;
  const rejectedCandidates: LaunchpadConfigDiscovery['rejectedCandidates'] = [];
  let discoveryComplete = defaults.every((snapshot) => snapshot.ok || snapshot.state !== 'rpc_unavailable');
  if (!discoveryFeeClaimer || !isHeliusCredentialConfigured()) {
    return { snapshots: defaults, discoveryComplete, rejectedCandidates };
  }

  // Dynamic discovery is best-effort. A rate-limited or failing RPC must
  // degrade to the verified partner defaults below, never throw through
  // /api/status or /api/meteora-dbc/status as an empty HTTP 500.
  try {

  const accounts: ConfigAccount[] = [];
  const cacheKey = ACTIVE_CLUSTER + ':' + discoveryFeeClaimer;
  if (candidateAddressCache?.key === cacheKey && candidateAddressCache.expiresAt > Date.now()) {
    accounts.push(...candidateAddressCache.addresses.map((pubkey) => ({ pubkey, account: { owner: '', executable: false, data: ['', 'base64'] as [string, string] } })));
  } else {
    const usedCursors = new Set<string>();
    let paginationKey: string | null = null;
    do {
    const page: ConfigPage = await launchpadRpc<ConfigPage>('getProgramAccountsV2', [
      METEORA_DBC_PROGRAM_ID,
      {
        commitment: 'confirmed',
        encoding: 'base64',
        limit: 1000,
        // Helius expects the cursor to be absent on the first page. Only send
        // paginationKey after the server returns a non-null cursor string.
        ...(paginationKey === null ? {} : { paginationKey }),
        filters: [
          { dataSize: METEORA_DBC_POOL_CONFIG_DATA_SIZE },
          { memcmp: { offset: METEORA_DBC_CONFIG_FEE_CLAIMER_OFFSET, bytes: discoveryFeeClaimer } },
          { memcmp: { offset: METEORA_DBC_CONFIG_QUOTE_MINT_OFFSET, bytes: METEORA_DBC_WSOL_MINT } },
        ],
      },
    ], 20_000);
    if (!Array.isArray(page.accounts)) {
      throw new LaunchpadRpcError('Helius paginated PoolConfig discovery returned an invalid account page.', 502);
    }
    accounts.push(...page.accounts);
    const next: string | null = page.paginationKey ?? null;
    if (next && usedCursors.has(next)) {
      throw new LaunchpadRpcError('Helius PoolConfig discovery returned a repeated pagination cursor.', 502);
    }
    if (next) usedCursors.add(next);
    paginationKey = next;
    } while (paginationKey !== null);
    candidateAddressCache = { key: cacheKey, expiresAt: Date.now() + CANDIDATE_DISCOVERY_TTL_MS, addresses: accounts.map(({ pubkey }) => pubkey) };
  }

  const known = new Set(defaults.map((snapshot) => snapshot.address).filter(Boolean));
  const dynamic: LaunchpadConfigSnapshot[] = [];
  for (const entry of accounts) {
    if (known.has(entry.pubkey)) continue;
    let liveAccount: RpcAccountInfo | null;
    try {
      liveAccount = (await launchpadRpc<{ value: RpcAccountInfo | null }>('getAccountInfo', [entry.pubkey, { encoding: 'base64', commitment: 'confirmed' }])).value;
    } catch (error) {
      discoveryComplete = false;
      rejectedCandidates.push({ address: entry.pubkey, tier: null, error: error instanceof Error ? error.message : 'RPC reread failed.' });
      continue;
    }
    const decoded = liveAccount && !liveAccount.executable && Array.isArray(liveAccount.data)
      ? decodeMeteoraPoolConfig(liveAccount.owner, new Uint8Array(Buffer.from(liveAccount.data[0], 'base64')))
      : null;
    if (!decoded || decoded.feeClaimer !== discoveryFeeClaimer) {
      const error = liveAccount
        ? 'PoolConfig candidate no longer matches the WELP fee-claimer filter.'
        : 'PoolConfig candidate disappeared before its live re-read.';
      console.warn('[launchpad-config] rejected PoolConfig candidate', { address: entry.pubkey, error });
      rejectedCandidates.push({ address: entry.pubkey, tier: null, error });
      continue;
    }
    if (decoded && getConfiguredWholeTokenSupply(decoded) === null) continue;

    const candidate = decoded;
    const blitzMatch = getSdkConfigMismatches(candidate, 'blitz', entry.pubkey).length === 0;
    const titanMatch = !blitzMatch && getSdkConfigMismatches(candidate, 'titan', entry.pubkey).length === 0;
    const tier: WelpLaunchTier | null = blitzMatch
      ? 'blitz'
      : titanMatch
        ? 'titan'
        : identifyPartnerTierCandidate(candidate);
    if (!tier) {
      const error = 'PoolConfig candidate does not match an approved WELP launch profile.';
      console.warn('[launchpad-config] rejected PoolConfig candidate', { address: entry.pubkey, error });
      rejectedCandidates.push({ address: entry.pubkey, tier: null, error });
      continue;
    }
    const snapshot = await getLaunchpadConfigSnapshotAtAddress(tier, entry.pubkey);
    if (snapshot.ok) dynamic.push(snapshot);
    else if (snapshot.state === 'rpc_unavailable') {
      discoveryComplete = false;
      rejectedCandidates.push({ address: entry.pubkey, tier, error: snapshot.error });
    } else {
      console.warn('[launchpad-config] rejected PoolConfig candidate', { address: entry.pubkey, error: snapshot.error });
      rejectedCandidates.push({ address: entry.pubkey, tier, error: snapshot.error });
    }
    known.add(entry.pubkey);
  }
  return { snapshots: [...defaults, ...dynamic], discoveryComplete, rejectedCandidates };
  } catch {
    candidateAddressCache = null;
    return { snapshots: defaults, discoveryComplete: false, rejectedCandidates };
  }
}

export async function discoverWelpLaunchpadConfigs(): Promise<LaunchpadConfigSnapshot[]> {
  return (await discoverWelpLaunchpadConfigState()).snapshots;
}
