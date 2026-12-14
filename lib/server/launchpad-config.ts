import 'server-only';

import { Buffer } from 'node:buffer';
import { getMigrationBaseToken, getMigrationThresholdPrice } from '@meteora-ag/dynamic-bonding-curve-sdk';
import { buildWelpCurveConfig } from '@/lib/launchpad/meteora-config';
import { calculateMarketCapQuote, priceFromSqrtPriceQ64 } from '@/lib/launchpad-economics';
import {
  decodeBase58,
  decodeMeteoraPoolConfig,
  formatBaseUnits,
  METEORA_DBC_PROGRAM_ID,
  METEORA_DBC_WSOL_MINT,
  type MeteoraDbcPoolConfig,
} from '@/lib/meteora-dbc';
import { ACTIVE_CLUSTER, DBC_CONFIG_ADDRESS, LAUNCHPAD_TARGETS, PARTNER_FEE_CLAIMER } from '@/src/config/launchpad';
import { launchpadRpc, LaunchpadRpcError } from '@/lib/server/launchpad-rpc';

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
      error: string;
      address: string;
      partnerFeeClaimer: string;
      launchTransactionsEnabled: false;
      blockers: string[];
    };

const transactionBlockers = [
  'Meteora transaction builders are not enabled: the current DBC SDK dependency graph must pass production dependency and secret-scanning gates.',
  'Pool creation, first-buy, swaps, fee claims and DAMM v2 migration still require end-to-end Devnet simulation with the exact verified PoolConfig.',
  'The production SDK transaction adapter, exact message simulation, creator/partner claim receipts and resulting DAMM v2 position/escrow state still require Devnet certification and independent review.',
];

