import 'server-only';

import { Buffer } from 'node:buffer';
import archive from '@/public/launchpad/devnet-certifications.json';
import {
  decodeMeteoraPoolTelemetry,
  decodeMeteoraPoolConfig,
  formatBaseUnits,
  METEORA_DBC_PROGRAM_ID,
  METEORA_DBC_VIRTUAL_POOL_CONFIG_OFFSET,
  METEORA_DBC_VIRTUAL_POOL_DATA_SIZE,
  METEORA_DBC_WSOL_MINT,
} from '@/lib/meteora-dbc';
import { calculateMarketCapQuote } from '@/lib/launchpad-economics';
import { getDevnetCertifiedTokenMetadata } from '@/lib/launchpad/devnet-certified-metadata';
import { DEVNET_DBC_CONFIG, DEVNET_TITAN_DBC_CONFIG } from '@/src/config/launchpad';
import { DevnetRpcError, devnetRpc } from '@/lib/server/devnet-rpc';

type Account = { owner: string; executable: boolean; data: [string, string] };
type ConfigSnapshot = {
  tier: 'blitz' | 'titan';
  address: string;
  config: NonNullable<ReturnType<typeof decodeMeteoraPoolConfig>>;
};
export type DevnetCoin = {
  network: 'devnet';
  tier: 'blitz' | 'titan';
  name: string;
  symbol: string;
  poolAddress: string;
  configAddress: string;
  mint: string;
  creator: string;
  baseVault: string;
  quoteVault: string;
  decimals: number;
  totalSupply: string | null;
  spotPriceSol: string | null;
  marketCapSol: string | null;
  quoteReserveSol: string;
  baseReserveTokens: string;
  progressBps: number;
  progressPercent: string;
  migrated: boolean;
  hasSwap: boolean;
  chartScope: 'live_dbc' | 'historical_dbc_before_graduation';
  explorerUrl: string;
};

type RpcProgramAccount = { pubkey: string; account: Account };
type TokenBalance = { accountIndex: number; mint: string; uiTokenAmount?: { amount?: string } };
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

export type DevnetTrade = {
  signature: string;
  timestamp: number;
  side: 'buy' | 'sell';
  amountTokens: string;
  amountSol: string;
  priceSol: string;
};
export type DevnetCandle = {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volumeSol: number;
};

const certifiedRecords = archive.certifications;
const tierConfigs = [
  { tier: 'blitz' as const, address: DEVNET_DBC_CONFIG },
  { tier: 'titan' as const, address: DEVNET_TITAN_DBC_CONFIG },
];

function accountKey(value: string | { pubkey?: string }) {
  return typeof value === 'string' ? value : String(value.pubkey ?? '');
}
function rawAmount(value: bigint, decimals: number) {
  return formatBaseUnits(value, decimals);
}
function amountAt(balances: TokenBalance[] | undefined, accountIndex: number, mint: string) {
  const row = balances?.find((item) => item.accountIndex === accountIndex && item.mint === mint);
  return BigInt(row?.uiTokenAmount?.amount ?? '0');
}
function decimalRatio(quoteRaw: bigint, baseRaw: bigint, baseDecimals: number) {
  if (quoteRaw <= 0n || baseRaw <= 0n) return '';
  const scale = 1_000_000_000_000n;
  const scaled = quoteRaw * (10n ** BigInt(baseDecimals)) * scale / (baseRaw * 1_000_000_000n);
  const whole = scaled / scale;
  const fraction = (scaled % scale).toString().padStart(12, '0').replace(/0+$/, '');
  return fraction ? whole.toString() + '.' + fraction : whole.toString();
}
function buildCandles(trades: DevnetTrade[]): DevnetCandle[] {
  const buckets = new Map<number, DevnetCandle>();
  for (const trade of [...trades].sort((a, b) => a.timestamp - b.timestamp)) {
    const price = Number(trade.priceSol);
    const volume = Number(trade.amountSol);
    if (!Number.isFinite(price) || price <= 0 || !Number.isFinite(volume) || volume <= 0) continue;
    const time = Math.floor(trade.timestamp / 60) * 60;
    const candle = buckets.get(time);
    if (!candle) buckets.set(time, { time, open: price, high: price, low: price, close: price, volumeSol: volume });
    else {
      candle.high = Math.max(candle.high, price);
      candle.low = Math.min(candle.low, price);
      candle.close = price;
      candle.volumeSol += volume;
    }
  }
  return [...buckets.values()].sort((a, b) => a.time - b.time);
}

