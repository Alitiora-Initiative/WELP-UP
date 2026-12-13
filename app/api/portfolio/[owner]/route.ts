import { Buffer } from 'node:buffer';
import { NextRequest, NextResponse } from 'next/server';
import {
  decodeBase58,
  decodeMeteoraPoolTelemetry,
  METEORA_DBC_PROGRAM_ID,
  METEORA_DBC_VIRTUAL_POOL_CONFIG_OFFSET,
  METEORA_DBC_VIRTUAL_POOL_DATA_SIZE,
} from '@/lib/meteora-dbc';
import { formatBaseUnits } from '@/lib/launchpad-economics';
import { getLaunchpadConfigSnapshot } from '@/lib/server/launchpad-config';
import { launchpadRpc, LaunchpadRpcError } from '@/lib/server/launchpad-rpc';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const revalidate = 5;

const TOKEN_PROGRAM_ID = 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA';
const TOKEN_2022_PROGRAM_ID = 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb';
const WSOL_MINT = 'So11111111111111111111111111111111111111112';
const SOL_PRICE_URL = 'https://lite-api.jup.ag/price/v3?ids=' + WSOL_MINT;

type TokenAccount = {
  pubkey: string;
  account: {
    data: {
      parsed?: {
        info?: {
          mint?: string;
          owner?: string;
          tokenAmount?: { amount?: string; decimals?: number };
        };
      };
    };
  };
};

type ProgramAccount = { pubkey: string; account: { owner: string; executable: boolean; data: [string, string] } };

function validOwner(owner: string) {
  const bytes = decodeBase58(owner);
  return Boolean(bytes && bytes.length === 32);
}

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ owner: string }> },
) {
  const { owner } = await context.params;
  if (!validOwner(owner)) return NextResponse.json({ error: 'A valid Solana public key is required.' }, { status: 400 });

  const snapshot = await getLaunchpadConfigSnapshot();
  if (!snapshot.ok) {
    return NextResponse.json({
      state: snapshot.state,
      error: snapshot.error,
      owner,
      sol: null,
      tokens: [],
      launchTransactionsEnabled: false,
    }, { status: snapshot.state === 'not_configured' ? 200 : 503, headers: { 'Cache-Control': 'no-store' } });
  }

  try {
    const [balance, standardAccounts, token2022Accounts, pools, solPriceResponse] = await Promise.all([
      launchpadRpc<{ value: number }>('getBalance', [owner, { commitment: 'confirmed' }]),
      launchpadRpc<{ value: TokenAccount[] }>('getTokenAccountsByOwner', [
        owner,
        { programId: TOKEN_PROGRAM_ID },
        { commitment: 'confirmed', encoding: 'jsonParsed' },
      ]),
      launchpadRpc<{ value: TokenAccount[] }>('getTokenAccountsByOwner', [
        owner,
        { programId: TOKEN_2022_PROGRAM_ID },
        { commitment: 'confirmed', encoding: 'jsonParsed' },
      ]),
      launchpadRpc<ProgramAccount[]>('getProgramAccounts', [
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
      fetch(SOL_PRICE_URL, { cache: 'no-store', signal: AbortSignal.timeout(5_000) }).catch(() => null),
    ]);

    let solUsd: number | null = null;
    if (solPriceResponse?.ok) {
      const priceData = await solPriceResponse.json().catch(() => null) as Record<string, { usdPrice?: number | string }> | null;
      const raw = Number(priceData?.[WSOL_MINT]?.usdPrice);
      solUsd = Number.isFinite(raw) && raw > 0 ? raw : null;
    }

    const poolByMint = new Map<string, { priceSol: string | null; migrated: boolean }>();
    for (const entry of pools) {
      if (entry.account.executable) continue;
      const pool = decodeMeteoraPoolTelemetry(
        entry.pubkey,
        entry.account.owner,
        new Uint8Array(Buffer.from(entry.account.data[0], 'base64')),
        snapshot.address,
        snapshot.config.migrationQuoteThresholdRaw,
        snapshot.config.tokenDecimals,
      );
      if (pool && !poolByMint.has(pool.baseMint)) {
        poolByMint.set(pool.baseMint, { priceSol: pool.migrated ? null : pool.spotPriceQuotePerToken, migrated: pool.migrated });
      }
    }

    const tokenAccounts = [...standardAccounts.value, ...token2022Accounts.value];
    const deduped = new Map<string, { mint: string; amountRaw: bigint; decimals: number }>();
    for (const entry of tokenAccounts) {
      const info = entry.account.data.parsed?.info;
      if (!info?.mint || !info.tokenAmount?.amount) continue;
      if (!poolByMint.has(info.mint)) continue;
      const amountRaw = BigInt(info.tokenAmount.amount);
      const key = info.mint;
      const current = deduped.get(key);
      deduped.set(key, {
        mint: key,
        amountRaw: (current?.amountRaw ?? 0n) + amountRaw,
        decimals: info.tokenAmount.decimals ?? current?.decimals ?? 0,
      });
    }

    const tokens = [...deduped.values()].map((token) => {
      const pool = poolByMint.get(token.mint);
      const amountTokens = formatBaseUnits(token.amountRaw, token.decimals);
      const amountNumber = Number(amountTokens);
      const priceSol = pool?.priceSol ?? null;
      const priceUsd = priceSol !== null && solUsd !== null ? Number(priceSol) * solUsd : null;
      const valueUsd = priceUsd !== null && Number.isFinite(priceUsd) && Number.isFinite(amountNumber)
        ? priceUsd * amountNumber : null;
      return {
        mint: token.mint,
        amountRaw: token.amountRaw.toString(),
        decimals: token.decimals,
        amountTokens,
        spotPriceSol: priceSol,
        priceUsd,
        valueUsd,
        graduated: Boolean(pool?.migrated),
      };
    });

    return NextResponse.json({
      state: 'operational',
      owner,
      sol: {
        lamports: String(balance.value),
        amount: formatBaseUnits(BigInt(balance.value), 9),
        priceUsd: solUsd,
        valueUsd: solUsd === null ? null : Number(formatBaseUnits(BigInt(balance.value), 9)) * solUsd,
      },
      tokens,
      launchTransactionsEnabled: false,
      updatedAt: new Date().toISOString(),
    }, { headers: { 'Cache-Control': 'public, s-maxage=5, stale-while-revalidate=10' } });
  } catch (error) {
    const message = error instanceof LaunchpadRpcError ? error.message : error instanceof Error ? error.message : 'Wallet launchpad balances are unavailable.';
    return NextResponse.json({ state: 'rpc_unavailable', owner, error: message, tokens: [] }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
  }
}
