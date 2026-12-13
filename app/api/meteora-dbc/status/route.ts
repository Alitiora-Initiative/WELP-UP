import { NextResponse } from 'next/server';
import { getMeteoraDbcConfigSnapshot } from '@/lib/server/meteora-dbc';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  const snapshot = await getMeteoraDbcConfigSnapshot();
  const serializable = snapshot.ok
    ? { ...snapshot, config: { ...snapshot.config, migrationQuoteThresholdRaw: snapshot.config.migrationQuoteThresholdRaw.toString() } }
    : snapshot;

  return NextResponse.json({
    provider: 'Meteora Dynamic Bonding Curve',
    programId: 'dbcij3LWUppWqq96dh6gJWwBifmcGfLSB5D4DuSMaqN',
    poolAuthority: 'FhVo3mqL8PW5pH5U2CN4XE33DokiyZnUwuGpH2hmHLuM',
    mode: 'SDK transaction preparation with wallet signing gated',
    updatedAt: new Date().toISOString(),
    ...serializable,
  }, {
    status: snapshot.ok || snapshot.state === 'not_configured' ? 200 : 503,
    headers: { 'Cache-Control': 'no-store' },
  });
}
