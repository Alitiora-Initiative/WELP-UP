export function parseRetryAfterMs(value: string | null, now = Date.now()): number | null {
  if (!value?.trim()) return null;
  const numeric = Number(value.trim());
  if (Number.isFinite(numeric) && numeric >= 0) return Math.ceil(numeric * 1_000);
  const date = Date.parse(value);
  if (!Number.isFinite(date)) return null;
  return Math.max(0, date - now);
}

export function defaultRpcRetryDelayMs(attempt: number): number {
  return Math.min(2_000, 400 * (2 ** Math.max(0, attempt)));
}


/**
 * Helius may temporarily return -32004 when the block for a recent read slot
 * is not yet available on the serving backend. This is safe to retry only for
 * read-only RPC methods; callers enforce that transaction methods are excluded.
 */
export function isRetryableRpcErrorCode(code: number | undefined): boolean {
  return code === -32004;
}
