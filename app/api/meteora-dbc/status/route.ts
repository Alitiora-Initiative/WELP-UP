import { NextResponse } from 'next/server';
import { getLaunchpadConfigSnapshot } from '@/lib/server/launchpad-config';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  const snapshot = await getLaunchpadConfigSnapshot();
  const serializable = JSON.parse(JSON.stringify(snapshot, (_key, value) =>
    typeof value === 'bigint' ? value.toString() : value,
  ));

  return NextResponse.json({
    provider: 'Meteora Dynamic Bonding Curve',
    mode: 'Helius-backed read-only discovery with wallet transactions release-gated',
    updatedAt: new Date().toISOString(),
    ...serializable,
  }, {
    status: snapshot.ok || snapshot.state === 'not_configured' ? 200 : 503,
    headers: { 'Cache-Control': 'public, s-maxage=5, stale-while-revalidate=10' },
  });
}
