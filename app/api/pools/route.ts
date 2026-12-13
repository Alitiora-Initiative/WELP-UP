import { Buffer } from 'node:buffer';
import { NextResponse } from 'next/server';
import {
  decodeMeteoraPoolTelemetry,
  formatBaseUnits,
  METEORA_DBC_PROGRAM_ID,
  METEORA_DBC_VIRTUAL_POOL_CONFIG_OFFSET,
  METEORA_DBC_VIRTUAL_POOL_DATA_SIZE,
} from '@/lib/meteora-dbc';
import { calculateFeeWindow, calculateMarketCapQuote, calculateQuoteUsd, formatExponentialFeePercent } from '@/lib/launchpad-economics';
import { LAUNCHPAD_TARGETS } from '@/src/config/launchpad';
import { getLaunchpadConfigSnapshot } from '@/lib/server/launchpad-config';
import { isLaunchpadRpcConfigured, launchpadRpc, LaunchpadRpcError } from '@/lib/server/launchpad-rpc';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const revalidate = 5;

const MAX_POOLS = 250;
const SUPPLY_BATCH_SIZE = 100;
const WSOL_MINT = 'So11111111111111111111111111111111111111112';
const SPL_TOKEN_PROGRAM_ID = 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA';
const TOKEN_2022_PROGRAM_ID = 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb';
const SOL_PAIRS_URL = 'https://api.dexscreener.com/latest/dex/tokens/' + WSOL_MINT;

type RpcProgramAccount = {
  pubkey: string;
  account: { owner: string; executable: boolean; data: [string, string] };
};
type RpcMintAccount = { owner: string; data: [string, string] } | null;
type PoolResponse = {
  poolAddress: string;
  configAddress: string;
  creator: string;
  baseMint: string;
  tokenName: string | null;
  tokenSymbol: string | null;
  tokenImage: string | null;
  baseVault: string;
  quoteVault: string;
  baseReserveRaw: string;
  baseReserveTokens: string;
  quoteReserveRaw: string;
  quoteReserveSol: string;
  sqrtPriceRaw: string;
  spotPriceSol: string | null;
  spotPriceUsd: string | null;
  fdvSol: string | null;
  fdvUsd: string | null;
  supplyRaw: string | null;
  supplyTokens: string | null;
  creatorQuoteFeeRaw: string;
  partnerQuoteFeeRaw: string;
  protocolQuoteFeeRaw: string;
  totalTradingQuoteFeeRaw: string;
  progressBps: number;
  progressPercent: string;
  migrated: boolean;
  migrationProgress: number;
  poolKind: 'virtual' | 'transfer-hook';
  poolType: 'spl' | 'token-2022' | 'unknown';
  activationPoint: string;
  antiSniperActive: boolean;
  antiSniperSlotsRemaining: number;
  antiSniperSecondsEstimate: number;
  currentFeePercent: string | null;
  hasSwap: boolean;
};

function readMintSupply(account: RpcMintAccount): { supply: bigint; decimals: number } | null {
  if (!account || ![SPL_TOKEN_PROGRAM_ID, TOKEN_2022_PROGRAM_ID].includes(account.owner)) return null;
  if (!Array.isArray(account.data) || typeof account.data[0] !== 'string') return null;
  const bytes = Buffer.from(account.data[0], 'base64');
  if (bytes.length < 82) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return { supply: view.getBigUint64(36, true), decimals: bytes[44] };
}

type DexScreenerPair = {
  chainId?: string;
  priceUsd?: string | null;
  liquidity?: { usd?: number | null } | null;
};

