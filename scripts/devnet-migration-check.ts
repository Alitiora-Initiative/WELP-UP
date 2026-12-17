#!/usr/bin/env node
/**
 * Read-only Devnet migration preflight against the already-initialized Blitz
 * and Titan PoolConfigs and their existing certified pools.
 *
 * This check never initializes a PoolConfig, creates a DBC pool, swaps, signs,
 * submits or simulates a migration. It verifies live account state and runs the
 * pinned Meteora SDK migration builder, then records whether the reserve has
 * actually reached the configured migration threshold.
 */
import { appendFile, readFile } from 'node:fs/promises';
import {
  DynamicBondingCurveClient,
  MigrationFeeOption,
  MigrationOption,
} from '@meteora-ag/dynamic-bonding-curve-sdk';
import { NATIVE_MINT } from '@solana/spl-token';
import { Connection, Keypair, PublicKey } from '@solana/web3.js';
import { decodeMeteoraPoolTelemetry, METEORA_DBC_PROGRAM_ID } from '../lib/meteora-dbc.ts';
import { buildWelpCurveConfig } from '../lib/launchpad/meteora-config.ts';
import { classifyDevnetMigrationEvidence } from '../lib/launchpad/devnet-migration-evidence.ts';

const ARCHIVE_PATH = new URL('../public/launchpad/devnet-certifications.json', import.meta.url);
const CONFIG_PATH = new URL('../src/config/launchpad.ts', import.meta.url);
const DBC_PROGRAM = new PublicKey(METEORA_DBC_PROGRAM_ID);

type ArchivedRecord = {
  status: string;
  network: string;
  poolConfigAddress: string;
  titanPoolConfigAddress?: string;
  payerAddress: string;
  token?: { mint?: string };
  poolAddress?: string;
  titanToken?: { mint?: string };
  titanPoolAddress?: string;
};

function solString(lamports: bigint): string {
  const whole = lamports / 1_000_000_000n;
  const fraction = (lamports % 1_000_000_000n).toString().padStart(9, '0').replace(/0+$/, '');
  return fraction ? whole.toString() + '.' + fraction : whole.toString();
}

