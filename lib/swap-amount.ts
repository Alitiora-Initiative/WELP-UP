/**
 * Validate raw SPL-token / SOL input amounts before requesting a quote.
 * Solana token amounts and lamports use unsigned 64-bit instruction fields.
 * This is a protocol representation bound, not a WELP buy-size cap.
 */
export const MAX_RAW_SWAP_AMOUNT = (1n << 64n) - 1n;

export function validateRawSwapAmount(amount: string): string | null {
  if (!/^\\d{1,20}$/.test(amount)) {
    return 'Enter a valid positive amount in the token’s smallest units.';
  }

  const rawAmount = BigInt(amount);
  if (rawAmount <= 0n) {
    return 'Enter an amount greater than zero.';
  }
  if (rawAmount > MAX_RAW_SWAP_AMOUNT) {
    return 'The amount exceeds Solana token-program u64 representation. Reduce the amount to a valid token balance.';
  }
  return null;
}
