/**
 * Read-only decoders for Meteora Dynamic Bonding Curve (DBC) v0.2.2 accounts.
 * Layout constants are derived from the published Meteora DBC IDL. These
 * helpers never build or submit transactions and never hold signing material.
 */
export const METEORA_DBC_PROGRAM_ID = 'dbcij3LWUppWqq96dh6gJWwBifmcGfLSB5D4DuSMaqN';
export const METEORA_DBC_POOL_AUTHORITY = 'FhVo3mqL8PW5pH5U2CN4XE33DokiyZnUwuGpH2hmHLuM';
export const METEORA_DBC_WSOL_MINT = 'So11111111111111111111111111111111111111112';

export const METEORA_DBC_POOL_CONFIG_DISCRIMINATOR = Uint8Array.of(26, 108, 14, 123, 116, 230, 129, 43);
export const METEORA_DBC_VIRTUAL_POOL_DISCRIMINATOR = Uint8Array.of(213, 224, 5, 209, 98, 69, 119, 92);
export const METEORA_DBC_TRANSFER_HOOK_POOL_DISCRIMINATOR = Uint8Array.of(237, 219, 184, 23, 42, 189, 169, 35);

// VirtualPool = 8-byte discriminator + 416-byte bytemuck PoolState.
// PoolState starts with a 64-byte VolatilityTracker, then its config pubkey.
export const METEORA_DBC_VIRTUAL_POOL_DATA_SIZE = 424;
export const METEORA_DBC_VIRTUAL_POOL_CONFIG_OFFSET = 72;

// PoolConfig bytemuck offsets include the 8-byte Anchor discriminator.
export const METEORA_DBC_CONFIG_QUOTE_MINT_OFFSET = 8;
export const METEORA_DBC_CONFIG_FEE_CLAIMER_OFFSET = 40;
export const METEORA_DBC_CONFIG_MIGRATION_OPTION_OFFSET = 233;
export const METEORA_DBC_CONFIG_TOKEN_DECIMALS_OFFSET = 235;
export const METEORA_DBC_CONFIG_FIXED_SUPPLY_FLAG_OFFSET = 244;
export const METEORA_DBC_CONFIG_CREATOR_TRADING_FEE_PERCENTAGE_OFFSET = 245;
export const METEORA_DBC_CONFIG_MIGRATION_QUOTE_THRESHOLD_OFFSET = 264;
export const METEORA_DBC_POOL_CONFIG_DATA_SIZE = 1048;

// PoolState bytemuck offsets include the 8-byte Anchor discriminator.
const VIRTUAL_POOL_CREATOR_OFFSET = 104;
const VIRTUAL_POOL_BASE_MINT_OFFSET = 136;
const VIRTUAL_POOL_BASE_RESERVE_OFFSET = 232;
const VIRTUAL_POOL_QUOTE_RESERVE_OFFSET = 240;
const VIRTUAL_POOL_PROTOCOL_QUOTE_FEE_OFFSET = 256;
const VIRTUAL_POOL_PARTNER_QUOTE_FEE_OFFSET = 272;
const VIRTUAL_POOL_SQRT_PRICE_OFFSET = 280;
const VIRTUAL_POOL_ACTIVATION_POINT_OFFSET = 296;
const VIRTUAL_POOL_POOL_TYPE_OFFSET = 304;
const VIRTUAL_POOL_IS_MIGRATED_OFFSET = 305;
const VIRTUAL_POOL_MIGRATION_PROGRESS_OFFSET = 308;
const VIRTUAL_POOL_METRICS_TOTAL_TRADING_QUOTE_FEE_OFFSET = 336;
const VIRTUAL_POOL_CREATOR_QUOTE_FEE_OFFSET = 360;
const VIRTUAL_POOL_HAS_SWAP_OFFSET = 370;
const VIRTUAL_POOL_BASE_VAULT_OFFSET = 168;
const VIRTUAL_POOL_QUOTE_VAULT_OFFSET = 200;

const BASE58_ALPHABET = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
const BASE58_INDEX = new Map<string, bigint>(Array.from(BASE58_ALPHABET, (character, index): [string, bigint] => [character, BigInt(index)]));

export type MeteoraDbcPoolConfig = {
  quoteMint: string;
  feeClaimer: string;
  migrationOption: number;
  tokenDecimals: number;
  fixedTokenSupplyFlag: number;
  creatorTradingFeePercentage: number;
  migrationQuoteThresholdRaw: bigint;
};

export type MeteoraDbcPool = {
  poolAddress: string;
  configAddress: string;
  creator: string;
  baseMint: string;
  baseReserveRaw: bigint;
  quoteReserveRaw: bigint;
  quoteReserve: string;
  migrated: boolean;
  poolKind: 'virtual' | 'transfer-hook';
  progressBps: number;
};

