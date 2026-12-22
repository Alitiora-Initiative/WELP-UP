import { Buffer } from 'node:buffer';
import { NextRequest, NextResponse } from 'next/server';
import {
  decodeBase58,
  decodeMeteoraPoolTelemetry,
  METEORA_DBC_PROGRAM_ID,
  METEORA_DBC_VIRTUAL_POOL_CONFIG_OFFSET,
  METEORA_DBC_VIRTUAL_POOL_DATA_SIZE,
} from '@/lib/meteora-dbc';
import { formatRawUnits } from '@/lib/launchpad-economics';
import { discoverWelpLaunchpadConfigState } from '@/lib/server/launchpad-config';
import { launchpadRpc, LaunchpadRpcError } from '@/lib/server/launchpad-rpc';
import { getSolUsd } from '@/lib/server/sol-usd';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const revalidate = 5;

const TOKEN_PROGRAM_ID = 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA';
const TOKEN_2022_PROGRAM_ID = 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb';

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

  const discovery = await discoverWelpLaunchpadConfigState();
  const snapshots = discovery.snapshots;
  if (!discovery.discoveryComplete) return NextResponse.json({ state: 'rpc_unavailable', error: 'PoolConfig discovery is incomplete.', discoveryComplete: false, owner, sol: null, tokens: [], launchTransactionsEnabled: false }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
  const ready = snapshots.filter(
    (snapshot): snapshot is Extract<import('@/lib/server/launchpad-config').LaunchpadConfigSnapshot, { ok: true }> => snapshot.ok,
  );
  if (!ready.length) {
    const firstError = snapshots.find((snapshot) => !snapshot.ok);
    return NextResponse.json({
      state: firstError?.state ?? 'not_configured',
      error: firstError && !firstError.ok ? firstError.error : 'No verified WELP launch tier is configured.',
      owner,
      sol: null,
      tokens: [],
      launchTransactionsEnabled: false,
    }, { status: snapshots.every((snapshot) => snapshot.state === 'not_configured') ? 200 : 503, headers: { 'Cache-Control': 'no-store' } });
  }

  try {
    const [balance, standardAccounts, token2022Accounts, scans, solUsd] = await Promise.all([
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
      Promise.all(ready.map(async (snapshot) => {
        try {
          const pools = await launchpadRpc<ProgramAccount[]>('getProgramAccounts', [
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
          ], 15_000);
          return { snapshot, pools, error: null as string | null };
        } catch (error) {
          return {
            snapshot,
            pools: [] as ProgramAccount[],
            error: error instanceof LaunchpadRpcError ? error.message : error instanceof Error ? error.message : 'Pool scan failed.',
          };
        }
      })),
      getSolUsd(),
    ]);

    const poolByMint = new Map<string, { priceSol: string | null; migrated: boolean; decimals: number; tier: 'blitz' | 'titan' }>();
    for (const scan of scans) {
      for (const entry of scan.pools) {
        if (entry.account.executable) continue;
        const pool = decodeMeteoraPoolTelemetry(
          entry.pubkey,
          entry.account.owner,
          new Uint8Array(Buffer.from(entry.account.data[0], 'base64')),
          scan.snapshot.address,
          scan.snapshot.config.migrationQuoteThresholdRaw,
          scan.snapshot.config.tokenDecimals,
        );
        if (pool && pool.creator === scan.snapshot.config.leftoverReceiver && !poolByMint.has(pool.baseMint)) {
          poolByMint.set(pool.baseMint, {
            priceSol: pool.migrated ? null : pool.spotPriceQuotePerToken,
            migrated: pool.migrated,
            decimals: scan.snapshot.config.tokenDecimals,
            tier: scan.snapshot.tier,
          });
        }
      }
    }

    const tokenAccounts = [...standardAccounts.value, ...token2022Accounts.value];
    const deduped = new Map<string, { mint: string; amountRaw: bigint; decimals: number }>();
    for (const entry of tokenAccounts) {
      const info = entry.account.data.parsed?.info;
      if (!info?.mint || !info.tokenAmount?.amount) continue;
      if (!poolByMint.has(info.mint)) continue;
      const amountRaw = BigInt(info.tokenAmount.amount);
      const current = deduped.get(info.mint);
      deduped.set(info.mint, {
        mint: info.mint,
        amountRaw: (current?.amountRaw ?? 0n) + amountRaw,
        decimals: info.tokenAmount.decimals ?? current?.decimals ?? 0,
      });
    }

    const tokens = [...deduped.values()].map((token) => {
      const pool = poolByMint.get(token.mint);
      const amountTokens = formatRawUnits(token.amountRaw, token.decimals);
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
        launchTier: pool?.tier ?? null,
        spotPriceSol: priceSol,
        priceUsd,
        valueUsd,
        graduated: Boolean(pool?.migrated),
      };
    });

    const scanErrors = scans.filter((scan) => scan.error).map((scan) => ({ tier: scan.snapshot.tier, error: scan.error }));
    return NextResponse.json({
      state: scanErrors.length ? 'partial' : 'operational',
      owner,
      sol: {
        lamports: String(balance.value),
        amount: formatRawUnits(BigInt(balance.value), 9),
        priceUsd: solUsd,
        valueUsd: solUsd === null ? null : Number(formatRawUnits(BigInt(balance.value), 9)) * solUsd,
      },
      tokens,
      launchpadTiers: ready.map((snapshot) => ({
        tier: snapshot.tier,
        configAddress: snapshot.address,
        graduationMarketCapSol: snapshot.graduationMarketCapSol,
      })),
      scanErrors,
      launchTransactionsEnabled: false,
      updatedAt: new Date().toISOString(),
    }, { headers: { 'Cache-Control': 'public, s-maxage=5, stale-while-revalidate=10' } });
  } catch (error) {
    const message = error instanceof LaunchpadRpcError ? error.message : error instanceof Error ? error.message : 'Wallet launchpad balances are unavailable.';
    return NextResponse.json({ state: 'rpc_unavailable', owner, error: message, tokens: [] }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
  }
}
