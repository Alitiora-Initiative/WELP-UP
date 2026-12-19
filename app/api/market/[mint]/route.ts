import { NextRequest, NextResponse } from 'next/server';
import { PublicKey } from '@solana/web3.js';
import { GET as getVerifiedPoolDetail } from '../../pools/[mint]/route';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const revalidate = 60;

type ProviderState = 'ok' | 'no_data' | 'unavailable';
type MarketCandle = {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volumeUsd: number;
};

type JsonObject = Record<string, unknown>;

function finiteNumber(value: unknown): number | null {
  const parsed = typeof value === 'number' ? value : typeof value === 'string' ? Number(value) : NaN;
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

function signedNumber(value: unknown): number | null {
  const parsed = typeof value === 'number' ? value : typeof value === 'string' ? Number(value) : NaN;
  return Number.isFinite(parsed) ? parsed : null;
}

function record(value: unknown): JsonObject | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? value as JsonObject
    : null;
}

function safeText(value: unknown, max = 100): string | null {
  return typeof value === 'string' && value.trim()
    ? value.trim().slice(0, max)
    : null;
}

async function fetchJson(url: string, headers?: HeadersInit, revalidateSeconds = 60): Promise<unknown> {
  const response = await fetch(url, {
    method: 'GET',
    headers,
    cache: 'force-cache',
    next: { revalidate: revalidateSeconds },
    signal: AbortSignal.timeout(7_000),
  });
  if (!response.ok) {
    throw new Error('Provider returned HTTP ' + response.status);
  }
  return response.json() as Promise<unknown>;
}

async function getJupiterPrice(mint: string) {
  try {
    const headers = new Headers();
    const apiKey = process.env.JUPITER_API_KEY?.trim();
    if (apiKey) headers.set('x-api-key', apiKey);
    const payload = record(await fetchJson(
      'https://api.jup.ag/price/v3?ids=' + encodeURIComponent(mint),
      headers,
      90,
    ));
    const item = record(payload?.[mint]) ?? record(record(payload?.data)?.[mint]);
    if (!item) {
      return {
        state: 'no_data' as ProviderState,
        usdPrice: null,
        blockId: null,
        decimals: null,
        priceChange24h: null,
      };
    }
    return {
      state: finiteNumber(item.usdPrice) !== null ? 'ok' as ProviderState : 'no_data' as ProviderState,
      usdPrice: finiteNumber(item.usdPrice),
      blockId: finiteNumber(item.blockId),
      decimals: finiteNumber(item.decimals),
      priceChange24h: signedNumber(item.priceChange24h),
    };
  } catch {
    return {
      state: 'unavailable' as ProviderState,
      usdPrice: null,
      blockId: null,
      decimals: null,
      priceChange24h: null,
    };
  }
}

async function getDexScreenerMarket(mint: string) {
  try {
    const payload = await fetchJson(
      'https://api.dexscreener.com/token-pairs/v1/solana/' + encodeURIComponent(mint),
      undefined,
      60,
    );
    const pairs = Array.isArray(payload) ? payload.map(record).filter((item): item is JsonObject => Boolean(item)) : [];
    const candidates = pairs.filter((pair) => {
      const base = record(pair.baseToken);
      return safeText(pair.chainId, 24) === 'solana'
        && safeText(base?.address, 64) === mint;
    });
    candidates.sort((a, b) =>
      (finiteNumber(record(b.liquidity)?.usd) ?? 0) - (finiteNumber(record(a.liquidity)?.usd) ?? 0),
    );
    const pair = candidates[0];
    if (!pair) {
      return {
        state: 'no_data' as ProviderState,
        dexId: null,
        pairAddress: null,
        url: null,
        priceUsd: null,
        liquidityUsd: null,
        volume24hUsd: null,
        priceChange24h: null,
        buys24h: null,
        sells24h: null,
      };
    }
    const txns = record(pair.txns);
    const h24 = record(txns?.h24);
    return {
      state: 'ok' as ProviderState,
      dexId: safeText(pair.dexId, 60),
      pairAddress: safeText(pair.pairAddress, 64),
      url: typeof pair.url === 'string' && pair.url.startsWith('https://') ? pair.url : null,
      priceUsd: finiteNumber(pair.priceUsd),
      liquidityUsd: finiteNumber(record(pair.liquidity)?.usd),
      volume24hUsd: finiteNumber(record(pair.volume)?.h24),
      priceChange24h: signedNumber(record(pair.priceChange)?.h24),
      buys24h: finiteNumber(h24?.buys),
      sells24h: finiteNumber(h24?.sells),
    };
  } catch {
    return {
      state: 'unavailable' as ProviderState,
      dexId: null,
      pairAddress: null,
      url: null,
      priceUsd: null,
      liquidityUsd: null,
      volume24hUsd: null,
      priceChange24h: null,
      buys24h: null,
      sells24h: null,
    };
  }
}