async function getSolUsd(): Promise<number | null> {
  try {
    const response = await fetch(SOL_PAIRS_URL, {
      cache: 'force-cache',
      next: { revalidate: 15 },
      signal: AbortSignal.timeout(5_000),
    });
    if (!response.ok) return null;
    const payload = await response.json() as { pairs?: DexScreenerPair[] | null };
    const candidates = (payload.pairs ?? [])
      .filter((pair) => pair.chainId === 'solana')
      .map((pair) => ({
        price: Number(pair.priceUsd),
        liquidity: Number(pair.liquidity?.usd ?? 0),
      }))
      .filter((pair) => Number.isFinite(pair.price) && pair.price > 0 && Number.isFinite(pair.liquidity))
      .sort((a, b) => b.liquidity - a.liquidity);
    return candidates[0]?.price ?? null;
  } catch {
    return null;
  }
}

type DasAsset = {
  id?: string;
  content?: {
    metadata?: { name?: string | null; symbol?: string | null };
    links?: { image?: string | null };
  };
};

type DasAssetBatchResult = DasAsset[] | { items?: DasAsset[] };

async function getTokenMetadata(mints: string[]): Promise<Map<string, { name: string | null; symbol: string | null; image: string | null }>> {
  const result = new Map<string, { name: string | null; symbol: string | null; image: string | null }>();
  const batches: string[][] = [];
  for (let start = 0; start < mints.length; start += SUPPLY_BATCH_SIZE) {
    batches.push(mints.slice(start, start + SUPPLY_BATCH_SIZE));
  }

  for (const batch of batches) {
    try {
      const response = await launchpadRpc<DasAssetBatchResult>('getAssetBatch', [{ ids: batch }], 12_000);
      const assets = Array.isArray(response) ? response : response.items ?? [];
      for (const asset of assets) {
        if (!asset.id) continue;
        const rawImage = asset.content?.links?.image ?? null;
        let image: string | null = null;
        if (typeof rawImage === 'string') {
          try {
            const parsed = new URL(rawImage);
            if (parsed.protocol === 'https:') image = parsed.toString();
          } catch {
            image = null;
          }
        }
        result.set(asset.id, {
          name: typeof asset.content?.metadata?.name === 'string' ? asset.content.metadata.name.slice(0, 80) : null,
          symbol: typeof asset.content?.metadata?.symbol === 'string' ? asset.content.metadata.symbol.slice(0, 20) : null,
          image,
        });
      }
    } catch {
      // Metadata is supplemental. Keep the actual mint address as the fail-closed display fallback.
    }
  }
  return result;
}

function isNewPool(pool: PoolResponse) {
  return !pool.migrated && pool.progressBps < 8_000;
}

function compareProgress(a: { progressBps: number }, b: { progressBps: number }) {
  return b.progressBps - a.progressBps;
}

