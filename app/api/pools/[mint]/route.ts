import { Buffer } from 'node:buffer';
import { calculateFeeSchedulerEndingBaseFeeBps } from '@meteora-ag/dynamic-bonding-curve-sdk';
import { NextRequest, NextResponse } from 'next/server';
import {
  decodeBase58,
  decodeMeteoraPoolTelemetry,
  METEORA_DBC_PROGRAM_ID,
  METEORA_DBC_VIRTUAL_POOL_CONFIG_OFFSET,
  METEORA_DBC_VIRTUAL_POOL_DATA_SIZE,
} from '@/lib/meteora-dbc';
import { calculateFeeWindow, formatScheduledFeePercent, formatRawUnits } from '@/lib/launchpad-economics';
import { discoverWelpLaunchpadConfigState } from '@/lib/server/launchpad-config';
import { launchpadRpc, LaunchpadRpcError } from '@/lib/server/launchpad-rpc';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const revalidate = 5;

const DETAIL_TRANSACTION_BATCH_SIZE = 2;
const DETAIL_SIGNATURE_LIMIT = 20;

type RpcProgramAccount = { pubkey: string; account: { owner: string; executable: boolean; data: [string, string] } };
type TokenBalance = { accountIndex: number; mint: string; uiTokenAmount?: { amount?: string; decimals?: number } };
type ParsedTransaction = {
  blockTime?: number | null;
  transaction?: { message?: { accountKeys?: Array<string | { pubkey?: string }> } };
  meta?: {
    err?: unknown;
    fee?: number;
    preTokenBalances?: TokenBalance[];
    postTokenBalances?: TokenBalance[];
  } | null;
};
type AccountInfo = {
  owner: string;
  executable: boolean;
  data: { parsed?: { info?: Record<string, unknown> } } | [string, string];
};

function accountKeyString(value: string | { pubkey?: string }) {
  return typeof value === 'string' ? value : String(value.pubkey ?? '');
}

function amountAt(
  balances: TokenBalance[] | undefined,
  accountIndex: number,
  mint: string,
): bigint {
  const balance = balances?.find((item) => item.accountIndex === accountIndex && item.mint === mint);
  return BigInt(balance?.uiTokenAmount?.amount ?? '0');
}

function tokenAmountDelta(transaction: ParsedTransaction, vault: string, mint: string): bigint | null {
  const keys = transaction.transaction?.message?.accountKeys ?? [];
  const accountIndex = keys.findIndex((key) => accountKeyString(key) === vault);
  if (accountIndex < 0) return null;
  const pre = amountAt(transaction.meta?.preTokenBalances, accountIndex, mint);
  const post = amountAt(transaction.meta?.postTokenBalances, accountIndex, mint);
  return post - pre;
}

function abs(value: bigint) {
  return value < 0n ? -value : value;
}

function decimalRatio(
  numeratorRaw: bigint,
  numeratorDecimals: number,
  denominatorRaw: bigint,
  denominatorDecimals: number,
): string | null {
  if (numeratorRaw <= 0n || denominatorRaw <= 0n) return null;
  const scale = 1_000_000_000_000n;
  const numerator = numeratorRaw * (10n ** BigInt(denominatorDecimals)) * scale;
  const denominator = denominatorRaw * (10n ** BigInt(numeratorDecimals));
  const price = numerator / denominator;
  const whole = price / scale;
  const fraction = (price % scale).toString().padStart(12, '0').replace(/0+$/, '');
  return fraction ? (whole.toString() + '.' + fraction) : whole.toString();
}

async function getParsedTransactions(signatures: string[]): Promise<Array<{ signature: string; transaction: ParsedTransaction | null }>> {
  const output: Array<{ signature: string; transaction: ParsedTransaction | null }> = [];
  for (let start = 0; start < signatures.length; start += DETAIL_TRANSACTION_BATCH_SIZE) {
    const batch = signatures.slice(start, start + DETAIL_TRANSACTION_BATCH_SIZE);
    const parsed = await Promise.all(batch.map(async (signature) => {
      try {
        const transaction = await launchpadRpc<ParsedTransaction | null>('getTransaction', [
          signature,
          { commitment: 'confirmed', encoding: 'jsonParsed', maxSupportedTransactionVersion: 0 },
        ], 10_000);
        return { signature, transaction };
      } catch (error) {
        if (error instanceof LaunchpadRpcError && error.status === 429) throw error;
        return { signature, transaction: null };
      }
    }));
    output.push(...parsed);
  }
  return output;
}