export type MeteoraDbcPoolTelemetry = MeteoraDbcPool & {
  baseVault: string;
  quoteVault: string;
  sqrtPriceRaw: string;
  spotPriceQuotePerToken: string | null;
  activationPoint: string;
  poolType: 'spl' | 'token-2022' | 'unknown';
  migrationProgress: number;
  protocolQuoteFeeRaw: string;
  partnerQuoteFeeRaw: string;
  creatorQuoteFeeRaw: string;
  totalTradingQuoteFeeRaw: string;
  hasSwap: boolean;
};

export function decodeBase58(value: string): Uint8Array | null {
  if (!value || !/^[1-9A-HJ-NP-Za-km-z]+$/.test(value)) return null;
  let number = 0n;
  for (const character of value) {
    const digit = BASE58_INDEX.get(character);
    if (digit === undefined) return null;
    number = number * 58n + digit;
  }

  const decoded: number[] = [];
  while (number > 0n) {
    decoded.unshift(Number(number & 0xffn));
    number >>= 8n;
  }
  let leadingZeroes = 0;
  while (leadingZeroes < value.length && value[leadingZeroes] === '1') leadingZeroes += 1;
  const output = new Uint8Array(leadingZeroes + decoded.length);
  decoded.forEach((byte, index) => { output[leadingZeroes + index] = byte; });
  return output;
}

export function encodeBase58(value: Uint8Array): string {
  if (value.length === 0) return '';
  let number = 0n;
  for (const byte of value) number = (number << 8n) | BigInt(byte);

  let encoded = '';
  while (number > 0n) {
    const remainder = Number(number % 58n);
    encoded = BASE58_ALPHABET[remainder] + encoded;
    number /= 58n;
  }

  let leadingZeroes = 0;
  while (leadingZeroes < value.length && value[leadingZeroes] === 0) leadingZeroes += 1;
  return '1'.repeat(leadingZeroes) + encoded;
}

function hasDiscriminator(data: Uint8Array, discriminator: Uint8Array): boolean {
  if (data.length < discriminator.length) return false;
  return discriminator.every((byte, index) => data[index] === byte);
}

function readU64LE(data: Uint8Array, offset: number): bigint {
  if (offset < 0 || offset + 8 > data.length) throw new RangeError('DBC account data is shorter than its published layout.');
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  return view.getBigUint64(offset, true);
}

function readU128LE(data: Uint8Array, offset: number): bigint {
  if (offset < 0 || offset + 16 > data.length) throw new RangeError('DBC account data is shorter than its published u128 field.');
  return readU64LE(data, offset) | (readU64LE(data, offset + 8) << 64n);
}


function priceFromSqrtPrice(sqrtPrice: bigint, baseDecimals: number, quoteDecimals = 9): string | null {
  if (sqrtPrice <= 0n || !Number.isInteger(baseDecimals) || baseDecimals < 0 || baseDecimals > 18) return null;
  const scale = 1_000_000_000_000n;
  const numerator = sqrtPrice * sqrtPrice * (10n ** BigInt(baseDecimals)) * scale;
  const denominator = (1n << 128n) * (10n ** BigInt(quoteDecimals));
  const scaled = numerator / denominator;
  const whole = scaled / scale;
  const fraction = (scaled % scale).toString().padStart(12, '0').replace(/0+$/, '');
  return fraction ? (whole.toString() + '.' + fraction) : whole.toString();
}

function readPubkey(data: Uint8Array, offset: number): string {
  if (offset < 0 || offset + 32 > data.length) throw new RangeError('DBC account pubkey is outside the account data.');
  return encodeBase58(data.slice(offset, offset + 32));
}

export function formatBaseUnits(value: bigint, decimals: number): string {
  if (value < 0n) throw new RangeError('Token amount cannot be negative.');
  if (!Number.isInteger(decimals) || decimals < 0 || decimals > 18) {
    throw new RangeError('Token decimals must be an integer between 0 and 18.');
  }
  if (decimals === 0) return value.toString();
  const scale = 10n ** BigInt(decimals);
  const whole = value / scale;
  const fraction = (value % scale).toString().padStart(decimals, '0').replace(/0+$/, '');
  return fraction ? `${whole.toString()}.${fraction}` : whole.toString();
}

export function decodeMeteoraPoolConfig(owner: string, data: Uint8Array): MeteoraDbcPoolConfig | null {
  if (owner !== METEORA_DBC_PROGRAM_ID) return null;
  if (data.length !== METEORA_DBC_POOL_CONFIG_DATA_SIZE) return null;
  if (!hasDiscriminator(data, METEORA_DBC_POOL_CONFIG_DISCRIMINATOR)) return null;
  try {
    return {
      quoteMint: readPubkey(data, METEORA_DBC_CONFIG_QUOTE_MINT_OFFSET),
      feeClaimer: readPubkey(data, METEORA_DBC_CONFIG_FEE_CLAIMER_OFFSET),
      migrationOption: data[METEORA_DBC_CONFIG_MIGRATION_OPTION_OFFSET],
      tokenDecimals: data[METEORA_DBC_CONFIG_TOKEN_DECIMALS_OFFSET],
      fixedTokenSupplyFlag: data[METEORA_DBC_CONFIG_FIXED_SUPPLY_FLAG_OFFSET],
      creatorTradingFeePercentage: data[METEORA_DBC_CONFIG_CREATOR_TRADING_FEE_PERCENTAGE_OFFSET],
      migrationQuoteThresholdRaw: readU64LE(data, METEORA_DBC_CONFIG_MIGRATION_QUOTE_THRESHOLD_OFFSET),
    };
  } catch {
    return null;
  }
}

