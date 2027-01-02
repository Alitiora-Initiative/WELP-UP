/**
 * Public, non-secret launchpad configuration.
 *
 * The live application is pinned to Solana Mainnet. Historical Devnet
 * PoolConfig addresses remain available only to explicit certification and
 * archive code; they are never selected by the active application.
 * Helius credentials are read only by server-side callers of getRpcUrl().
 */
export type SolanaCluster = 'devnet' | 'mainnet-beta';
export type WelpLaunchTier = 'blitz' | 'titan';

export const ACTIVE_CLUSTER: SolanaCluster = 'mainnet-beta';

export const DEVNET_DBC_CONFIG = 'B8sk5nvDhN4hjMkiqeHijDuEVQX72dprzm2nQyqyuF84'; // Blitz profile
export const DEVNET_TITAN_DBC_CONFIG = 'FYvj6o93qChSM8QJxxyRZLQxCZMQmfb46w61faMTx1PC';
// Empty discovery hints are intentional: runtime scans and verifies the on-chain
// WELP-owned PoolConfigs by recorded receipt/address and immutable SDK profile.
// They are not feature switches and do not disable Mainnet trading or creator claims.
export const MAINNET_DBC_CONFIG = ''; // Blitz discovery placeholder
export const MAINNET_TITAN_DBC_CONFIG = ''; // Titan discovery placeholder
export const PARTNER_FEE_CLAIMER = 'Dj3VK38zpxx1uhbt8DjuWGuSvt14aSfJGR9yQfNxRscr';

// Creator DBC trading-fee claims are available to every verified WELP
// launch's recorded on-chain creator. The server still verifies pool directory,
// PoolConfig, live creator authority, claimable balance and exact SDK instruction.
export const MAINNET_DBC_CREATOR_FEE_CLAIMS_ENABLED = true;

// Partner claims are a separate WELP-admin capability. Keep global partner
// claims disabled and retain the existing one-pool pilot for the recorded
// partner wallet until that role receives its own release review.
export const MAINNET_DBC_FEE_CLAIMS_ENABLED = false;
// WELP's own pool-creation allocation is claimable by the configured platform
// fee-claimer from every verified WELP pool. This does not enable partner
// trading-fee claims, which remain separately restricted to the pilot.
export const MAINNET_DBC_PARTNER_CREATION_FEE_CLAIMS_ENABLED = true;
export const MAINNET_DBC_FEE_CLAIMS_PILOT_ENABLED = true;
export const MAINNET_DBC_FEE_CLAIMS_PILOT_POOL = 'Hd1Svypn4tzvU5QFhKiGmjWNWn9VUEsMZjZ5P9mxKpaQ';
export const MAINNET_DBC_FEE_CLAIMS_PILOT_MINT = 'HRbYTAP3ErbZ4fCjoafYS3bEUeyeiU31Jm82xmxeMARj';
export const MAINNET_DBC_FEE_CLAIMS_PILOT_WALLET = PARTNER_FEE_CLAIMER;

export type MainnetDbcFeeClaimType = 'creator' | 'partner' | 'partner_creation';

export function isMainnetDbcFeeClaimAllowed(
  poolAddress: string,
  payerAddress: string,
  baseMint: string | undefined,
  claimType: MainnetDbcFeeClaimType,
): boolean {
  if (ACTIVE_CLUSTER !== 'mainnet-beta') return false;
  if (claimType === 'creator') {
    return MAINNET_DBC_CREATOR_FEE_CLAIMS_ENABLED;
  }
  if (claimType === 'partner_creation') {
    return MAINNET_DBC_PARTNER_CREATION_FEE_CLAIMS_ENABLED
      && payerAddress === PARTNER_FEE_CLAIMER;
  }
  if (MAINNET_DBC_FEE_CLAIMS_ENABLED) {
    return payerAddress === PARTNER_FEE_CLAIMER;
  }
  return MAINNET_DBC_FEE_CLAIMS_PILOT_ENABLED
    && poolAddress === MAINNET_DBC_FEE_CLAIMS_PILOT_POOL
    && payerAddress === MAINNET_DBC_FEE_CLAIMS_PILOT_WALLET
    && (baseMint === undefined || baseMint === MAINNET_DBC_FEE_CLAIMS_PILOT_MINT);
}

// Mainnet creator launches are enabled. Each creator-owned PoolConfig and
// atomic createPoolWithFirstBuy transaction is still simulated, quoted, checked
// against the active Mainnet wallet, and explicitly approved by that wallet.
export const MAINNET_CREATOR_LAUNCHES_ENABLED = true;

// Mainnet DBC buy and sell (resell) signing is enabled for verified,
// non-graduated WELP pools only. Every swap still requires a fresh live
// quote, exact-transaction simulation, minimum-output protection, explicit
// wallet approval, confirmation and on-chain token/SOL read-back.
// Graduated DAMM v2 pools remain on their separate route and are rejected
// by the DBC swap path.
export const MAINNET_DBC_SWAPS_ENABLED = true;
export const MAINNET_DBC_BUYS_ENABLED = MAINNET_DBC_SWAPS_ENABLED;
export const MAINNET_DBC_SELLS_ENABLED = MAINNET_DBC_SWAPS_ENABLED;

// Buyback & Burn is a separate, opt-in programme. These gates remain false
// until the exact claim -> swap -> burn transaction path has Devnet evidence,
// a small owner-approved Mainnet receipt and an independent release review.
// These flags do not broaden the existing general partner fee-claim policy.
export type MainnetDbcBuybackContributor = 'creator' | 'partner';
export const MAINNET_DBC_BUYBACK_ENABLED = false;
export const MAINNET_DBC_CREATOR_BUYBACK_ENABLED = false;
export const MAINNET_DBC_PARTNER_BUYBACK_ENABLED = false;
export const MAINNET_DBC_BUYBACK_TIER_ENABLED = Object.freeze({
  blitz: false,
  titan: false,
});

