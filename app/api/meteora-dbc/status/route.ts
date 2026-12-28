import { NextResponse } from 'next/server';
import { discoverWelpLaunchpadConfigs, getDecodedAntiSniperSettings } from '@/lib/server/launchpad-config';
import {
  ACTIVE_CLUSTER,
  MAINNET_CREATOR_LAUNCHES_ENABLED,
  MAINNET_DBC_BUYS_ENABLED,
  MAINNET_DBC_SELLS_ENABLED,
  MAINNET_DBC_FEE_CLAIMS_ENABLED,
  MAINNET_DBC_PARTNER_CREATION_FEE_CLAIMS_ENABLED,
  MAINNET_DBC_CREATOR_FEE_CLAIMS_ENABLED,
  MAINNET_DBC_FEE_CLAIMS_PILOT_ENABLED,
  PARTNER_FEE_CLAIMER,
} from '@/src/config/launchpad';
import { assessWelpMigrationPolicy, METEORA_DBC_KEEPER_DOCS_URL, METEORA_MAINNET_WSOL_KEEPER_THRESHOLD_LAMPORTS, METEORA_MANUAL_MIGRATOR_URL } from '@/lib/launchpad/meteora-migration-policy';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  const snapshots = await discoverWelpLaunchpadConfigs();
  const tiers = snapshots.map((snapshot) => snapshot.ok
    ? {
        tier: snapshot.tier,
        ok: true,
        state: snapshot.state,
        address: snapshot.address,
        partnerFeeClaimer: snapshot.partnerFeeClaimer,
        leftoverReceiver: snapshot.config.leftoverReceiver,
        isPartnerOwned: snapshot.config.leftoverReceiver === PARTNER_FEE_CLAIMER,
        migrationPolicy: assessWelpMigrationPolicy({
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
        config: {
          quoteMint: snapshot.config.quoteMint,
          migrationOption: snapshot.config.migrationOption,
          migrationFeeOption: snapshot.config.migrationFeeOption,
          tokenType: snapshot.config.tokenType,
          tokenDecimals: snapshot.config.tokenDecimals,
          fixedTokenSupply: snapshot.config.fixedTokenSupplyFlag === 1,
          tokenSupplyRaw: snapshot.config.preMigrationTokenSupplyRaw.toString(),
          creatorTradingFeePercentage: snapshot.config.creatorTradingFeePercentage,
          migrationQuoteThresholdSol: snapshot.migrationQuoteThresholdSol,
          initialVirtualMarketCapSol: snapshot.initialVirtualMarketCapSol,
          graduationMarketCapSol: snapshot.graduationMarketCapSol,
          poolCreationFeeSol: (Number(snapshot.config.poolCreationFeeRaw) / 1_000_000_000).toFixed(9),
          feeSchedule: {
            startFeeNumerator: snapshot.config.baseFee.cliffFeeNumerator.toString(),
            startingFeeBps: Number(snapshot.config.baseFee.cliffFeeNumerator / 100_000n),
            periods: snapshot.config.baseFee.numberOfPeriods,
            // DBC anti-sniper configs are timestamp-activated; this is seconds,
            // not slots. Keep the legacy field temporarily for API compatibility.
            periodFrequencySeconds: snapshot.config.baseFee.periodFrequency.toString(),
            periodFrequencySlots: snapshot.config.baseFee.periodFrequency.toString(),
            durationSeconds: getDecodedAntiSniperSettings(snapshot.config)?.durationSeconds ?? null,
            decayMode: getDecodedAntiSniperSettings(snapshot.config)?.decayMode ?? null,
            actualEndingFeeBps: getDecodedAntiSniperSettings(snapshot.config)?.endingFeeBps ?? null,
            reductionFactor: snapshot.config.baseFee.reductionFactor.toString(),
          },
        },
      }
    : {
        tier: snapshot.tier,
        ok: false,
        state: snapshot.state,
        address: snapshot.address,
        partnerFeeClaimer: snapshot.partnerFeeClaimer,
        leftoverReceiver: snapshot.leftoverReceiver,
        isPartnerOwned: snapshot.leftoverReceiver === PARTNER_FEE_CLAIMER,
        error: snapshot.error,
      });
  // Prefer a discovered, verified on-chain config over the empty environment
  // placeholder. Dynamic creator-selected Blitz configs are intentionally not
  // stored as one fixed MAINNET_DBC_CONFIG address.
  const primaryForTier = (tier: 'blitz' | 'titan') =>
    tiers.find((item) => item.tier === tier && item.isPartnerOwned && item.ok)
      ?? tiers.find((item) => item.tier === tier && item.isPartnerOwned)
      ?? tiers.find((item) => item.tier === tier && item.state === 'not_configured')
      ?? tiers.find((item) => item.tier === tier && item.state === 'rpc_unavailable');
  const primaryBlitz = primaryForTier('blitz');
  const primaryTitan = primaryForTier('titan');
  const additionalCreatorOwnedConfigCount = tiers.filter((item) => item.ok && !item.isPartnerOwned).length;
  const verifiedMigrationPolicies = tiers.flatMap((item) =>
    'migrationPolicy' in item
      ? [{ tier: item.tier, address: item.address, policy: item.migrationPolicy }]
      : [],
  );
  const migrationPolicy = {
    cluster: ACTIVE_CLUSTER,
    publishedWsolKeeperThresholdSol: '10',
    publishedWsolKeeperThresholdLamports: METEORA_MAINNET_WSOL_KEEPER_THRESHOLD_LAMPORTS,
    keeperDocumentationUrl: METEORA_DBC_KEEPER_DOCS_URL,
    manualMigratorUrl: METEORA_MANUAL_MIGRATOR_URL,
    manualMigrationSubmissionEnabled: false,
    dammV2PositionFeeClaimsEnabled: false,
    profiles: verifiedMigrationPolicies,
  };
  return NextResponse.json({
    provider: 'Meteora Dynamic Bonding Curve',
    mode: 'Verified Blitz/Titan and creator config discovery',
    updatedAt: new Date().toISOString(),
    tiers,
    blitz: primaryBlitz,
    titan: primaryTitan,
    sharedPartnerConfigs: {
      blitz: primaryBlitz,
      titan: primaryTitan,
    },
    additionalCreatorOwnedConfigCount,
    launchTransactionsEnabled: ACTIVE_CLUSTER === 'mainnet-beta' && MAINNET_CREATOR_LAUNCHES_ENABLED,
    creatorLaunchesEnabled: ACTIVE_CLUSTER === 'mainnet-beta' && MAINNET_CREATOR_LAUNCHES_ENABLED,
    creatorLaunchesEndToEndVerified: false,
    tradingTransactionsEnabled: ACTIVE_CLUSTER === 'mainnet-beta' && MAINNET_DBC_BUYS_ENABLED && MAINNET_DBC_SELLS_ENABLED,
    mainnetDbcBuysEnabled: ACTIVE_CLUSTER === 'mainnet-beta' && MAINNET_DBC_BUYS_ENABLED,
    mainnetDbcSellsEnabled: ACTIVE_CLUSTER === 'mainnet-beta' && MAINNET_DBC_SELLS_ENABLED,
    // Legacy aggregate compatibility field: true when any Mainnet DBC claim
    // category is enabled. Role-specific flags below remain authoritative.
    feeClaimsEnabled: ACTIVE_CLUSTER === 'mainnet-beta' && (
      MAINNET_DBC_CREATOR_FEE_CLAIMS_ENABLED
      || MAINNET_DBC_PARTNER_CREATION_FEE_CLAIMS_ENABLED
      || MAINNET_DBC_FEE_CLAIMS_ENABLED
    ),
    anyFeeClaimsEnabled: ACTIVE_CLUSTER === 'mainnet-beta' && (MAINNET_DBC_CREATOR_FEE_CLAIMS_ENABLED || MAINNET_DBC_PARTNER_CREATION_FEE_CLAIMS_ENABLED || MAINNET_DBC_FEE_CLAIMS_ENABLED || MAINNET_DBC_FEE_CLAIMS_PILOT_ENABLED),
    partnerFeeClaimsEnabled: ACTIVE_CLUSTER === 'mainnet-beta' && MAINNET_DBC_FEE_CLAIMS_ENABLED,
    creatorFeeClaimsEnabled: ACTIVE_CLUSTER === 'mainnet-beta' && MAINNET_DBC_CREATOR_FEE_CLAIMS_ENABLED,
    mainnetDbcFeeClaimsEnabled: ACTIVE_CLUSTER === 'mainnet-beta' && MAINNET_DBC_FEE_CLAIMS_ENABLED,
    mainnetDbcPartnerCreationFeeClaimsEnabled: ACTIVE_CLUSTER === 'mainnet-beta' && MAINNET_DBC_PARTNER_CREATION_FEE_CLAIMS_ENABLED,
    mainnetDbcCreatorFeeClaimsEnabled: ACTIVE_CLUSTER === 'mainnet-beta' && MAINNET_DBC_CREATOR_FEE_CLAIMS_ENABLED,
    mainnetDbcFeeClaimsPilotEnabled: ACTIVE_CLUSTER === 'mainnet-beta' && MAINNET_DBC_FEE_CLAIMS_PILOT_ENABLED,
    // These compatibility flags describe WELP-managed actions only; they do not
    // change the immutable DBC destination or disable Meteora's independent keeper.
    dammV2MigrationEnabled: false,
    dammV2LpClaimsEnabled: false,
    dammV2DestinationConfigured: verifiedMigrationPolicies.length > 0
      && verifiedMigrationPolicies.every((item) => item.policy?.onChainMigrationConfigured === true),
    manualDammV2MigrationSubmissionEnabled: false,
    dammV2PositionFeeClaimsEnabled: false,
    migrationPolicy,
  }, {
    status: snapshots.some((snapshot) => snapshot.ok) || snapshots.every((snapshot) => snapshot.state === 'not_configured') ? 200 : 503,
    headers: { 'Cache-Control': 'public, s-maxage=5, stale-while-revalidate=10' },
  });
}
