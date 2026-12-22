import { PublicKey } from '@solana/web3.js';
import { NextRequest, NextResponse } from 'next/server';
import { discoverWelpLaunchpadConfigState } from '@/lib/server/launchpad-config';
import { PARTNER_FEE_CLAIMER } from '@/src/config/launchpad';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const revalidate = 0;

const MAX_CREATOR_CONFIGS = 50;

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ creator: string }> },
) {
  const { creator } = await context.params;
  try {
    new PublicKey(creator);
  } catch {
    return NextResponse.json(
      { state: 'invalid_creator', error: 'A valid Solana creator public key is required.', configs: [] },
      { status: 400, headers: { 'Cache-Control': 'no-store' } },
    );
  }

  try {
    const discovery = await discoverWelpLaunchpadConfigState();
    if (!discovery.discoveryComplete) return NextResponse.json({ state: 'rpc_unavailable', error: 'PoolConfig discovery is incomplete.', discoveryComplete: false, configs: [] }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
    const snapshots = discovery.snapshots;
    const configs = snapshots
      .filter((snapshot) => snapshot.ok)
      .filter((snapshot) => snapshot.partnerFeeClaimer === PARTNER_FEE_CLAIMER)
      .filter((snapshot) => snapshot.config.leftoverReceiver === creator)
      .slice(0, MAX_CREATOR_CONFIGS)
      .map((snapshot) => ({
        address: snapshot.address,
        tier: snapshot.tier,
        leftoverReceiver: snapshot.config.leftoverReceiver,
        tokenDecimals: snapshot.config.tokenDecimals,
        preMigrationTokenSupplyRaw: snapshot.config.preMigrationTokenSupplyRaw.toString(),
        postMigrationTokenSupplyRaw: snapshot.config.postMigrationTokenSupplyRaw.toString(),
        cliffFeeNumerator: snapshot.config.baseFee.cliffFeeNumerator.toString(),
        numberOfPeriods: snapshot.config.baseFee.numberOfPeriods,
        periodFrequency: snapshot.config.baseFee.periodFrequency.toString(),
        reductionFactor: snapshot.config.baseFee.reductionFactor.toString(),
        feeMode: snapshot.config.baseFee.mode,
        activationType: snapshot.config.activationType,
        enableFirstSwapWithMinFee: snapshot.config.enableFirstSwapWithMinFee,
      }));

    return NextResponse.json(
      { state: 'verified', creator, configs, total: configs.length },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return NextResponse.json(
      {
        state: 'rpc_unavailable',
        creator,
        configs: [],
        error: error instanceof Error ? error.message : 'Creator PoolConfig discovery failed.',
      },
      { status: 503, headers: { 'Cache-Control': 'no-store' } },
    );
  }
}