export function decodeMeteoraPoolTelemetry(
  poolAddress: string,
  owner: string,
  data: Uint8Array,
  expectedConfigAddress: string,
  migrationQuoteThresholdRaw: bigint,
  tokenDecimals: number,
): MeteoraDbcPoolTelemetry | null {
  const pool = decodeMeteoraVirtualPool(
    poolAddress,
    owner,
    data,
    expectedConfigAddress,
    migrationQuoteThresholdRaw,
  );
  if (!pool || data.length < METEORA_DBC_VIRTUAL_POOL_DATA_SIZE) return null;

  const sqrtPriceRaw = readU128LE(data, VIRTUAL_POOL_SQRT_PRICE_OFFSET);
  const poolTypeFlag = data[VIRTUAL_POOL_POOL_TYPE_OFFSET];
  const migrationProgress = data[VIRTUAL_POOL_MIGRATION_PROGRESS_OFFSET];

  return {
    ...pool,
    baseVault: readPubkey(data, VIRTUAL_POOL_BASE_VAULT_OFFSET),
    quoteVault: readPubkey(data, VIRTUAL_POOL_QUOTE_VAULT_OFFSET),
    sqrtPriceRaw: sqrtPriceRaw.toString(),
    spotPriceQuotePerToken: priceFromSqrtPrice(sqrtPriceRaw, tokenDecimals, 9),
    activationPoint: readU64LE(data, VIRTUAL_POOL_ACTIVATION_POINT_OFFSET).toString(),
    poolType: poolTypeFlag === 0 ? 'spl' : poolTypeFlag === 1 ? 'token-2022' : 'unknown',
    migrationProgress,
    protocolQuoteFeeRaw: readU64LE(data, VIRTUAL_POOL_PROTOCOL_QUOTE_FEE_OFFSET).toString(),
    partnerQuoteFeeRaw: readU64LE(data, VIRTUAL_POOL_PARTNER_QUOTE_FEE_OFFSET).toString(),
    creatorQuoteFeeRaw: readU64LE(data, VIRTUAL_POOL_CREATOR_QUOTE_FEE_OFFSET).toString(),
    totalTradingQuoteFeeRaw: readU64LE(data, VIRTUAL_POOL_METRICS_TOTAL_TRADING_QUOTE_FEE_OFFSET).toString(),
    hasSwap: data[VIRTUAL_POOL_HAS_SWAP_OFFSET] === 1,
  };
}

export function decodeMeteoraVirtualPool(
  poolAddress: string,
  owner: string,
  data: Uint8Array,
  expectedConfigAddress: string,
  migrationQuoteThresholdRaw: bigint,
): MeteoraDbcPool | null {
  if (owner !== METEORA_DBC_PROGRAM_ID) return null;
  if (data.length < METEORA_DBC_VIRTUAL_POOL_DATA_SIZE) return null;
  const poolKind = hasDiscriminator(data, METEORA_DBC_VIRTUAL_POOL_DISCRIMINATOR)
    ? 'virtual'
    : hasDiscriminator(data, METEORA_DBC_TRANSFER_HOOK_POOL_DISCRIMINATOR)
      ? 'transfer-hook'
      : null;
  if (!poolKind) return null;
  if (readPubkey(data, METEORA_DBC_VIRTUAL_POOL_CONFIG_OFFSET) !== expectedConfigAddress) return null;
  if (migrationQuoteThresholdRaw <= 0n) return null;

  const quoteReserveRaw = readU64LE(data, VIRTUAL_POOL_QUOTE_RESERVE_OFFSET);
  const progressNumerator = quoteReserveRaw * 10_000n;
  const progressBps = progressNumerator >= migrationQuoteThresholdRaw * 10_000n
    ? 10_000
    : Number(progressNumerator / migrationQuoteThresholdRaw);

  return {
    poolAddress,
    configAddress: expectedConfigAddress,
    creator: readPubkey(data, VIRTUAL_POOL_CREATOR_OFFSET),
    baseMint: readPubkey(data, VIRTUAL_POOL_BASE_MINT_OFFSET),
    baseReserveRaw: readU64LE(data, VIRTUAL_POOL_BASE_RESERVE_OFFSET),
    quoteReserveRaw,
    quoteReserve: formatBaseUnits(quoteReserveRaw, 9),
    migrated: data[VIRTUAL_POOL_IS_MIGRATED_OFFSET] === 1,
    poolKind,
    progressBps,
  };
}
