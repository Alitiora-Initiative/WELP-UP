/**
 * Minimal, defensive decoder for the Metaplex Token Metadata V1 account.
 *
 * Pool discovery uses Helius DAS first. DAS indexing can lag a fresh token
 * launch, so this decoder provides a second source for the immutable on-chain
 * name, symbol and metadata URI. It intentionally does not interpret arbitrary
 * account owners or fetch the metadata URI itself.
 */
export type MetaplexTokenMetadata = {
  name: string;
  symbol: string;
  uri: string;
};

const METADATA_V1_KEY = 4;
const MAX_NAME_BYTES = 128;
const MAX_SYMBOL_BYTES = 64;
const MAX_URI_BYTES = 200;

function readBorshString(
  bytes: Uint8Array,
  offset: number,
  maxBytes: number,
): { value: string; nextOffset: number } | null {
  if (offset < 0 || offset + 4 > bytes.length) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const length = view.getUint32(offset, true);
  const start = offset + 4;
  const end = start + length;
  if (length > maxBytes || end > bytes.length) return null;
  const value = new TextDecoder('utf-8', { fatal: true }).decode(bytes.subarray(start, end));
  return { value: value.replace(/\0+$/g, '').trim(), nextOffset: end };
}

export function decodeMetaplexTokenMetadataAccount(
  bytes: Uint8Array,
): MetaplexTokenMetadata | null {
  // Key + update authority + mint precede the three Borsh strings.
  if (bytes.length < 65 || bytes[0] !== METADATA_V1_KEY) return null;

  try {
    const name = readBorshString(bytes, 65, MAX_NAME_BYTES);
    if (!name) return null;
    const symbol = readBorshString(bytes, name.nextOffset, MAX_SYMBOL_BYTES);
    if (!symbol) return null;
    const uri = readBorshString(bytes, symbol.nextOffset, MAX_URI_BYTES);
    if (!uri) return null;
    if (!name.value || !symbol.value || !uri.value) return null;
    return {
      name: name.value.slice(0, 80),
      symbol: symbol.value.slice(0, 20),
      uri: uri.value,
    };
  } catch {
    return null;
  }
}
