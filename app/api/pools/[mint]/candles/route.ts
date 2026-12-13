import { Buffer } from 'node:buffer';
import { NextRequest, NextResponse } from 'next/server';
import {
  decodeBase58,
  decodeMeteoraPoolTelemetry,
  METEORA_DBC_PROGRAM_ID,
  METEORA_DBC_VIRTUAL_POOL_CONFIG_OFFSET,
  METEORA_DBC_VIRTUAL_POOL_DATA_SIZE,
} from '@/lib/meteora-dbc';
import { getLaunchpadConfigSnapshot } from '@/lib/server/launchpad-config';
import { launchpadRpc, LaunchpadRpcError } from '@/lib/server/launchpad-rpc';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const revalidate = 0;

type CandleInterval = '1m' | '5m' | '15m' | '1h';
type RpcProgramAccount = {
  pubkey: string;
  account: { owner: string; executable: boolean; data: [string, string] };
};
type TokenBalance = {
  accountIndex: number;
  mint: string;
  uiTokenAmount?: { amount?: string };
};
type ParsedTransaction = {
  blockTime?: number | null;
  transaction?: { message?: { accountKeys?: Array<string | { pubkey?: string }> } };
  meta?: {
    err?: unknown;
    preTokenBalances?: TokenBalance[];
    postTokenBalances?: TokenBalance[];
  } | null;
};

const INTERVAL_SECONDS: Record<CandleInterval, number> = {
  '1m': 60,
  '5m': 300,
  '15m': 900,
  '1h': 3_600,
};
const MAX_SIGNATURES = 100;
const SIGNATURE_BATCH_SIZE = 8;

function getInterval(value: string | null): CandleInterval {
  return value === '5m' || value === '15m' || value === '1h' ? value : '1m';
}

function accountKeyString(value: string | { pubkey?: string }): string {
  return typeof value === 'string' ? value : String(value.pubkey ?? '');
}

function amountAt(balances: TokenBalance[] | undefined, accountIndex: number, mint: string): bigint {
  const balance = balances?.find((item) => item.accountIndex === accountIndex && item.mint === mint);
  return BigInt(balance?.uiTokenAmount?.amount ?? '0');
}

function tokenAmountDelta(transaction: ParsedTransaction, vault: string, mint: string): bigint | null {
  const keys = transaction.transaction?.message?.accountKeys ?? [];
  const accountIndex = keys.findIndex((key) => accountKeyString(key) === vault);
  if (accountIndex < 0) return null;
  return amountAt(transaction.meta?.postTokenBalances, accountIndex, mint)
    - amountAt(transaction.meta?.preTokenBalances, accountIndex, mint);
}

function absolute(value: bigint): bigint {
  return value < 0n ? -value : value;
}

function priceFromRawAmounts(quoteRaw: bigint, quoteDecimals: number, baseRaw: bigint, baseDecimals: number): number | null {
  if (quoteRaw <= 0n || baseRaw <= 0n) return null;
  const scale = 1_000_000_000_000n;
  const numerator = quoteRaw * (10n ** BigInt(baseDecimals)) * scale;
  const denominator = baseRaw * (10n ** BigInt(quoteDecimals));
  const scaled = numerator / denominator;
  const whole = scaled / scale;
  const fraction = scaled % scale;
  const result = Number(whole) + Number(fraction) / Number(scale);
  return Number.isFinite(result) && result > 0 ? result : null;
}

async function fetchParsedTransactions(signatures: string[]): Promise<Array<{ signature: string; transaction: ParsedTransaction | null }>> {
  const rows: Array<{ signature: string; transaction: ParsedTransaction | null }> = [];
  for (let start = 0; start < signatures.length; start += SIGNATURE_BATCH_SIZE) {
    const batch = signatures.slice(start, start + SIGNATURE_BATCH_SIZE);
    const parsed = await Promise.all(batch.map(async (signature) => {
      try {
        const transaction = await launchpadRpc<ParsedTransaction | null>('getTransaction', [
          signature,
          { commitment: 'confirmed', encoding: 'jsonParsed', maxSupportedTransactionVersion: 0 },
        ], 10_000);
        return { signature, transaction };
      } catch {
        return { signature, transaction: null };
      }
    }));
    rows.push(...parsed);
  }
  return rows;
}