function fail(
  state: SnapshotErrorState,
  error: string,
  extra: string[] = [],
): LaunchpadConfigSnapshot {
  return {
    ok: false,
    state,
    error,
    address: DBC_CONFIG_ADDRESS,
    partnerFeeClaimer: ACTIVE_CLUSTER === 'devnet' ? '' : PARTNER_FEE_CLAIMER,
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

export function calculateConfiguredCurveMarketCaps(config: MeteoraDbcPoolConfig): {
  initialVirtualMarketCapSol: string | null;
  graduationMarketCapSol: string | null;
} {
  const supply = BigInt(LAUNCHPAD_TARGETS.tokenSupply) * (10n ** BigInt(LAUNCHPAD_TARGETS.tokenDecimals));
  const initialPrice = priceFromSqrtPriceQ64(config.sqrtStartPriceRaw, config.tokenDecimals, 9);
  const graduationPrice = priceFromSqrtPriceQ64(config.migrationSqrtPriceRaw, config.tokenDecimals, 9);
  return {
    initialVirtualMarketCapSol: calculateMarketCapQuote(initialPrice, supply, config.tokenDecimals),
    graduationMarketCapSol: calculateMarketCapQuote(graduationPrice, supply, config.tokenDecimals),
  };
}

function getSdkBlitzConfigMismatches(config: MeteoraDbcPoolConfig): string[] {
  try {
    const sdk = buildWelpCurveConfig({
      tier: 'blitz',
      totalTokenSupply: Number(LAUNCHPAD_TARGETS.tokenSupply),
      tokenDecimals: LAUNCHPAD_TARGETS.tokenDecimals as 6 | 7 | 8 | 9,
    }).config;
    const sdkTokenSupply = sdk.tokenSupply;
    if (!sdkTokenSupply) {
      return ['The pinned Meteora SDK did not produce token-supply parameters for the Blitz launch profile.'];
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
      mismatches.push('The decoded quote-reserve threshold differs from the exact Meteora SDK Blitz output.');
    }
    if (config.sqrtStartPriceRaw !== BigInt(sdk.sqrtStartPrice.toString())) {
      mismatches.push('The decoded start square-root price differs from the exact Meteora SDK Blitz output.');
    }
    if (config.migrationSqrtPriceRaw !== BigInt(migrationSqrtPrice.toString())) {
      mismatches.push('The decoded migration square-root price differs from the SDK quote-threshold price calculation.');
    }
    if (config.migrationBaseThresholdRaw !== BigInt(migrationBaseThreshold.toString())) {
      mismatches.push('The decoded base-token migration threshold differs from the SDK migration-price calculation.');
    }
    if (config.preMigrationTokenSupplyRaw !== BigInt(sdkTokenSupply.preMigrationTokenSupply.toString())
      || config.postMigrationTokenSupplyRaw !== BigInt(sdkTokenSupply.postMigrationTokenSupply.toString())) {
      mismatches.push('The decoded pre-/post-migration raw supply differs from the exact Meteora SDK Blitz output.');
    }
    if (config.tokenDecimals !== sdk.tokenDecimal) {
      mismatches.push('The decoded base-token decimal count differs from the exact Meteora SDK Blitz output.');
    }

    const expectedCurve = sdk.curve;
    if (config.curve.length !== expectedCurve.length) {
      mismatches.push('The decoded liquidity curve has a different number of points from the Meteora SDK Blitz output.');
    } else if (config.curve.some((point, index) =>
      point.sqrtPriceRaw !== BigInt(expectedCurve[index].sqrtPrice.toString())
      || point.liquidityRaw !== BigInt(expectedCurve[index].liquidity.toString()))) {
      mismatches.push('One or more decoded liquidity-curve points differ from the exact Meteora SDK Blitz output.');
    }

    if (config.baseFee.cliffFeeNumerator !== BigInt(sdk.poolFees.baseFee.cliffFeeNumerator.toString())
      || config.baseFee.periodFrequency !== BigInt(sdk.poolFees.baseFee.secondFactor.toString())
      || config.baseFee.reductionFactor !== BigInt(sdk.poolFees.baseFee.thirdFactor.toString())
      || config.baseFee.numberOfPeriods !== sdk.poolFees.baseFee.firstFactor) {
      mismatches.push('The decoded base-fee schedule differs from the exact Meteora SDK Blitz output.');
    }
    if (config.poolCreationFeeRaw !== BigInt(sdk.poolCreationFee.toString())) {
      mismatches.push('The decoded pool-creation fee differs from the exact Meteora SDK Blitz output.');
    }
    if (config.migrationFeeOption !== sdk.migrationFeeOption
      || config.migratedPoolFeeBps !== sdk.migratedPoolFee.poolFeeBps
      || config.migratedCollectFeeMode !== sdk.migratedPoolFee.collectFeeMode
      || config.migratedDynamicFee !== sdk.migratedPoolFee.dynamicFee
      || config.migratedPoolBaseFeeMode !== sdk.migratedPoolBaseFeeMode
      || config.migratedCompoundingFeeBps !== sdk.compoundingFeeBps) {
      mismatches.push('The decoded DAMM v2 fee settings differ from the exact Meteora SDK Blitz output.');
    }
    if (config.creatorTradingFeePercentage !== sdk.creatorTradingFeePercentage
      || config.partnerPermanentLockedLiquidityPercentage !== sdk.partnerPermanentLockedLiquidityPercentage
      || config.creatorPermanentLockedLiquidityPercentage !== sdk.creatorPermanentLockedLiquidityPercentage
      || config.partnerLiquidityPercentage !== sdk.partnerLiquidityPercentage
      || config.creatorLiquidityPercentage !== sdk.creatorLiquidityPercentage) {
      mismatches.push('The decoded DBC fee/LP allocation differs from the exact Meteora SDK Blitz output.');
    }
    return mismatches;
  } catch {
    return ['The pinned Meteora SDK could not build the requested Blitz profile for comparison.'];
  }
}

export async function getLaunchpadConfigSnapshot(): Promise<LaunchpadConfigSnapshot> {
  const address = DBC_CONFIG_ADDRESS.trim();
  const configuredClaimer = PARTNER_FEE_CLAIMER.trim();

  if (!address) {
    return fail(
      'not_configured',
      'DBC_CONFIG_ADDRESS is empty in src/config/launchpad.ts. Live DBC discovery stays empty until a verified partner PoolConfig address is supplied.',
    );
  }

  const addressBytes = decodeBase58(address);
  if (!addressBytes || addressBytes.length !== 32) {
    return fail('invalid_address', 'DBC_CONFIG_ADDRESS must be a valid 32-byte Solana public key.');
  }

  try {
    const response = await launchpadRpc<{ value: RpcAccountInfo | null }>(
      'getAccountInfo',
      [address, { encoding: 'base64', commitment: 'confirmed' }],
    );
    if (!response.value) {
      return fail('not_found', 'The configured DBC PoolConfig account does not exist on the configured Helius RPC network.');
    }

    const account = response.value;
    if (account.executable || !Array.isArray(account.data) || typeof account.data[0] !== 'string') {
      return fail('invalid_account', 'The configured address is not a readable DBC PoolConfig account.');
    }

    const config = decodeMeteoraPoolConfig(
      account.owner,
      new Uint8Array(Buffer.from(account.data[0], 'base64')),
    );
    if (!config || account.owner !== METEORA_DBC_PROGRAM_ID) {
      return fail('invalid_account', 'Account owner, discriminator or layout does not match the published Meteora DBC PoolConfig.');
    }

    const effectiveClaimer = ACTIVE_CLUSTER === 'devnet' ? config.feeClaimer : (configuredClaimer || config.feeClaimer);
    const unsupported: string[] = getSdkBlitzConfigMismatches(config);
    const curveMarketCaps = calculateConfiguredCurveMarketCaps(config);
    const targetSupplyRaw = BigInt(LAUNCHPAD_TARGETS.tokenSupply) * (10n ** BigInt(LAUNCHPAD_TARGETS.tokenDecimals));
    if (config.version !== 1) unsupported.push('The PoolConfig is not version 1; WELP requires the current create_config2-compatible config version.');
    if (config.quoteMint !== METEORA_DBC_WSOL_MINT) unsupported.push('The current WELP launch profile requires WSOL as quote mint.');
    if (config.migrationOption !== 1) unsupported.push('The PoolConfig does not migrate to DAMM v2.');
    if (config.migrationFeePercentage !== 0 || config.creatorMigrationFeePercentage !== 0) {
      unsupported.push('The PoolConfig applies an additional DBC migration fee; the reviewed WELP curve requires zero migration fee.');
    }
    if (config.migrationFeeOption !== 2) {
      unsupported.push('The PoolConfig does not select Meteora FixedBps100 for a 1.00% DAMM v2 swap-fee tier.');
    }
    if (config.sqrtStartPriceRaw <= 0n || config.migrationSqrtPriceRaw <= 0n) {
      unsupported.push('The PoolConfig is missing a valid starting or migration square-root price, so the requested market-cap targets cannot be verified.');
    }
    if (config.curve.length === 0) {
      unsupported.push('The PoolConfig has no non-empty liquidity distribution curve.');
    } else {
      let priorPrice = config.sqrtStartPriceRaw;
      for (const [index, point] of config.curve.entries()) {
        if (point.sqrtPriceRaw <= priorPrice || point.liquidityRaw <= 0n) {
          unsupported.push('The PoolConfig liquidity curve contains a non-increasing price point or a zero-liquidity segment at point ' + index + '.');
          break;
        }
        priorPrice = point.sqrtPriceRaw;
      }
    }
    if (config.enableFirstSwapWithMinFee !== 0) {
      unsupported.push('The PoolConfig enables the minimum-fee first-swap override, which conflicts with the 20% anti-sniper first-period fee.');
    }
    if (config.migrationBaseThresholdRaw <= 0n
      || config.preMigrationTokenSupplyRaw <= 0n
      || config.migrationBaseThresholdRaw >= config.preMigrationTokenSupplyRaw) {
      unsupported.push('The SDK-derived base-token migration threshold must be positive and smaller than the configured pre-migration supply.');
    }
    if (config.partnerLiquidityVesting.vestingPercentage !== 0
      || config.creatorLiquidityVesting.vestingPercentage !== 0) {
      unsupported.push('The PoolConfig includes additional time-based vested LP allocations; the requested 50/50 locked split requires zero vested/claimable LP allocation.');
    }
    if (!matchesSolTarget(curveMarketCaps.initialVirtualMarketCapSol, LAUNCHPAD_TARGETS.initialVirtualMarketCapTargetSol)) {
      unsupported.push('The PoolConfig sqrt_start_price must match the 18 SOL Blitz initial FDV within 1 basis point.');
    }
    if (!matchesSolTarget(curveMarketCaps.graduationMarketCapSol, LAUNCHPAD_TARGETS.graduationMarketCapTargetSol)) {
      unsupported.push('The PoolConfig migration_sqrt_price must match the 35 SOL Blitz migration FDV within 1 basis point.');
    }
    if (config.collectFeeMode !== 0) unsupported.push('The PoolConfig does not collect DBC fees exclusively in the quote token.');
    if (config.activationType !== 0) unsupported.push('The PoolConfig anti-sniper schedule is not slot-activated.');
    if (config.tokenDecimals !== LAUNCHPAD_TARGETS.tokenDecimals) unsupported.push('The PoolConfig token decimals do not match the six-decimal launch profile.');
    if (config.tokenType !== 0) unsupported.push('The PoolConfig base token is not standard SPL Token.');
    if (config.quoteTokenFlag !== 0) unsupported.push('The configured WSOL quote mint is not using the standard SPL Token program.');
    if (config.transferFeeFlag !== 0 || config.transferFeeBasisPoints !== 0) {
      unsupported.push('The PoolConfig includes a base-token transfer fee; the current launch target is a standard SPL token without transfer-fee extensions.');
    }
    if (config.fixedTokenSupplyFlag !== 1) unsupported.push('The PoolConfig does not declare fixed token supply.');
    if (config.preMigrationTokenSupplyRaw !== targetSupplyRaw || config.postMigrationTokenSupplyRaw !== targetSupplyRaw) {
      unsupported.push('The PoolConfig pre- and post-migration supplies do not both equal 1,000,000,000 tokens at six decimals.');
    }
    if (config.leftoverReceiver === '11111111111111111111111111111111') {
      unsupported.push('Fixed supply requires a non-default leftover receiver in PoolConfig.');
    }
    if (config.tokenUpdateAuthority !== 1) unsupported.push('The PoolConfig token metadata update authority is not set to immutable.');
    if (config.creatorTradingFeePercentage !== LAUNCHPAD_TARGETS.creatorTradingFeeSharePercent) unsupported.push('The creator trading-fee share does not match the configured 50/50 partner split.');
    if (config.partnerPermanentLockedLiquidityPercentage !== LAUNCHPAD_TARGETS.partnerPermanentLockedLiquidityPercent
      || config.creatorPermanentLockedLiquidityPercentage !== LAUNCHPAD_TARGETS.creatorPermanentLockedLiquidityPercent
      || config.partnerLiquidityPercentage !== 0
      || config.creatorLiquidityPercentage !== 0) {
      unsupported.push('The PoolConfig does not allocate all migrated LP as 50% permanently locked for the partner and 50% permanently locked for the creator.');
    }
    if (config.poolCreationFeeRaw !== BigInt(LAUNCHPAD_TARGETS.poolCreationFeeLamports)) {
      unsupported.push('The PoolConfig pool-creation fee is not exactly 0.01 SOL.');
    }
    if (config.baseFee.mode !== 1
      || config.baseFee.cliffFeeNumerator !== 200_000_000n
      || config.baseFee.numberOfPeriods !== LAUNCHPAD_TARGETS.exponentialFeeSlots
      || config.baseFee.periodFrequency !== 1n
      || config.baseFee.reductionFactor !== BigInt(LAUNCHPAD_TARGETS.exponentialReductionFactor)
      || config.baseFee.dynamicFeeInitialized !== 0) {
      unsupported.push('The PoolConfig exponential slot fee schedule does not match the 20% starting fee, 120 one-slot periods, approximately 1.0068% raw fixed-point terminal numerator (100 bps when floored) and disabled volatility fee.');
    }
    if (config.migrationQuoteThresholdRaw !== BigInt(LAUNCHPAD_TARGETS.migrationQuoteThresholdLamports)) {
      unsupported.push('The PoolConfig migration quote threshold is not exactly the SDK-derived 14.617236932 SOL for the 18-to-35 SOL Blitz profile.');
    }
    if (ACTIVE_CLUSTER === 'mainnet-beta' && configuredClaimer && configuredClaimer !== config.feeClaimer) {
      unsupported.push('PARTNER_FEE_CLAIMER does not match the fee claimer decoded from PoolConfig.');
    }
    if (unsupported.length) {
      return fail('unsupported_config', 'A valid PoolConfig exists, but it does not match the current WELP launch specification.', unsupported);
    }

    return {
      ok: true,
      state: 'ready',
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
    if (error instanceof LaunchpadRpcError) {
      return fail('rpc_unavailable', error.message);
    }
    return fail('rpc_unavailable', 'The DBC PoolConfig could not be verified against Helius RPC.');
  }
}
