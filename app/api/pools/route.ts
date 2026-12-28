import { Buffer } from 'node:buffer';
import { calculateFeeSchedulerEndingBaseFeeBps } from '@meteora-ag/dynamic-bonding-curve-sdk';
import { NextResponse } from 'next/server';
import { PublicKey } from '@solana/web3.js';
import { decodeMetaplexTokenMetadataAccount } from '@/lib/launchpad/metaplex-token-metadata';
import { resolvePublicIpfsMetadataUri } from '@/lib/launchpad/metadata-gateway-uri';
import {
  decodeMeteoraPoolTelemetry,
  formatBaseUnits,
  METEORA_DBC_PROGRAM_ID,
  METEORA_DBC_VIRTUAL_POOL_CONFIG_OFFSET,
  METEORA_DBC_VIRTUAL_POOL_DATA_SIZE,
  type MeteoraDbcPoolTelemetry,
} from '@/lib/meteora-dbc';
import {
  calculateFeeWindow,
  calculateMarketCapQuote,
  calculateQuoteUsd,
  formatScheduledFeePercent,
} from '@/lib/launchpad-economics';
import {
  discoverWelpLaunchpadConfigs,
  type LaunchpadConfigSnapshot,
} from '@/lib/server/launchpad-config';
import { getSolUsd } from '@/lib/server/sol-usd';
import { isHeliusCredentialConfigured, isLaunchpadRpcConfigured, launchpadRpc, LaunchpadRpcError } from '@/lib/server/launchpad-rpc';
import { ACTIVE_CLUSTER, PARTNER_FEE_CLAIMER, type WelpLaunchTier } from '@/src/config/launchpad';
import devnetCertificationArchive from '@/public/launchpad/devnet-certifications.json';
import { getDevnetCertifiedTokenMetadata } from '@/lib/launchpad/devnet-certified-metadata';
import { assessWelpMigrationPolicy, METEORA_DBC_KEEPER_DOCS_URL, METEORA_MAINNET_WSOL_KEEPER_THRESHOLD_LAMPORTS, METEORA_MANUAL_MIGRATOR_URL } from '@/lib/launchpad/meteora-migration-policy';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const revalidate = 5;

const SUPPLY_BATCH_SIZE = 100;
const SPL_TOKEN_PROGRAM_ID = 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA';
const TOKEN_2022_PROGRAM_ID = 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb';
const METAPLEX_TOKEN_METADATA_PROGRAM_ID = new PublicKey('metaqbxxUerdq28cj1RbAWkYQm3ybzjb6a8bt518x1s');
const MAX_METADATA_JSON_FALLBACKS = 40;
const MAX_METADATA_JSON_BYTES = 65_536;

type RpcProgramAccount = {
  pubkey: string;
  account: { owner: string; executable: boolean; data: [string, string] };
};
type RpcMintAccount = { owner: string; data: [string, string] } | null;
type DasAsset = {
  id?: string;
  content?: {
    metadata?: { name?: string | null; symbol?: string | null };
    links?: { image?: string | null };
  };
};
type DasAssetBatchResult = Array<DasAsset | null> | { items?: Array<DasAsset | null> };

type PoolResponse = {
  poolAddress: string;
  configAddress: string;
  launchTier: WelpLaunchTier;
  partnerFeeClaimer: string;
  poolCreationFeeRaw: string;
  creatorTradingFeePercentage: number;
  creator: string;
  baseMint: string;
  tokenDecimals: number;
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
  partnerPoolCreationFeeClaimed: boolean;
  protocolPoolCreationFeeClaimed: boolean;
  progressBps: number;
  progressPercent: string;
  migrated: boolean;
  migrationProgress: number;
  poolKind: 'virtual' | 'transfer-hook';
  poolType: 'spl' | 'token-2022' | 'unknown';
  activationPoint: string;
  antiSniperActive: boolean;
  antiSniperPeriodsRemaining: number;
  antiSniperSecondsRemaining: number;
  currentFeePercent: string | null;
  hasSwap: boolean;
};

type ReadySnapshot = Extract<LaunchpadConfigSnapshot, { ok: true }>;
type DiscoveredPool = { pool: MeteoraDbcPoolTelemetry; snapshot: ReadySnapshot };