export async function GET(request: NextRequest, context: { params: Promise<{ mint: string }> }) {
  const { mint } = await context.params;
  const mintBytes = decodeBase58(mint);
  if (!mintBytes || mintBytes.length !== 32) {
    return NextResponse.json({ state: 'invalid_mint', error: 'A valid 32-byte Solana mint address is required.' }, { status: 400 });
  }

  const interval = getInterval(request.nextUrl.searchParams.get('interval'));
  const bucketSeconds = INTERVAL_SECONDS[interval];
  const snapshot = await getLaunchpadConfigSnapshot();
  if (!snapshot.ok) {
    return NextResponse.json({ state: snapshot.state, error: snapshot.error, candles: [], interval }, {
      status: snapshot.state === 'not_configured' ? 200 : 503,
      headers: { 'Cache-Control': 'no-store' },
    });
  }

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
      return NextResponse.json({ state: 'not_found', mint, interval, candles: [], tradeCount: 0 }, {
        status: 404,
        headers: { 'Cache-Control': 'no-store' },
      });
    }

    const pool = decodeMeteoraPoolTelemetry(
      entry.pubkey,
      entry.account.owner,
      new Uint8Array(Buffer.from(entry.account.data[0], 'base64')),
      snapshot.address,
      snapshot.config.migrationQuoteThresholdRaw,
      snapshot.config.tokenDecimals,
    );
    if (!pool || pool.baseMint !== mint) {
      return NextResponse.json({ state: 'invalid_account', error: 'The matching DBC account failed owner, discriminator or config validation.', candles: [], interval }, { status: 502 });
    }

    const signatures = await launchpadRpc<Array<{ signature: string }>>('getSignaturesForAddress', [
      pool.poolAddress,
      { limit: MAX_SIGNATURES, commitment: 'confirmed' },
    ], 12_000);
    const parsed = await fetchParsedTransactions(signatures.map((row) => row.signature));

    const swaps: Array<{ timestamp: number; price: number; volume: number }> = [];
    for (const item of parsed) {
      const transaction = item.transaction;
      if (!transaction || transaction.meta?.err) continue;
      const baseDelta = tokenAmountDelta(transaction, pool.baseVault, pool.baseMint);
      const quoteDelta = tokenAmountDelta(transaction, pool.quoteVault, snapshot.config.quoteMint);
      if (baseDelta === null || quoteDelta === null || baseDelta === 0n || quoteDelta === 0n) continue;
      const isBuy = baseDelta < 0n && quoteDelta > 0n;
      const isSell = baseDelta > 0n && quoteDelta < 0n;
      if (!isBuy && !isSell) continue;
      const timestamp = transaction.blockTime ?? 0;
      if (timestamp <= 0) continue;
      const quoteAmount = absolute(quoteDelta);
      const baseAmount = absolute(baseDelta);
      const price = priceFromRawAmounts(quoteAmount, 9, baseAmount, snapshot.config.tokenDecimals);
      const volume = Number(quoteAmount) / 1_000_000_000;
      if (price === null || !Number.isFinite(volume) || volume <= 0) continue;
      swaps.push({ timestamp, price, volume });
    }

    swaps.sort((a, b) => a.timestamp - b.timestamp);
    const buckets = new Map<number, { open: number; high: number; low: number; close: number; volume: number }>();
    for (const trade of swaps) {
      const time = Math.floor(trade.timestamp / bucketSeconds) * bucketSeconds;
      const current = buckets.get(time);
      if (!current) {
        buckets.set(time, { open: trade.price, high: trade.price, low: trade.price, close: trade.price, volume: trade.volume });
      } else {
        current.high = Math.max(current.high, trade.price);
        current.low = Math.min(current.low, trade.price);
        current.close = trade.price;
        current.volume += trade.volume;
      }
    }

    const candles = [...buckets.entries()]
      .sort((a, b) => a[0] - b[0])
      .map(([time, candle]) => ({ time, ...candle }));

    return NextResponse.json({
      state: candles.length ? 'ready' : 'awaiting_first_trade',
      mint,
      poolAddress: pool.poolAddress,
      interval,
      candles,
      tradeCount: swaps.length,
      signaturesScanned: signatures.length,
      updatedAt: new Date().toISOString(),
    }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    const message = error instanceof LaunchpadRpcError
      ? error.message
      : error instanceof Error
        ? error.message
        : 'Candle history is unavailable.';
    return NextResponse.json({ state: 'rpc_unavailable', error: message, interval, candles: [] }, {
      status: 503,
      headers: { 'Cache-Control': 'no-store' },
    });
  }
}
