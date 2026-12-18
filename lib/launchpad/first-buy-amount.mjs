const POSITIVE_SOL_DECIMAL = /^(?:0|[1-9][0-9]*)(?:[.][0-9]{1,9})?$/;

/** Validate a positive SOL amount using plain decimal notation and lamport precision. */
export function isValidFirstBuyAmount(value) {
  if (typeof value !== 'string') return false;
  const normalized = value.trim();
  if (!POSITIVE_SOL_DECIMAL.test(normalized)) return false;
  const amount = Number(normalized);
  return Number.isFinite(amount) && amount > 0;
}
