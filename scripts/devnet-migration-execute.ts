#!/usr/bin/env node
/**
 * Explicitly approved Devnet-only funded migration test for an already
 * initialized WELP Blitz or Titan pool. No PoolConfig/pool creation, sells,
 * fee claims, Mainnet access, or cluster changes.
 */
import { readFile, writeFile } from 'node:fs/promises';
import BN from 'bn.js';
import {
  DynamicBondingCurveClient,
  MigrationFeeOption,
  MigrationOption,
  SwapMode,
  getCurrentPoint,
  deriveDammV2PoolAddress,
} from '@meteora-ag/dynamic-bonding-curve-sdk';
import { CpAmm } from '@meteora-ag/cp-amm-sdk';
import { NATIVE_MINT } from '@solana/spl-token';
import {
  ComputeBudgetProgram,
  Connection,
  Keypair,
  PublicKey,
  sendAndConfirmTransaction,
  Transaction,
} from '@solana/web3.js';
import { decodeMeteoraPoolTelemetry, METEORA_DBC_PROGRAM_ID } from '../lib/meteora-dbc.ts';
import { buildWelpCurveConfig } from '../lib/launchpad/meteora-config.ts';

const LAMPORTS_PER_SOL = 1_000_000_000n;
const SAFETY_RESERVE_LAMPORTS = 500_000_000n;
const ARCHIVE_PATH = new URL('../public/launchpad/devnet-certifications.json', import.meta.url);
const CONFIG_PATH = new URL('../src/config/launchpad.ts', import.meta.url);
const DBC_PROGRAM = new PublicKey(METEORA_DBC_PROGRAM_ID);
const DAMM_V2_FIXED_BPS_100_CONFIG = new PublicKey('Hv8Lmzmnju6m7kcokVKvwqz7QPmdX9XfKjJsXz8RXcjp');
const DEVNET_GENESIS_HASH = 'EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG';
const EXPECTED_PAYER = 'GhCXCeZN1PyaEdCr7TJSrjy1UGds5PzHy94WzbHs3mxr';

type Tier = 'blitz' | 'titan';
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

type PositionEvidence = {
  position: string;
  permanentLockedLiquidity: string;
  unlockedLiquidity: string;
  vestedLiquidity: string;
};

function parseSol(value: string, label: string): bigint {
  const trimmed = value.trim();
  if (!/^(?:0|[1-9]\d*)(?:\.\d{1,9})?$/.test(trimmed)) {
    throw new Error(label + ' must be a positive SOL amount with up to 9 decimal places.');
  }
  const [whole, fraction = ''] = trimmed.split('.');
  const lamports = BigInt(whole) * LAMPORTS_PER_SOL + BigInt((fraction + '000000000').slice(0, 9));
  if (lamports <= 0n) throw new Error(label + ' must be greater than zero.');
  return lamports;
}

function solString(lamports: bigint): string {
  const whole = lamports / LAMPORTS_PER_SOL;
  const fraction = (lamports % LAMPORTS_PER_SOL).toString().padStart(9, '0').replace(/0+$/, '');
  return fraction ? whole.toString() + '.' + fraction : whole.toString();
}

function safeErrorMessage(error: unknown): string {
  let message = error instanceof Error ? error.message : 'Unknown Devnet migration execution error.';
  const apiKey = process.env.HELIUS_API_KEY?.trim();
  if (apiKey) message = message.replaceAll(apiKey, '[redacted]');
  return message
    .replace(/https?:\/\/\S+/g, '[Devnet RPC URL]')
    .replace(/([?&]api-key=)[^&\s)]+/gi, '$1[redacted]')
    .replace(/[\r\n]+/g, ' ')
    .slice(0, 700);
}

