export const METEORA_MAINNET_WSOL_MINT = 'So11111111111111111111111111111111111111112';
export const METEORA_MAINNET_WSOL_KEEPER_THRESHOLD_LAMPORTS = '10000000000';
export const METEORA_DBC_KEEPER_DOCS_URL = 'https://docs.meteora.ag/developer-guides/dbc';
export const METEORA_MANUAL_MIGRATOR_URL = 'https://migrator.meteora.ag';

export type MigrationPolicyInput = {
  cluster: 'mainnet-beta' | 'devnet';
  migrationOption: number;
  quoteMint: string;
  migrationQuoteThresholdLamports: string | bigint;
  partnerPermanentLockedLiquidityPercentage: number;
  creatorPermanentLockedLiquidityPercentage: number;
  partnerLiquidityPercentage: number;
  creatorLiquidityPercentage: number;
  partnerVestingPercentage: number;
  creatorVestingPercentage: number;
};

function formatLamportsAsSol(value: string | bigint): string {
  const lamports = BigInt(value);
  const whole = lamports / 1_000_000_000n;
  const fraction = (lamports % 1_000_000_000n).toString().padStart(9, '0');
  return fraction === '000000000' ? whole.toString() : whole.toString() + '.' + fraction.replace(/0+$/, '');
}

/** Report immutable DBC config, external keeper rules and WELP-managed features separately. */
export function assessWelpMigrationPolicy(input: MigrationPolicyInput) {
  const destinationConfigured = input.migrationOption === 1;
  const isMainnetWsol = input.cluster === 'mainnet-beta' && input.quoteMint === METEORA_MAINNET_WSOL_MINT;
  const thresholdLamports = String(input.migrationQuoteThresholdLamports);
  const thresholdMatchesPublishedWsolRule = isMainnetWsol && thresholdLamports === METEORA_MAINNET_WSOL_KEEPER_THRESHOLD_LAMPORTS;
  const allocationMatchesWelpTarget = input.partnerPermanentLockedLiquidityPercentage === 50
    && input.creatorPermanentLockedLiquidityPercentage === 50
    && input.partnerLiquidityPercentage === 0
    && input.creatorLiquidityPercentage === 0
    && input.partnerVestingPercentage === 0
    && input.creatorVestingPercentage === 0;
  const keeperAssessment = input.cluster !== 'mainnet-beta' ? 'not_mainnet'
    : !destinationConfigured ? 'damm_v2_not_configured'
      : !isMainnetWsol ? 'other_quote_mint_requires_rule_review'
        : thresholdMatchesPublishedWsolRule ? 'matches_published_wsol_threshold'
          : 'does_not_match_published_wsol_threshold';
  return {
    cluster: input.cluster,
    destination: destinationConfigured ? 'DAMM_V2' : 'not_configured',
    onChainMigrationConfigured: destinationConfigured,
    quoteMint: input.quoteMint,
    migrationQuoteThresholdLamports: thresholdLamports,
    migrationQuoteThresholdSol: formatLamportsAsSol(thresholdLamports),
    keeper: {
      name: 'Meteora Mainnet DBC migration keeper',
      documentationUrl: METEORA_DBC_KEEPER_DOCS_URL,
      manualMigratorUrl: METEORA_MANUAL_MIGRATOR_URL,
      publishedWsolThresholdLamports: METEORA_MAINNET_WSOL_KEEPER_THRESHOLD_LAMPORTS,
      publishedWsolThresholdSol: '10',
      wsolRuleApplies: isMainnetWsol,
      publishedWsolThresholdMatches: thresholdMatchesPublishedWsolRule,
      assessment: keeperAssessment,
      automaticEligibilityVerified: false,
      note: isMainnetWsol
        ? thresholdMatchesPublishedWsolRule
          ? 'The quote threshold matches Meteora’s published 10 SOL WSOL keeper rule. Final migration still depends on curve completion and keeper conditions.'
          : 'The quote threshold does not match Meteora’s published 10 SOL WSOL keeper rule. Meteora documents additional conditional keeper rules; WELP has not verified whether those conditions apply to this pool. Automatic migration must remain unconfirmed.'
        : 'The published standard WSOL keeper threshold cannot be applied to this quote mint. Review Meteora’s documented rules for the actual quote asset.',
    },
    lpAllocation: {
      partnerPermanentLockedPercent: input.partnerPermanentLockedLiquidityPercentage,
      creatorPermanentLockedPercent: input.creatorPermanentLockedLiquidityPercentage,
      partnerUnlockedPercent: input.partnerLiquidityPercentage,
      creatorUnlockedPercent: input.creatorLiquidityPercentage,
      partnerVestingPercent: input.partnerVestingPercentage,
      creatorVestingPercent: input.creatorVestingPercentage,
      matchesWelpConfiguredTarget: allocationMatchesWelpTarget,
      isConfigurationOnly: true,
      actualPositionLockVerified: false,
    },
    welpManualMigrationSubmissionEnabled: false,
    welpDammV2PositionFeeClaimsEnabled: false,
    note: 'The PoolConfig describes the intended DAMM v2 destination and LP allocation. It does not prove that a DAMM v2 pool, position NFTs, escrow accounts or permanent locks have been created.',
  };
}
