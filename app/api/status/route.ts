import { NextResponse } from 'next/server';
import { discoverWelpLaunchpadConfigs, type LaunchpadConfigSnapshot } from '@/lib/server/launchpad-config';
import { ACTIVE_CLUSTER, MAINNET_CREATOR_LAUNCHES_ENABLED, PARTNER_FEE_CLAIMER } from '@/src/config/launchpad';
import { isHeliusCredentialConfigured, isLaunchpadRpcConfigured } from '@/lib/server/launchpad-rpc';
import { getSolUsd } from '@/lib/server/sol-usd';
import { MAINNET_PARTNER_INITIALIZATION_HISTORY } from '@/src/config/mainnet-initialization-history';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  const [snapshots, solUsd] = await Promise.all([
    discoverWelpLaunchpadConfigs(),
    getSolUsd(),
  ]);
  const ready = snapshots.filter((snapshot) => snapshot.ok);
  // One public status row per shared tier: a discovered, SDK-verified account
  // wins over the intentionally empty environment placeholder.
  const isPartnerOwnedSnapshot = (snapshot: LaunchpadConfigSnapshot) =>
    snapshot.ok
      ? snapshot.config.leftoverReceiver === PARTNER_FEE_CLAIMER
      : snapshot.leftoverReceiver === PARTNER_FEE_CLAIMER;
  const tierSnapshots = (['blitz', 'titan'] as const)
    .map((tier) => snapshots.find((snapshot) => snapshot.tier === tier && snapshot.ok && isPartnerOwnedSnapshot(snapshot))
      ?? snapshots.find((snapshot) => snapshot.tier === tier && !snapshot.ok && isPartnerOwnedSnapshot(snapshot))
      ?? snapshots.find((snapshot) => snapshot.tier === tier && !snapshot.ok && snapshot.state === 'not_configured')
      ?? snapshots.find((snapshot) => snapshot.tier === tier && !snapshot.ok && snapshot.state === 'rpc_unavailable'))
    .filter((snapshot): snapshot is LaunchpadConfigSnapshot => snapshot !== undefined);
  const verifiedSharedTierCount = tierSnapshots.filter((snapshot) =>
    snapshot.ok && snapshot.config.leftoverReceiver === PARTNER_FEE_CLAIMER,
  ).length;
  const additionalCreatorOwnedConfigCount = ready.filter((snapshot) =>
    snapshot.config.leftoverReceiver !== PARTNER_FEE_CLAIMER,
  ).length;
  const isMainnet = ACTIVE_CLUSTER === 'mainnet-beta';
  // The protected CLI deployment injects the exact reviewed commit SHA at
  // build time. Prefer it over VERCEL_GIT_COMMIT_SHA, which can describe the
  // previously linked Git deployment context during source-upload deploys.
  const releaseSha = process.env.NEXT_PUBLIC_WELP_RELEASE_SHA?.trim()
    || process.env.VERCEL_GIT_COMMIT_SHA?.trim()
    || null;
  const heliusConfigured = isHeliusCredentialConfigured();
  const rpcAvailable = isLaunchpadRpcConfigured();
  const checks = [
    {
      name: 'Solana RPC',
      state: rpcAvailable ? 'Available' : 'Not configured',
      detail: !heliusConfigured
        ? ACTIVE_CLUSTER === 'mainnet-beta'
          ? 'Using the official public Solana Mainnet RPC fallback. No server-side Helius credential was detected; this fallback is intended for basic read-only telemetry.'
          : 'Devnet is using the public Solana RPC fallback. No server-side Helius credential was detected.'
        : 'A server-side Helius credential is present. The credential value is never returned.',
    },
    {
      name: 'Helius webhook receiver',
      state: process.env.HELIUS_WEBHOOK_AUTH_TOKEN?.trim() ? 'Receiver secured · Dashboard registration pending' : 'Not configured',
      detail: process.env.HELIUS_WEBHOOK_AUTH_TOKEN?.trim()
        ? 'The Raw transaction receiver is protected by a dedicated Authorization header secret and can invalidate the pool-feed cache. A Helius Dashboard webhook must still be created and test-delivered before this integration is operational.'
        : 'No webhook delivery authentication secret is configured. The Helius Dashboard webhook must not be created until the receiver is protected and deployed.',
    },
    {
      name: 'Mainnet Helius RPC capacity',
      state: heliusConfigured ? 'Configured' : 'Optional fallback active',
      detail: heliusConfigured
        ? 'A server-side Helius credential is present for server-side discovery and the Admin RPC relay. Creator browser launch transactions currently use the official public Solana Mainnet RPC; this Helius status does not guarantee browser-RPC throughput. The credential value is never returned.'
        : 'Basic Mainnet reads use the official Solana public RPC. Add HELIUS_API_KEY or HELIUS_RPC_URL for higher production throughput.',
    },
    ...tierSnapshots.map((snapshot) => {
      const receipt = snapshot.tier === 'blitz'
        ? MAINNET_PARTNER_INITIALIZATION_HISTORY.blitz
        : MAINNET_PARTNER_INITIALIZATION_HISTORY.titan;
      return {
        name: 'Meteora DBC ' + snapshot.tier.toUpperCase() + ' PoolConfig',
        state: snapshot.ok ? 'Verified · initialized' : snapshot.state === 'not_configured' ? 'Not configured' : 'Unavailable',
        detail: snapshot.ok
          ? snapshot.address + ' · Initialized ' + receipt.initializedAtNairobi + ' · ' +
            snapshot.initialVirtualMarketCapSol + ' SOL initial FDV; ' +
            snapshot.graduationMarketCapSol + ' SOL graduation FDV; ' +
            snapshot.migrationQuoteThresholdSol + ' SOL quote reserve; ' +
            snapshot.config.tokenDecimals + ' base decimals. Live account owner, immutable profile and SDK parameters verified.'
          : snapshot.error,
        ...(snapshot.ok ? {
          transactionUrl: 'https://explorer.solana.com/tx/' + receipt.signature + '?cluster=mainnet-beta',
          configAddress: snapshot.address,
        } : {}),
      };
    }),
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
      state: isMainnet ? (MAINNET_CREATOR_LAUNCHES_ENABLED ? 'Creator launch path enabled · live device check pending' : 'Mainnet creator launches disabled') : 'Devnet only',
      detail: isMainnet
        ? 'Creator-owned Mainnet PoolConfig setup and atomic DBC pool + first-buy launches are enabled in code after a fresh quote, transaction simulation, exact wallet-message integrity checks, explicit wallet approval, confirmation and on-chain pool/mint read-back. The partner-owned Blitz and Titan configs are already initialized and their setup is permanently closed. A successful real-device creator Mainnet launch has not yet been recorded. Mainnet swaps, DBC fee claims and DAMM v2 migration remain disabled.'
        : 'Devnet creator config/pool creation, DBC buys/sells and eligible fee claims require explicit approval from the matching connected Devnet wallet.',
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
    tradingEnabled: false,
    creatorLaunchesEnabled: isMainnet && MAINNET_CREATOR_LAUNCHES_ENABLED,
    creatorLaunchesEndToEndVerified: false,
    mainnetConfigInitializationEnabled: false,
    mainnetPartnerConfigsImmutable: isMainnet && verifiedSharedTierCount === 2,
    releaseSha,
    overall: unavailable
      ? 'Some launchpad services unavailable'
      : isMainnet
        ? 'Mainnet infrastructure checks complete; ' + verifiedSharedTierCount + ' of 2 shared partner Blitz/Titan PoolConfigs are live-verified and permanently closed to reinitialization; creator launches are enabled in code; swaps, fee claims and DAMM v2 migration remain disabled'
        : 'Devnet launchpad configuration checks complete',
    tiers: tierSnapshots.map((snapshot) => snapshot.ok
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
    sharedPartnerConfigCount: verifiedSharedTierCount,
    additionalCreatorOwnedConfigCount,
    sharedPartnerConfigs: tierSnapshots.map((snapshot) => snapshot.ok
      ? { tier: snapshot.tier, state: 'initialized', address: snapshot.address, feeClaimer: snapshot.partnerFeeClaimer, initializedAt: snapshot.tier === 'blitz' ? MAINNET_PARTNER_INITIALIZATION_HISTORY.blitz.initializedAtUtc : MAINNET_PARTNER_INITIALIZATION_HISTORY.titan.initializedAtUtc, signature: snapshot.tier === 'blitz' ? MAINNET_PARTNER_INITIALIZATION_HISTORY.blitz.signature : MAINNET_PARTNER_INITIALIZATION_HISTORY.titan.signature }
      : { tier: snapshot.tier, state: snapshot.state, address: snapshot.address, error: snapshot.error }),
    checks,
    updatedAt: new Date().toISOString(),
  }, { headers: { 'Cache-Control': 'private, no-store, max-age=0, must-revalidate' } });
}
