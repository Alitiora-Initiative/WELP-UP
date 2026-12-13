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
import Decimal from 'decimal.js';
import {
  ActivationType,
  BaseFeeMode,
  buildCurveWithMarketCap,
  CollectFeeMode,
  DynamicBondingCurveClient,
  MigrationFeeOption,
  MigrationOption,
  TokenAuthorityOption,
  TokenDecimal,
  TokenType,
} from '@meteora-ag/dynamic-bonding-curve-sdk';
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

const TARGET_INITIAL_MARKET_CAP_SOL = new Decimal('18');
const TARGET_MIGRATION_QUOTE_SOL = new Decimal('35');
const TOTAL_SUPPLY = 1_000_000_000;
const EXPECTED_CREATION_FEE_LAMPORTS = 10_000_000n;
const EXPECTED_REDUCTION_FACTOR = 247n;

function option(name: string, fallback: string): string {
  const index = process.argv.indexOf(name);
  return index >= 0 ? (process.argv[index + 1] ?? fallback) : fallback;
}

function hasFlag(name: string): boolean {
  return process.argv.includes(name);
}

/**
 * The DBC SDK derives migrationQuoteThreshold from the initial and migration
 * market caps. Solve the inverse relation so the built config lands at 35 SOL.
 */
function graduationMarketCapForThreshold(initial: Decimal, threshold: Decimal): Decimal {
  const r = initial.div(threshold);
  const x = Decimal.sqrt(new Decimal(1).plus(r.mul(4))).minus(1).div(2);
  if (x.lte(0)) throw new Error('Could not solve the target migration market cap.');
  return initial.div(x.mul(x));
}

function buildWelpCurve() {
  const graduationMarketCap = graduationMarketCapForThreshold(
    TARGET_INITIAL_MARKET_CAP_SOL,
    TARGET_MIGRATION_QUOTE_SOL,
  );

  const config = buildCurveWithMarketCap({
    token: {
      tokenType: TokenType.SPLToken,
      tokenBaseDecimal: TokenDecimal.SIX,
      tokenQuoteDecimal: 9,
      tokenAuthorityOption: TokenAuthorityOption.Immutable,
      totalTokenSupply: TOTAL_SUPPLY,
      leftover: 0,
    },
    fee: {
      baseFeeParams: {
        baseFeeMode: BaseFeeMode.FeeSchedulerExponential,
        feeSchedulerParam: {
          startingFeeBps: 2_000,
          endingFeeBps: 100,
          numberOfPeriod: 120,
          totalDuration: 120,
        },
      },
      dynamicFeeEnabled: true,
      collectFeeMode: CollectFeeMode.QuoteToken,
      creatorTradingFeePercentage: 50,
      poolCreationFee: 0.01,
      enableFirstSwapWithMinFee: false,
    },
    migration: {
      migrationOption: MigrationOption.MET_DAMM_V2,
      migrationFeeOption: MigrationFeeOption.FixedBps200,
      migrationFee: { feePercentage: 0, creatorFeePercentage: 0 },
    },
    liquidityDistribution: {
      partnerLiquidityPercentage: 0,
      partnerPermanentLockedLiquidityPercentage: 50,
      creatorLiquidityPercentage: 0,
      creatorPermanentLockedLiquidityPercentage: 50,
    },
    lockedVesting: {
      totalLockedVestingAmount: 0,
      numberOfVestingPeriod: 0,
      cliffUnlockAmount: 0,
      totalVestingDuration: 0,
      cliffDurationFromMigrationTime: 0,
    },
    activationType: ActivationType.Slot,
    initialMarketCap: TARGET_INITIAL_MARKET_CAP_SOL.toNumber(),
    migrationMarketCap: graduationMarketCap.toNumber(),
  });

  const threshold = BigInt(config.migrationQuoteThreshold.toString());
  const difference = threshold > 35_000_000_000n
    ? threshold - 35_000_000_000n
    : 35_000_000_000n - threshold;
  if (difference > 10_000_000n) {
    throw new Error(
      'SDK curve math did not produce the 35 SOL threshold. Refusing to deploy. ' +
      'Derived threshold: ' + threshold.toString() + ' lamports.',
    );
  }
  if (config.poolCreationFee.toString() !== EXPECTED_CREATION_FEE_LAMPORTS.toString()) {
    throw new Error('SDK config creation fee differs from the 0.01 SOL target.');
  }
  if (
    config.poolFees.baseFee.firstFactor !== 120 ||
    config.poolFees.baseFee.secondFactor.toString() !== '1' ||
    config.poolFees.baseFee.thirdFactor.toString() !== EXPECTED_REDUCTION_FACTOR.toString()
  ) {
    throw new Error(
      'SDK exponential fee schedule does not match 120 one-slot periods and reduction factor 247. ' +
      'Observed: ' + JSON.stringify({
        periods: config.poolFees.baseFee.firstFactor,
        periodFrequency: config.poolFees.baseFee.secondFactor.toString(),
        reductionFactor: config.poolFees.baseFee.thirdFactor.toString(),
      }),
    );
  }
  if (
    config.partnerLiquidityPercentage !== 0 ||
    config.creatorLiquidityPercentage !== 0 ||
    config.partnerPermanentLockedLiquidityPercentage !== 50 ||
    config.creatorPermanentLockedLiquidityPercentage !== 50
  ) {
    throw new Error('SDK config did not produce a 100% permanently locked 50/50 LP allocation.');
  }

  return { config, graduationMarketCap };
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
    const built = buildWelpCurve();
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
      initialMarketCapSol: TARGET_INITIAL_MARKET_CAP_SOL.toString(),
      derivedGraduationMarketCapSol: built.graduationMarketCap.toFixed(8),
      migrationQuoteThresholdSol: new Decimal(built.config.migrationQuoteThreshold.toString()).div(1_000_000_000).toFixed(9),
      supply: TOTAL_SUPPLY,
      decimals: 6,
      poolCreationFeeSol: '0.01',
      partnerPoolCreationFeeShareSol: '0.009',
      meteoraPoolCreationFeeShareSol: '0.001',
      feeSchedule: {
        startingFeeBps: 2_000,
        endingFeeBps: 100,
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
