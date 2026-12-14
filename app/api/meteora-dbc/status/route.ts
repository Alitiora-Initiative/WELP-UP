import { NextResponse } from 'next/server';
import { getLaunchpadConfigSnapshot } from '@/lib/server/launchpad-config';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  const snapshot = await getLaunchpadConfigSnapshot();
  const summary = snapshot.ok
    ? {
        ok: true,
        state: 'ready',
        address: snapshot.address,
        partnerFeeClaimer: snapshot.partnerFeeClaimer,
        config: {
          quoteMint: snapshot.config.quoteMint,
          feeClaimer: snapshot.config.feeClaimer,
          migrationOption: snapshot.config.migrationOption,
          migrationFeeOption: snapshot.config.migrationFeeOption,
          tokenType: snapshot.config.tokenType,
          tokenDecimals: snapshot.config.tokenDecimals,
          fixedTokenSupplyFlag: snapshot.config.fixedTokenSupplyFlag,
          creatorTradingFeePercentage: snapshot.config.creatorTradingFeePercentage,
          migrationQuoteThresholdSol: snapshot.migrationQuoteThresholdSol,
          initialVirtualMarketCapSol: snapshot.initialVirtualMarketCapSol,
          graduationMarketCapSol: snapshot.graduationMarketCapSol,
          poolCreationFeeSol: '0.01',
          feeSchedule: {
            mode: snapshot.config.baseFee.mode,
            startFeeNumerator: snapshot.config.baseFee.cliffFeeNumerator.toString(),
            periods: snapshot.config.baseFee.numberOfPeriods,
            periodFrequencySlots: snapshot.config.baseFee.periodFrequency.toString(),
            reductionFactor: snapshot.config.baseFee.reductionFactor.toString(),
          },
        },
        launchTransactionsEnabled: false,
        blockers: snapshot.blockers,
      }
    : {
        ok: false,
        state: snapshot.state,
        error: snapshot.error,
        address: snapshot.address,
        partnerFeeClaimer: snapshot.partnerFeeClaimer,
        launchTransactionsEnabled: false,
        blockers: snapshot.blockers,
      };

  return NextResponse.json({
    provider: 'Meteora Dynamic Bonding Curve',
    mode: 'Helius-backed read-only discovery with wallet transactions release-gated',
    updatedAt: new Date().toISOString(),
    ...summary,
  }, {
    status: snapshot.ok || snapshot.state === 'not_configured' ? 200 : 503,
    headers: { 'Cache-Control': 'public, s-maxage=5, stale-while-revalidate=10' },
  });
}
