/**
 * Public, non-secret launchpad configuration.
 *
 * Keep these values empty until a partner-owned DBC PoolConfig has been
 * created and independently verified on Solana mainnet.
 */
export const DBC_CONFIG_ADDRESS = '';
export const PARTNER_FEE_CLAIMER = '';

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