async function getConfig(tier: 'blitz' | 'titan', address: string): Promise<ConfigSnapshot> {
  const response = await devnetRpc<{ value: Account | null }>('getAccountInfo', [
    address, { commitment: 'confirmed', encoding: 'base64' },
  ]);
  const account = response.value;
  if (!account || account.executable || !Array.isArray(account.data)) {
    throw new DevnetRpcError(tier.toUpperCase() + ' Devnet PoolConfig was not found or is unreadable.', 404);
  }
  const config = decodeMeteoraPoolConfig(account.owner, new Uint8Array(Buffer.from(account.data[0], 'base64')));
  if (!config || config.quoteMint !== METEORA_DBC_WSOL_MINT || ![6, 7, 8, 9].includes(config.tokenDecimals)) {
    throw new DevnetRpcError(tier.toUpperCase() + ' Devnet PoolConfig failed owner, layout, quote-mint or decimals checks.', 502);
  }
  return { tier, address, config };
}

function getCertifiedMetadata(snapshot: ConfigSnapshot, poolAddress: string, mint: string) {
  return getDevnetCertifiedTokenMetadata('devnet', certifiedRecords, {
    tier: snapshot.tier,
    configAddress: snapshot.address,
    poolAddress,
    baseMint: mint,
  });
}

/** Index only the two exact, independently certified Devnet test pools. */
export async function getDevnetCoinDirectory() {
  const coins: DevnetCoin[] = [];
  const errors: Array<{ tier: string; error: string }> = [];

  for (const candidate of tierConfigs) {
    try {
      const snapshot = await getConfig(candidate.tier, candidate.address);
      const accounts = await devnetRpc<RpcProgramAccount[]>('getProgramAccounts', [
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
      ], 20_000);

      for (const entry of accounts) {
        if (entry.account.executable || !Array.isArray(entry.account.data)) continue;
        const pool = decodeMeteoraPoolTelemetry(
          entry.pubkey,
          entry.account.owner,
          new Uint8Array(Buffer.from(entry.account.data[0], 'base64')),
          snapshot.address,
          snapshot.config.migrationQuoteThresholdRaw,
          snapshot.config.tokenDecimals,
        );
        if (!pool || pool.creator !== snapshot.config.leftoverReceiver) continue;
        const metadata = getCertifiedMetadata(snapshot, pool.poolAddress, pool.baseMint);
        // Unknown/uncertified accounts are never exposed as official WELP test coins.
        if (!metadata) continue;

        const mintAccount = await devnetRpc<{ value: { data?: { parsed?: { info?: { supply?: string; decimals?: number } } } } | null }>('getAccountInfo', [
          pool.baseMint, { commitment: 'confirmed', encoding: 'jsonParsed' },
        ]);
        const mintInfo = mintAccount.value?.data?.parsed?.info;
        const decimals = Number(mintInfo?.decimals);
        const supplyRaw = typeof mintInfo?.supply === 'string' && decimals === snapshot.config.tokenDecimals
          ? BigInt(mintInfo.supply)
          : null;

        coins.push({
          network: 'devnet',
          tier: snapshot.tier,
          name: metadata.name,
          symbol: metadata.symbol,
          poolAddress: pool.poolAddress,
          configAddress: snapshot.address,
          mint: pool.baseMint,
          creator: pool.creator,
          baseVault: pool.baseVault,
          quoteVault: pool.quoteVault,
          decimals: snapshot.config.tokenDecimals,
          totalSupply: supplyRaw === null ? null : rawAmount(supplyRaw, decimals),
          spotPriceSol: pool.spotPriceQuotePerToken,
          marketCapSol: supplyRaw === null ? null : calculateMarketCapQuote(pool.spotPriceQuotePerToken, supplyRaw, decimals),
          quoteReserveSol: pool.quoteReserve,
          baseReserveTokens: rawAmount(pool.baseReserveRaw, snapshot.config.tokenDecimals),
          progressBps: pool.progressBps,
          progressPercent: (pool.progressBps / 100).toFixed(2),
          migrated: pool.migrated,
          hasSwap: pool.hasSwap,
          chartScope: pool.migrated ? 'historical_dbc_before_graduation' : 'live_dbc',
          explorerUrl: 'https://explorer.solana.com/address/' + encodeURIComponent(pool.poolAddress) + '?cluster=devnet',
        });
      }
    } catch (error) {
      errors.push({
        tier: candidate.tier,
        error: error instanceof Error ? error.message : 'Devnet pool discovery failed.',
      });
    }
  }

  coins.sort((a, b) => (a.tier === b.tier ? 0 : a.tier === 'blitz' ? -1 : 1));
  return {
    network: 'devnet' as const,
    state: errors.length === 0 ? 'operational' : coins.length ? 'partial' : 'rpc_unavailable',
    total: coins.length,
    coins,
    errors,
    updatedAt: new Date().toISOString(),
  };
}

