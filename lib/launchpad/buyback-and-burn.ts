/**
 * WELP-UP BLITZ/TITAN Buyback & Burn configuration and fee-share accounting.
 *
 * This module is intentionally pure: it prepares a bounded accounting plan,
 * never signs or submits a transaction, and has no RPC or wallet dependency.
 * The executable Mainnet flow remains separately release-gated.
 */
export type WelpBuybackTier = 'blitz' | 'titan';
export type WelpBuybackContributor = 'creator' | 'partner';
export type WelpBuybackBlockedReason =
  | 'feature-disabled'
  | 'no-remaining-allocation'
  | 'below-minimum';

export const WELP_BUYBACK_CONFIG_VERSION = 1 as const;
export const WELP_BUYBACK_ALLOCATION_BPS = 2_500;
export const WELP_BUYBACK_BURN_BPS = 10_000;
export const WELP_DBC_CREATOR_FEE_SHARE_BPS = 4_000;
export const WELP_DBC_PARTNER_FEE_SHARE_BPS = 4_000;
export const WELP_CREATOR_BUYBACK_GROSS_FEE_EQUIVALENT_BPS =
  WELP_DBC_CREATOR_FEE_SHARE_BPS * WELP_BUYBACK_ALLOCATION_BPS / 10_000;
export const WELP_PARTNER_BUYBACK_GROSS_FEE_EQUIVALENT_BPS =
  WELP_DBC_PARTNER_FEE_SHARE_BPS * WELP_BUYBACK_ALLOCATION_BPS / 10_000;

const LAMPORTS_PER_SOL = 1_000_000_000n;
const U64_MAX = (1n << 64n) - 1n;

export type WelpBuybackAndBurnConfig = Readonly<{
  version: typeof WELP_BUYBACK_CONFIG_VERSION;
  tier: WelpBuybackTier;
  enabled: boolean;
  creatorAllocationBps: typeof WELP_BUYBACK_ALLOCATION_BPS;
  partnerAllocationBps: typeof WELP_BUYBACK_ALLOCATION_BPS;
  burnPurchasedTokensBps: typeof WELP_BUYBACK_BURN_BPS;
  executionMode: 'manual-wallet-approval';
}>;

export const WELP_BUYBACK_AND_BURN_DEFAULTS = Object.freeze({
  blitz: Object.freeze({
    version: WELP_BUYBACK_CONFIG_VERSION,
    tier: 'blitz',
    enabled: false,
    creatorAllocationBps: WELP_BUYBACK_ALLOCATION_BPS,
    partnerAllocationBps: WELP_BUYBACK_ALLOCATION_BPS,
    burnPurchasedTokensBps: WELP_BUYBACK_BURN_BPS,
    executionMode: 'manual-wallet-approval',
  } as const),
  titan: Object.freeze({
    version: WELP_BUYBACK_CONFIG_VERSION,
    tier: 'titan',
    enabled: false,
    creatorAllocationBps: WELP_BUYBACK_ALLOCATION_BPS,
    partnerAllocationBps: WELP_BUYBACK_ALLOCATION_BPS,
    burnPurchasedTokensBps: WELP_BUYBACK_BURN_BPS,
    executionMode: 'manual-wallet-approval',
  } as const),
});

export function buildWelpBuybackAndBurnConfig(
  tier: WelpBuybackTier,
  enabled = false,
): WelpBuybackAndBurnConfig {
  if (tier !== 'blitz' && tier !== 'titan') {
    throw new RangeError('Buyback & Burn supports BLITZ and TITAN only.');
  }
  if (typeof enabled !== 'boolean') {
    throw new TypeError('Buyback & Burn enabled must be a boolean.');
  }
  return Object.freeze({
    version: WELP_BUYBACK_CONFIG_VERSION,
    tier,
    enabled,
    creatorAllocationBps: WELP_BUYBACK_ALLOCATION_BPS,
    partnerAllocationBps: WELP_BUYBACK_ALLOCATION_BPS,
    burnPurchasedTokensBps: WELP_BUYBACK_BURN_BPS,
    executionMode: 'manual-wallet-approval',
  });
}

export function validateWelpBuybackAndBurnConfig(
  value: unknown,
  expectedTier?: WelpBuybackTier,
): WelpBuybackAndBurnConfig {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new TypeError('Buyback & Burn configuration must be an object.');
  }
  const candidate = value as Record<string, unknown>;
  const expectedKeys = [
    'version',
    'tier',
    'enabled',
    'creatorAllocationBps',
    'partnerAllocationBps',
    'burnPurchasedTokensBps',
    'executionMode',
  ];
  if (
    Object.keys(candidate).length !== expectedKeys.length
    || expectedKeys.some((key) => !Object.prototype.hasOwnProperty.call(candidate, key))
  ) {
    throw new RangeError('Buyback & Burn configuration contains missing or unsupported fields.');
  }
  if (candidate.version !== WELP_BUYBACK_CONFIG_VERSION) {
    throw new RangeError('Unsupported Buyback & Burn configuration version.');
  }
  if (candidate.tier !== 'blitz' && candidate.tier !== 'titan') {
    throw new RangeError('Buyback & Burn tier must be BLITZ or TITAN.');
  }
  if (expectedTier !== undefined && candidate.tier !== expectedTier) {
    throw new RangeError('Buyback & Burn tier does not match the selected launch tier.');
  }
  if (typeof candidate.enabled !== 'boolean') {
    throw new TypeError('Buyback & Burn enabled must be a boolean.');
  }
  if (
    candidate.creatorAllocationBps !== WELP_BUYBACK_ALLOCATION_BPS
    || candidate.partnerAllocationBps !== WELP_BUYBACK_ALLOCATION_BPS
    || candidate.burnPurchasedTokensBps !== WELP_BUYBACK_BURN_BPS
    || candidate.executionMode !== 'manual-wallet-approval'
  ) {
    throw new RangeError('Buyback & Burn economics or execution mode do not match the approved version 1 policy.');
  }
  return Object.freeze({
    version: WELP_BUYBACK_CONFIG_VERSION,
    tier: candidate.tier,
    enabled: candidate.enabled,
    creatorAllocationBps: WELP_BUYBACK_ALLOCATION_BPS,
    partnerAllocationBps: WELP_BUYBACK_ALLOCATION_BPS,
    burnPurchasedTokensBps: WELP_BUYBACK_BURN_BPS,
    executionMode: 'manual-wallet-approval',
  });
}

