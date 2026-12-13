#!/usr/bin/env node
/**
 * Claim partner trading fees from all discovered WELP DBC pools.
 * Uses a local Solana CLI keypair only; dry-run/simulation is the default.
 */
import { readFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { createInterface } from 'node:readline/promises';
import BN from 'bn.js';
import { DynamicBondingCurveClient } from '@meteora-ag/dynamic-bonding-curve-sdk';
import { ComputeBudgetProgram, Connection, Keypair, PublicKey, sendAndConfirmTransaction, Transaction } from '@solana/web3.js';
import { ACTIVE_CLUSTER, getRpcUrl, PARTNER_FEE_CLAIMER } from '../src/config/launchpad.ts';
import { launchpadPools } from './lib/launchpad.ts';

function option(name: string, fallback: string): string {
  const index = process.argv.indexOf(name);
  return index >= 0 ? (process.argv[index + 1] ?? fallback) : fallback;
}
const submit = process.argv.includes('--submit');

async function loadKeypair(path: string): Promise<Keypair> {
  const bytes = JSON.parse(await readFile(resolve(path), 'utf8')) as number[];
  if (!Array.isArray(bytes) || bytes.length !== 64 || bytes.some((value) => !Number.isInteger(value) || value < 0 || value > 255)) {
    throw new Error('The keypair file must contain a Solana CLI 64-byte JSON secret-key array.');
  }
  return Keypair.fromSecretKey(Uint8Array.from(bytes));
}

async function confirmMainnet(): Promise<void> {
  if (ACTIVE_CLUSTER !== 'mainnet-beta') return;
  const prompt = createInterface({ input: process.stdin, output: process.stdout });
  try {
    const answer = await prompt.question('MAINNET WARNING: partner fee claims will send on-chain transactions. Type CLAIM WELP PARTNER FEES MAINNET: ');
    if (answer.trim() !== 'CLAIM WELP PARTNER FEES MAINNET') {
      throw new Error('Mainnet confirmation did not match; no transaction was sent.');
    }
  } finally {
    prompt.close();
  }
}

async function main(): Promise<void> {
  const payer = await loadKeypair(option('--keypair', join(homedir(), '.config', 'solana', 'id.json')));
  const connection = new Connection(getRpcUrl(), 'confirmed');
  const { address, config, pools } = await launchpadPools();
  const expectedClaimer = PARTNER_FEE_CLAIMER
    ? new PublicKey(PARTNER_FEE_CLAIMER)
    : new PublicKey(config.feeClaimer);
  if (!payer.publicKey.equals(expectedClaimer) || config.feeClaimer !== payer.publicKey.toBase58()) {
    throw new Error('The local signing wallet must exactly match the configured PARTNER_FEE_CLAIMER. WELP never requests or uploads its private key.');
  }

  const client = new DynamicBondingCurveClient(connection, 'confirmed');
  const results: Array<Record<string, unknown>> = [];
  let totalQuote = 0n;
  let submitted = 0;

  try {
    for (const discovered of pools) {
      const poolAddress = new PublicKey(discovered.poolAddress);
      const metrics = await client.state.getPoolFeeMetrics(poolAddress);
      if (metrics.current.partnerBaseFee.isZero() && metrics.current.partnerQuoteFee.isZero()) continue;

      const transaction = await client.partner.claimPartnerTradingFee({
        feeClaimer: payer.publicKey,
        payer: payer.publicKey,
        pool: poolAddress,
        maxBaseAmount: metrics.current.partnerBaseFee,
        maxQuoteAmount: metrics.current.partnerQuoteFee,
        receiver: payer.publicKey,
      });
      transaction.instructions.unshift(ComputeBudgetProgram.setComputeUnitLimit({ units: 400_000 }));
      transaction.feePayer = payer.publicKey;
      const latest = await connection.getLatestBlockhash('confirmed');
      transaction.recentBlockhash = latest.blockhash;

      const simulation = await connection.simulateTransaction(transaction, [payer]);
      if (simulation.value.err) {
        results.push({
          pool: discovered.poolAddress,
          state: 'simulation_failed',
          error: JSON.stringify(simulation.value.err),
          logs: (simulation.value.logs ?? []).slice(-8),
        });
        continue;
      }

      if (submit) {
        const signature = await sendAndConfirmTransaction(connection, transaction, [payer], {
          commitment: 'confirmed',
          preflightCommitment: 'confirmed',
          maxRetries: 3,
        });
        totalQuote += BigInt(metrics.current.partnerQuoteFee.toString());
        submitted += 1;
        results.push({
          pool: discovered.poolAddress,
          state: 'claimed',
          quoteAmountLamports: metrics.current.partnerQuoteFee.toString(),
          baseAmount: metrics.current.partnerBaseFee.toString(),
          signature,
          explorer: 'https://explorer.solana.com/tx/' + signature + '?cluster=' + (ACTIVE_CLUSTER === 'devnet' ? 'devnet' : 'mainnet-beta'),
        });
      } else {
        results.push({
          pool: discovered.poolAddress,
          state: 'simulation_passed',
          quoteAmountLamports: metrics.current.partnerQuoteFee.toString(),
          baseAmount: metrics.current.partnerBaseFee.toString(),
          logs: (simulation.value.logs ?? []).slice(-5),
        });
      }
    }

    if (submit) {
      await confirmMainnet();
    }

    console.log(JSON.stringify({
      status: submit ? 'submitted' : 'dry_run_only',
      cluster: ACTIVE_CLUSTER,
      configAddress: address,
      feeClaimer: config.feeClaimer,
      poolsScanned: pools.length,
      poolsEligible: results.length,
      claimsSubmitted: submitted,
      claimedQuoteLamports: submit ? totalQuote.toString() : '0',
      note: submit
        ? 'Only confirmed partner trading fee claims are counted as submitted.'
        : 'Every eligible pool was simulated. No transaction was sent. Add --submit to send after reviewing the results.',
      results,
    }, null, 2));
  } finally {
    payer.secretKey.fill(0);
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.stack ?? error.message : error);
  process.exitCode = 1;
});
