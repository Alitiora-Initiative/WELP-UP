import { NextResponse } from 'next/server';
import { getLaunchpadConfigSnapshot } from '@/lib/server/launchpad-config';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  const snapshot = await getLaunchpadConfigSnapshot();
  const serializable = snapshot.ok
    ? {
        ...snapshot,
        config: {
          ...snapshot.config,
          migrationQuoteThresholdRaw: snapshot.config.migrationQuoteThresholdRaw.toString(),
        },
      }
    : snapshot;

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