async function getGeckoTerminalMarket(mint: string) {
  const empty = {
    state: 'no_data' as ProviderState,
    poolAddress: null as string | null,
    dexName: null as string | null,
    poolName: null as string | null,
    priceUsd: null as number | null,
    reserveUsd: null as number | null,
    volume24hUsd: null as number | null,
    candles: [] as MarketCandle[],
  };
  try {
    const tokenPools = record(await fetchJson(
      'https://api.geckoterminal.com/api/v2/networks/solana/tokens/' + encodeURIComponent(mint) + '/pools?page=1',
      { Accept: 'application/json;version=20230203' },
      90,
    ));
    const data = Array.isArray(tokenPools?.data)
      ? tokenPools.data.map(record).filter((item): item is JsonObject => Boolean(item))
      : [];
    const pools = data.map((item) => {
      const attributes = record(item.attributes) ?? {};
      const relationships = record(item.relationships);
      const dexData = record(record(relationships?.dex)?.data);
      const id = safeText(item.id, 140);
      const address = safeText(attributes.address, 64)
        ?? (id?.includes('_') ? id.slice(id.indexOf('_') + 1) : null);
      return {
        address,
        name: safeText(attributes.name, 120),
        dexName: safeText(dexData?.id, 60),
        reserveUsd: finiteNumber(attributes.reserve_in_usd),
        priceUsd: finiteNumber(attributes.base_token_price_usd),
        volume24hUsd: finiteNumber(record(attributes.volume_usd)?.h24),
      };
    }).filter((item) => item.address && item.reserveUsd !== null);
    pools.sort((a, b) => (b.reserveUsd ?? 0) - (a.reserveUsd ?? 0));
    const pool = pools[0];
    if (!pool?.address) return empty;

    const ohlcvPayload = record(await fetchJson(
      'https://api.geckoterminal.com/api/v2/networks/solana/pools/' + encodeURIComponent(pool.address)
        + '/ohlcv/minute?aggregate=1&limit=120&currency=usd',
      { Accept: 'application/json;version=20230203' },
      90,
    ));
    const ohlcvData = record(ohlcvPayload?.data);
    const attributes = record(ohlcvData?.attributes);
    const rows = Array.isArray(attributes?.ohlcv_list) ? attributes.ohlcv_list : [];
    const candles = rows.map((row): MarketCandle | null => {
      if (!Array.isArray(row) || row.length < 6) return null;
      const time = finiteNumber(row[0]);
      const open = finiteNumber(row[1]);
      const high = finiteNumber(row[2]);
      const low = finiteNumber(row[3]);
      const close = finiteNumber(row[4]);
      const volumeUsd = finiteNumber(row[5]);
      if (time === null || open === null || high === null || low === null || close === null || volumeUsd === null) return null;
      if (open <= 0 || high <= 0 || low <= 0 || close <= 0) return null;
      return { time, open, high, low, close, volumeUsd };
    }).filter((item): item is MarketCandle => item !== null).sort((a, b) => a.time - b.time);

    return {
      state: 'ok' as ProviderState,
      poolAddress: pool.address,
      dexName: pool.dexName,
      poolName: pool.name,
      priceUsd: pool.priceUsd,
      reserveUsd: pool.reserveUsd,
      volume24hUsd: pool.volume24hUsd,
      candles,
    };
  } catch {
    return { ...empty, state: 'unavailable' as ProviderState };
  }
}

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ mint: string }> },
) {
  const { mint } = await context.params;
  if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(mint)) {
    return NextResponse.json({
      state: 'invalid_mint',
      error: 'A valid Solana mint address is required.',
    }, { status: 400 });
  }

  try {
    new PublicKey(mint);
  } catch {
    return NextResponse.json({
      state: 'invalid_mint',
      error: 'The supplied mint is not a valid Solana public key.',
    }, { status: 400 });
  }

  // Market data is exposed only for the same verified WELP pool set as token
  // detail pages. External providers never decide whether a mint is a WELP launch.
  const verifiedResponse = await getVerifiedPoolDetail(request, context);
  if (!verifiedResponse.ok) {
    const detail = await verifiedResponse.json().catch(() => ({}));
    return NextResponse.json(detail, {
      status: verifiedResponse.status,
      headers: { 'Cache-Control': 'no-store' },
    });
  }
  const verified = record(await verifiedResponse.json());
  const pool = record(verified?.pool);
  if (!pool || safeText(pool?.baseMint, 64) !== mint || !safeText(pool?.poolAddress, 64)) {
    return NextResponse.json({
      state: 'unverified_pool',
      error: 'External market data is available only after WELP verifies this mint and its DBC pool on Solana.',
    }, { status: 404, headers: { 'Cache-Control': 'no-store' } });
  }

  const [jupiter, dexScreener, geckoTerminal] = await Promise.all([
    getJupiterPrice(mint),
    getDexScreenerMarket(mint),
    getGeckoTerminalMarket(mint),
  ]);

  return NextResponse.json({
    state: 'ok',
    mint,
    verifiedWelpPool: {
      address: safeText(pool.poolAddress, 64),
      migrated: pool.migrated === true,
    },
    updatedAt: new Date().toISOString(),
    sources: {
      jupiter: {
        name: 'Jupiter Price API v3',
        methodology: 'Last qualifying trade price returned by Jupiter; reference price only.',
        ...jupiter,
      },
      dexScreener: {
        name: 'DEX Screener',
        methodology: 'Highest-liquidity Solana pair returned for this mint; may be a separate DEX pool.',
        ...dexScreener,
      },
      geckoTerminal: {
        name: 'GeckoTerminal',
        methodology: 'Highest-reserve pool returned for this mint; OHLCV belongs to that external pool.',
        ...geckoTerminal,
      },
      stryke: {
        state: process.env.STRYKE_API_KEY?.trim() ? 'configured_not_integrated' : 'not_configured',
        message: process.env.STRYKE_API_KEY?.trim()
          ? 'A Stryke key is configured, but the exact Solana OHLCV endpoint has not been validated for this release.'
          : 'Optional provider. Add STRYKE_API_KEY only after selecting and validating the exact Stryke market-data endpoint.',
      },
    },
  }, {
    headers: { 'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=60' },
  });
}
