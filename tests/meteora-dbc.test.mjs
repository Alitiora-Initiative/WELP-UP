import test from 'node:test';
import assert from 'node:assert/strict';
import {
  METEORA_DBC_PROGRAM_ID,
  METEORA_DBC_POOL_CONFIG_DISCRIMINATOR,
  METEORA_DBC_VIRTUAL_POOL_DISCRIMINATOR,
  METEORA_DBC_TRANSFER_HOOK_POOL_DISCRIMINATOR,
  METEORA_DBC_WSOL_MINT,
  decodeBase58,
  encodeBase58,
  decodeMeteoraPoolConfig,
  decodeMeteoraPoolTelemetry,
  decodeMeteoraVirtualPool,
  formatBaseUnits,
} from '../lib/meteora-dbc.ts';

const configAddress = '11111111111111111111111111111111';
const creatorAddress = 'Vote111111111111111111111111111111111111111';
const mintAddress = 'So11111111111111111111111111111111111111112';
const baseVaultAddress = 'Vote111111111111111111111111111111111111111';
const quoteVaultAddress = 'Stake11111111111111111111111111111111111111';

function writePubkey(data, offset, address) {
  const bytes = decodeBase58(address);
  assert.ok(bytes);
  assert.equal(bytes.length, 32);
  data.set(bytes, offset);
}

function makeConfig() {
  const data = new Uint8Array(1048);
  data.set(METEORA_DBC_POOL_CONFIG_DISCRIMINATOR, 0);
  writePubkey(data, 8, METEORA_DBC_WSOL_MINT);
  writePubkey(data, 40, creatorAddress);
  writePubkey(data, 72, creatorAddress);
  data[232] = 0;
  data[233] = 1;
  data[234] = 0;
  data[236] = 1;
  data[235] = 6;
  data[237] = 0;
  data[239] = 50;
  data[240] = 0;
  data[241] = 50;
  data[242] = 0;
  data[244] = 1;
  data[245] = 50;
  data[246] = 1;
  const view = new DataView(data.buffer);
  view.setBigUint64(104, 200_000_000n, true);
  view.setBigUint64(112, 1n, true);
  view.setBigUint64(120, 247n, true);
  view.setUint16(128, 120, true);
  data[130] = 1;
  data[136] = 0;
  view.setBigUint64(264, 35_000_000_000n, true);
  view.setBigUint64(280, 206_240_868_561_779_742n, true);
  view.setBigUint64(392, 78_262_906_951_996_693n, true);
  view.setBigUint64(408, 206_240_868_561_779_742n, true);
  view.setBigUint64(424, 100_000n, true);
  view.setBigUint64(344, 1_000_000_000_000_000n, true);
  view.setBigUint64(352, 1_000_000_000_000_000n, true);
  view.setBigUint64(368, 10_000_000n, true);
  return data;
}

function makePool(quoteReserve, migrated = false, creationFeeBits = 0) {
  const data = new Uint8Array(424);
  data.set(METEORA_DBC_VIRTUAL_POOL_DISCRIMINATOR, 0);
  writePubkey(data, 72, configAddress);
  writePubkey(data, 104, creatorAddress);
  writePubkey(data, 136, mintAddress);
  writePubkey(data, 168, baseVaultAddress);
  writePubkey(data, 200, quoteVaultAddress);
  const view = new DataView(data.buffer);
  view.setBigUint64(232, 1_250_000_000n, true);
  view.setBigUint64(240, quoteReserve, true);
  view.setBigUint64(256, 2_000_000_000n, true);
  view.setBigUint64(272, 3_000_000_000n, true);
  view.setBigUint64(280, 0n, true);
  view.setBigUint64(288, 1n, true);
  view.setBigUint64(296, 123n, true);
  data[304] = 0;
  data[305] = migrated ? 1 : 0;
  data[308] = migrated ? 2 : 0;
  view.setBigUint64(336, 5_000_000_000n, true);
  view.setBigUint64(360, 3_000_000_000n, true);
  data[369] = creationFeeBits;
  data[370] = 1;
  return data;
}

