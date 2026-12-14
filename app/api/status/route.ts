import { NextResponse } from 'next/server';
import { discoverWelpLaunchpadConfigs } from '@/lib/server/launchpad-config';
import { ACTIVE_CLUSTER } from '@/src/config/launchpad';
import { isHeliusCredentialConfigured, isLaunchpadRpcConfigured } from '@/lib/server/launchpad-rpc';
import { getSolUsd } from '@/lib/server/sol-usd';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  const [snapshots, solUsd] = await Promise.all([
    discoverWelpLaunchpadConfigs(),
    getSolUsd(),
  ]);
  const ready = snapshots.filter((snapshot) => snapshot.ok);
  const heliusConfigured = isHeliusCredentialConfigured();
  const rpcAvailable = isLaunchpadRpcConfigured();
  const checks = [
    {
      name: 'Solana RPC',
      state: rpcAvailable ? 'Available' : 'Not configured',
      detail: ACTIVE_CLUSTER === 'devnet' && !heliusConfigured
        ? 'Devnet is using the public Solana RPC fallback. No server-side Helius credential was detected.'
        : heliusConfigured
          ? 'A server-side Helius credential is present. The credential value is never returned.'
          : 'The selected cluster has no usable server-side RPC credential.',
    },
    {
      name: 'Mainnet RPC credentials',
      state: heliusConfigured ? 'Configured' : 'Not configured',
      detail: heliusConfigured
        ? 'A server-side Helius credential is present for Mainnet RPC. Mainnet remains disabled until its separate release gates pass.'
        : 'Add the existing HELIUS_API_KEY or HELIUS_RPC_URL as a Production secret before enabling server-side Mainnet reads.',
    },
    ...snapshots.map((snapshot) => ({
      name: 'Meteora DBC ' + snapshot.tier.toUpperCase() + ' PoolConfig',
      state: snapshot.ok ? 'Verified' : snapshot.state === 'not_configured' ? 'Not configured' : 'Unavailable',
      detail: snapshot.ok
        ? snapshot.initialVirtualMarketCapSol + ' SOL initial FDV; ' +
          snapshot.graduationMarketCapSol + ' SOL graduation FDV; ' +
          snapshot.migrationQuoteThresholdSol + ' SOL quote reserve; ' +
          snapshot.config.tokenDecimals + ' base decimals. This specific immutable config was checked against the SDK.'
        : snapshot.error,
    })),
    {
      name: 'Pinata metadata',
      state: process.env.PINATA_JWT?.trim() ? 'Configured' : 'Not configured',
      detail: process.env.PINATA_JWT?.trim()
        ? 'Existing server-only PINATA_JWT credential detected.'
        : 'Set the existing PINATA_JWT secret to enable metadata pinning.',
    },
    {
      name: 'SOL/USD price',
      state: solUsd === null ? 'Unavailable' : 'Operational',
      detail: solUsd === null ? 'A valid SOL/USD reference price is not currently available.' : 'Public SOL/USD reference price is available.',
    },
    {
      name: 'Wallet transactions',
      state: 'Devnet only',
      detail: 'Creator config/pool creation, DBC buys/sells and eligible fee claims require explicit approval from the matching connected Devnet wallet. Mainnet signing remains disabled.',
    },
    {
      name: 'DAMM v2 migration and LP lock',
      state: 'Not submitted / unverified',
      detail: 'Migration transactions are build-checked only. Position NFTs, escrow accounts and permanent lock conditions still require a separate Devnet migration test.',
    },
  ];
  const unavailable = checks.some((item) => item.state === 'Unavailable');
  return NextResponse.json({
    provider: 'Meteora Dynamic Bonding Curve',
    cluster: ACTIVE_CLUSTER,
    mainnetEnabled: false,
    overall: unavailable ? 'Some launchpad services unavailable' : 'Devnet launchpad configuration checks complete',
    tiers: snapshots.map((snapshot) => snapshot.ok
      ? {
          tier: snapshot.tier,
          state: snapshot.state,
          address: snapshot.address,
          partnerFeeClaimer: snapshot.partnerFeeClaimer,
          initialVirtualMarketCapSol: snapshot.initialVirtualMarketCapSol,
          graduationMarketCapSol: snapshot.graduationMarketCapSol,
          migrationQuoteThresholdSol: snapshot.migrationQuoteThresholdSol,
          tokenDecimals: snapshot.config.tokenDecimals,
          totalTokenSupplyRaw: snapshot.config.preMigrationTokenSupplyRaw.toString(),
        }
      : {
          tier: snapshot.tier,
          state: snapshot.state,
          address: snapshot.address,
          error: snapshot.error,
        }),
    verifiedConfigCount: ready.length,
    checks,
    updatedAt: new Date().toISOString(),
  }, { headers: { 'Cache-Control': 'public, s-maxage=15, stale-while-revalidate=45' } });
}