export async function GET() {
  const cacheHeaders = { 'Cache-Control': 'public, s-maxage=5, stale-while-revalidate=10' };
  const snapshot = await getLaunchpadConfigSnapshot();

  if (!snapshot.ok) {
    return NextResponse.json({
      state: snapshot.state,
      error: snapshot.error,
      launchpadConfig: {
        address: snapshot.address,
        partnerFeeClaimer: snapshot.partnerFeeClaimer,
        launchTransactionsEnabled: false,
        blockers: snapshot.blockers,
      },
      launchpadTargets: {
        initialVirtualMarketCapSol: LAUNCHPAD_TARGETS.initialVirtualMarketCapTargetSol,
        graduationMarketCapSol: LAUNCHPAD_TARGETS.graduationMarketCapTargetSol,
        migrationQuoteThresholdSol: '35',
      },
      solUsd: await getSolUsd(),
      total: 0,
      new: [],
      graduating: [],
      graduated: [],
      updatedAt: new Date().toISOString(),
    }, {
      status: snapshot.state === 'not_configured' ? 200 : 503,
      headers: cacheHeaders,
    });
  }

  if (!isLaunchpadRpcConfigured()) {
    return NextResponse.json({
      state: 'rpc_unavailable',
      error: 'HELIUS_RPC_URL and HELIUS_API_KEY are not configured in the existing deployment secrets.',
      launchpadConfig: { address: snapshot.address, partnerFeeClaimer: snapshot.partnerFeeClaimer, launchTransactionsEnabled: false },
      solUsd: await getSolUsd(),
      total: 0,
      new: [],
      graduating: [],
      graduated: [],
      updatedAt: new Date().toISOString(),
    }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
  }

  try {
    const [accounts, solUsd, currentSlot] = await Promise.all([
      launchpadRpc<RpcProgramAccount[]>('getProgramAccounts', [
        METEORA_DBC_PROGRAM_ID,
        {
          commitment: 'confirmed',
          encoding: 'base64',
          filters: [
            { dataSize: METEORA_DBC_VIRTUAL_POOL_DATA_SIZE },
            { memcmp: { offset: METEORA_DBC_VIRTUAL_POOL_CONFIG_OFFSET, bytes: snapshot.address } },
          ],
          dataSlice: { offset: 0, length: METEORA_DBC_VIRTUAL_POOL_DATA_SIZE },
        },
      ], 15_000),
      getSolUsd(),
      launchpadRpc<number>('getSlot', [{ commitment: 'confirmed' }]),
    ]);

    const decoded = accounts.flatMap((entry) => {
      if (entry.account.executable || !Array.isArray(entry.account.data) || typeof entry.account.data[0] !== 'string') return [];
      const pool = decodeMeteoraPoolTelemetry(
        entry.pubkey,
        entry.account.owner,
        new Uint8Array(Buffer.from(entry.account.data[0], 'base64')),
        snapshot.address,
        snapshot.config.migrationQuoteThresholdRaw,
        snapshot.config.tokenDecimals,
      );
      return pool ? [pool] : [];
    });

    decoded.sort((a, b) => {
      if (a.migrated !== b.migrated) return a.migrated ? 1 : -1;
      return compareProgress(a, b);
    });

    const capped = decoded.slice(0, MAX_POOLS);
    const supplyByMint = new Map<string, { supply: bigint; decimals: number }>();
    const mints = [...new Set(capped.map((pool) => pool.baseMint))];

    for (let start = 0; start < mints.length; start += SUPPLY_BATCH_SIZE) {
      const batch = mints.slice(start, start + SUPPLY_BATCH_SIZE);
      const accountsResult = await launchpadRpc<{ value: RpcMintAccount[] }>('getMultipleAccounts', [
        batch,
        { commitment: 'confirmed', encoding: 'base64', dataSlice: { offset: 0, length: 82 } },
      ], 15_000);
      batch.forEach((mint, index) => {
        const supply = readMintSupply(accountsResult.value[index] ?? null);
        if (supply) supplyByMint.set(mint, supply);
      });
    }

    const mintMetadata = await getTokenMetadata(mints);

    const pools: PoolResponse[] = capped.map((pool) => {
      const supply = supplyByMint.get(pool.baseMint) ?? null;
      const supplyMatchesConfig = supply?.decimals === snapshot.config.tokenDecimals;
      const supplyRaw = supplyMatchesConfig && supply ? supply.supply : null;
      const fdvSol = supplyRaw === null
        ? null
        : calculateMarketCapQuote(pool.spotPriceQuotePerToken, supplyRaw, snapshot.config.tokenDecimals);
      const activationPoint = BigInt(pool.activationPoint);
      const feeWindow = calculateFeeWindow(
        BigInt(currentSlot),
        activationPoint,
        snapshot.config.baseFee.numberOfPeriods,
        snapshot.config.baseFee.periodFrequency,
      );
      const elapsedPeriods = snapshot.config.baseFee.numberOfPeriods - feeWindow.periodsRemaining;
      const currentFeePercent = formatExponentialFeePercent(
        snapshot.config.baseFee.cliffFeeNumerator,
        Number(snapshot.config.baseFee.reductionFactor),
        elapsedPeriods,
      );
      return {
        poolAddress: pool.poolAddress,
        configAddress: pool.configAddress,
        creator: pool.creator,
        baseMint: pool.baseMint,
        tokenName: mintMetadata.get(pool.baseMint)?.name ?? null,
        tokenSymbol: mintMetadata.get(pool.baseMint)?.symbol ?? null,
        tokenImage: mintMetadata.get(pool.baseMint)?.image ?? null,
        baseVault: pool.baseVault,
        quoteVault: pool.quoteVault,
        baseReserveRaw: pool.baseReserveRaw.toString(),
        baseReserveTokens: formatBaseUnits(pool.baseReserveRaw, snapshot.config.tokenDecimals),
        quoteReserveRaw: pool.quoteReserveRaw.toString(),
        quoteReserveSol: pool.quoteReserve,
        sqrtPriceRaw: pool.sqrtPriceRaw,
        spotPriceSol: pool.spotPriceQuotePerToken,
        spotPriceUsd: calculateQuoteUsd(pool.spotPriceQuotePerToken, solUsd),
        fdvSol,
        fdvUsd: calculateQuoteUsd(fdvSol, solUsd),
        supplyRaw: supplyRaw?.toString() ?? null,
        supplyTokens: supplyRaw === null ? null : formatBaseUnits(supplyRaw, snapshot.config.tokenDecimals),
        creatorQuoteFeeRaw: pool.creatorQuoteFeeRaw,
        partnerQuoteFeeRaw: pool.partnerQuoteFeeRaw,
        protocolQuoteFeeRaw: pool.protocolQuoteFeeRaw,
        totalTradingQuoteFeeRaw: pool.totalTradingQuoteFeeRaw,
        progressBps: pool.progressBps,
        progressPercent: (pool.progressBps / 100).toFixed(2),
        migrated: pool.migrated,
        migrationProgress: pool.migrationProgress,
        poolKind: pool.poolKind,
        poolType: pool.poolType,
        activationPoint: pool.activationPoint,
        antiSniperActive: !pool.migrated && feeWindow.active,
        antiSniperSlotsRemaining: feeWindow.slotsRemaining,
        antiSniperSecondsEstimate: feeWindow.secondsEstimate,
        currentFeePercent,
        hasSwap: pool.hasSwap,
      };
    });

    const newPools = pools.filter(isNewPool).sort((a, b) => a.progressBps - b.progressBps);
    const graduatingPools = pools.filter((pool) => !pool.migrated && pool.progressBps >= 8_000).sort(compareProgress);
    const graduatedPools = pools.filter((pool) => pool.migrated);

    return NextResponse.json({
      state: 'operational',
      configAddress: snapshot.address,
      partnerFeeClaimer: snapshot.partnerFeeClaimer,
      migrationQuoteThresholdSol: snapshot.migrationQuoteThresholdSol,
      initialVirtualMarketCapSol: snapshot.initialVirtualMarketCapSol,
      graduationMarketCapSol: snapshot.graduationMarketCapSol,
      currentSlot,
      feeSchedule: {
        mode: snapshot.config.baseFee.mode,
        startFeeNumerator: snapshot.config.baseFee.cliffFeeNumerator.toString(),
        periods: snapshot.config.baseFee.numberOfPeriods,
        periodFrequency: snapshot.config.baseFee.periodFrequency.toString(),
        reductionFactor: snapshot.config.baseFee.reductionFactor.toString(),
        activationType: snapshot.config.activationType,
        dynamicFeeEnabled: snapshot.config.baseFee.dynamicFeeInitialized !== 0,
      },
      solUsd,
      total: decoded.length,
      truncated: decoded.length > MAX_POOLS,
      new: newPools,
      graduating: graduatingPools,
      graduated: graduatedPools,
      launchTransactionsEnabled: false,
      transactionBlockers: snapshot.blockers,
      updatedAt: new Date().toISOString(),
    }, { headers: cacheHeaders });
  } catch (error) {
    const message = error instanceof LaunchpadRpcError
      ? error.message
      : error instanceof Error ? error.message : 'Live DBC pool discovery failed.';
    return NextResponse.json({
      state: 'rpc_unavailable',
      error: message,
      total: 0,
      new: [],
      graduating: [],
      graduated: [],
      launchTransactionsEnabled: false,
      updatedAt: new Date().toISOString(),
    }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
  }
}
