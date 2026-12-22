import { NextResponse } from 'next/server';
import { discoverWelpLaunchpadConfigs, type LaunchpadConfigSnapshot } from '@/lib/server/launchpad-config';
import {
  ACTIVE_CLUSTER,
  MAINNET_CREATOR_LAUNCHES_ENABLED,
  MAINNET_DBC_BUYS_ENABLED,
  MAINNET_DBC_SELLS_ENABLED,
  MAINNET_DBC_FEE_CLAIMS_ENABLED,
  MAINNET_DBC_CREATOR_FEE_CLAIMS_ENABLED,
  MAINNET_DBC_FEE_CLAIMS_PILOT_ENABLED,
  PARTNER_FEE_CLAIMER,
} from '@/src/config/launchpad';
import { isHeliusCredentialConfigured, isLaunchpadRpcConfigured } from '@/lib/server/launchpad-rpc';
import { getSolUsd } from '@/lib/server/sol-usd';
import { MAINNET_PARTNER_INITIALIZATION_HISTORY } from '@/src/config/mainnet-initialization-history';
import devnetCertificationArchive from '@/public/launchpad/devnet-certifications.json';
import { assessWelpMigrationPolicy, METEORA_DBC_KEEPER_DOCS_URL, METEORA_MAINNET_WSOL_KEEPER_THRESHOLD_LAMPORTS, METEORA_MANUAL_MIGRATOR_URL } from '@/lib/launchpad/meteora-migration-policy';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// Historical receipt for the first Mainnet creator launch. This legacy launch
// included a creator purchase; new WELP launches create the pool without one.
// On-chain history is immutable and must be preserved rather than rewritten.
const FIRST_MAINNET_CREATOR_LAUNCH = {
  recordedAt: '2026-12-18',
  tokenName: 'Welpup.fun',
  ticker: 'WLP',
  signature: '2Ksaf8Fq22Nrb87hhTrGUeizAkDPuxUBk3ACvJLwVczXZB6FbcBWGGrjTngnK2sEy2N81zZKUMikB7d3krAp1bzE',
  mint: 'HRbYTAP3ErbZ4fCjoafYS3bEUeyeiU31Jm82xmxeMARj',
  pool: 'Hd1Svypn4tzvU5QFhKiGmjWNWn9VUEsMZjZ5P9mxKpaQ',
  creatorPoolConfig: 'BuAnjJuYtZxxEgCdZDnVf94CxKi93m4bWKJpYtHYV3Nu',
  wallet: PARTNER_FEE_CLAIMER,
  tokenSupply: '20000000',
  tokenDecimals: 6,
  legacyBundledPurchaseSol: '0.000123000',
  legacyTokenOutput: '133.996229',
  actualNetWalletDebitSol: '0.026251200',
  networkFeeSol: '0.000010000',
  permanentAccountRentSol: '0.006118200',
  welpPoolCreationFeeSol: '0.010000000',
  metaplexMetadataCreationFeeSol: '0.010000000',
  quoteOutcome: 'finalized',
};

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
  const latestDevnetMigration = [...devnetCertificationArchive.forcedMigrationTests]
    .filter((record) => record.status === 'passed' && record.network === 'devnet' && record.migrationSubmitted === true)
    .sort((a, b) => Date.parse(b.checkedAt) - Date.parse(a.checkedAt))[0];
  const devnetMigrationVerified = Boolean(
    latestDevnetMigration?.permanentLockVerified === true
    && latestDevnetMigration.dammV2.poolExists === true
    && latestDevnetMigration.dammV2.permanentLockObserved === true
    && latestDevnetMigration.dammV2.positionCount > 0
    && latestDevnetMigration.dammV2.unlockedLiquidity === '0'
    && latestDevnetMigration.dammV2.vestedLiquidity === '0',
  );
  const migrationProfiles = ready.map((snapshot) => ({
    tier: snapshot.tier,
    configAddress: snapshot.address,
    policy: assessWelpMigrationPolicy({
      cluster: ACTIVE_CLUSTER,
      migrationOption: snapshot.config.migrationOption,
      quoteMint: snapshot.config.quoteMint,
      migrationQuoteThresholdLamports: snapshot.config.migrationQuoteThresholdRaw,
      partnerPermanentLockedLiquidityPercentage: snapshot.config.partnerPermanentLockedLiquidityPercentage,
      creatorPermanentLockedLiquidityPercentage: snapshot.config.creatorPermanentLockedLiquidityPercentage,
      partnerLiquidityPercentage: snapshot.config.partnerLiquidityPercentage,
      creatorLiquidityPercentage: snapshot.config.creatorLiquidityPercentage,
      partnerVestingPercentage: snapshot.config.partnerLiquidityVesting.vestingPercentage,
      creatorVestingPercentage: snapshot.config.creatorLiquidityVesting.vestingPercentage,
    }),
  }));
  const allVerifiedConfigsTargetDammV2 = migrationProfiles.length > 0
    && migrationProfiles.every((profile) => profile.policy.onChainMigrationConfigured);
  const mainnetMigrationPolicy = {
    cluster: ACTIVE_CLUSTER,
    publishedWsolKeeperThresholdSol: '10',
    publishedWsolKeeperThresholdLamports: METEORA_MAINNET_WSOL_KEEPER_THRESHOLD_LAMPORTS,
    keeperDocumentationUrl: METEORA_DBC_KEEPER_DOCS_URL,
    manualMigratorUrl: METEORA_MANUAL_MIGRATOR_URL,
    manualMigrationSubmissionEnabled: false,
    dammV2PositionFeeClaimsEnabled: false,
    profiles: migrationProfiles,
  };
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
      name: 'Mainnet Helius RPC capacity',
      state: heliusConfigured ? 'Configured' : 'Optional fallback active',
      detail: heliusConfigured
        ? 'A server-side Helius credential is present for server-side discovery, the Admin RPC relay and the same-origin creator-launch RPC proxy. Creator quote, simulation, confirmation and signed-transaction relay requests use the WELP server route; the connected wallet still performs every signature. The credential value is never returned.'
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
      state: isMainnet ? (MAINNET_CREATOR_LAUNCHES_ENABLED ? 'Creator launch enabled · first Mainnet launch receipt recorded; broader device checks pending' : 'Mainnet creator launches disabled') : 'Devnet only',
      detail: isMainnet
        ? 'Creator-owned Mainnet PoolConfig setup and DBC pool creation with an optional first purchase are enabled after a fresh quote, exact transaction simulation, wallet-message integrity checks, explicit wallet approval, confirmation and on-chain pool/mint read-back. Creators may leave the first-buy field blank to create only the pool, or enter their own amount to bundle one first swap. New creator PoolConfigs enable Meteora’s minimum-fee exception only for that optional bundled swap; subsequent trades follow the normal anti-sniper schedule. The partner-owned Blitz and Titan configs are already initialized and their setup is permanently closed. The first Mainnet creator-launch transaction on 18 December 2026 is preserved below as historical evidence: it included a 0.000123 SOL purchase, credited 133.996229 WLP and debited 0.026251200 SOL net. That amount was the old launch’s actual chosen purchase, not a required or default purchase for new launches. This does not certify every wallet/device combination. Mainnet DBC buys and sells are enabled for verified, non-graduated pools with live quotes, simulation and wallet approval; creator DBC fee claims are enabled for the recorded creator of every verified WELP pool, while WELP partner fee claims remain separately restricted to the one-pool admin pilot. DBC PoolConfigs select DAMM v2; published keeper eligibility and WELP-managed migration/LP-claim features are reported separately.'
        : 'Devnet creator config/pool creation, DBC buys/sells and eligible fee claims require explicit approval from the matching connected Devnet wallet.',
    },
    {
      name: 'Historical first Mainnet creator launch receipt',
      state: isMainnet ? 'Receipt recorded · 18 December 2026' : 'Not applicable on Devnet',
      detail: isMainnet
        ? 'Legacy transaction for ' + FIRST_MAINNET_CREATOR_LAUNCH.tokenName + ' (' + FIRST_MAINNET_CREATOR_LAUNCH.ticker + ') created mint ' + FIRST_MAINNET_CREATOR_LAUNCH.mint + ' in pool ' + FIRST_MAINNET_CREATOR_LAUNCH.pool + '. Finalized historical net debit: ' + FIRST_MAINNET_CREATOR_LAUNCH.actualNetWalletDebitSol + ' SOL = account rent ' + FIRST_MAINNET_CREATOR_LAUNCH.permanentAccountRentSol + ' + WELP pool fee ' + FIRST_MAINNET_CREATOR_LAUNCH.welpPoolCreationFeeSol + ' + Metaplex metadata fee ' + FIRST_MAINNET_CREATOR_LAUNCH.metaplexMetadataCreationFeeSol + ' + legacy purchase ' + FIRST_MAINNET_CREATOR_LAUNCH.legacyBundledPurchaseSol + ' + network fee ' + FIRST_MAINNET_CREATOR_LAUNCH.networkFeeSol + '. The historical purchase received ' + FIRST_MAINNET_CREATOR_LAUNCH.legacyTokenOutput + ' WLP. This is historical evidence of the amount selected for that launch; new launches may omit the purchase or choose their own amount.'
        : 'This Mainnet receipt does not apply to Devnet.',
      ...(isMainnet ? {
        transactionUrl: 'https://explorer.solana.com/tx/' + FIRST_MAINNET_CREATOR_LAUNCH.signature + '?cluster=mainnet-beta',
      } : {}),
    },
    {
      name: 'DAMM v2 destination, keeper rule and LP positions',
      state: allVerifiedConfigsTargetDammV2
        ? 'DAMM v2 configured · automatic keeper eligibility not fully established'
        : 'DAMM v2 configuration unavailable or incomplete',
      detail: (isMainnet
        ? 'Verified Mainnet DBC PoolConfigs select DAMM v2 and expose their decoded LP allocation per profile. Meteora’s published standard WSOL keeper rule lists an exact 10 SOL migration threshold; WELP Blitz/Titan use custom SDK-derived thresholds, so that standard rule does not confirm their automatic migration. Meteora documents other conditional keeper rules that WELP has not independently checked for these pools. WELP’s own manual migration submission and DAMM v2 position-fee claim features remain disabled. The configured 50/50 permanent-lock allocation is not proof of created or locked positions.'
        : 'The active application is not on Mainnet; Mainnet keeper eligibility is not evaluated.')
        + (devnetMigrationVerified && latestDevnetMigration
          ? ' A separate Blitz Devnet migration was confirmed in workflow #' + latestDevnetMigration.workflowRunId + ', with ' + latestDevnetMigration.dammV2.positionCount + ' positions and zero unlocked/vested liquidity. That is Devnet-only proof.'
          : ' No Mainnet DAMM v2 position/escrow lock proof is recorded.'),
    },
  ];
  const unavailable = checks.some((item) => item.state === 'Unavailable');
  return NextResponse.json({
    provider: 'Meteora Dynamic Bonding Curve',
    cluster: ACTIVE_CLUSTER,
    mainnetClusterActive: isMainnet,
    // Legacy broad switch; read mainnetClusterActive and the role-/feature-specific flags below.
    mainnetEnabled: false,
    tradingEnabled: ACTIVE_CLUSTER === 'mainnet-beta' && MAINNET_DBC_BUYS_ENABLED && MAINNET_DBC_SELLS_ENABLED,
    mainnetDbcBuysEnabled: ACTIVE_CLUSTER === 'mainnet-beta' && MAINNET_DBC_BUYS_ENABLED,
    mainnetDbcSellsEnabled: ACTIVE_CLUSTER === 'mainnet-beta' && MAINNET_DBC_SELLS_ENABLED,
    mainnetDbcFeeClaimsEnabled: isMainnet && MAINNET_DBC_FEE_CLAIMS_ENABLED,
    mainnetDbcAnyFeeClaimsEnabled: isMainnet && (MAINNET_DBC_CREATOR_FEE_CLAIMS_ENABLED || MAINNET_DBC_FEE_CLAIMS_ENABLED || MAINNET_DBC_FEE_CLAIMS_PILOT_ENABLED),
    mainnetDbcPartnerFeeClaimsEnabled: isMainnet && MAINNET_DBC_FEE_CLAIMS_ENABLED,
    mainnetDbcCreatorFeeClaimsEnabled: isMainnet && MAINNET_DBC_CREATOR_FEE_CLAIMS_ENABLED,
    mainnetDbcFeeClaimsPilotEnabled: isMainnet && MAINNET_DBC_FEE_CLAIMS_PILOT_ENABLED,
    creatorLaunchesEnabled: isMainnet && MAINNET_CREATOR_LAUNCHES_ENABLED,
    creatorLaunchesEndToEndVerified: false,
    creatorLaunchFirstMainnetReceiptRecorded: isMainnet,
    creatorLaunchFirstMainnetReceipt: isMainnet ? {
      recordedAt: FIRST_MAINNET_CREATOR_LAUNCH.recordedAt,
      signature: FIRST_MAINNET_CREATOR_LAUNCH.signature,
      mint: FIRST_MAINNET_CREATOR_LAUNCH.mint,
      pool: FIRST_MAINNET_CREATOR_LAUNCH.pool,
      transactionUrl: 'https://explorer.solana.com/tx/' + FIRST_MAINNET_CREATOR_LAUNCH.signature + '?cluster=mainnet-beta',
    } : null,
    mainnetConfigInitializationEnabled: false,
    // Legacy WELP-app switches: false means WELP does not submit its own Mainnet
    // migration transaction or expose DAMM v2 position-fee claims. It does not
    // override the immutable DBC PoolConfig destination or Meteora's keeper.
    mainnetMigrationEnabled: false,
    mainnetDammV2LpClaimsEnabled: false,
    mainnetDammV2DestinationConfigured: isMainnet && allVerifiedConfigsTargetDammV2,
    mainnetDammV2ManualMigrationSubmissionEnabled: false,
    mainnetDammV2PositionFeeClaimsEnabled: false,
    mainnetDammV2MigrationPolicy: mainnetMigrationPolicy,
    devnetMigration: devnetMigrationVerified && latestDevnetMigration ? {
      verified: true,
      network: 'devnet',
      tier: latestDevnetMigration.tier,
      workflowRunId: latestDevnetMigration.workflowRunId,
      workflowRunUrl: latestDevnetMigration.workflowRunUrl,
      migrationSignature: latestDevnetMigration.migrationSignature,
      dbcPoolAddress: latestDevnetMigration.poolAddress,
      dammV2PoolAddress: latestDevnetMigration.dammV2.dammPoolAddress,
      positionCount: latestDevnetMigration.dammV2.positionCount,
      permanentLockVerified: true,
      unlockedLiquidity: latestDevnetMigration.dammV2.unlockedLiquidity,
      vestedLiquidity: latestDevnetMigration.dammV2.vestedLiquidity,
      checkedAt: latestDevnetMigration.checkedAt,
    } : { verified: false, network: 'devnet' },
    mainnetPartnerConfigsImmutable: isMainnet && verifiedSharedTierCount === 2,
    releaseSha,
    overall: unavailable
      ? 'Some launchpad services unavailable'
      : isMainnet
        ? 'Mainnet infrastructure checks complete; ' + verifiedSharedTierCount + ' of 2 shared partner Blitz/Titan PoolConfigs are live-verified and permanently closed to reinitialization; creator launches are enabled in code; Mainnet DBC buys and sells are enabled for verified non-graduated pools; creator claims are enabled for the original creator of each verified WELP pool; partner claims remain restricted to the one-pool admin pilot; DBC PoolConfigs target DAMM v2; custom WSOL keeper eligibility is not established; WELP manual migration and position-fee claims remain disabled; Blitz has separate Devnet-only migration proof'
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
    creatorLaunchInitialBuyOptional: true,
    creatorLaunchInitialBuyRequired: false,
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