function readMintSupply(account: RpcMintAccount): { supply: bigint; decimals: number } | null {
  if (!account || ![SPL_TOKEN_PROGRAM_ID, TOKEN_2022_PROGRAM_ID].includes(account.owner)) return null;
  if (!Array.isArray(account.data) || typeof account.data[0] !== 'string') return null;
  const bytes = Buffer.from(account.data[0], 'base64');
  if (bytes.length < 82) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return { supply: view.getBigUint64(36, true), decimals: bytes[44] };
}

type RpcMetadataAccount = { owner: string; data: [string, string] } | null;
type RpcMultipleMetadataResult = { value: RpcMetadataAccount[] };

function metaplexMetadataAddress(mint: string): string {
  const mintKey = new PublicKey(mint);
  const [address] = PublicKey.findProgramAddressSync(
    [Buffer.from('metadata'), METAPLEX_TOKEN_METADATA_PROGRAM_ID.toBuffer(), mintKey.toBuffer()],
    METAPLEX_TOKEN_METADATA_PROGRAM_ID,
  );
  return address.toBase58();
}

async function fetchMetadataImage(metadataUri: string): Promise<string | null> {
  let metadataUrl: string;
  try {
    metadataUrl = resolvePublicIpfsMetadataUri(metadataUri);
  } catch {
    return null;
  }
  try {
    const response = await fetch(metadataUrl, {
      cache: 'force-cache',
      redirect: 'error',
      signal: AbortSignal.timeout(5_000),
    });
    if (!response.ok) return null;
    const declaredLength = Number(response.headers.get('content-length') ?? 0);
    if (declaredLength > MAX_METADATA_JSON_BYTES) return null;
    const body = await response.text();
    if (new TextEncoder().encode(body).byteLength > MAX_METADATA_JSON_BYTES) return null;
    const parsed = JSON.parse(body) as { image?: unknown };
    if (typeof parsed.image !== 'string') return null;
    return resolvePublicIpfsMetadataUri(parsed.image);
  } catch {
    return null;
  }
}

