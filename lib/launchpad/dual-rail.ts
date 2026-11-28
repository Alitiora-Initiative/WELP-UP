export type LaunchRail = 'meteora-dbc' | 'raydium-launchlab';

export const MAX_WELP_SUPPLY = 1_000_000_000n;
export const U64_MAX_BASE_UNITS = 18_446_744_073_709_551_615n;
export const METEORA_DBC_DECIMALS = Object.freeze({ min: 6, max: 9 });

export const LAUNCH_SUPPLY_PRESETS = Object.freeze([
  { label: '1M', value: '1000000' },
  { label: '21M', value: '21000000' },
  { label: '100M', value: '100000000' },
  { label: '200M', value: '200000000' },
  { label: '1B', value: '1000000000' },
]);

export function calculateRawBaseUnits(wholeSupply: string, decimals: number): bigint {
  if (!/^\d+$/.test(wholeSupply)) throw new RangeError('Supply must be a whole number.');
  if (!Number.isInteger(decimals) || decimals < 0 || decimals > 9) {
    throw new RangeError('Decimals must be an integer between 0 and 9.');
  }
  const supply = BigInt(wholeSupply);
  if (supply < 1n || supply > MAX_WELP_SUPPLY) {
    throw new RangeError('Supply must be between 1 and 1,000,000,000 whole tokens.');
  }
  const raw = supply * (10n ** BigInt(decimals));
  if (raw > U64_MAX_BASE_UNITS) throw new RangeError('Raw token supply exceeds the SPL u64 limit.');
  return raw;
}

export function formatRawBaseUnits(wholeSupply: string, decimals: number): string {
  return calculateRawBaseUnits(wholeSupply, decimals).toLocaleString('en-US');
}

export function decimalExplanation(decimals: number): string {
  if (decimals === 0) return '0 decimals · indivisible whole-token units';
  if (decimals === 6) return '6 decimals · common SPL token precision';
  if (decimals === 9) return '9 decimals · maximum WELP precision';
  return `${decimals} decimals · ${10 ** decimals} base units per whole token`;
}

export function getLaunchRailAvailability(rail: LaunchRail, decimals: number) {
  if (rail === 'meteora-dbc') {
    if (!Number.isInteger(decimals) || decimals < METEORA_DBC_DECIMALS.min || decimals > METEORA_DBC_DECIMALS.max) {
      return {
        available: false as const,
        state: 'unsupported-precision' as const,
        reason: 'Meteora DBC token configurations support 6–9 decimals. Choose a supported precision for this rail.',
      };
    }
    return {
      available: false as const,
      state: 'integration-pending' as const,
      reason: 'The DBC SDK transaction builder, verified Partner Config, and fee-claim reconciliation are not deployed in WELP yet.',
    };
  }
  return {
    available: false as const,
    state: 'integration-pending' as const,
    reason: 'The LaunchLab SDK builder, verified PlatformConfig, and fee-claim reconciliation are not deployed in WELP yet.',
  };
}

export function calculateLeanBudget(solUsdPrice: number) {
  if (!Number.isFinite(solUsdPrice) || solUsdPrice <= 0) {
    throw new RangeError('A current positive SOL/USD price is required.');
  }
  const allocations = [
    { key: 'programs-and-configs', label: 'Programs and provider configs', usd: 80 },
    { key: 'official-token', label: 'WELPUP token launch', usd: 10 },
    { key: 'referral-accounts-and-operations', label: 'Referral accounts and operations', usd: 10 },
  ];
  return {
    totalUsd: 100,
    solUsdPrice,
    allocations: allocations.map((item) => ({ ...item, sol: item.usd / solUsdPrice })),
  };
}