function parseLamports(value: string | bigint, field: string): bigint {
  let parsed: bigint;
  if (typeof value === 'bigint') {
    parsed = value;
  } else if (typeof value === 'string' && /^(0|[1-9][0-9]*)$/.test(value)) {
    parsed = BigInt(value);
  } else {
    throw new TypeError(field + ' must be a canonical unsigned integer string or bigint lamport amount.');
  }
  if (parsed < 0n || parsed > U64_MAX) {
    throw new RangeError(field + ' must fit within an unsigned 64-bit lamport amount.');
  }
  return parsed;
}

function minimumOf(...values: bigint[]): bigint {
  return values.reduce((smallest, value) => value < smallest ? value : smallest);
}

export type CalculateWelpBuybackContributionInput = Readonly<{
  config: WelpBuybackAndBurnConfig;
  contributor: WelpBuybackContributor;
  lifetimeFeeShareEarnedLamports: string | bigint;
  verifiedBuybackSpendLamports: string | bigint;
  currentlyClaimableFeeShareLamports: string | bigint;
  maximumSpendLamports?: string | bigint;
  minimumSpendLamports?: string | bigint;
}>;

export type WelpBuybackContributionPlan = Readonly<{
  tier: WelpBuybackTier;
  contributor: WelpBuybackContributor;
  allocationBps: typeof WELP_BUYBACK_ALLOCATION_BPS;
  targetAllocationLamports: string;
  verifiedBuybackSpendLamports: string;
  remainingAllocationLamports: string;
  currentlyClaimableFeeShareLamports: string;
  maximumSpendLamports: string;
  eligibleSpendLamports: string;
  canPrepareTransaction: boolean;
  blockedReason: WelpBuybackBlockedReason | null;
}>;

/**
 * Caller-provided amounts must be verified from Solana. This pure helper
 * prepares a bounded plan only; it does not claim, buy, burn or access wallets.
 */
export function calculateWelpBuybackContributionPlan(
  input: CalculateWelpBuybackContributionInput,
): WelpBuybackContributionPlan {
  const config = validateWelpBuybackAndBurnConfig(input.config);
  if (input.contributor !== 'creator' && input.contributor !== 'partner') {
    throw new RangeError('Buyback contributor must be the original creator or configured WELP partner.');
  }
  const earned = parseLamports(input.lifetimeFeeShareEarnedLamports, 'Lifetime fee share earned');
  const spent = parseLamports(input.verifiedBuybackSpendLamports, 'Verified buyback spend');
  const claimable = parseLamports(input.currentlyClaimableFeeShareLamports, 'Currently claimable fee share');
  const maximumSpend = input.maximumSpendLamports === undefined
    ? U64_MAX
    : parseLamports(input.maximumSpendLamports, 'Maximum spend');
  const minimumSpend = input.minimumSpendLamports === undefined
    ? 1n
    : parseLamports(input.minimumSpendLamports, 'Minimum spend');

  const allocationBps = input.contributor === 'creator'
    ? config.creatorAllocationBps
    : config.partnerAllocationBps;
  const target = earned * BigInt(allocationBps) / 10_000n;
  if (spent > target) {
    throw new RangeError('Verified buyback spend exceeds this contributor allocation target.');
  }
  if (claimable > earned) {
    throw new RangeError('Currently claimable fee share exceeds verified lifetime fee share earned.');
  }

  const remaining = target - spent;
  const eligible = minimumOf(remaining, claimable, maximumSpend);
  let blockedReason: WelpBuybackBlockedReason | null = null;
  if (!config.enabled) {
    blockedReason = 'feature-disabled';
  } else if (eligible === 0n) {
    blockedReason = 'no-remaining-allocation';
  } else if (eligible < minimumSpend) {
    blockedReason = 'below-minimum';
  }

  return Object.freeze({
    tier: config.tier,
    contributor: input.contributor,
    allocationBps,
    targetAllocationLamports: target.toString(),
    verifiedBuybackSpendLamports: spent.toString(),
    remainingAllocationLamports: remaining.toString(),
    currentlyClaimableFeeShareLamports: claimable.toString(),
    maximumSpendLamports: maximumSpend.toString(),
    eligibleSpendLamports: eligible.toString(),
    canPrepareTransaction: blockedReason === null,
    blockedReason,
  });
}

export function formatWelpBuybackGrossFeeEquivalentPercent(
  contributor: WelpBuybackContributor,
): string {
  if (contributor === 'creator') {
    return (WELP_CREATOR_BUYBACK_GROSS_FEE_EQUIVALENT_BPS / 100).toFixed(2);
  }
  if (contributor === 'partner') {
    return (WELP_PARTNER_BUYBACK_GROSS_FEE_EQUIVALENT_BPS / 100).toFixed(2);
  }
  throw new RangeError('Buyback contributor must be the creator or WELP partner.');
}

export const WELP_BUYBACK_ACCOUNTING_LAMPORTS_PER_SOL = LAMPORTS_PER_SOL;
