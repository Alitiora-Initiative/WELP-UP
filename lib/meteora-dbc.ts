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
export const METEORA_DBC_CONFIG_COLLECT_FEE_MODE_OFFSET = 232;
export const METEORA_DBC_CONFIG_ACTIVATION_TYPE_OFFSET = 234;
export const METEORA_DBC_CONFIG_TOKEN_TYPE_OFFSET = 237;
export const METEORA_DBC_CONFIG_TRANSFER_FEE_BPS_OFFSET = 216;
export const METEORA_DBC_CONFIG_TRANSFER_FEE_WITHHELD_AUTHORITY_OFFSET = 218;
export const METEORA_DBC_CONFIG_MIGRATED_TRANSFER_FEE_AUTHORITY_OFFSET = 219;
export const METEORA_DBC_CONFIG_TRANSFER_FEE_FLAG_OFFSET = 220;
export const METEORA_DBC_CONFIG_PARTNER_LOCKED_LIQUIDITY_OFFSET = 239;
export const METEORA_DBC_CONFIG_PARTNER_LIQUIDITY_OFFSET = 240;
export const METEORA_DBC_CONFIG_CREATOR_LOCKED_LIQUIDITY_OFFSET = 241;
export const METEORA_DBC_CONFIG_CREATOR_LIQUIDITY_OFFSET = 242;
export const METEORA_DBC_CONFIG_VERSION_OFFSET = 236;
export const METEORA_DBC_CONFIG_QUOTE_TOKEN_FLAG_OFFSET = 238;
export const METEORA_DBC_CONFIG_MIGRATION_FEE_OPTION_OFFSET = 243;
export const METEORA_DBC_CONFIG_TOKEN_AUTHORITY_OFFSET = 246;
export const METEORA_DBC_CONFIG_MIGRATION_FEE_PERCENTAGE_OFFSET = 247;
export const METEORA_DBC_CONFIG_CREATOR_MIGRATION_FEE_PERCENTAGE_OFFSET = 248;
export const METEORA_DBC_CONFIG_MIGRATION_BASE_THRESHOLD_OFFSET = 272;
export const METEORA_DBC_CONFIG_MIGRATION_SQRT_PRICE_OFFSET = 280;
export const METEORA_DBC_CONFIG_PARTNER_LIQUIDITY_VESTING_OFFSET = 184;
export const METEORA_DBC_CONFIG_CREATOR_LIQUIDITY_VESTING_OFFSET = 200;
export const METEORA_DBC_CONFIG_MIGRATED_COLLECT_FEE_MODE_OFFSET = 360;
export const METEORA_DBC_CONFIG_MIGRATED_DYNAMIC_FEE_OFFSET = 361;
export const METEORA_DBC_CONFIG_MIGRATED_POOL_FEE_BPS_OFFSET = 362;
export const METEORA_DBC_CONFIG_MIGRATED_POOL_BASE_FEE_MODE_OFFSET = 364;
export const METEORA_DBC_CONFIG_FIRST_SWAP_MIN_FEE_OFFSET = 365;
export const METEORA_DBC_CONFIG_MIGRATED_COMPOUNDING_FEE_BPS_OFFSET = 366;
export const METEORA_DBC_CONFIG_SQRT_START_PRICE_OFFSET = 392;
export const METEORA_DBC_CONFIG_CURVE_OFFSET = 408;
export const METEORA_DBC_CONFIG_CURVE_POINT_SIZE = 32;
export const METEORA_DBC_CONFIG_CURVE_POINT_CAPACITY = 20;
export const METEORA_DBC_CONFIG_MIGRATION_QUOTE_THRESHOLD_OFFSET = 264;
export const METEORA_DBC_CONFIG_PRE_MIGRATION_SUPPLY_OFFSET = 344;
export const METEORA_DBC_CONFIG_POST_MIGRATION_SUPPLY_OFFSET = 352;
export const METEORA_DBC_CONFIG_POOL_CREATION_FEE_OFFSET = 368;
export const METEORA_DBC_CONFIG_BASE_FEE_CLIFF_OFFSET = 104;
export const METEORA_DBC_CONFIG_BASE_FEE_SECOND_FACTOR_OFFSET = 112;
export const METEORA_DBC_CONFIG_BASE_FEE_THIRD_FACTOR_OFFSET = 120;
export const METEORA_DBC_CONFIG_BASE_FEE_FIRST_FACTOR_OFFSET = 128;
export const METEORA_DBC_CONFIG_BASE_FEE_MODE_OFFSET = 130;
export const METEORA_DBC_CONFIG_DYNAMIC_FEE_INITIALIZED_OFFSET = 136;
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
// Published Meteora PoolState order: legacyCreationFeeBits (368), creationFeeBits (369), hasSwap (370).
const VIRTUAL_POOL_CREATION_FEE_BITS_OFFSET = 369;
const VIRTUAL_POOL_HAS_SWAP_OFFSET = 370;
const VIRTUAL_POOL_BASE_VAULT_OFFSET = 168;
const VIRTUAL_POOL_QUOTE_VAULT_OFFSET = 200;

