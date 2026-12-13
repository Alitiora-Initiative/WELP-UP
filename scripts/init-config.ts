#!/usr/bin/env node
/**
 * Initialize the WELP Meteora DBC PoolConfig from a locally-held Solana CLI
 * keypair. This script never sends a key to WELP or Vercel.
 *
 * Default: build + simulate only. Add --submit to send on Devnet.
 * Mainnet additionally requires an interactive confirmation phrase.
 */
import { readFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { DynamicBondingCurveClient } from '@meteora-ag/dynamic-bonding-curve-sdk';
import { buildWelpCurveConfig, WELP_CURVE_TARGETS } from '../lib/launchpad/meteora-config.ts';
import { NATIVE_MINT } from '@solana/spl-token';
import {
  Connection,
  Keypair,
  PublicKey,
  sendAndConfirmTransaction,
} from '@solana/web3.js';
import {
  getRpcUrl,
  PARTNER_FEE_CLAIMER,
  type SolanaCluster,
} from '../src/config/launchpad.ts';

function option(name: string, fallback: string): string {
  const index = process.argv.indexOf(name);
  return index >= 0 ? (process.argv[index + 1] ?? fallback) : fallback;
}

function hasFlag(name: string): boolean {
  return process.argv.includes(name);
}

async function loadKeypair(path: string): Promise<Keypair> {
  const bytes = JSON.parse(await readFile(resolve(path), 'utf8')) as number[];
  if (!Array.isArray(bytes) || bytes.length !== 64 || bytes.some((v) => !Number.isInteger(v) || v < 0 || v > 255)) {
    throw new Error('The keypair file must contain a Solana CLI 64-byte JSON secret-key array.');
  }
  return Keypair.fromSecretKey(Uint8Array.from(bytes));
}

async function main(): Promise<void> {
  const clusterValue = option('--cluster', 'devnet');
  if (clusterValue !== 'devnet' && clusterValue !== 'mainnet-beta') {
    throw new Error('--cluster must be devnet or mainnet-beta.');
  }
  const cluster = clusterValue as SolanaCluster;
  const submit = hasFlag('--submit');
  const keypairPath = option('--keypair', join(homedir(), '.config', 'solana', 'id.json'));
  const endpoint = getRpcUrl(cluster);
  const feeClaimer = new PublicKey(PARTNER_FEE_CLAIMER);
  const leftoverReceiver = feeClaimer;
  const payer = await loadKeypair(keypairPath);
  const configKeypair = Keypair.generate();
  const connection = new Connection(endpoint, 'confirmed');

  try {
    const built = buildWelpCurveConfig();
    const client = new DynamicBondingCurveClient(connection, 'confirmed');
    const latest = await connection.getLatestBlockhash('confirmed');
    const transaction = await client.partner.createConfig2({
      config: configKeypair.publicKey,
      feeClaimer,
      leftoverReceiver,
      payer: payer.publicKey,
      quoteMint: NATIVE_MINT,
      ...built.config,
    });
    transaction.feePayer = payer.publicKey;
    transaction.recentBlockhash = latest.blockhash;
    transaction.lastValidBlockHeight = latest.lastValidBlockHeight;

    const simulation = await connection.simulateTransaction(transaction, [payer, configKeypair]);
    if (simulation.value.err) {
      throw new Error(
        'PoolConfig simulation failed: ' + JSON.stringify(simulation.value.err) +
        '\\n' + (simulation.value.logs ?? []).slice(-12).join('\\n'),
      );
    }

    const feeSchedule = built.config.poolFees.baseFee;
    console.log(JSON.stringify({
      cluster,
      rpcEndpoint: endpoint.replace(/([?&]api-key=)[^&]+/, '$1[redacted]'),
      submit,
      payer: payer.publicKey.toBase58(),
      configAddress: configKeypair.publicKey.toBase58(),
      feeClaimer: feeClaimer.toBase58(),
      leftoverReceiver: leftoverReceiver.toBase58(),
      quoteMint: NATIVE_MINT.toBase58(),
      initialMarketCapSol: WELP_CURVE_TARGETS.initialMarketCapSol.toString(),
      derivedGraduationMarketCapSol: built.migrationMarketCapSol.toFixed(8),
      migrationQuoteThresholdSol: WELP_CURVE_TARGETS.migrationQuoteThresholdSol.toFixed(9),
      supply: WELP_CURVE_TARGETS.totalSupply,
      decimals: 6,
      poolCreationFeeSol: '0.01',
      partnerPoolCreationFeeShareSol: '0.009',
      meteoraPoolCreationFeeShareSol: '0.001',
      feeSchedule: {
        startingFeeBps: WELP_CURVE_TARGETS.startFeeBps,
        endingFeeBps: WELP_CURVE_TARGETS.endFeeBps,
        periods: feeSchedule.firstFactor,
        periodFrequencySlots: feeSchedule.secondFactor.toString(),
        reductionFactor: feeSchedule.thirdFactor.toString(),
        creatorTradingFeePercentage: built.config.creatorTradingFeePercentage,
      },
      permanentLiquidity: {
        partnerPercent: built.config.partnerPermanentLockedLiquidityPercentage,
        creatorPercent: built.config.creatorPermanentLockedLiquidityPercentage,
        claimablePercent: built.config.partnerLiquidityPercentage + built.config.creatorLiquidityPercentage,
      },
      simulationUnits: simulation.value.unitsConsumed ?? null,
      simulation: 'passed',
    }, null, 2));

    if (!submit) {
      console.log('Dry run only. No transaction was sent. Re-run with --submit to create this PoolConfig.');
      return;
    }

    if (cluster === 'mainnet-beta') {
      const prompt = createInterface({ input: process.stdin, output: process.stdout });
      try {
        const answer = await prompt.question(
          'MAINNET WARNING: this creates a permanent PoolConfig and spends SOL. Type CREATE WELP MAINNET CONFIG to continue: ',
        );
        if (answer.trim() !== 'CREATE WELP MAINNET CONFIG') {
          throw new Error('Mainnet confirmation did not match; no transaction was sent.');
        }
      } finally {
        prompt.close();
      }
    }

    const signature = await sendAndConfirmTransaction(connection, transaction, [payer, configKeypair], {
      commitment: 'confirmed',
      preflightCommitment: 'confirmed',
      maxRetries: 3,
    });
    const confirmedConfig = await client.state.getPoolConfig(configKeypair.publicKey);
    if (!confirmedConfig) throw new Error('Transaction confirmed, but the PoolConfig could not be fetched from Solana.');

    console.log(JSON.stringify({
      status: 'created',
      cluster,
      configAddress: configKeypair.publicKey.toBase58(),
      feeClaimer: confirmedConfig.feeClaimer.toBase58(),
      migrationQuoteThresholdLamports: confirmedConfig.migrationQuoteThreshold.toString(),
      transaction: signature,
      explorer: 'https://explorer.solana.com/tx/' + signature + '?cluster=' + (cluster === 'devnet' ? 'devnet' : 'mainnet-beta'),
      actionRequired: 'Copy the verified address into the matching DEVNET_DBC_CONFIG or MAINNET_DBC_CONFIG constant.',
    }, null, 2));
  } finally {
    configKeypair.secretKey.fill(0);
    payer.secretKey.fill(0);
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