function loadPersistentDevnetPayer(): { payer: Keypair; secretBytes: Uint8Array } {
  const raw = process.env.DEVNET_TEST_KEYPAIR?.trim();
  if (!raw) throw new Error('DEVNET_TEST_KEYPAIR is not available to this protected Devnet workflow.');
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error('DEVNET_TEST_KEYPAIR must be a Solana JSON byte-array keypair.');
  }
  if (!Array.isArray(parsed) || parsed.length !== 64
    || parsed.some((value) => !Number.isInteger(value) || value < 0 || value > 255)) {
    throw new Error('DEVNET_TEST_KEYPAIR must contain exactly 64 byte values.');
  }
  const secretBytes = Uint8Array.from(parsed as number[]);
  try {
    return { payer: Keypair.fromSecretKey(secretBytes), secretBytes };
  } catch {
    secretBytes.fill(0);
    throw new Error('DEVNET_TEST_KEYPAIR is not a valid Solana signer.');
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

function addComputeBudget(transaction: Transaction, units: number): Transaction {
  transaction.instructions.unshift(ComputeBudgetProgram.setComputeUnitLimit({ units }));
  return transaction;
}

class DevnetSimulationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'DevnetSimulationError';
  }
}

function isInsufficientLiquidityError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return /insufficient.?liquidity|liquidity in bonding curve is insufficient/i.test(message);
}

async function simulateAndSend(
  connection: Connection,
  payer: Keypair,
  transaction: Transaction,
  extraSigners: Keypair[] = [],
): Promise<string> {
  const blockhash = await connection.getLatestBlockhash('confirmed');
  transaction.feePayer = payer.publicKey;
  transaction.recentBlockhash = blockhash.blockhash;
  const signers = [payer, ...extraSigners];
  const simulation = await connection.simulateTransaction(transaction, signers);
  if (simulation.value.err) {
    const details = (simulation.value.logs ?? []).slice(-8).join(' | ');
    throw new DevnetSimulationError('Devnet transaction simulation failed: ' + JSON.stringify(simulation.value.err) + (details ? ' Logs: ' + details : ''));
  }
  return sendAndConfirmTransaction(connection, transaction, signers, {
    commitment: 'confirmed',
    preflightCommitment: 'confirmed',
    maxRetries: 3,
  });
}

async function readPool(
  connection: Connection,
  poolAddress: PublicKey,
  configAddress: PublicKey,
  mintAddress: PublicKey,
  payerAddress: PublicKey,
  threshold: bigint,
  tokenDecimals: number,
) {
  const client = new DynamicBondingCurveClient(connection, 'confirmed');
  const [account, pool] = await Promise.all([
    connection.getAccountInfo(poolAddress, 'confirmed'),
    client.state.getPool(poolAddress),
  ]);
  if (!account || !account.owner.equals(DBC_PROGRAM) || !pool) {
    throw new Error('Existing ' + poolAddress.toBase58() + ' DBC pool is missing, has the wrong owner, or cannot be decoded.');
  }
  if (!pool.poolState.config.equals(configAddress)) throw new Error('Existing pool no longer references the archived immutable PoolConfig.');
  if (!pool.poolState.baseMint.equals(mintAddress)) throw new Error('Existing pool mint does not match the archived Devnet mint.');
  if (!pool.poolState.creator.equals(payerAddress)) throw new Error('Existing pool creator does not match DEVNET_TEST_KEYPAIR.');
  const telemetry = decodeMeteoraPoolTelemetry(
    poolAddress.toBase58(),
    account.owner.toBase58(),
    new Uint8Array(account.data),
    configAddress.toBase58(),
    threshold,
    tokenDecimals,
  );
  if (!telemetry) throw new Error('Existing DBC pool telemetry failed owner/layout/threshold validation.');
  return { pool, telemetry };
}