function buildCandles(trades: Array<{ timestamp: number; priceSol: string; amountSol: string }>) {
  const buckets = new Map<number, { open: number; high: number; low: number; close: number; volumeSol: number }>();
  for (const trade of [...trades].sort((a, b) => a.timestamp - b.timestamp)) {
    const price = Number(trade.priceSol);
    const volume = Number(trade.amountSol);
    if (!Number.isFinite(price) || price <= 0 || !Number.isFinite(volume) || volume <= 0) continue;
    const bucket = Math.floor(trade.timestamp / 60) * 60;
    const current = buckets.get(bucket);
    if (!current) {
      buckets.set(bucket, { open: price, high: price, low: price, close: price, volumeSol: volume });
    } else {
      current.high = Math.max(current.high, price);
      current.low = Math.min(current.low, price);
      current.close = price;
      current.volumeSol += volume;
    }
  }
  return [...buckets.entries()].map(([time, candle]) => ({ time, ...candle }));
}


export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ mint: string }> },
) {
  const { mint } = await context.params;
  const mintBytes = decodeBase58(mint);
  if (!mintBytes || mintBytes.length !== 32) {
    return NextResponse.json({ state: 'invalid_mint', error: 'A valid 32-byte Solana mint address is required.' }, { status: 400 });
  }

  let snapshots: Awaited<ReturnType<typeof discoverWelpLaunchpadConfigState>>['snapshots'];
  try {
    const discovery = await discoverWelpLaunchpadConfigState();
    snapshots = discovery.snapshots;
    if (!discovery.discoveryComplete) return NextResponse.json({ state: 'rpc_unavailable', error: 'PoolConfig discovery is incomplete.', discoveryComplete: false }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    const rpcError = error instanceof LaunchpadRpcError ? error : null;
    const message = error instanceof Error ? error.message : 'Launchpad configuration discovery failed.';
    const headers = new Headers({ 'Cache-Control': 'no-store' });
    if (rpcError?.retryAfterMs !== null && rpcError?.retryAfterMs !== undefined) {
      headers.set('Retry-After', String(Math.max(1, Math.ceil(rpcError.retryAfterMs / 1_000))));
    }
    return NextResponse.json({ state: 'rpc_unavailable', error: message }, {
      status: rpcError?.status ?? 503,
      headers,
    });
  }
  const ready = snapshots.filter(
    (snapshot): snapshot is Extract<typeof snapshot, { ok: true }> => snapshot.ok,
  );
  if (!ready.length) {
    const firstError = snapshots.find((snapshot) => !snapshot.ok);
    return NextResponse.json({
      state: firstError?.state ?? 'not_configured',
      error: firstError && !firstError.ok ? firstError.error : 'No verified WELP launch tier is configured.',
    }, {
      status: snapshots.every((snapshot) => snapshot.state === 'not_configured') ? 200 : 503,
      headers: { 'Cache-Control': 'no-store' },
    });
  }

  try {
    const searches: Array<{
      snapshot: (typeof ready)[number];
      pool: ReturnType<typeof decodeMeteoraPoolTelemetry>;
      error: string | null;
      status?: number;
      retryAfterMs?: number | null;
    }> = [];
    for (const snapshot of ready) {
      try {
        const accounts = await launchpadRpc<RpcProgramAccount[]>('getProgramAccounts', [
          METEORA_DBC_PROGRAM_ID,
          {
            commitment: 'confirmed',
            encoding: 'base64',
            filters: [
              { dataSize: METEORA_DBC_VIRTUAL_POOL_DATA_SIZE },
              { memcmp: { offset: METEORA_DBC_VIRTUAL_POOL_CONFIG_OFFSET, bytes: snapshot.address } },
              { memcmp: { offset: 136, bytes: mint } },
            ],
            dataSlice: { offset: 0, length: METEORA_DBC_VIRTUAL_POOL_DATA_SIZE },
          },
        ], 15_000);
        const entry = accounts.find((item) => !item.account.executable);
        if (!entry) {
          searches.push({ snapshot, pool: null, error: null });
          continue;
        }
        const pool = decodeMeteoraPoolTelemetry(
          entry.pubkey,
          entry.account.owner,
          new Uint8Array(Buffer.from(entry.account.data[0], 'base64')),
          snapshot.address,
          snapshot.config.migrationQuoteThresholdRaw,
          snapshot.config.tokenDecimals,
        );
        if (!pool || pool.baseMint !== mint || pool.creator !== snapshot.config.leftoverReceiver) {
          searches.push({
            snapshot,
            pool: null,
            error: 'The matching DBC account failed owner, discriminator or config validation.',
          });
          continue;
        }
        searches.push({ snapshot, pool, error: null });
      } catch (error) {
        searches.push({
          snapshot,
          pool: null,
          error: error instanceof LaunchpadRpcError
            ? error.message
            : error instanceof Error ? error.message : 'Pool lookup failed.',
          status: error instanceof LaunchpadRpcError ? error.status : 503,
          retryAfterMs: error instanceof LaunchpadRpcError ? error.retryAfterMs : null,
        });
      }
    }

    const matched = searches.find((result) => result.pool !== null);
    if (!matched || !matched.pool) {
      const searchError = searches.find((result) => result.error);
      if (searchError) {
        const headers = new Headers({ 'Cache-Control': 'no-store' });
        if (searchError.retryAfterMs !== null && searchError.retryAfterMs !== undefined) {
          headers.set('Retry-After', String(Math.max(1, Math.ceil(searchError.retryAfterMs / 1_000))));
        }
        return NextResponse.json({ state: 'rpc_unavailable', error: searchError.error }, {
          status: searchError.status ?? 503,
          headers,
        });
      }
      return NextResponse.json({
        state: 'not_found',
        error: 'No WELP Blitz or Titan DBC pool was found for this mint.',
      }, {
        status: 404,
        headers: { 'Cache-Control': 'public, s-maxage=30, stale-while-revalidate=60' },
      });
    }

    const { snapshot, pool } = matched;
    const [signatureRows, largestAccounts, mintResponse, currentSlot] = await Promise.all([
      launchpadRpc<Array<{ signature: string; blockTime?: number | null }>>('getSignaturesForAddress', [
        pool.poolAddress,
        { limit: DETAIL_SIGNATURE_LIMIT, commitment: 'confirmed' },
      ], 12_000),
      launchpadRpc<{ value: Array<{ address: string; amount: string; decimals: number }> }>('getTokenLargestAccounts', [
        mint,
        { commitment: 'confirmed' },
      ], 12_000),
      launchpadRpc<{ value: AccountInfo | null }>('getAccountInfo', [
        mint,
        { encoding: 'jsonParsed', commitment: 'confirmed' },
      ], 12_000),
      launchpadRpc<number>('getSlot', [{ commitment: 'confirmed' }]),
    ]);

    const signatures = signatureRows.map((row) => row.signature);
    const parsed = await getParsedTransactions(signatures);
    const trades: Array<{
      signature: string;
      timestamp: number;
      side: 'buy' | 'sell';
      amountTokens: string;
      amountSol: string;
      priceSol: string;
      feeLamports: string;
    }> = [];

    for (const item of parsed) {
      const transaction = item.transaction;
      if (!transaction || transaction.meta?.err) continue;
      const baseDelta = tokenAmountDelta(transaction, pool.baseVault, pool.baseMint);
      const quoteDelta = tokenAmountDelta(transaction, pool.quoteVault, snapshot.config.quoteMint);
      if (baseDelta === null || quoteDelta === null || baseDelta === 0n || quoteDelta === 0n) continue;
      const isBuy = baseDelta < 0n && quoteDelta > 0n;
      const isSell = baseDelta > 0n && quoteDelta < 0n;
      if (!isBuy && !isSell) continue;
      const baseAmount = abs(baseDelta);
      const quoteAmount = abs(quoteDelta);
      const timestamp = transaction.blockTime ?? 0;
      if (timestamp <= 0) continue;
      trades.push({
        signature: item.signature,
        timestamp,
        side: isBuy ? 'buy' : 'sell',
        amountTokens: formatRawUnits(baseAmount, snapshot.config.tokenDecimals),
        amountSol: formatRawUnits(quoteAmount, 9),
        priceSol: decimalRatio(quoteAmount, 9, baseAmount, snapshot.config.tokenDecimals) ?? '',
        feeLamports: String(transaction.meta?.fee ?? 0),
      });
    }

    const largest = largestAccounts.value ?? [];
    const largestInfo = largest.length
      ? await launchpadRpc<{
          value: Array<{
            data: { parsed?: { info?: { owner?: string } } } | [string, string] | null;
          }>;
        }>('getMultipleAccounts', [
          largest.map((item) => item.address),
          { commitment: 'confirmed', encoding: 'jsonParsed' },
        ], 12_000)
      : { value: [] };

    const topHolders = largest.map((item, index) => {
      const accountInfo = largestInfo.value[index];
      const data = accountInfo && !Array.isArray(accountInfo.data) ? accountInfo.data : null;
      const owner = data?.parsed?.info?.owner;
      return {
        tokenAccount: item.address,
        owner: typeof owner === 'string' ? owner : null,
        amountRaw: item.amount,
        amountTokens: formatRawUnits(BigInt(item.amount), item.decimals),
      };
    });

    const parsedMint = mintResponse.value && !Array.isArray(mintResponse.value.data)
      ? mintResponse.value.data.parsed?.info
      : null;
    const mintAuthority = typeof parsedMint?.mintAuthority === 'string' ? parsedMint.mintAuthority : null;
    const freezeAuthority = typeof parsedMint?.freezeAuthority === 'string' ? parsedMint.freezeAuthority : null;
    const mintInfoKnown = Boolean(parsedMint);

    const sortedTrades = trades.sort((a, b) => b.timestamp - a.timestamp);
    const currentBlockTime = await launchpadRpc<number | null>('getBlockTime', [currentSlot]);
    const currentTimestamp = BigInt(currentBlockTime ?? Math.floor(Date.now() / 1000));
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
    const creatorQuoteFees = pool.creatorQuoteFeeRaw;
    const partnerQuoteFees = pool.partnerQuoteFeeRaw;

    return NextResponse.json({
      state: pool.migrated ? 'graduated' : 'bonding_curve',
      launchTier: snapshot.tier,
      config: {
        tier: snapshot.tier,
        address: snapshot.address,
        migrationQuoteThresholdSol: snapshot.migrationQuoteThresholdSol,
        initialVirtualMarketCapSol: snapshot.initialVirtualMarketCapSol,
        graduationMarketCapSol: snapshot.graduationMarketCapSol,
        partnerFeeClaimer: snapshot.partnerFeeClaimer,
        tokenDecimals: snapshot.config.tokenDecimals,
      },
      pool: {
        poolAddress: pool.poolAddress,
        configAddress: pool.configAddress,
        launchTier: snapshot.tier,
        creator: pool.creator,
        baseMint: pool.baseMint,
        baseVault: pool.baseVault,
        quoteVault: pool.quoteVault,
        poolType: pool.poolType,
        migrated: pool.migrated,
        migrationProgress: pool.migrationProgress,
        quoteReserveSol: pool.quoteReserve,
        baseReserveTokens: formatRawUnits(pool.baseReserveRaw, snapshot.config.tokenDecimals),
        spotPriceSol: pool.spotPriceQuotePerToken,
        progressBps: pool.progressBps,
        progressPercent: (pool.progressBps / 100).toFixed(2),
        activationPoint: pool.activationPoint,
        antiSniperActive: !pool.migrated && feeWindow.active,
        antiSniperPeriodsRemaining: feeWindow.periodsRemaining,
        antiSniperSecondsRemaining,
        currentFeePercent,
        hasSwap: pool.hasSwap,
        creatorQuoteFeesSol: formatRawUnits(BigInt(creatorQuoteFees), 9),
        partnerQuoteFeesSol: formatRawUnits(BigInt(partnerQuoteFees), 9),
        protocolQuoteFeesSol: formatRawUnits(BigInt(pool.protocolQuoteFeeRaw), 9),
        totalTradingQuoteFeesSol: formatRawUnits(BigInt(pool.totalTradingQuoteFeeRaw), 9),
      },
      security: {
        mintAuthority: mintInfoKnown ? mintAuthority : 'unknown',
        freezeAuthority: mintInfoKnown ? freezeAuthority : 'unknown',
        mintRevoked: mintInfoKnown ? mintAuthority === null : null,
        freezeRevoked: mintInfoKnown ? freezeAuthority === null : null,
        lpLock: pool.migrated ? 'unverified' : 'not_applicable',
        note: pool.migrated
          ? 'The DBC pool is migrated. DAMM v2 permanent-lock positions require independent DAMM v2 position/escrow verification; no lock is claimed from DBC state alone.'
          : 'DBC curve liquidity is not a DAMM v2 LP position.',
      },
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
      recentTrades: sortedTrades,
      candles: buildCandles(sortedTrades),
      topHolders,
      updatedAt: new Date().toISOString(),
    }, { headers: { 'Cache-Control': 'public, s-maxage=30, stale-while-revalidate=60' } });
  } catch (error) {
    const rpcError = error instanceof LaunchpadRpcError ? error : null;
    const message = rpcError?.message ?? (error instanceof Error ? error.message : 'Pool telemetry unavailable.');
    const headers = new Headers({ 'Cache-Control': 'no-store' });
    if (rpcError?.retryAfterMs !== null && rpcError?.retryAfterMs !== undefined) {
      headers.set('Retry-After', String(Math.max(1, Math.ceil(rpcError.retryAfterMs / 1_000))));
    }
    return NextResponse.json({ state: 'rpc_unavailable', error: message }, {
      status: rpcError?.status ?? 503,
      headers,
    });
  }
}
