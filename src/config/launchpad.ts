/**
 * Public, non-secret launchpad configuration.
 *
 * Stage 1 defaults to Devnet. Public PoolConfig addresses stay empty until an
 * operator initializes the matching Meteora account and verifies it on-chain.
 * Helius credentials are read only by server-side callers of getRpcUrl().
 */
export type SolanaCluster = 'devnet' | 'mainnet-beta';

const configuredCluster = process.env.NEXT_PUBLIC_SOLANA_CLUSTER?.trim();
export const ACTIVE_CLUSTER: SolanaCluster = configuredCluster === 'mainnet-beta'
  ? 'mainnet-beta'
  : 'devnet';

export const DEVNET_DBC_CONFIG = '';
export const MAINNET_DBC_CONFIG = '';
export const PARTNER_FEE_CLAIMER = '';

export function getActiveDbcConfig(cluster: SolanaCluster = ACTIVE_CLUSTER): string {
  return cluster === 'devnet' ? DEVNET_DBC_CONFIG : MAINNET_DBC_CONFIG;
}

/** Resolve an HTTPS RPC endpoint without requiring a new environment variable. */
export function getRpcUrl(cluster: SolanaCluster = ACTIVE_CLUSTER): string {
  if (cluster === 'devnet') {
    const explicitDevnet = process.env.NEXT_PUBLIC_SOLANA_RPC_URL?.trim()
      || process.env.SOLANA_RPC_URL?.trim();
    if (explicitDevnet) {
      const parsed = new URL(explicitDevnet);
      if (parsed.protocol !== 'https:' || !/devnet/i.test(parsed.hostname + parsed.pathname)) {
        throw new Error('The configured Devnet RPC URL must be HTTPS and identify a Devnet endpoint.');
      }
      return parsed.toString();
    }
    const apiKey = process.env.HELIUS_API_KEY?.trim();
    return apiKey
      ? 'https://devnet.helius-rpc.com/?api-key=' + encodeURIComponent(apiKey)
      : 'https://api.devnet.solana.com';
  }

  const endpoint = process.env.HELIUS_RPC_URL?.trim();
  if (endpoint) return endpoint;
  const apiKey = process.env.HELIUS_API_KEY?.trim();
  if (apiKey) return 'https://mainnet.helius-rpc.com/?api-key=' + encodeURIComponent(apiKey);
  throw new Error('Mainnet RPC is unavailable until the existing Helius RPC secret is configured.');
}

// Backwards-compatible alias used by the read-only pool discovery routes.
export const DBC_CONFIG_ADDRESS = getActiveDbcConfig();

export const METEORA_DBC_PROGRAM_ID = 'dbcij3LWUppWqq96dh6gJWwBifmcGfLSB5D4DuSMaqN';
export const WSOL_MINT = 'So11111111111111111111111111111111111111112';

export const LAUNCHPAD_TARGETS = Object.freeze({
  tokenStandard: 'SPL',
  tokenSupply: '1000000000',
  tokenDecimals: 6,
  migrationOption: 'DAMM_V2',
  initialVirtualMarketCapTargetSol: '18',
  graduationMarketCapTargetSol: '125',
  migrationQuoteThresholdLamports: '35000000000',
  poolCreationFeeLamports: '10000000',
  partnerPoolCreationShareBps: 9000,
  meteoraPoolCreationShareBps: 1000,
  creatorTradingFeeSharePercent: 50,
  feeCollection: 'QUOTE_TOKEN',
  feeSchedulerMode: 'EXPONENTIAL',
  activationType: 'SLOT',
  initialFeeBps: 2000,
  steadyFeeBps: 100,
  exponentialFeeSlots: 120,
  exponentialReductionFactor: 247,
  creatorPermanentLockedLiquidityPercent: 50,
  partnerPermanentLockedLiquidityPercent: 50,
} as const);