const BASE58_ALPHABET = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
const BASE58_INDEX = new Map<string, bigint>(Array.from(BASE58_ALPHABET, (character, index): [string, bigint] => [character, BigInt(index)]));

export type LiquidityVestingSnapshot = {
  initialized: number;
  vestingPercentage: number;
  bpsPerPeriod: number;
  numberOfPeriods: number;
  frequency: number;
  cliffDurationFromMigrationTime: number;
};

export type MeteoraDbcPoolConfig = {
  quoteMint: string;
  feeClaimer: string;
  leftoverReceiver: string;
  version: number;
  quoteTokenFlag: number;
  transferFeeBasisPoints: number;
  transferFeeWithheldAuthority: number;
  migratedTransferFeeAuthorityOption: number;
  transferFeeFlag: number;
  collectFeeMode: number;
  migrationOption: number;
  activationType: number;
  tokenDecimals: number;
  tokenType: number;
  partnerPermanentLockedLiquidityPercentage: number;
  partnerLiquidityPercentage: number;
  creatorPermanentLockedLiquidityPercentage: number;
  creatorLiquidityPercentage: number;
  fixedTokenSupplyFlag: number;
  creatorTradingFeePercentage: number;
  tokenUpdateAuthority: number;
  migrationFeeOption: number;
  migrationFeePercentage: number;
  creatorMigrationFeePercentage: number;
  migrationQuoteThresholdRaw: bigint;
  migrationBaseThresholdRaw: bigint;
  migrationSqrtPriceRaw: bigint;
  lockedVestingConfig: {
    amountPerPeriod: bigint;
    cliffDurationFromMigrationTime: bigint;
    frequency: bigint;
    numberOfPeriods: bigint;
    cliffUnlockAmount: bigint;
  };
  sqrtStartPriceRaw: bigint;
  partnerLiquidityVesting: LiquidityVestingSnapshot;
  creatorLiquidityVesting: LiquidityVestingSnapshot;
  migratedCollectFeeMode: number;
  migratedDynamicFee: number;
  migratedPoolFeeBps: number;
  migratedPoolBaseFeeMode: number;
  enableFirstSwapWithMinFee: number;
  migratedCompoundingFeeBps: number;
  curve: Array<{ sqrtPriceRaw: bigint; liquidityRaw: bigint }>;
  preMigrationTokenSupplyRaw: bigint;
  postMigrationTokenSupplyRaw: bigint;
  poolCreationFeeRaw: bigint;
  baseFee: {
    cliffFeeNumerator: bigint;
    periodFrequency: bigint;
    reductionFactor: bigint;
    numberOfPeriods: number;
    mode: number;
    dynamicFeeInitialized: number;
  };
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
  creationFeeBits: number;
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

function readU16LE(data: Uint8Array, offset: number): number {
  if (offset < 0 || offset + 2 > data.length) throw new RangeError('DBC account data is shorter than its published u16 field.');
  return new DataView(data.buffer, data.byteOffset, data.byteLength).getUint16(offset, true);
}

function readU32LE(data: Uint8Array, offset: number): number {
  if (offset < 0 || offset + 4 > data.length) throw new RangeError('DBC account data is shorter than its published u32 field.');
  return new DataView(data.buffer, data.byteOffset, data.byteLength).getUint32(offset, true);
}

function decodeLiquidityVesting(data: Uint8Array, offset: number): LiquidityVestingSnapshot {
  if (offset < 0 || offset + 16 > data.length) throw new RangeError('DBC account data is shorter than its liquidity vesting field.');
  return {
    initialized: data[offset],
    vestingPercentage: data[offset + 1],
    bpsPerPeriod: readU16LE(data, offset + 4),
    numberOfPeriods: readU16LE(data, offset + 6),
    frequency: readU32LE(data, offset + 8),
    cliffDurationFromMigrationTime: readU32LE(data, offset + 12),
  };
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
      leftoverReceiver: readPubkey(data, 72),
      version: data[METEORA_DBC_CONFIG_VERSION_OFFSET],
      quoteTokenFlag: data[METEORA_DBC_CONFIG_QUOTE_TOKEN_FLAG_OFFSET],
      transferFeeBasisPoints: readU16LE(data, METEORA_DBC_CONFIG_TRANSFER_FEE_BPS_OFFSET),
      transferFeeWithheldAuthority: data[METEORA_DBC_CONFIG_TRANSFER_FEE_WITHHELD_AUTHORITY_OFFSET],
      migratedTransferFeeAuthorityOption: data[METEORA_DBC_CONFIG_MIGRATED_TRANSFER_FEE_AUTHORITY_OFFSET],
      transferFeeFlag: data[METEORA_DBC_CONFIG_TRANSFER_FEE_FLAG_OFFSET],
      collectFeeMode: data[METEORA_DBC_CONFIG_COLLECT_FEE_MODE_OFFSET],
      migrationOption: data[METEORA_DBC_CONFIG_MIGRATION_OPTION_OFFSET],
      activationType: data[METEORA_DBC_CONFIG_ACTIVATION_TYPE_OFFSET],
      tokenDecimals: data[METEORA_DBC_CONFIG_TOKEN_DECIMALS_OFFSET],
      tokenType: data[METEORA_DBC_CONFIG_TOKEN_TYPE_OFFSET],
      partnerPermanentLockedLiquidityPercentage: data[METEORA_DBC_CONFIG_PARTNER_LOCKED_LIQUIDITY_OFFSET],
      partnerLiquidityPercentage: data[METEORA_DBC_CONFIG_PARTNER_LIQUIDITY_OFFSET],
      creatorPermanentLockedLiquidityPercentage: data[METEORA_DBC_CONFIG_CREATOR_LOCKED_LIQUIDITY_OFFSET],
      creatorLiquidityPercentage: data[METEORA_DBC_CONFIG_CREATOR_LIQUIDITY_OFFSET],
      fixedTokenSupplyFlag: data[METEORA_DBC_CONFIG_FIXED_SUPPLY_FLAG_OFFSET],
      creatorTradingFeePercentage: data[METEORA_DBC_CONFIG_CREATOR_TRADING_FEE_PERCENTAGE_OFFSET],
      tokenUpdateAuthority: data[METEORA_DBC_CONFIG_TOKEN_AUTHORITY_OFFSET],
      migrationFeeOption: data[METEORA_DBC_CONFIG_MIGRATION_FEE_OPTION_OFFSET],
      migrationFeePercentage: data[METEORA_DBC_CONFIG_MIGRATION_FEE_PERCENTAGE_OFFSET],
      creatorMigrationFeePercentage: data[METEORA_DBC_CONFIG_CREATOR_MIGRATION_FEE_PERCENTAGE_OFFSET],
      migrationQuoteThresholdRaw: readU64LE(data, METEORA_DBC_CONFIG_MIGRATION_QUOTE_THRESHOLD_OFFSET),
      migrationBaseThresholdRaw: readU64LE(data, METEORA_DBC_CONFIG_MIGRATION_BASE_THRESHOLD_OFFSET),
      migrationSqrtPriceRaw: readU128LE(data, METEORA_DBC_CONFIG_MIGRATION_SQRT_PRICE_OFFSET),
      lockedVestingConfig: {
        amountPerPeriod: readU64LE(data, 296),
        cliffDurationFromMigrationTime: readU64LE(data, 304),
        frequency: readU64LE(data, 312),
        numberOfPeriods: readU64LE(data, 320),
        cliffUnlockAmount: readU64LE(data, 328),
      },
      sqrtStartPriceRaw: readU128LE(data, METEORA_DBC_CONFIG_SQRT_START_PRICE_OFFSET),
      partnerLiquidityVesting: decodeLiquidityVesting(data, METEORA_DBC_CONFIG_PARTNER_LIQUIDITY_VESTING_OFFSET),
      creatorLiquidityVesting: decodeLiquidityVesting(data, METEORA_DBC_CONFIG_CREATOR_LIQUIDITY_VESTING_OFFSET),
      migratedCollectFeeMode: data[METEORA_DBC_CONFIG_MIGRATED_COLLECT_FEE_MODE_OFFSET],
      migratedDynamicFee: data[METEORA_DBC_CONFIG_MIGRATED_DYNAMIC_FEE_OFFSET],
      migratedPoolFeeBps: readU16LE(data, METEORA_DBC_CONFIG_MIGRATED_POOL_FEE_BPS_OFFSET),
      migratedPoolBaseFeeMode: data[METEORA_DBC_CONFIG_MIGRATED_POOL_BASE_FEE_MODE_OFFSET],
      enableFirstSwapWithMinFee: data[METEORA_DBC_CONFIG_FIRST_SWAP_MIN_FEE_OFFSET],
      migratedCompoundingFeeBps: readU16LE(data, METEORA_DBC_CONFIG_MIGRATED_COMPOUNDING_FEE_BPS_OFFSET),
      curve: Array.from({ length: METEORA_DBC_CONFIG_CURVE_POINT_CAPACITY }, (_, index) => {
        const offset = METEORA_DBC_CONFIG_CURVE_OFFSET + index * METEORA_DBC_CONFIG_CURVE_POINT_SIZE;
        return { sqrtPriceRaw: readU128LE(data, offset), liquidityRaw: readU128LE(data, offset + 16) };
      }).filter((point) => point.sqrtPriceRaw > 0n || point.liquidityRaw > 0n),
      preMigrationTokenSupplyRaw: readU64LE(data, METEORA_DBC_CONFIG_PRE_MIGRATION_SUPPLY_OFFSET),
      postMigrationTokenSupplyRaw: readU64LE(data, METEORA_DBC_CONFIG_POST_MIGRATION_SUPPLY_OFFSET),
      poolCreationFeeRaw: readU64LE(data, METEORA_DBC_CONFIG_POOL_CREATION_FEE_OFFSET),
      baseFee: {
        cliffFeeNumerator: readU64LE(data, METEORA_DBC_CONFIG_BASE_FEE_CLIFF_OFFSET),
        periodFrequency: readU64LE(data, METEORA_DBC_CONFIG_BASE_FEE_SECOND_FACTOR_OFFSET),
        reductionFactor: readU64LE(data, METEORA_DBC_CONFIG_BASE_FEE_THIRD_FACTOR_OFFSET),
        numberOfPeriods: new DataView(data.buffer, data.byteOffset, data.byteLength).getUint16(METEORA_DBC_CONFIG_BASE_FEE_FIRST_FACTOR_OFFSET, true),
        mode: data[METEORA_DBC_CONFIG_BASE_FEE_MODE_OFFSET],
        dynamicFeeInitialized: data[METEORA_DBC_CONFIG_DYNAMIC_FEE_INITIALIZED_OFFSET],
      },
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
    creationFeeBits: data[VIRTUAL_POOL_CREATION_FEE_BITS_OFFSET],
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