function safeErrorMessage(error: unknown): string {
  let message = error instanceof Error ? error.message : 'Unknown Devnet migration-check error.';
  const apiKey = process.env.HELIUS_API_KEY?.trim();
  if (apiKey) message = message.replaceAll(apiKey, '[redacted]');
  return message
    .replace(/https?:\/\/[^\s"'\x60]+/g, '[Devnet RPC URL]')
    .replace(/([?&]api-key=)[^&\s"'\x60)]+/gi, '$1[redacted]')
    .replace(/[\r\n]+/g, ' ')
    .slice(0, 500);
}

function loadPersistentDevnetPayer(): { payer: Keypair; secretBytes: Uint8Array } {
  const raw = process.env.DEVNET_TEST_KEYPAIR?.trim();
  if (!raw) throw new Error('DEVNET_TEST_KEYPAIR is missing from the protected GitHub Actions secret.');

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error('DEVNET_TEST_KEYPAIR must be a Solana JSON keypair array.');
  }
  if (
    !Array.isArray(parsed)
    || parsed.length !== 64
    || parsed.some((value) => !Number.isInteger(value) || value < 0 || value > 255)
  ) {
    throw new Error('DEVNET_TEST_KEYPAIR must contain exactly 64 byte values.');
  }

  const secretBytes = Uint8Array.from(parsed as number[]);
  try {
    return { payer: Keypair.fromSecretKey(secretBytes), secretBytes };
  } catch {
    secretBytes.fill(0);
    throw new Error('DEVNET_TEST_KEYPAIR is not a valid Solana signer keypair.');
  }
}

function getDevnetConnection(): Connection {
  const apiKey = process.env.HELIUS_API_KEY?.trim();
  const endpoint = apiKey
    ? 'https://devnet.helius-rpc.com/?api-key=' + encodeURIComponent(apiKey)
    : 'https://api.devnet.solana.com';

  return new Connection(endpoint, {
    commitment: 'confirmed',
    confirmTransactionInitialTimeout: 60_000,
  });
}

async function verifyTier(
  connection: Connection,
  payer: Keypair,
  params: {
    tier: 'blitz' | 'titan';
    configAddress: string;
    poolAddress: string;
    mintAddress: string;
  },
) {
  const { tier, configAddress, poolAddress, mintAddress } = params;
  const configKey = new PublicKey(configAddress);
  const poolKey = new PublicKey(poolAddress);
  const mintKey = new PublicKey(mintAddress);
  const client = new DynamicBondingCurveClient(connection, 'confirmed');

  const [configAccount, poolAccount, config, pool] = await Promise.all([
    connection.getAccountInfo(configKey, 'confirmed'),
    connection.getAccountInfo(poolKey, 'confirmed'),
    client.state.getPoolConfig(configKey),
    client.state.getPool(poolKey),
  ]);

  if (!configAccount || !configAccount.owner.equals(DBC_PROGRAM)) {
    throw new Error(tier.toUpperCase() + ' existing PoolConfig is missing or is not owned by Meteora DBC. No replacement will be created.');
  }
  if (!poolAccount || !poolAccount.owner.equals(DBC_PROGRAM)) {
    throw new Error(tier.toUpperCase() + ' certified pool account is missing or is not owned by Meteora DBC.');
  }
  if (!config || !pool) throw new Error(tier.toUpperCase() + ' config or pool could not be decoded by the Meteora SDK.');
  if (!pool.poolState.config.equals(configKey)) {
    throw new Error(tier.toUpperCase() + ' pool does not reference the archived existing PoolConfig.');
  }
  if (!pool.poolState.baseMint.equals(mintKey)) {
    throw new Error(tier.toUpperCase() + ' pool base mint does not match the certified archive.');
  }
  if (!config.feeClaimer.equals(payer.publicKey)) {
    throw new Error(tier.toUpperCase() + ' PoolConfig fee claimer does not match DEVNET_TEST_KEYPAIR; refusing to use another signer.');
  }
  if (!config.quoteMint.equals(NATIVE_MINT)) {
    throw new Error(tier.toUpperCase() + ' quote mint is not native SOL/WSOL.');
  }
  if (config.migrationOption !== MigrationOption.MET_DAMM_V2) {
    throw new Error(tier.toUpperCase() + ' config is not set to DAMM v2 migration.');
  }
  if (config.migrationFeeOption !== MigrationFeeOption.FixedBps100) {
    throw new Error(tier.toUpperCase() + ' config does not use the expected 1.00% DAMM v2 fee tier.');
  }
  if (config.migrationFeePercentage !== 0 || config.creatorMigrationFeePercentage !== 0) {
    throw new Error(tier.toUpperCase() + ' config has unexpected DBC migration fee percentages.');
  }

  const expected = buildWelpCurveConfig({
    tier,
    totalTokenSupply: 1_000_000_000,
    tokenDecimals: 6,
  }).config;
  const threshold = BigInt(config.migrationQuoteThreshold.toString());
  if (threshold !== BigInt(expected.migrationQuoteThreshold.toString())) {
    throw new Error(tier.toUpperCase() + ' live migration threshold differs from the pinned Meteora SDK config.');
  }

  const decoded = decodeMeteoraPoolTelemetry(
    poolKey.toBase58(),
    poolAccount.owner.toBase58(),
    new Uint8Array(poolAccount.data),
    configKey.toBase58(),
    threshold,
    config.tokenDecimal,
  );
  if (!decoded || !decoded.spotPriceQuotePerToken) {
    throw new Error(tier.toUpperCase() + ' pool telemetry did not pass account-layout and price decoding.');
  }
  if (decoded.quoteReserveRaw < 0n) {
    throw new Error(tier.toUpperCase() + ' quote reserve cannot be negative.');
  }

  let migrationInstructionCount = 0;
  let dbcMigrationInstructionCount = 0;
  if (!decoded.migrated) {
    const migrationBuild = await client.migration.migrateToDammV2({
      payer: payer.publicKey,
      pool: poolKey,
    });
    migrationInstructionCount = migrationBuild.transaction.instructions.length;
    dbcMigrationInstructionCount = migrationBuild.transaction.instructions.filter(
      (instruction) => instruction.programId.equals(DBC_PROGRAM),
    ).length;

    // The SDK creates ephemeral NFT signers while preparing the transaction.
    // This read-only check never signs or submits; erase those generated bytes.
    migrationBuild.firstPositionNftKeypair.secretKey.fill(0);
    migrationBuild.secondPositionNftKeypair.secretKey.fill(0);
  }

  const result = classifyDevnetMigrationEvidence({
    tier,
    quoteReserveLamports: decoded.quoteReserveRaw.toString(),
    migrationThresholdLamports: threshold.toString(),
    progressBps: decoded.progressBps,
    poolAlreadyMigrated: decoded.migrated,
    migrationInstructionCount,
    dbcMigrationInstructionCount,
  });

  return {
    ...result,
    poolAddress: poolKey.toBase58(),
    poolMint: mintKey.toBase58(),
    poolConfigAddress: configKey.toBase58(),
    spotPriceSol: decoded.spotPriceQuotePerToken,
    quoteReserveSol: solString(decoded.quoteReserveRaw),
    migrationThresholdSol: solString(threshold),
    migrationSubmitted: false as const,
    signed: false,
    simulated: false,
  };
}

async function main(): Promise<void> {
  const { payer, secretBytes } = loadPersistentDevnetPayer();
  try {
    const archive = JSON.parse(await readFile(ARCHIVE_PATH, 'utf8')) as {
      schemaVersion: number;
      certifications: ArchivedRecord[];
    };
    if (archive.schemaVersion !== 1 || !Array.isArray(archive.certifications)) {
      throw new Error('Devnet certification archive is invalid; no new record will be written.');
    }
    const record = archive.certifications.find((item) =>
      item.status === 'passed' && item.network === 'devnet'
      && item.poolAddress && item.token?.mint
      && item.titanPoolAddress && item.titanToken?.mint
    );
    if (!record || !record.titanPoolConfigAddress) {
      throw new Error('A passed dual-tier Devnet archive with existing Blitz and Titan configs/pools is required.');
    }
    if (payer.publicKey.toBase58() !== record.payerAddress) {
      throw new Error('DEVNET_TEST_KEYPAIR public key does not match the certified Devnet test signer.');
    }

    const source = await readFile(CONFIG_PATH, 'utf8');
    const blitzConfig = source.match(/export const DEVNET_DBC_CONFIG = '([^']*)';/)?.[1] ?? '';
    const titanConfig = source.match(/export const DEVNET_TITAN_DBC_CONFIG = '([^']*)';/)?.[1] ?? '';
    if (blitzConfig !== record.poolConfigAddress || titanConfig !== record.titanPoolConfigAddress) {
      throw new Error('The checked-in Devnet config addresses differ from the certification archive. Refusing all create or replace operations.');
    }

    const connection = getDevnetConnection();
    const genesisHash = await connection.getGenesisHash();
    if (genesisHash !== 'EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG') {
      throw new Error('The selected RPC did not identify itself as Solana Devnet. No transaction was sent.');
    }

    const [blitz, titan] = await Promise.all([
      verifyTier(connection, payer, {
        tier: 'blitz',
        configAddress: record.poolConfigAddress,
        poolAddress: record.poolAddress!,
        mintAddress: record.token!.mint!,
      }),
      verifyTier(connection, payer, {
        tier: 'titan',
        configAddress: record.titanPoolConfigAddress,
        poolAddress: record.titanPoolAddress!,
        mintAddress: record.titanToken!.mint!,
      }),
    ]);

    const report = {
      status: 'passed',
      network: 'devnet',
      checkedAt: new Date().toISOString(),
      payerAddress: payer.publicKey.toBase58(),
      existingConfigsReused: true,
      configInitializationAttempted: false,
      poolCreationAttempted: false,
      buySellOrClaimAttempted: false,
      tiers: { blitz, titan },
      migrationSubmitted: false,
      note: 'This is a live-account and SDK-builder verification only. It does not sign, simulate or submit a DAMM v2 migration transaction.',
    };
    const json = JSON.stringify(report);
    const outputPath = process.env.GITHUB_OUTPUT;
    if (outputPath) {
      await appendFile(outputPath, 'migration_result=' + json + '\n');
    }
    process.stdout.write(json + '\n');
  } finally {
    payer.secretKey.fill(0);
    secretBytes.fill(0);
  }
}

main().catch((error) => {
  process.stderr.write('WELP Devnet migration check failed: ' + safeErrorMessage(error) + '\n');
  process.exitCode = 1;
});