test('base58 encoding round-trips zero and non-zero public keys', () => {
  for (const address of [configAddress, creatorAddress, mintAddress]) {
    const bytes = decodeBase58(address);
    assert.ok(bytes);
    assert.equal(encodeBase58(bytes), address);
  }
  assert.equal(decodeBase58('0not-base58'), null);
});

test('PoolConfig decoding verifies owner, discriminator and fields', () => {
  const config = decodeMeteoraPoolConfig(METEORA_DBC_PROGRAM_ID, makeConfig());
  assert.ok(config);
  assert.equal(config.quoteMint, METEORA_DBC_WSOL_MINT);
  assert.equal(config.feeClaimer, creatorAddress);
  assert.equal(config.migrationOption, 1);
  assert.equal(config.version, 1);
  assert.equal(config.tokenDecimals, 6);
  assert.equal(config.fixedTokenSupplyFlag, 1);
  assert.equal(config.creatorTradingFeePercentage, 50);
  assert.equal(config.migrationQuoteThresholdRaw, 35_000_000_000n);
  assert.equal(config.collectFeeMode, 0);
  assert.equal(config.activationType, 0);
  assert.equal(config.tokenType, 0);
  assert.equal(config.partnerPermanentLockedLiquidityPercentage, 50);
  assert.equal(config.partnerLiquidityPercentage, 0);
  assert.equal(config.creatorPermanentLockedLiquidityPercentage, 50);
  assert.equal(config.creatorLiquidityPercentage, 0);
  assert.equal(config.tokenUpdateAuthority, 1);
  assert.equal(config.preMigrationTokenSupplyRaw, 1_000_000_000_000_000n);
  assert.equal(config.postMigrationTokenSupplyRaw, 1_000_000_000_000_000n);
  assert.equal(config.poolCreationFeeRaw, 10_000_000n);
  assert.equal(config.migrationSqrtPriceRaw, 206_240_868_561_779_742n);
  assert.equal(config.sqrtStartPriceRaw, 78_262_906_951_996_693n);
  assert.equal(config.migrationFeePercentage, 0);
  assert.equal(config.creatorMigrationFeePercentage, 0);
  assert.equal(config.partnerLiquidityVesting.vestingPercentage, 0);
  assert.equal(config.creatorLiquidityVesting.vestingPercentage, 0);
  assert.equal(config.curve.length, 1);
  assert.equal(config.curve[0].sqrtPriceRaw, 206_240_868_561_779_742n);
  assert.equal(config.curve[0].liquidityRaw, 100_000n);
  assert.equal(config.quoteTokenFlag, 0);
  assert.equal(config.transferFeeFlag, 0);
  assert.equal(config.transferFeeBasisPoints, 0);
  assert.equal(config.lockedVestingConfig.amountPerPeriod, 0n);
  assert.equal(config.enableFirstSwapWithMinFee, 0);
  assert.equal(config.baseFee.cliffFeeNumerator, 200_000_000n);
  assert.equal(config.baseFee.periodFrequency, 1n);
  assert.equal(config.baseFee.reductionFactor, 247n);
  assert.equal(config.baseFee.numberOfPeriods, 120);
  assert.equal(config.baseFee.mode, 1);
  assert.equal(config.baseFee.dynamicFeeInitialized, 0);
});

test('PoolConfig decoder rejects wrong owner, discriminator and truncated data', () => {
  assert.equal(decodeMeteoraPoolConfig(configAddress, makeConfig()), null);
  const invalid = makeConfig();
  invalid[0] ^= 0xff;
  assert.equal(decodeMeteoraPoolConfig(METEORA_DBC_PROGRAM_ID, invalid), null);
  assert.equal(decodeMeteoraPoolConfig(METEORA_DBC_PROGRAM_ID, makeConfig().slice(0, 1047)), null);
});

test('VirtualPool decoder uses the config at byte 72 and computes exact progress', () => {
  const pool = decodeMeteoraVirtualPool(creatorAddress, METEORA_DBC_PROGRAM_ID, makePool(68_000_000_000n), configAddress, 85_000_000_000n);
  assert.ok(pool);
  assert.equal(pool.configAddress, configAddress);
  assert.equal(pool.creator, creatorAddress);
  assert.equal(pool.baseMint, mintAddress);
  assert.equal(pool.quoteReserve, '68');
  assert.equal(pool.progressBps, 8_000);
  assert.equal(pool.migrated, false);
  assert.equal(pool.poolKind, 'virtual');
});

