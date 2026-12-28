import { decodeBase58, encodeBase58 } from '../meteora-dbc';

const EVENT_CPI_TAG = Uint8Array.from([0xe4, 0x45, 0xa5, 0x2e, 0x51, 0xcb, 0x9a, 0x1d]);
const CLAIM_EVENT_DISCRIMINATORS = {
  creator: Uint8Array.from([0x9a, 0xe4, 0xd7, 0xca, 0x85, 0x9b, 0xd6, 0x8a]),
  partner: Uint8Array.from([0x1a, 0x53, 0x75, 0xf0, 0x5c, 0xca, 0x70, 0xfe]),
  partner_creation: Uint8Array.from([0xae, 0xdf, 0x2c, 0x96, 0x91, 0x62, 0x59, 0xc3]),
} as const;

export type MeteoraDbcClaimEvent =
  | {
      type: 'creator' | 'partner';
      poolAddress: string;
      tokenBaseAmountRaw: bigint;
      tokenQuoteAmountRaw: bigint;
    }
  | {
      type: 'partner_creation';
      poolAddress: string;
      partner: string;
      creationFeeRaw: bigint;
      feeReceiver: string;
    };

function hasPrefix(data: Uint8Array, prefix: Uint8Array, offset = 0): boolean {
  return offset >= 0
    && offset + prefix.length <= data.length
    && prefix.every((byte, index) => data[offset + index] === byte);
}

function readU64LE(data: Uint8Array, offset: number): bigint | null {
  if (offset < 0 || offset + 8 > data.length) return null;
  return new DataView(data.buffer, data.byteOffset, data.byteLength).getBigUint64(offset, true);
}

/**
 * Decode a DBC Anchor event-CPI instruction. The caller must first verify that
 * the inner instruction was invoked by the Meteora DBC program.
 */
export function decodeMeteoraDbcClaimEventInstructionData(value: string): MeteoraDbcClaimEvent | null {
  const data = decodeBase58(value);
  if (!data || data.length < 16 || !hasPrefix(data, EVENT_CPI_TAG)) return null;

  const eventDiscriminator = data.slice(8, 16);
  const poolAddress = encodeBase58(data.slice(16, 48));

  if (hasPrefix(eventDiscriminator, CLAIM_EVENT_DISCRIMINATORS.creator)) {
    if (data.length !== 64) return null;
    const tokenBaseAmountRaw = readU64LE(data, 48);
    const tokenQuoteAmountRaw = readU64LE(data, 56);
    if (tokenBaseAmountRaw === null || tokenQuoteAmountRaw === null) return null;
    return { type: 'creator', poolAddress, tokenBaseAmountRaw, tokenQuoteAmountRaw };
  }

  if (hasPrefix(eventDiscriminator, CLAIM_EVENT_DISCRIMINATORS.partner)) {
    if (data.length !== 64) return null;
    const tokenBaseAmountRaw = readU64LE(data, 48);
    const tokenQuoteAmountRaw = readU64LE(data, 56);
    if (tokenBaseAmountRaw === null || tokenQuoteAmountRaw === null) return null;
    return { type: 'partner', poolAddress, tokenBaseAmountRaw, tokenQuoteAmountRaw };
  }

  if (hasPrefix(eventDiscriminator, CLAIM_EVENT_DISCRIMINATORS.partner_creation)) {
    if (data.length !== 120) return null;
    const creationFeeRaw = readU64LE(data, 80);
    if (creationFeeRaw === null) return null;
    return {
      type: 'partner_creation',
      poolAddress,
      partner: encodeBase58(data.slice(48, 80)),
      creationFeeRaw,
      feeReceiver: encodeBase58(data.slice(88, 120)),
    };
  }

  return null;
}