export function isMainnetDbcBuybackAllowed(
  tier: WelpLaunchTier,
  contributor: MainnetDbcBuybackContributor,
): boolean {
  if (ACTIVE_CLUSTER !== 'mainnet-beta' || !MAINNET_DBC_BUYBACK_ENABLED) return false;
  if (tier !== 'blitz' && tier !== 'titan') return false;
  if (!MAINNET_DBC_BUYBACK_TIER_ENABLED[tier]) return false;
  if (contributor === 'creator') return MAINNET_DBC_CREATOR_BUYBACK_ENABLED;
  if (contributor === 'partner') return MAINNET_DBC_PARTNER_BUYBACK_ENABLED;
  return false;
}

// WELP's own manual Mainnet migration submission stays disabled until its
// transaction path and post-migration position/escrow checks are implemented.
// This does not disable DAMM v2 in the immutable DBC PoolConfig or Meteora's keeper.
export const MAINNET_DAMM_V2_MIGRATION_ENABLED = false;

export function getDbcConfigForTier(tier: WelpLaunchTier, cluster: SolanaCluster = ACTIVE_CLUSTER): string {
  if (cluster === 'devnet') {
    return tier === 'blitz' ? DEVNET_DBC_CONFIG : DEVNET_TITAN_DBC_CONFIG;
  }
  return tier === 'blitz' ? MAINNET_DBC_CONFIG : MAINNET_TITAN_DBC_CONFIG;
}

/** Backwards-compatible active profile helper; the current pool feed is Blitz-only. */
export function getActiveDbcConfig(cluster: SolanaCluster = ACTIVE_CLUSTER): string {
  return getDbcConfigForTier('blitz', cluster);
}

/** Resolve an HTTPS JSON-RPC endpoint for the selected cluster. */
export function getRpcUrl(cluster: SolanaCluster = ACTIVE_CLUSTER): string {
  const apiKey = process.env.HELIUS_API_KEY?.trim();

  if (cluster === 'devnet') {
    const configuredEndpoint = process.env.HELIUS_RPC_URL?.trim();
    if (configuredEndpoint) {
      try {
        const parsed = new URL(configuredEndpoint);
        if (parsed.protocol === 'https:' && parsed.hostname.toLowerCase() === 'devnet.helius-rpc.com') {
          return parsed.toString();
        }
      } catch {
        // Ignore malformed or wrong-cluster endpoints and use the cluster-specific fallback.
      }
    }
    return apiKey
      ? 'https://devnet.helius-rpc.com/?api-key=' + encodeURIComponent(apiKey)
      : 'https://api.devnet.solana.com';
  }

  // Never reuse a generic HELIUS_RPC_URL on Mainnet: that secret is commonly
  // configured for Devnet. Prefer a Mainnet endpoint derived from the shared
  // API key, then accept only an explicitly Mainnet Helius URL.
  if (apiKey) {
    return 'https://mainnet.helius-rpc.com/?api-key=' + encodeURIComponent(apiKey);
  }
  const configuredEndpoint = process.env.HELIUS_RPC_URL?.trim();
  if (configuredEndpoint) {
    try {
      const parsed = new URL(configuredEndpoint);
      if (parsed.protocol === 'https:' && parsed.hostname.toLowerCase() === 'mainnet.helius-rpc.com') {
        return parsed.toString();
      }
    } catch {
      // Ignore malformed endpoints and fall back to the official public Mainnet RPC.
    }
  }

  // Helius is optional for low-volume preview/read-only use; wallet transactions
  // still require explicit user approval through the connected wallet.
  return 'https://api.mainnet-beta.solana.com';
}

/** Public RPC for browser wallet clients; never exposes a Helius secret. */
export function getPublicRpcUrl(cluster: SolanaCluster = ACTIVE_CLUSTER): string {
  return cluster === 'devnet'
    ? 'https://api.devnet.solana.com'
    : 'https://api.mainnet-beta.solana.com';
}

// Backwards-compatible alias used by the read-only pool discovery routes.
export const DBC_CONFIG_ADDRESS = getActiveDbcConfig();

export const METEORA_DBC_PROGRAM_ID = 'dbcij3LWUppWqq96dh6gJWwBifmcGfLSB5D4DuSMaqN';
export const WSOL_MINT = 'So11111111111111111111111111111111111111112';

export const LAUNCHPAD_TARGETS = Object.freeze({
  // Default Mainnet launch profile: Blitz, 1B SPL tokens, 6 decimals.
  tokenStandard: 'SPL',
  tokenSupply: '1000000000',
  tokenDecimals: 6,
  migrationOption: 'DAMM_V2',
  initialVirtualMarketCapTargetSol: '18',
  graduationMarketCapTargetSol: '35',
  migrationQuoteThresholdLamports: '14617236932',
  poolCreationFeeLamports: '10000000',
  partnerPoolCreationShareBps: 9000,
  meteoraPoolCreationShareBps: 1000,
  creatorTradingFeeSharePercent: 50,
  feeCollection: 'QUOTE_TOKEN',
  feeSchedulerMode: 'CREATOR_SELECTABLE',
  activationType: 'TIMESTAMP',
  initialFeeBps: 9900,
  minEndingFeeBps: 100,
  maxEndingFeeBps: 500,
  minDurationSeconds: 60,
  defaultDurationSeconds: 180,
  maxDurationSeconds: 300,
  periodFrequencySeconds: 1,
  creatorPermanentLockedLiquidityPercent: 50,
  partnerPermanentLockedLiquidityPercent: 50,
} as const);