test('VirtualPool decoder rejects mismatched config and zero threshold', () => {
  assert.equal(decodeMeteoraVirtualPool(creatorAddress, METEORA_DBC_PROGRAM_ID, makePool(1n), mintAddress, 85_000_000_000n), null);
  assert.equal(decodeMeteoraVirtualPool(creatorAddress, METEORA_DBC_PROGRAM_ID, makePool(1n), configAddress, 0n), null);
});

test('VirtualPool migration progress never exceeds 100 percent', () => {
  const pool = decodeMeteoraVirtualPool(creatorAddress, METEORA_DBC_PROGRAM_ID, makePool(90_000_000_000n, true), configAddress, 85_000_000_000n);
  assert.ok(pool);
  assert.equal(pool.progressBps, 10_000);
  assert.equal(pool.migrated, true);
});


test('extended PoolState telemetry exposes the partner/protocol pool-creation fee claim bits', () => {
  const partnerClaimed = decodeMeteoraPoolTelemetry(
    creatorAddress,
    METEORA_DBC_PROGRAM_ID,
    makePool(12_000_000_000n, false, 0b10),
    configAddress,
    35_000_000_000n,
    6,
  );
  const protocolClaimed = decodeMeteoraPoolTelemetry(
    creatorAddress,
    METEORA_DBC_PROGRAM_ID,
    makePool(12_000_000_000n, false, 0b01),
    configAddress,
    35_000_000_000n,
    6,
  );
  assert.ok(partnerClaimed);
  assert.ok(protocolClaimed);
  assert.equal(partnerClaimed.creationFeeBits, 0b10);
  assert.equal(protocolClaimed.creationFeeBits, 0b01);
});

test('raw unit formatting uses integer arithmetic', () => {
  assert.equal(formatBaseUnits(1_234_567_890n, 9), '1.23456789');
  assert.equal(formatBaseUnits(5_000_000_000n, 9), '5');
  assert.equal(formatBaseUnits(123n, 0), '123');
  assert.throws(() => formatBaseUnits(-1n, 9), RangeError);
});

test('transfer-hook pool discriminator uses the shared PoolState account layout', () => {
  const data = makePool(10_000_000_000n);
  data.set(METEORA_DBC_TRANSFER_HOOK_POOL_DISCRIMINATOR, 0);
  const pool = decodeMeteoraVirtualPool(creatorAddress, METEORA_DBC_PROGRAM_ID, data, configAddress, 85_000_000_000n);
  assert.ok(pool);
  assert.equal(pool.poolKind, 'transfer-hook');
  assert.equal(pool.quoteReserve, '10');
});


test('extended PoolState telemetry decodes vaults, price, migration and claimable trading fees', () => {
  const pool = decodeMeteoraPoolTelemetry(
    creatorAddress,
    METEORA_DBC_PROGRAM_ID,
    makePool(12_000_000_000n),
    configAddress,
    35_000_000_000n,
    6,
  );
  assert.ok(pool);
  assert.equal(pool.baseVault, baseVaultAddress);
  assert.equal(pool.quoteVault, quoteVaultAddress);
  assert.equal(pool.spotPriceQuotePerToken, '0.001');
  assert.equal(pool.sqrtPriceRaw, (1n << 64n).toString());
  assert.equal(pool.activationPoint, '123');
  assert.equal(pool.poolType, 'spl');
  assert.equal(pool.protocolQuoteFeeRaw, '2000000000');
  assert.equal(pool.partnerQuoteFeeRaw, '3000000000');
  assert.equal(pool.creatorQuoteFeeRaw, '3000000000');
  assert.equal(pool.totalTradingQuoteFeeRaw, '5000000000');
  assert.equal(pool.creationFeeBits, 0);
  assert.equal(pool.hasSwap, true);
});
