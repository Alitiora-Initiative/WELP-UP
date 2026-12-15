const LAMPORTS_PER_SOL = 1_000_000_000n;
const Q128 = 1n << 128n;

export function formatRawUnits(value: bigint, decimals: number, precision = decimals): string {
  if (value < 0n) throw new RangeError('Token amount cannot be negative.');
  if (!Number.isInteger(decimals) || decimals < 0 || decimals > 18) {
    throw new RangeError('Token decimals must be between 0 and 18.');
  }
  const scale = 10n ** BigInt(decimals);
  const whole = value / scale;
  const digits = Math.min(decimals, Math.max(0, precision));
  const fractional = digits === 0
    ? ''
    : ((value % scale) / (10n ** BigInt(decimals - digits)))
      .toString()
      .padStart(digits, '0')
      .replace(/0+$/, '');
  return fractional ? (whole.toString() + '.' + fractional) : whole.toString();
}

export function parseSolToLamports(value: string): bigint {
  const normalized = value.trim();
  if (!/^(?:0|[1-9]\d*)(?:\.\d{1,9})?$/.test(normalized)) {
    throw new RangeError('Enter a SOL amount with up to 9 decimal places.');
  }
  const [whole, fraction = ''] = normalized.split('.');
  const lamports = BigInt(whole) * LAMPORTS_PER_SOL
    + BigInt((fraction + '000000000').slice(0, 9));
  if (lamports <= 0n || lamports > (1n << 64n) - 1n) {
    throw new RangeError('SOL amount must fit in a positive u64 lamport value.');
  }
  return lamports;
}

export function formatSol(value: bigint): string {
  return formatRawUnits(value, 9, 9);
}

export function priceFromSqrtPriceQ64(
  sqrtPrice: bigint,
  baseDecimals: number,
  quoteDecimals = 9,
  precision = 12,
): string | null {
  if (sqrtPrice <= 0n) return null;
  if (
    !Number.isInteger(baseDecimals) || baseDecimals < 0 || baseDecimals > 18
    || !Number.isInteger(quoteDecimals) || quoteDecimals < 0 || quoteDecimals > 18
  ) return null;

  const scale = 10n ** BigInt(precision);
  const numerator = sqrtPrice * sqrtPrice * (10n ** BigInt(baseDecimals)) * scale;
  const denominator = Q128 * (10n ** BigInt(quoteDecimals));
  const scaledPrice = numerator / denominator;
  const whole = scaledPrice / scale;
  const fraction = (scaledPrice % scale).toString().padStart(precision, '0').replace(/0+$/, '');
  return fraction ? (whole.toString() + '.' + fraction) : whole.toString();
}

export function calculateQuoteUsd(quotePerToken: string | null, solUsd: number | null): string | null {
  if (!quotePerToken || solUsd === null || !Number.isFinite(solUsd) || solUsd <= 0) return null;
  const [whole, fraction = ''] = quotePerToken.split('.');
  const numerator = BigInt(whole + fraction) * BigInt(Math.round(solUsd * 1_000_000));
  const denominator = 10n ** BigInt(fraction.length) * 1_000_000n;
  const result = numerator * 1_000_000_000_000n / denominator;
  const integer = result / 1_000_000_000_000n;
  const decimal = (result % 1_000_000_000_000n).toString().padStart(12, '0').replace(/0+$/, '');
  return decimal ? (integer.toString() + '.' + decimal) : integer.toString();
}

export function formatBps(bps: number): string {
  if (!Number.isInteger(bps) || bps < 0) throw new RangeError('Basis points must be a non-negative integer.');
  return (bps / 100).toFixed(2) + '%';
}

/** DBC sends 20% of trading fees to protocol; creator and partner split the remaining 80%. */
export function grossTradingFeeShare(creatorTradingFeePercentage: number): {
  protocolPercent: number;
  creatorPercent: number;
  partnerPercent: number;
} {
  if (!Number.isInteger(creatorTradingFeePercentage) || creatorTradingFeePercentage < 0 || creatorTradingFeePercentage > 100) {
    throw new RangeError('Creator trading fee percentage must be between 0 and 100.');
  }
  return {
    protocolPercent: 20,
    creatorPercent: 80 * creatorTradingFeePercentage / 100,
    partnerPercent: 80 * (100 - creatorTradingFeePercentage) / 100,
  };
}

export function quoteReserveProgressBps(quoteReserve: bigint, migrationThreshold: bigint): number {
  if (quoteReserve < 0n || migrationThreshold <= 0n) return 0;
  if (quoteReserve >= migrationThreshold) return 10_000;
  return Number(quoteReserve * 10_000n / migrationThreshold);
}