export async function getDevnetCoinDetail(mint: string) {
  const directory = await getDevnetCoinDirectory();
  const coin = directory.coins.find((item) => item.mint === mint);
  if (!coin) {
    if (directory.errors.length > 0) {
      throw new DevnetRpcError(
        'The certified Devnet directory is temporarily incomplete. WELP cannot verify this mint until the Devnet RPC recovers.',
        503,
        true,
      );
    }
    return null;
  }

  const signatures = await devnetRpc<Array<{ signature: string; blockTime?: number | null }>>('getSignaturesForAddress', [
    coin.poolAddress, { limit: 40, commitment: 'confirmed' },
  ]);
  const trades: DevnetTrade[] = [];
  let historyReadFailures = 0;

  const baseVaultIndexSource = new Set<string>([coin.baseVault]);
  const quoteVaultIndexSource = new Set<string>([coin.quoteVault]);

  // Keep a small, bounded transaction window. Devnet IMAX backends can reject
  // large bursts; each batch is limited to two concurrent immutable reads.
  for (let start = 0; start < signatures.length; start += 2) {
    const batch = signatures.slice(start, start + 2);
    let batchReadFailures = 0;
    const transactions = await Promise.all(batch.map(async (row) => {
      try {
        const transaction = await devnetRpc<ParsedTransaction | null>('getTransaction', [
          row.signature, { commitment: 'confirmed', encoding: 'jsonParsed', maxSupportedTransactionVersion: 0 },
        ], 8_000);
        if (!transaction) {
          historyReadFailures += 1;
          batchReadFailures += 1;
        }
        return transaction;
      } catch {
        historyReadFailures += 1;
        batchReadFailures += 1;
        return null;
      }
    }));
    if (batchReadFailures === batch.length) {
      throw new DevnetRpcError(
        'Devnet transaction history is temporarily unavailable. WELP did not generate candles from failed RPC reads.',
        503,
        true,
      );
    }

    transactions.forEach((transaction, index) => {
      if (!transaction || transaction.meta?.err) return;
      const keys = transaction.transaction?.message?.accountKeys ?? [];
      const baseVaultIndex = keys.findIndex((key) => baseVaultIndexSource.has(accountKey(key)));
      const quoteVaultIndex = keys.findIndex((key) => quoteVaultIndexSource.has(accountKey(key)));
      if (baseVaultIndex < 0 || quoteVaultIndex < 0) return;
      const baseDelta = amountAt(transaction.meta?.postTokenBalances, baseVaultIndex, coin.mint)
        - amountAt(transaction.meta?.preTokenBalances, baseVaultIndex, coin.mint);
      const quoteDelta = amountAt(transaction.meta?.postTokenBalances, quoteVaultIndex, METEORA_DBC_WSOL_MINT)
        - amountAt(transaction.meta?.preTokenBalances, quoteVaultIndex, METEORA_DBC_WSOL_MINT);
      const isBuy = baseDelta < 0n && quoteDelta > 0n;
      const isSell = baseDelta > 0n && quoteDelta < 0n;
      if ((!isBuy && !isSell) || baseDelta === 0n || quoteDelta === 0n) return;
      const timestamp = transaction.blockTime ?? signatures[start + index]?.blockTime ?? 0;
      if (timestamp <= 0) return;
      const baseAmount = baseDelta < 0n ? -baseDelta : baseDelta;
      const quoteAmount = quoteDelta < 0n ? -quoteDelta : quoteDelta;
      trades.push({
        signature: signatures[start + index].signature,
        timestamp,
        side: isBuy ? 'buy' : 'sell',
        amountTokens: rawAmount(baseAmount, coin.decimals),
        amountSol: rawAmount(quoteAmount, 9),
        priceSol: decimalRatio(quoteAmount, baseAmount, coin.decimals),
      });
    });
  }

  trades.sort((a, b) => b.timestamp - a.timestamp);
  return {
    network: 'devnet' as const,
    coin,
    directoryComplete: directory.state === 'operational',
    historyComplete: historyReadFailures === 0,
    unavailableTransactionReads: historyReadFailures,
    candles: buildCandles(trades),
    recentTrades: trades.slice(0, 40),
    updatedAt: new Date().toISOString(),
  };
}
