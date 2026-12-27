const MESSAGE_KEYS = [
  'message',
  'detail',
  'details',
  'reason',
  'error_description',
  'description',
  'title',
  'errors',
  'error',
  'cause',
] as const;

function extractMessage(value: unknown, depth = 0): string {
  if (depth > 6 || value === null || value === undefined) return '';
  if (typeof value === 'string') return value.trim();
  if (value instanceof Error) return value.message.trim();

  if (Array.isArray(value)) {
    for (const item of value) {
      const message = extractMessage(item, depth + 1);
      if (message) return message;
    }
    return '';
  }

  if (typeof value !== 'object') return '';
  const record = value as Record<string, unknown>;
  for (const key of MESSAGE_KEYS) {
    const message = extractMessage(record[key], depth + 1);
    if (message) return message;
  }
  return '';
}

/**
 * Convert API, Pinata, wallet and thrown errors into safe user-facing text.
 * Structured provider errors must never be passed directly to Error(string),
 * which turns objects into the unhelpful literal "[object Object]".
 */
export function metadataErrorMessage(value: unknown, fallback: string): string {
  const message = extractMessage(value);
  if (!message || /^\[object Object\]$/i.test(message)) return fallback;
  return message.length > 500 ? message.slice(0, 499) + '…' : message;
}