/** Multiply a human quote/base price by the exact raw mint supply. */
export function calculateMarketCapQuote(
  quotePerToken: string | null,
  supplyRaw: bigint | null,
  supplyDecimals: number,
  precision = 9,
): string | null {
  if (!quotePerToken || supplyRaw === null || supplyRaw < 0n) return null;
  if (!Number.isInteger(supplyDecimals) || supplyDecimals < 0 || supplyDecimals > 18) return null;
  const [whole, fraction = ''] = quotePerToken.split('.');
  if (!/^\d+$/.test(whole) || (fraction && !/^\d+$/.test(fraction))) return null;
  const priceScale = 10n ** BigInt(fraction.length);
  const outputScale = 10n ** BigInt(precision);
  const numerator = BigInt(whole + fraction) * supplyRaw * outputScale;
  const denominator = priceScale * (10n ** BigInt(supplyDecimals));
  const scaled = numerator / denominator;
  const integer = scaled / outputScale;
  const decimal = (scaled % outputScale).toString().padStart(precision, '0').replace(/0+$/, '');
  return decimal ? (integer.toString() + '.' + decimal) : integer.toString();
}

export type FeeWindow = {
  active: boolean;
  periodsRemaining: number;
  secondsRemaining: number;
};

export function calculateFeeWindow(
  currentTimestamp: bigint,
  activationTimestamp: bigint,
  numberOfPeriods: number,
  periodFrequencySeconds: bigint,
): FeeWindow {
  if (
    !Number.isInteger(numberOfPeriods) || numberOfPeriods <= 0
    || periodFrequencySeconds <= 0n
    || currentTimestamp < 0n
    || activationTimestamp < 0n
  ) {
    return { active: false, periodsRemaining: 0, secondsRemaining: 0 };
  }
  const elapsed = currentTimestamp > activationTimestamp ? currentTimestamp - activationTimestamp : 0n;
  const elapsedPeriods = elapsed / periodFrequencySeconds;
  const totalPeriods = BigInt(numberOfPeriods);
  const remainingPeriods = elapsedPeriods >= totalPeriods ? 0n : totalPeriods - elapsedPeriods;
  const seconds = remainingPeriods * periodFrequencySeconds;
  const secondsRemaining = Number(seconds > BigInt(Number.MAX_SAFE_INTEGER) ? BigInt(Number.MAX_SAFE_INTEGER) : seconds);
  return {
    active: secondsRemaining > 0,
    periodsRemaining: Number(remainingPeriods),
    secondsRemaining,
  };
}

/** Format a DBC exponential base fee as a percentage using the on-chain 1e9 fee denominator. */
export function formatExponentialFeePercent(
  startFeeNumerator: bigint,
  reductionFactor: number,
  period: number,
  decimalPlaces = 4,
): string | null {
  if (
    startFeeNumerator < 0n
    || !Number.isInteger(reductionFactor) || reductionFactor < 0 || reductionFactor > 10_000
    || !Number.isInteger(period) || period < 0
    || !Number.isInteger(decimalPlaces) || decimalPlaces < 0 || decimalPlaces > 12
  ) return null;
  const scale = 10n ** BigInt(decimalPlaces);
  const reductionBase = BigInt(10_000 - reductionFactor);
  const denominator = 1_000_000_000n * (10_000n ** BigInt(period));
  const numerator = startFeeNumerator * (reductionBase ** BigInt(period)) * 100n * scale;
  const rounded = (numerator + denominator / 2n) / denominator;
  const whole = rounded / scale;
  const fraction = decimalPlaces
    ? (rounded % scale).toString().padStart(decimalPlaces, '0')
    : '';
  return decimalPlaces ? whole.toString() + '.' + fraction : whole.toString();
}

/** Calculate the currently scheduled linear or exponential DBC base fee. */
export function formatScheduledFeePercent(
  startFeeNumerator: bigint,
  reductionFactor: number,
  period: number,
  mode: number,
  endingFeeBps: number,
  decimalPlaces = 4,
): string | null {
  if (
    startFeeNumerator < 0n
    || !Number.isSafeInteger(reductionFactor) || reductionFactor < 0
    || !Number.isSafeInteger(period) || period < 0
    || (mode !== 0 && mode !== 1)
    || !Number.isSafeInteger(endingFeeBps) || endingFeeBps < 0
    || !Number.isInteger(decimalPlaces) || decimalPlaces < 0 || decimalPlaces > 12
  ) return null;

  if (mode === 1) {
    return formatExponentialFeePercent(startFeeNumerator, reductionFactor, period, decimalPlaces);
  }

  const endingNumerator = BigInt(endingFeeBps) * 100_000n;
  const reduction = BigInt(reductionFactor) * BigInt(period);
  const linearNumerator = startFeeNumerator > reduction ? startFeeNumerator - reduction : 0n;
  const feeNumerator = linearNumerator < endingNumerator ? endingNumerator : linearNumerator;
  const scale = 10n ** BigInt(decimalPlaces);
  const rounded = (feeNumerator * 100n * scale + 500_000_000n) / 1_000_000_000n;
  const whole = rounded / scale;
  const fraction = decimalPlaces ? rounded % scale : 0n;
  return decimalPlaces
    ? whole.toString() + '.' + fraction.toString().padStart(decimalPlaces, '0')
    : whole.toString();
}