async function getTokenMetadata(
  mints: string[],
): Promise<Map<string, { name: string | null; symbol: string | null; image: string | null }>> {
  const result = new Map<string, { name: string | null; symbol: string | null; image: string | null }>();
  for (let start = 0; start < mints.length; start += SUPPLY_BATCH_SIZE) {
    const batch = mints.slice(start, start + SUPPLY_BATCH_SIZE);
    try {
      const response = await launchpadRpc<DasAssetBatchResult>('getAssetBatch', [{ ids: batch }], 12_000);
      const assets = Array.isArray(response) ? response : response.items ?? [];
      for (const asset of assets) {
        if (!asset?.id) continue;
        let image: string | null = null;
        const rawImage = asset.content?.links?.image ?? null;
        if (typeof rawImage === 'string') {
          try {
            image = resolvePublicIpfsMetadataUri(rawImage);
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
      // DAS is an index, not the source of truth. The on-chain Metaplex account below is the fallback.
    }
  }

  const missingMetadataMints = mints.filter((mint) => {
    const current = result.get(mint);
    return !current?.name || !current?.symbol || !current?.image;
  });
  const metadataUris = new Map<string, string>();
  for (let start = 0; start < missingMetadataMints.length; start += SUPPLY_BATCH_SIZE) {
    const batch = missingMetadataMints.slice(start, start + SUPPLY_BATCH_SIZE);
    const addresses = batch.map((mint) => metaplexMetadataAddress(mint));
    try {
      const response = await launchpadRpc<RpcMultipleMetadataResult>('getMultipleAccounts', [
        addresses,
        { commitment: 'confirmed', encoding: 'base64' },
      ], 12_000);
      batch.forEach((mint, index) => {
        const account = response.value[index];
        if (!account || account.owner !== METAPLEX_TOKEN_METADATA_PROGRAM_ID.toBase58()
          || !Array.isArray(account.data) || account.data[1] !== 'base64') return;
        const decoded = decodeMetaplexTokenMetadataAccount(Buffer.from(account.data[0], 'base64'));
        if (!decoded) return;
        const current = result.get(mint) ?? { name: null, symbol: null, image: null };
        result.set(mint, {
          name: current.name ?? decoded.name,
          symbol: current.symbol ?? decoded.symbol,
          image: current.image,
        });
        if (!current.image) metadataUris.set(mint, decoded.uri);
      });
    } catch {
      // The pool remains discoverable when the optional Metaplex account read is unavailable.
    }
  }

  // JSON/image fallback is deliberately bounded: a large directory must never
  // turn a page view into hundreds of arbitrary outbound metadata requests.
  const imageFallbacks = [...metadataUris.entries()].slice(0, MAX_METADATA_JSON_FALLBACKS);
  for (let start = 0; start < imageFallbacks.length; start += 4) {
    const batch = imageFallbacks.slice(start, start + 4);
    const resolved = await Promise.all(batch.map(async ([mint, uri]) => [mint, await fetchMetadataImage(uri)] as const));
    for (const [mint, image] of resolved) {
      if (!image) continue;
      const current = result.get(mint) ?? { name: null, symbol: null, image: null };
      result.set(mint, { ...current, image });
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

function snapshotSummary(snapshot: LaunchpadConfigSnapshot) {
  if (!snapshot.ok) {
    return {
      tier: snapshot.tier,
      state: snapshot.state,
      address: snapshot.address,
      isPartnerOwned: snapshot.leftoverReceiver === PARTNER_FEE_CLAIMER,
      error: snapshot.error,
      launchTransactionsEnabled: false as const,
      blockers: snapshot.blockers,
    };
  }
  return {
    tier: snapshot.tier,
    state: snapshot.state,
    address: snapshot.address,
    isPartnerOwned: snapshot.config.leftoverReceiver === PARTNER_FEE_CLAIMER,
    partnerFeeClaimer: snapshot.partnerFeeClaimer,
    migrationQuoteThresholdSol: snapshot.migrationQuoteThresholdSol,
    initialVirtualMarketCapSol: snapshot.initialVirtualMarketCapSol,
    graduationMarketCapSol: snapshot.graduationMarketCapSol,
    tokenDecimals: snapshot.config.tokenDecimals,
    fixedSupply: snapshot.config.fixedTokenSupplyFlag === 1,
    launchTransactionsEnabled: false as const,
    blockers: snapshot.blockers,
  };
}

export async function GET(request: Request) {
  // The public feed may use a short CDN cache to protect Helius from repeated
  // visitors. Claim previews and post-claim reconciliation request fresh=1 and
  // must never receive a stale fee balance or a stale-if-error cached response.
  const forceFresh = new URL(request.url).searchParams.get('fresh') === '1';
  const cacheHeaders = forceFresh
    ? { 'Cache-Control': 'no-store' }
    : { 'Cache-Control': 'public, s-maxage=30, stale-while-revalidate=60, stale-if-error=300' };
  let snapshots: Awaited<ReturnType<typeof discoverWelpLaunchpadConfigs>>;
  try {
    snapshots = await discoverWelpLaunchpadConfigs();
  } catch (error) {
    const rpcError = error instanceof LaunchpadRpcError ? error : null;
    const message = rpcError?.message ?? (error instanceof Error ? error.message : 'Launchpad configuration discovery failed.');
    const headers = new Headers({ 'Cache-Control': 'no-store' });
    if (rpcError?.retryAfterMs !== null && rpcError?.retryAfterMs !== undefined) {
      headers.set('Retry-After', String(Math.max(1, Math.ceil(rpcError.retryAfterMs / 1_000))));
    }
    return NextResponse.json({
      state: 'rpc_unavailable',
      error: message,
      launchpadConfigs: [],
      launchpadConfig: null,
      configAddress: null,
      partnerFeeClaimer: null,
      launchTransactionsEnabled: false,
      total: 0,
      new: [],
      graduating: [],
      graduated: [],
      updatedAt: new Date().toISOString(),
    }, { status: rpcError?.status ?? 503, headers });
  }
  if (ACTIVE_CLUSTER === 'mainnet-beta' && !snapshots.discoveryComplete) {
    return NextResponse.json({
      state: 'rpc_unavailable',
      error: snapshots.discoveryError ?? 'Complete Mainnet WELP PoolConfig discovery is unavailable. Fee claims are disabled until every config page has been verified.',
      launchpadConfigs: snapshots.map(snapshotSummary),
      launchpadConfig: null,
      configAddress: null,
      partnerFeeClaimer: null,
      launchTransactionsEnabled: false,
      total: 0,
      truncated: false,
      pagination: {
        provider: 'Helius getProgramAccountsV2',
        complete: false,
        paginatedAtRpc: true,
        configDiscoveryComplete: false,
      },
      new: [],
      graduating: [],
      graduated: [],
      updatedAt: new Date().toISOString(),
    }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
  }

  const readySnapshots = snapshots.filter(
    (snapshot): snapshot is ReadySnapshot => snapshot.ok,
  );
  const launchpadConfigs = snapshots.map(snapshotSummary);

  if (!readySnapshots.length) {
    const firstError = snapshots.find((snapshot) => !snapshot.ok);
    return NextResponse.json({
      state: firstError?.state ?? 'not_configured',
      error: firstError && !firstError.ok ? firstError.error : 'No verified WELP DBC tier is configured.',
      launchpadConfigs,
      launchpadConfig: launchpadConfigs[0] ?? null,
      launchTransactionsEnabled: false,
      total: 0,
      new: [],
      graduating: [],
      graduated: [],
      updatedAt: new Date().toISOString(),
    }, {
      status: snapshots.every((snapshot) => snapshot.state === 'not_configured') ? 200 : 503,
      headers: cacheHeaders,
    });
  }

  if (!isLaunchpadRpcConfigured()) {
    return NextResponse.json({
      state: 'rpc_unavailable',
      error: 'The existing Helius RPC secret is not configured in the deployment environment.',
      launchpadConfigs,
      launchTransactionsEnabled: false,
      total: 0,
      new: [],
      graduating: [],
      graduated: [],
      updatedAt: new Date().toISOString(),
    }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
  }

  try {
    const [solUsd, currentSlot] = await Promise.all([
      getSolUsd(),
      launchpadRpc<number>('getSlot', [{ commitment: 'confirmed' }]),
    ]);
    const currentBlockTime = await launchpadRpc<number | null>('getBlockTime', [currentSlot]);
    const currentTimestamp = BigInt(currentBlockTime ?? Math.floor(Date.now() / 1000));

    if (ACTIVE_CLUSTER === 'mainnet-beta' && !isHeliusCredentialConfigured()) {
      throw new LaunchpadRpcError('Paginated Mainnet pool discovery requires the configured Helius RPC. The public Solana RPC does not support cursor pagination for getProgramAccounts.', 503);
    }
    const scans = await Promise.all(readySnapshots.map(async (snapshot) => {
      try {
        const accounts: RpcProgramAccount[] = [];
        const usedCursors = new Set<string>();
        let paginationKey: string | null = null;
        do {
          const page: { accounts?: RpcProgramAccount[]; paginationKey?: string | null } = await launchpadRpc<{ accounts?: RpcProgramAccount[]; paginationKey?: string | null }>('getProgramAccountsV2', [
            METEORA_DBC_PROGRAM_ID,
            {
              commitment: 'confirmed',
              encoding: 'base64',
              limit: 1000,
              // The first Helius V2 page must omit the cursor. Only include
              // paginationKey after the server returns a non-null cursor.
              ...(paginationKey === null ? {} : { paginationKey }),
              filters: [
                { dataSize: METEORA_DBC_VIRTUAL_POOL_DATA_SIZE },
                { memcmp: { offset: METEORA_DBC_VIRTUAL_POOL_CONFIG_OFFSET, bytes: snapshot.address } },
              ],
              dataSlice: { offset: 0, length: METEORA_DBC_VIRTUAL_POOL_DATA_SIZE },
            },
          ], 20_000);
          if (!Array.isArray(page.accounts)) {
            throw new LaunchpadRpcError('Helius paginated pool discovery returned an invalid account page for ' + snapshot.tier.toUpperCase() + '.', 502);
          }
          accounts.push(...page.accounts);
          const next: string | null = page.paginationKey ?? null;
          if (next && usedCursors.has(next)) {
            throw new LaunchpadRpcError('Helius pool discovery returned a repeated pagination cursor for ' + snapshot.tier.toUpperCase() + '.', 502);
          }
          if (next) usedCursors.add(next);
          paginationKey = next;
        } while (paginationKey !== null);
        return { snapshot, accounts, error: null as string | null, status: null as number | null, retryAfterMs: null as number | null };
      } catch (error) {
        const message = error instanceof LaunchpadRpcError
          ? error.message
          : error instanceof Error ? error.message : 'Pool scan failed.';
        return {
          snapshot,
          accounts: [] as RpcProgramAccount[],
          error: message,
          status: error instanceof LaunchpadRpcError ? error.status : 503,
          retryAfterMs: error instanceof LaunchpadRpcError ? error.retryAfterMs : null,
        };
      }
    }));

    // A rate-limited tier makes totals incomplete. Return 503 so the CDN may
    // serve its last successful pool feed under stale-if-error. Keep Retry-After
    // so clients that receive the origin error can back off instead of retrying.
    const rateLimitedScan = scans.find((scan) => scan.status === 429);
    if (rateLimitedScan) {
      const retryAfterMs = rateLimitedScan.retryAfterMs ?? 60_000;
      const headers = new Headers({ 'Cache-Control': 'no-store' });
      headers.set('Retry-After', String(Math.max(1, Math.ceil(retryAfterMs / 1_000))));
      return NextResponse.json({
        state: 'rpc_unavailable',
        error: rateLimitedScan.error ?? 'Solana RPC rate limit reached.',
        launchpadConfigs,
        total: 0,
        new: [],
        graduating: [],
        graduated: [],
        launchTransactionsEnabled: false,
        updatedAt: new Date().toISOString(),
      }, { status: 503, headers });
    }

    const discovered: DiscoveredPool[] = [];
    const seenPools = new Set<string>();
    for (const scan of scans) {
      for (const entry of scan.accounts) {
        if (entry.account.executable || !Array.isArray(entry.account.data) || typeof entry.account.data[0] !== 'string') continue;
        const pool = decodeMeteoraPoolTelemetry(
          entry.pubkey,
          entry.account.owner,
          new Uint8Array(Buffer.from(entry.account.data[0], 'base64')),
          scan.snapshot.address,
          scan.snapshot.config.migrationQuoteThresholdRaw,
          scan.snapshot.config.tokenDecimals,
        );
        if (!pool || pool.creator !== scan.snapshot.config.leftoverReceiver || seenPools.has(pool.poolAddress)) continue;
        seenPools.add(pool.poolAddress);
        discovered.push({ pool, snapshot: scan.snapshot });
      }
    }

    const mints = [...new Set(discovered.map(({ pool }) => pool.baseMint))];
    const supplyByMint = new Map<string, { supply: bigint; decimals: number }>();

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
    const pools: PoolResponse[] = discovered.map(({ pool, snapshot }) => {
      const supply = supplyByMint.get(pool.baseMint) ?? null;
      const supplyMatchesConfig = supply?.decimals === snapshot.config.tokenDecimals;
      const supplyRaw = supplyMatchesConfig && supply ? supply.supply : null;
      const fdvSol = supplyRaw === null
        ? null
        : calculateMarketCapQuote(pool.spotPriceQuotePerToken, supplyRaw, snapshot.config.tokenDecimals);
      const activationPoint = BigInt(pool.activationPoint);
      const timestampBasedSchedule = snapshot.config.activationType === 1;
      const currentFeePoint = timestampBasedSchedule ? currentTimestamp : BigInt(currentSlot);
      const feeWindow = calculateFeeWindow(
        currentFeePoint,
        activationPoint,
        snapshot.config.baseFee.numberOfPeriods,
        snapshot.config.baseFee.periodFrequency,
      );
      const antiSniperSecondsRemaining = timestampBasedSchedule
        ? feeWindow.secondsRemaining
        : Math.ceil(feeWindow.secondsRemaining * 0.4);
      const elapsedPeriods = snapshot.config.baseFee.numberOfPeriods - feeWindow.periodsRemaining;
      const endingFeeBps = calculateFeeSchedulerEndingBaseFeeBps(
        Number(snapshot.config.baseFee.cliffFeeNumerator),
        snapshot.config.baseFee.numberOfPeriods,
        Number(snapshot.config.baseFee.periodFrequency),
        Number(snapshot.config.baseFee.reductionFactor),
        snapshot.config.baseFee.mode,
      );
      const currentFeePercent = formatScheduledFeePercent(
        snapshot.config.baseFee.cliffFeeNumerator,
        Number(snapshot.config.baseFee.reductionFactor),
        elapsedPeriods,
        snapshot.config.baseFee.mode,
        endingFeeBps,
      );
      const dasMetadata = mintMetadata.get(pool.baseMint);
      const certifiedMetadata = devnetCertificationArchive.schemaVersion === 1
        ? getDevnetCertifiedTokenMetadata(ACTIVE_CLUSTER, devnetCertificationArchive.certifications, {
            tier: snapshot.tier,
            configAddress: snapshot.address,
            poolAddress: pool.poolAddress,
            baseMint: pool.baseMint,
          })
        : null;
      return {
        poolAddress: pool.poolAddress,
        configAddress: snapshot.address,
        launchTier: snapshot.tier,
        partnerFeeClaimer: snapshot.partnerFeeClaimer,
        poolCreationFeeRaw: snapshot.config.poolCreationFeeRaw.toString(),
        creatorTradingFeePercentage: snapshot.config.creatorTradingFeePercentage,
        creator: pool.creator,
        baseMint: pool.baseMint,
        tokenDecimals: snapshot.config.tokenDecimals,
        tokenName: dasMetadata?.name ?? certifiedMetadata?.name ?? null,
        tokenSymbol: dasMetadata?.symbol ?? certifiedMetadata?.symbol ?? null,
        tokenImage: dasMetadata?.image ?? null,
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
        // Meteora DBC masks: partner claimed = 0b10; protocol claimed = 0b01.
        partnerPoolCreationFeeClaimed: (pool.creationFeeBits & 0b10) !== 0,
        protocolPoolCreationFeeClaimed: (pool.creationFeeBits & 0b01) !== 0,
        progressBps: pool.progressBps,
        progressPercent: (pool.progressBps / 100).toFixed(2),
        migrated: pool.migrated,
        migrationProgress: pool.migrationProgress,
        poolKind: pool.poolKind,
        poolType: pool.poolType,
        activationPoint: pool.activationPoint,
        antiSniperActive: !pool.migrated && feeWindow.active,
        antiSniperPeriodsRemaining: feeWindow.periodsRemaining,
        antiSniperSecondsRemaining,
        currentFeePercent,
        hasSwap: pool.hasSwap,
      };
    });

    pools.sort((a, b) => {
      if (a.migrated !== b.migrated) return a.migrated ? 1 : -1;
      return compareProgress(a, b);
    });

    const newPools = pools.filter(isNewPool).sort((a, b) => a.progressBps - b.progressBps);
    const graduatingPools = pools.filter((pool) => !pool.migrated && pool.progressBps >= 8_000).sort(compareProgress);
    const graduatedPools = pools.filter((pool) => pool.migrated);
    const scanErrors = scans.filter((scan) => scan.error).map((scan) => ({ tier: scan.snapshot.tier, error: scan.error }));
    const unavailableTiers = snapshots.filter((snapshot) => !snapshot.ok).map((snapshot) => ({
      tier: snapshot.tier,
      state: snapshot.state,
      error: snapshot.error,
    }));
    const verifiedTierNames = new Set(readySnapshots.map((snapshot) => snapshot.tier));
    const everyTierReady = verifiedTierNames.has('blitz') && verifiedTierNames.has('titan') && scanErrors.length === 0;
    const state = everyTierReady ? 'operational' : 'partial';
    const primaryBlitz = readySnapshots.find((snapshot) => snapshot.tier === 'blitz') ?? readySnapshots[0];
    const migrationProfiles = readySnapshots.map((snapshot) => ({
      tier: snapshot.tier,
      configAddress: snapshot.address,
      policy: assessWelpMigrationPolicy({
        cluster: ACTIVE_CLUSTER,
        migrationOption: snapshot.config.migrationOption,
        quoteMint: snapshot.config.quoteMint,
        migrationQuoteThresholdLamports: snapshot.config.migrationQuoteThresholdRaw,
        partnerPermanentLockedLiquidityPercentage: snapshot.config.partnerPermanentLockedLiquidityPercentage,
        creatorPermanentLockedLiquidityPercentage: snapshot.config.creatorPermanentLockedLiquidityPercentage,
        partnerLiquidityPercentage: snapshot.config.partnerLiquidityPercentage,
        creatorLiquidityPercentage: snapshot.config.creatorLiquidityPercentage,
        partnerVestingPercentage: snapshot.config.partnerLiquidityVesting.vestingPercentage,
        creatorVestingPercentage: snapshot.config.creatorLiquidityVesting.vestingPercentage,
      }),
    }));
    const migrationPolicy = {
      cluster: ACTIVE_CLUSTER,
      publishedWsolKeeperThresholdSol: '10',
      publishedWsolKeeperThresholdLamports: METEORA_MAINNET_WSOL_KEEPER_THRESHOLD_LAMPORTS,
      keeperDocumentationUrl: METEORA_DBC_KEEPER_DOCS_URL,
      manualMigratorUrl: METEORA_MANUAL_MIGRATOR_URL,
      manualMigrationSubmissionEnabled: false,
      dammV2PositionFeeClaimsEnabled: false,
      profiles: migrationProfiles,
    };

    return NextResponse.json({
      state,
      launchpadConfigs,
      launchpadConfig: primaryBlitz ? snapshotSummary(primaryBlitz) : null,
      configAddress: primaryBlitz?.address ?? null,
      partnerFeeClaimer: primaryBlitz?.partnerFeeClaimer ?? null,
      initialVirtualMarketCapSol: primaryBlitz?.initialVirtualMarketCapSol ?? null,
      graduationMarketCapSol: primaryBlitz?.graduationMarketCapSol ?? null,
      migrationQuoteThresholdSol: primaryBlitz?.migrationQuoteThresholdSol ?? null,
      feeSchedule: primaryBlitz ? {
        reductionFactor: primaryBlitz.config.baseFee.reductionFactor.toString(),
        cliffFeeNumerator: primaryBlitz.config.baseFee.cliffFeeNumerator.toString(),
        periods: primaryBlitz.config.baseFee.numberOfPeriods,
        activationType: primaryBlitz.config.activationType === 1 ? 'timestamp' : 'slot',
        periodFrequency: primaryBlitz.config.baseFee.periodFrequency.toString(),
        periodFrequencySeconds: primaryBlitz.config.activationType === 1
          ? primaryBlitz.config.baseFee.periodFrequency.toString()
          : null,
        // Retain the old field name for API compatibility; do not interpret it
        // as slots when activationType is timestamp.
        periodFrequencySlots: primaryBlitz.config.baseFee.periodFrequency.toString(),
        endingFeeBps: calculateFeeSchedulerEndingBaseFeeBps(
          Number(primaryBlitz.config.baseFee.cliffFeeNumerator),
          primaryBlitz.config.baseFee.numberOfPeriods,
          Number(primaryBlitz.config.baseFee.periodFrequency),
          Number(primaryBlitz.config.baseFee.reductionFactor),
          primaryBlitz.config.baseFee.mode,
        ),
      } : null,
      tiers: (['blitz', 'titan'] as const).flatMap((tier) => {
        const snapshot = readySnapshots.find((item) => item.tier === tier);
        return snapshot ? [{
          tier,
          configAddress: snapshot.address,
          partnerFeeClaimer: snapshot.partnerFeeClaimer,
          initialVirtualMarketCapSol: snapshot.initialVirtualMarketCapSol,
          graduationMarketCapSol: snapshot.graduationMarketCapSol,
          migrationQuoteThresholdSol: snapshot.migrationQuoteThresholdSol,
          verifiedConfigCount: readySnapshots.filter((item) => item.tier === tier).length,
        }] : [];
      }),
      solUsd,
      currentSlot,
      total: discovered.length,
      truncated: false,
      pagination: { provider: 'Helius getProgramAccountsV2', complete: true, paginatedAtRpc: true, configDiscoveryComplete: snapshots.discoveryComplete === true },
      new: newPools,
      graduating: graduatingPools,
      graduated: graduatedPools,
      launchTransactionsEnabled: false,
      migrationPolicy,
      transactionBlockers: Array.from(new Set(readySnapshots.flatMap((snapshot) => snapshot.blockers))),
      scanErrors,
      unavailableTiers,
      updatedAt: new Date().toISOString(),
    }, { headers: cacheHeaders });
  } catch (error) {
    const rpcError = error instanceof LaunchpadRpcError ? error : null;
    const message = rpcError?.message ?? (error instanceof Error ? error.message : 'Live DBC pool discovery failed.');
    const headers = new Headers({ 'Cache-Control': 'no-store' });
    if (rpcError?.retryAfterMs !== null && rpcError?.retryAfterMs !== undefined) {
      headers.set('Retry-After', String(Math.max(1, Math.ceil(rpcError.retryAfterMs / 1_000))));
    }
    return NextResponse.json({
      state: 'rpc_unavailable',
      error: message,
      launchpadConfigs,
      total: 0,
      new: [],
      graduating: [],
      graduated: [],
      launchTransactionsEnabled: false,
      updatedAt: new Date().toISOString(),
    }, { status: rpcError?.status === 429 ? 503 : rpcError?.status ?? 503, headers });
  }
}