async function verifyDammV2State(
  connection: Connection,
  mint: PublicKey,
): Promise<{
  dammPoolAddress: string;
  poolExists: boolean;
  positionCount: number;
  permanentLockedLiquidity: string;
  unlockedLiquidity: string;
  vestedLiquidity: string;
  positions: PositionEvidence[];
  permanentLockObserved: boolean;
}> {
  const dammPoolAddress = deriveDammV2PoolAddress(DAMM_V2_FIXED_BPS_100_CONFIG, mint, NATIVE_MINT);
  const cpAmm = new CpAmm(connection);
  try {
    await cpAmm.fetchPoolState(dammPoolAddress);
  } catch {
    throw new Error('DBC is marked migrated but the expected FixedBps100 DAMM v2 pool cannot be read at ' + dammPoolAddress.toBase58() + '.');
  }
  const positions = await cpAmm.getAllPositionsByPool(dammPoolAddress);
  const evidence: PositionEvidence[] = positions.map((item) => ({
    position: item.publicKey.toBase58(),
    permanentLockedLiquidity: item.account.permanentLockedLiquidity.toString(),
    unlockedLiquidity: item.account.unlockedLiquidity.toString(),
    vestedLiquidity: item.account.vestedLiquidity.toString(),
  }));
  const permanentLocked = evidence.reduce((sum, item) => sum + BigInt(item.permanentLockedLiquidity), 0n);
  const lockedPositionCount = evidence.filter((item) => BigInt(item.permanentLockedLiquidity) > 0n).length;
  const unlocked = evidence.reduce((sum, item) => sum + BigInt(item.unlockedLiquidity), 0n);
  const vested = evidence.reduce((sum, item) => sum + BigInt(item.vestedLiquidity), 0n);
  if (positions.length < 2 || lockedPositionCount < 2 || permanentLocked <= 0n || unlocked !== 0n || vested !== 0n) {
    throw new Error('DAMM v2 verification is incomplete: expected two permanently locked migration positions and zero unlocked/vested liquidity. Positions=' + positions.length + ', lockedPositions=' + lockedPositionCount + ', permanentLocked=' + permanentLocked.toString() + ', unlocked=' + unlocked.toString() + ', vested=' + vested.toString());
  }
  return {
    dammPoolAddress: dammPoolAddress.toBase58(),
    poolExists: true,
    positionCount: positions.length,
    permanentLockedLiquidity: permanentLocked.toString(),
    unlockedLiquidity: unlocked.toString(),
    vestedLiquidity: vested.toString(),
    positions: evidence,
    permanentLockObserved: permanentLocked > 0n,
  };
}

