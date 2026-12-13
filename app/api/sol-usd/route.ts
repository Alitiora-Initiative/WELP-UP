import { NextResponse } from 'next/server';
import { getSolUsd } from '@/lib/server/sol-usd';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  const priceUsd = await getSolUsd();
  return NextResponse.json({
    state: priceUsd === null ? 'unavailable' : 'ready',
    priceUsd,
    updatedAt: new Date().toISOString(),
    source: 'DexScreener WSOL liquidity-weighted pair selection',
  }, {
    headers: { 'Cache-Control': 'public, s-maxage=15, stale-while-revalidate=15' },
  });
}