async function run(): Promise<void> {
  const tierValue = process.env.WELP_TIER?.trim().toLowerCase();
  if (tierValue !== 'blitz' && tierValue !== 'titan') throw new Error('WELP_TIER must be exactly blitz or titan.');
  const tier: Tier = tierValue;
  if (process.env.CONFIRM_DEVNET_EXECUTION !== 'true') {
    throw new Error('Set CONFIRM_DEVNET_EXECUTION=true only when approving real Devnet buy and migration transactions.');
  }
  const maxBuyLamports = parseSol(process.env.MAX_BUY_SOL?.trim() ?? '', 'MAX_BUY_SOL');
  const chunkLamports = parseSol(process.env.BUY_CHUNK_SOL?.trim() ?? '1', 'BUY_CHUNK_SOL');
  if (chunkLamports > 2_000_000_000n) throw new Error('BUY_CHUNK_SOL cannot exceed 2 SOL per transaction.');
  if (maxBuyLamports > 20_000_000_000n) throw new Error('MAX_BUY_SOL cannot exceed 20 SOL for one run.');

  const { payer, secretBytes } = loadPersistentDevnetPayer();
  const report: Record<string, unknown> = {
    status: 'started',
    network: 'devnet',
    tier,
    payerAddress: payer.publicKey.toBase58(),
    maxBuySol: solString(maxBuyLamports),
    chunkSol: solString(chunkLamports),
    buyInputLamports: '0',
    buySignatures: [],
    migrationSubmitted: false,
    permanentLockVerified: false,
  };
  const reportPath = new URL('../devnet-migration-execution-report.json', import.meta.url);
  try {
    if (payer.publicKey.toBase58() !== EXPECTED_PAYER) {
      throw new Error('DEVNET_TEST_KEYPAIR did not resolve to the certified Devnet test signer GhCX...3mxr.');
    }
    const archive = JSON.parse(await readFile(ARCHIVE_PATH, 'utf8')) as {
      schemaVersion: number;
      certifications: ArchivedRecord[];
      forcedMigrationTests?: Record<string, unknown>[];
    };
    if (archive.schemaVersion !== 1 || !Array.isArray(archive.certifications)) {
      throw new Error('Devnet certification archive is invalid.');
    }
    const record = archive.certifications.find((item) =>
      item.status === 'passed' && item.network === 'devnet' && item.payerAddress === EXPECTED_PAYER
      && item.poolAddress && item.token?.mint && item.titanPoolAddress && item.titanToken?.mint
    );
    if (!record || !record.titanPoolConfigAddress) throw new Error('The certified existing Blitz/Titan Devnet archive is incomplete.');

    const source = await readFile(CONFIG_PATH, 'utf8');
    const blitzConstant = source.match(/export const DEVNET_DBC_CONFIG = '([^']*)';/)?.[1] ?? '';
    const titanConstant = source.match(/export const DEVNET_TITAN_DBC_CONFIG = '([^']*)';/)?.[1] ?? '';
    if (blitzConstant !== record.poolConfigAddress || titanConstant !== record.titanPoolConfigAddress) {
      throw new Error('The checked-in Devnet config addresses differ from the certified archive; no setup or replacement will be attempted.');
    }

    const configAddress = new PublicKey(tier === 'blitz' ? record.poolConfigAddress : record.titanPoolConfigAddress);
    const poolAddress = new PublicKey(tier === 'blitz' ? record.poolAddress! : record.titanPoolAddress!);
    const mintAddress = new PublicKey(tier === 'blitz' ? record.token!.mint! : record.titanToken!.mint!);
    const connection = getDevnetConnection();
    const genesis = await connection.getGenesisHash();
    if (genesis !== DEVNET_GENESIS_HASH) throw new Error('RPC did not identify itself as Solana Devnet. No transaction was sent.');

    const client = new DynamicBondingCurveClient(connection, 'confirmed');
    const configAccount = await connection.getAccountInfo(configAddress, 'confirmed');
    const config = await client.state.getPoolConfig(configAddress);
    if (!configAccount || !configAccount.owner.equals(DBC_PROGRAM) || !config) {
      throw new Error('The existing ' + tier.toUpperCase() + ' PoolConfig is missing or not owned by Meteora DBC. No replacement will be created.');
    }
    if (!config.feeClaimer.equals(payer.publicKey)) throw new Error('Existing PoolConfig fee claimer does not match DEVNET_TEST_KEYPAIR.');
    if (!config.quoteMint.equals(NATIVE_MINT)) throw new Error('Existing PoolConfig quote mint is not native SOL/WSOL.');
    if (config.migrationOption !== MigrationOption.MET_DAMM_V2 || config.migrationFeeOption !== MigrationFeeOption.FixedBps100) {
      throw new Error('Existing PoolConfig is not configured for the expected DAMM v2 FixedBps100 migration.');
    }
    if (config.migrationFeePercentage !== 0 || config.creatorMigrationFeePercentage !== 0) {
      throw new Error('Existing PoolConfig has unexpected migration fee percentages.');
    }
    const expected = buildWelpCurveConfig({ tier, totalTokenSupply: 1_000_000_000, tokenDecimals: 6 }).config;
    const threshold = BigInt(config.migrationQuoteThreshold.toString());
    if (threshold !== BigInt(expected.migrationQuoteThreshold.toString())) {
      throw new Error('Existing on-chain migration threshold differs from the pinned Meteora SDK config.');
    }
    report.poolConfigAddress = configAddress.toBase58();
    report.poolAddress = poolAddress.toBase58();
    report.tokenMint = mintAddress.toBase58();
    report.migrationThresholdSol = solString(threshold);

    const balanceBefore = BigInt(await connection.getBalance(payer.publicKey, 'confirmed'));
    report.walletBalanceBeforeSol = solString(balanceBefore);

    let current = await readPool(connection, poolAddress, configAddress, mintAddress, payer.publicKey, threshold, config.tokenDecimal);
    report.initialQuoteReserveSol = current.telemetry.quoteReserve;
    if (current.pool.poolState.isMigrated !== 1) {
      if (current.telemetry.quoteReserveRaw >= threshold) {
        report.note = 'Threshold already reached; no more buys will be sent. Proceeding to migration.';
      } else {
        const deficit = threshold - current.telemetry.quoteReserveRaw;
        report.initialReserveDeficitSol = solString(deficit);
        const availableForBuys = balanceBefore > SAFETY_RESERVE_LAMPORTS
          ? balanceBefore - SAFETY_RESERVE_LAMPORTS
          : 0n;
        const effectiveBudget = maxBuyLamports < availableForBuys ? maxBuyLamports : availableForBuys;
        report.effectiveBuyBudgetSol = solString(effectiveBudget);
        if (effectiveBudget <= 0n) {
          throw new Error('Wallet balance cannot preserve the 0.5 SOL migration/network safety reserve; no buys were sent.');
        }
        if (effectiveBudget < deficit) {
          throw new Error('Available capped buy budget is smaller than the live reserve shortfall; no buys were sent. Shortfall=' + solString(deficit) + ' SOL, available buy budget=' + solString(effectiveBudget) + ' SOL.');
        }
      }

      const availableForBuys = balanceBefore > SAFETY_RESERVE_LAMPORTS
        ? balanceBefore - SAFETY_RESERVE_LAMPORTS
        : 0n;
      const effectiveBudget = maxBuyLamports < availableForBuys ? maxBuyLamports : availableForBuys;
      let spent = 0n;
      const signatures: string[] = [];
      const reserveHistory: Array<{
        reserveSol: string;
        progressBps: number;
        signature: string;
        fillMode: 'exact-in' | 'partial-fill';
        requestedInputSol: string;
        actualInputSol: string;
      }> = [];
      while (current.telemetry.quoteReserveRaw < threshold && spent < effectiveBudget) {
        const remainingBudget = effectiveBudget - spent;
        const amountInLamports = remainingBudget < chunkLamports ? remainingBudget : chunkLamports;
        if (current.pool.poolState.isMigrated === 1) break;
        let currentPoint = await getCurrentPoint(connection, config.activationType);
        const amountIn = new BN(amountInLamports.toString());
        let swapMode = SwapMode.ExactIn;
        let quote: ReturnType<typeof client.pool.swapQuote2>;

        // Use ExactIn for normal buys. Only the terminal curve buy may need
        // PartialFill, where Meteora consumes the amount the remaining curve
        // liquidity can actually support.
        try {
          quote = client.pool.swapQuote2({
            virtualPool: current.pool,
            config,
            swapBaseForQuote: false,
            amountIn,
            swapMode,
            slippageBps: 500,
            currentPoint,
          });
        } catch (error) {
          if (!isInsufficientLiquidityError(error)) throw error;
          current = await readPool(connection, poolAddress, configAddress, mintAddress, payer.publicKey, threshold, config.tokenDecimal);
          if (current.pool.poolState.isMigrated === 1 || current.telemetry.quoteReserveRaw >= threshold) break;
          currentPoint = await getCurrentPoint(connection, config.activationType);
          swapMode = SwapMode.PartialFill;
          quote = client.pool.swapQuote2({
            virtualPool: current.pool,
            config,
            swapBaseForQuote: false,
            amountIn,
            swapMode,
            slippageBps: 500,
            currentPoint,
          });
        }

        if (!quote.minimumAmountOut || quote.minimumAmountOut.isZero()) {
          throw new Error('Meteora returned no positive WELP token output for the next Devnet buy.');
        }

        let transaction = await client.pool.swap2({
          owner: payer.publicKey,
          payer: payer.publicKey,
          pool: poolAddress,
          swapBaseForQuote: false,
          amountIn,
          minimumAmountOut: quote.minimumAmountOut,
          swapMode,
          referralTokenAccount: null,
        });
        addComputeBudget(transaction, 800_000);

        let signature: string;
        try {
          signature = await simulateAndSend(connection, payer, transaction);
        } catch (error) {
          // A simulation failure is safe to re-quote because the transaction
          // has not been broadcast. Never retry an ambiguous send/confirmation
          // failure, which could otherwise duplicate a buy.
          if (
            swapMode !== SwapMode.ExactIn
            || !(error instanceof DevnetSimulationError)
            || !isInsufficientLiquidityError(error)
          ) {
            throw error;
          }
          current = await readPool(connection, poolAddress, configAddress, mintAddress, payer.publicKey, threshold, config.tokenDecimal);
          if (current.pool.poolState.isMigrated === 1 || current.telemetry.quoteReserveRaw >= threshold) break;
          currentPoint = await getCurrentPoint(connection, config.activationType);
          swapMode = SwapMode.PartialFill;
          quote = client.pool.swapQuote2({
            virtualPool: current.pool,
            config,
            swapBaseForQuote: false,
            amountIn,
            swapMode,
            slippageBps: 500,
            currentPoint,
          });
          if (!quote.minimumAmountOut || quote.minimumAmountOut.isZero()) {
            throw new Error('Meteora returned no positive WELP token output for the final partial-fill Devnet buy.');
          }
          transaction = await client.pool.swap2({
            owner: payer.publicKey,
            payer: payer.publicKey,
            pool: poolAddress,
            swapBaseForQuote: false,
            amountIn,
            minimumAmountOut: quote.minimumAmountOut,
            swapMode,
            referralTokenAccount: null,
          });
          addComputeBudget(transaction, 800_000);
          signature = await simulateAndSend(connection, payer, transaction);
        }

        // The PartialFill quote reports the input actually consumed, not the
        // requested maximum. Account the funded budget against that exact
        // amount so an unfilled SOL remainder is never counted as spent.
        const actualInputLamports = BigInt(quote.includedTransferFeeAmountIn.toString());
        if (actualInputLamports <= 0n || actualInputLamports > amountInLamports) {
          throw new Error('Meteora returned an invalid actual input amount for the confirmed Devnet buy.');
        }

        spent += actualInputLamports;
        signatures.push(signature);
        current = await readPool(connection, poolAddress, configAddress, mintAddress, payer.publicKey, threshold, config.tokenDecimal);
        const fillMode = swapMode === SwapMode.PartialFill ? 'partial-fill' : 'exact-in';
        reserveHistory.push({
          reserveSol: current.telemetry.quoteReserve,
          progressBps: current.telemetry.progressBps,
          signature,
          fillMode,
          requestedInputSol: solString(amountInLamports),
          actualInputSol: solString(actualInputLamports),
        });
        report.buyInputLamports = spent.toString();
        report.buySpentSol = solString(spent);
        report.buySignatures = signatures;
        report.reserveHistory = reserveHistory;
        await writeFile(reportPath, JSON.stringify({ ...report, status: 'buying' }, null, 2) + '\n', 'utf8');
        process.stdout.write(
          'Confirmed Devnet buy (' + fillMode + '; actual input ' + solString(actualInputLamports) +
          ' SOL, requested max ' + solString(amountInLamports) + ' SOL): ' + signature + '\n' +
          'Pool reserve: ' + current.telemetry.quoteReserve + ' / ' + solString(threshold) +
          ' SOL (' + current.telemetry.progressBps + ' bps)\n',
        );

        // A partial fill that cannot bring the live reserve to the migration
        // threshold is a hard stop. Do not repeatedly probe an exhausted curve.
        if (
          swapMode === SwapMode.PartialFill
          && actualInputLamports < amountInLamports
          && current.telemetry.quoteReserveRaw < threshold
        ) {
          report.status = 'partial_fill_below_threshold';
          report.finalQuoteReserveSol = current.telemetry.quoteReserve;
          report.finalProgressBps = current.telemetry.progressBps;
          report.migrationThresholdReached = false;
          report.note = 'Meteora completed a partial fill but the refreshed on-chain reserve remained below the configured threshold. No migration transaction was attempted; stop and inspect live pool state.';
          await writeFile(reportPath, JSON.stringify(report, null, 2) + '\n', 'utf8');
          throw new Error('PartialFill consumed the remaining executable curve liquidity but the live quote reserve is still below the migration threshold. No migration was attempted.');
        }

        if (current.pool.poolState.isMigrated === 1) break;
      }
      report.buyInputLamports = spent.toString();
      report.buySpentSol = solString(spent);
      report.buySignatures = signatures;
      report.reserveHistory = reserveHistory;
    }

    current = await readPool(connection, poolAddress, configAddress, mintAddress, payer.publicKey, threshold, config.tokenDecimal);
    if (current.pool.poolState.isMigrated !== 1 && current.telemetry.quoteReserveRaw < threshold) {
      report.status = 'budget_exhausted_below_threshold';
      report.finalQuoteReserveSol = current.telemetry.quoteReserve;
      report.finalProgressBps = current.telemetry.progressBps;
      report.migrationThresholdReached = false;
      report.note = 'No migration transaction was attempted because the live on-chain quote reserve remained below the required threshold. No more than the selected buy cap was spent.';
      await writeFile(reportPath, JSON.stringify(report, null, 2) + '\n', 'utf8');
      throw new Error('Buy cap reached before the ' + tier.toUpperCase() + ' migration threshold. Reserve=' + current.telemetry.quoteReserve + ' SOL; threshold=' + solString(threshold) + ' SOL. Increase Devnet funding or run another explicitly capped session.');
    }

    if (current.pool.poolState.isMigrated !== 1) {
      const migrationBuild = await client.migration.migrateToDammV2({
        payer: payer.publicKey,
        pool: poolAddress,
      });
      // Meteora SDK 2.0.1 already appends its 600,000-unit migration limit.
      // Do not add a second SetComputeUnitLimit instruction: Solana rejects duplicates.
      report.migrationSimulationAttempted = true;
      let migrationSignature: string;
      try {
        migrationSignature = await simulateAndSend(connection, payer, migrationBuild.transaction, [
          migrationBuild.firstPositionNftKeypair,
          migrationBuild.secondPositionNftKeypair,
        ]);
      } finally {
        migrationBuild.firstPositionNftKeypair.secretKey.fill(0);
        migrationBuild.secondPositionNftKeypair.secretKey.fill(0);
      }
      report.migrationSignature = migrationSignature;
      report.migrationSubmitted = true;
      report.status = 'migration_submitted_verifying';
      await writeFile(reportPath, JSON.stringify(report, null, 2) + '\n', 'utf8');
    } else {
      report.note = 'The existing DBC pool was already marked migrated on-chain; no migration transaction was repeated.';
    }

    const migrated = await client.state.getPool(poolAddress);
    if (!migrated || migrated.poolState.isMigrated !== 1) {
      throw new Error('The migration transaction did not produce an on-chain migrated DBC state. Inspect the report artifact before retrying.');
    }
    const dammEvidence = await verifyDammV2State(connection, mintAddress);
    report.dammV2 = dammEvidence;
    report.permanentLockVerified = dammEvidence.permanentLockObserved;
    report.status = 'passed';
    report.network = 'devnet';
    report.checkedAt = new Date().toISOString();
    report.migrationThresholdReached = true;
    report.finalQuoteReserveSol = current.telemetry.quoteReserve;
    report.finalProgressBps = current.telemetry.progressBps;
    report.migrationSubmitted = report.migrationSubmitted === true;
    report.note = 'Funded live Devnet DBC migration verified against the resulting DAMM v2 pool and on-chain position lock fields. This is Devnet-only evidence, not Mainnet readiness.';

    archive.forcedMigrationTests ??= [];
    archive.forcedMigrationTests.push(report);
    await writeFile(ARCHIVE_PATH, JSON.stringify(archive, null, 2) + '\n', 'utf8');
    await writeFile(reportPath, JSON.stringify(report, null, 2) + '\n', 'utf8');
    process.stdout.write(JSON.stringify(report, null, 2) + '\n');
  } catch (error) {
    if (
      report.status !== 'budget_exhausted_below_threshold'
      && report.status !== 'partial_fill_below_threshold'
    ) {
      report.status = 'failed';
    }
    report.error = safeErrorMessage(error);
    report.checkedAt = new Date().toISOString();
    await writeFile(reportPath, JSON.stringify(report, null, 2) + '\n', 'utf8');
    throw error;
  } finally {
    payer.secretKey.fill(0);
    secretBytes.fill(0);
  }
}

run().catch((error) => {
  process.stderr.write('WELP funded Devnet migration failed: ' + safeErrorMessage(error) + '\n');
  process.exitCode = 1;
});
