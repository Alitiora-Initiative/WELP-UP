#!/usr/bin/env node
/**
 * Manual Devnet-only Stage 1 lifecycle certification.
 *
 * The payer is generated in memory and is never written to disk, artifacts,
 * workflow outputs, or repository files. Only its public address is printed.
 */
import { appendFile, readFile, writeFile } from 'node:fs/promises';
import BN from 'bn.js';
import {
  BaseFeeMode,
  CollectFeeMode,
  deriveDbcPoolAddress,
  DynamicBondingCurveClient,
  getCurrentPoint,
  MigrationOption,
  SwapMode,
} from '@meteora-ag/dynamic-bonding-curve-sdk';
import {
  getAccount,
  getAssociatedTokenAddressSync,
  NATIVE_MINT,
} from '@solana/spl-token';
import {
  ComputeBudgetProgram,
  Connection,
  Keypair,
  PublicKey,
  sendAndConfirmTransaction,
  Transaction,
} from '@solana/web3.js';
import {
  calculateMarketCapQuote,
  quoteReserveProgressBps,
} from '../lib/launchpad-economics.ts';
import {
  decodeMeteoraPoolTelemetry,
} from '../lib/meteora-dbc.ts';
import { buildWelpCurveConfig } from '../lib/launchpad/meteora-config.ts';

const LAMPORTS_PER_SOL = 1_000_000_000n;
const MINIMUM_FUNDING_LAMPORTS = 150_000_000;
const FUNDING_TIMEOUT_MS = 10 * 60 * 1000;
const FUNDING_POLL_MS = 5_000;
const FIRST_BUY_LAMPORTS = 30_000_000n;
const FOLLOW_UP_BUY_LAMPORTS = 10_000_000n;
const SLIPPAGE_BPS = 500;
const CONFIG_PATH = new URL('../src/config/launchpad.ts', import.meta.url);
const MAINNET_PARTNER_FEE_CLAIMER = 'Dj3VK38zpxx1uhbt8DjuWGuSvt14aSfJGR9yQfNxRscr';

function sleep(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

function solString(lamports: bigint): string {
  const whole = lamports / LAMPORTS_PER_SOL;
  const fraction = (lamports % LAMPORTS_PER_SOL).toString().padStart(9, '0').replace(/0+$/, '');
  return fraction ? whole.toString() + '.' + fraction : whole.toString();
}

function explorerTx(signature: string): string {
  return 'https://solscan.io/tx/' + signature + '?cluster=devnet';
}

function explorerAddress(address: string): string {
  return 'https://solscan.io/account/' + address + '?cluster=devnet';
}

function getDevnetConnections(): Connection[] {
  const apiKey = process.env.HELIUS_API_KEY?.trim();
  const endpoints = [
    ...(apiKey ? ['https://devnet.helius-rpc.com/?api-key=' + encodeURIComponent(apiKey)] : []),
    'https://api.devnet.solana.com',
  ];
  return endpoints.map((endpoint) => new Connection(endpoint, {
    commitment: 'confirmed',
    confirmTransactionInitialTimeout: 60_000,
  }));
}

async function waitForFunding(payer: Keypair): Promise<{ connection: Connection; balanceLamports: bigint }> {
  const connections = getDevnetConnections();
  const deadline = Date.now() + FUNDING_TIMEOUT_MS;
  let highestBalance = 0n;
  let lastRpcError = 'No RPC endpoint responded to getBalance.';

  while (Date.now() < deadline) {
    for (const connection of connections) {
      try {
        const balance = BigInt(await connection.getBalance(payer.publicKey, 'confirmed'));
        if (balance > highestBalance) highestBalance = balance;
        if (balance >= BigInt(MINIMUM_FUNDING_LAMPORTS)) {
          return { connection, balanceLamports: balance };
        }
      } catch (error) {
        // Never log the RPC URL: it may contain the existing Helius API key.
        lastRpcError = error instanceof Error ? error.name + ': ' + error.message.replace(/https?:\/\/[^\s]+/g, '[RPC endpoint]') : 'Unknown RPC error.';
      }
    }
    await sleep(FUNDING_POLL_MS);
  }

  throw new Error(
    'Timed out after 10 minutes waiting for at least 150000000 lamports (0.15 SOL). ' +
    'Highest balance observed: ' + highestBalance.toString() + ' lamports. ' +
    'Last RPC error: ' + lastRpcError,
  );
}

function withComputeBudget(transaction: Transaction, units = 1_000_000): Transaction {
  transaction.instructions.unshift(ComputeBudgetProgram.setComputeUnitLimit({ units }));
  return transaction;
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
    throw new Error('Devnet transaction simulation failed: ' + JSON.stringify(simulation.value.err));
  }

  return sendAndConfirmTransaction(connection, transaction, signers, {
    commitment: 'confirmed',
    preflightCommitment: 'confirmed',
    maxRetries: 3,
  });
}

async function createAndVerifyDbcConfig(
  connection: Connection,
  payer: Keypair,
): Promise<{ address: string; signature: string; feeSplit: { partnerLamports: string; meteoraLamports: string } }> {
  const configKeypair = Keypair.generate();
  const client = new DynamicBondingCurveClient(connection, 'confirmed');

  try {
    const built = buildWelpCurveConfig();
    const transaction = await client.partner.createConfig2({
      config: configKeypair.publicKey,
      feeClaimer: payer.publicKey,
      leftoverReceiver: payer.publicKey,
      payer: payer.publicKey,
      quoteMint: NATIVE_MINT,
      ...built.config,
    });
    withComputeBudget(transaction);
    const signature = await simulateAndSend(connection, payer, transaction, [configKeypair]);

    const confirmed = await client.state.getPoolConfig(configKeypair.publicKey);
    if (!confirmed) throw new Error('The newly created Meteora PoolConfig could not be read back from Devnet.');
    if (!confirmed.feeClaimer.equals(payer.publicKey)) throw new Error('The on-chain PoolConfig fee claimer is not the ephemeral test signer.');
    if (!confirmed.quoteMint.equals(NATIVE_MINT)) throw new Error('The on-chain PoolConfig quote mint is not native SOL/WSOL.');
    if (confirmed.migrationOption !== MigrationOption.MET_DAMM_V2) throw new Error('The on-chain PoolConfig is not configured for DAMM v2.');
    if (confirmed.poolFees.baseFee.baseFeeMode !== BaseFeeMode.FeeSchedulerExponential) throw new Error('The on-chain fee scheduler is not exponential.');
    if (confirmed.poolFees.baseFee.firstFactor !== 120) throw new Error('The on-chain fee scheduler does not have 120 one-slot periods.');
    if (confirmed.poolFees.baseFee.secondFactor.toString() !== '1') throw new Error('The on-chain fee scheduler period frequency is not one slot.');
    if (confirmed.poolFees.baseFee.thirdFactor.toString() !== '247') throw new Error('The on-chain fee scheduler reduction factor is not 247.');
    if (confirmed.poolFees.dynamicFee != null) throw new Error('A separate volatility fee is unexpectedly enabled.');
    if (confirmed.poolCreationFee.toString() !== '10000000') throw new Error('The on-chain pool creation fee is not exactly 0.01 SOL.');
    if (confirmed.migrationQuoteThreshold.toString() !== '35000000000') throw new Error('The on-chain graduation quote threshold is not exactly 35 SOL.');
    if (confirmed.creatorTradingFeePercentage !== 50) throw new Error('The on-chain creator/partner QuoteToken fee split is not 50/50.');
    if (confirmed.collectFeeMode !== CollectFeeMode.QuoteToken) throw new Error('The on-chain fee collection mode is not QuoteToken.');

    return {
      address: configKeypair.publicKey.toBase58(),
      signature,
      feeSplit: built.poolCreationFeeSplit,
    };
  } finally {
    configKeypair.secretKey.fill(0);
  }
}

async function saveVerifiedDevnetConfig(address: string): Promise<void> {
  let source = await readFile(CONFIG_PATH, 'utf8');
  const current = source.match(/export const DEVNET_DBC_CONFIG = '([^']*)';/);
  if (!current) throw new Error('Could not find DEVNET_DBC_CONFIG in src/config/launchpad.ts.');
  if (current[1] && current[1] !== address) {
    throw new Error('DEVNET_DBC_CONFIG is already set to a different PoolConfig; refusing to overwrite it.');
  }
  source = source.replace(
    /export const DEVNET_DBC_CONFIG = '[^']*';/,
    "export const DEVNET_DBC_CONFIG = '" + address + "';",
  );
  await writeFile(CONFIG_PATH, source, 'utf8');
}

async function createPoolWithFirstBuy(params: {
  connection: Connection;
  payer: Keypair;
  configAddress: string;
}): Promise<{ mint: PublicKey; pool: PublicKey; signature: string }> {
  const { connection, payer, configAddress } = params;
  const client = new DynamicBondingCurveClient(connection, 'confirmed');
  const configKey = new PublicKey(configAddress);
  const config = await client.state.getPoolConfig(configKey);
  if (!config) throw new Error('The verified DBC PoolConfig could not be loaded for pool creation.');

  const mintKeypair = Keypair.generate();
  const poolAddress = deriveDbcPoolAddress(NATIVE_MINT, mintKeypair.publicKey, configKey);

  try {
    const currentPoint = await getCurrentPoint(connection, config.activationType);
    const quote = client.pool.getQuoteFromInputAmount({
      config,
      swapBaseForQuote: false,
      amountIn: new BN(FIRST_BUY_LAMPORTS.toString()),
      swapMode: SwapMode.ExactIn,
      slippageBps: SLIPPAGE_BPS,
      currentPoint,
      eligibleForFirstSwapWithMinFee: config.enableFirstSwapWithMinFee === 1,
    });
    if (!quote.minimumAmountOut || quote.minimumAmountOut.isZero()) {
      throw new Error('The SDK returned no positive minimum output for the atomic first buy.');
    }

    const transaction = await client.creator.createPoolWithFirstBuy({
      createPoolParam: {
        name: 'WELP Devnet Stage 1',
        symbol: 'WELPTEST',
        uri: 'https://welpup.fun/metadata/devnet-stage1.json',
        payer: payer.publicKey,
        poolCreator: payer.publicKey,
        config: configKey,
        baseMint: mintKeypair.publicKey,
      },
      firstBuyParam: {
        buyer: payer.publicKey,
        buyAmount: new BN(FIRST_BUY_LAMPORTS.toString()),
        minimumAmountOut: quote.minimumAmountOut,
        referralTokenAccount: null,
      },
    });
    withComputeBudget(transaction);
    const signature = await simulateAndSend(connection, payer, transaction, [mintKeypair]);
    const pool = await client.state.getPool(poolAddress);
    if (!pool || !pool.poolState.baseMint.equals(mintKeypair.publicKey)) {
      throw new Error('Atomic createPoolWithFirstBuy confirmed, but the pool/mint could not be verified.');
    }
    return { mint: mintKeypair.publicKey, pool: poolAddress, signature };
  } finally {
    mintKeypair.secretKey.fill(0);
  }
}

async function performSwap(params: {
  connection: Connection;
  payer: Keypair;
  poolAddress: PublicKey;
  amountIn: BN;
  swapBaseForQuote: boolean;
}): Promise<string> {
  const { connection, payer, poolAddress, amountIn, swapBaseForQuote } = params;
  const client = new DynamicBondingCurveClient(connection, 'confirmed');
  const pool = await client.state.getPool(poolAddress);
  if (!pool) throw new Error('The test DBC pool could not be read before swap.');
  if (pool.poolState.isMigrated === 1) throw new Error('The test DBC pool unexpectedly migrated before reaching 35 SOL.');

  const config = await client.state.getPoolConfig(pool.poolState.config);
  if (!config) throw new Error('The test pool DBC config could not be read.');
  const currentPoint = await getCurrentPoint(connection, config.activationType);
  const quote = client.pool.swapQuote2({
    virtualPool: pool,
    config,
    swapBaseForQuote,
    amountIn,
    swapMode: SwapMode.ExactIn,
    slippageBps: SLIPPAGE_BPS,
    currentPoint,
  });
  if (!quote.minimumAmountOut || quote.minimumAmountOut.isZero()) {
    throw new Error('The SDK returned no positive minimum output for a Stage 1 swap.');
  }

  const transaction = await client.pool.swap2({
    owner: payer.publicKey,
    payer: payer.publicKey,
    pool: poolAddress,
    swapBaseForQuote,
    amountIn,
    minimumAmountOut: quote.minimumAmountOut,
    swapMode: SwapMode.ExactIn,
    referralTokenAccount: null,
  });
  withComputeBudget(transaction);
  return simulateAndSend(connection, payer, transaction);
}

async function claimQuoteFee(params: {
  connection: Connection;
  payer: Keypair;
  poolAddress: PublicKey;
  claimType: 'partner' | 'creator';
}): Promise<{ signature: string; beforeLamports: string; afterLamports: string; increaseLamports: string }> {
  const { connection, payer, poolAddress, claimType } = params;
  const client = new DynamicBondingCurveClient(connection, 'confirmed');
  const metrics = await client.state.getPoolFeeMetrics(poolAddress);
  const quoteFee = claimType === 'partner'
    ? metrics.current.partnerQuoteFee
    : metrics.current.creatorQuoteFee;
  if (quoteFee.isZero()) {
    throw new Error('No ' + claimType + ' QuoteToken SOL trading fees accrued; refusing to claim zero fees.');
  }

  const transaction = claimType === 'partner'
    ? await client.partner.claimPartnerTradingFee({
        feeClaimer: payer.publicKey,
        payer: payer.publicKey,
        pool: poolAddress,
        maxBaseAmount: new BN(0),
        maxQuoteAmount: quoteFee,
        receiver: payer.publicKey,
      })
    : await client.creator.claimCreatorTradingFee({
        creator: payer.publicKey,
        payer: payer.publicKey,
        pool: poolAddress,
        maxBaseAmount: new BN(0),
        maxQuoteAmount: quoteFee,
        receiver: payer.publicKey,
      });
  withComputeBudget(transaction, 500_000);

  const before = BigInt(await connection.getBalance(payer.publicKey, 'confirmed'));
  const signature = await simulateAndSend(connection, payer, transaction);
  const after = BigInt(await connection.getBalance(payer.publicKey, 'confirmed'));
  if (after <= before) {
    throw new Error(
      claimType + ' fee-claim transaction confirmed but the payer SOL balance did not increase after transaction fees. ' +
      'Before=' + before.toString() + ', after=' + after.toString() + ', quoteFee=' + quoteFee.toString(),
    );
  }

  return {
    signature,
    beforeLamports: before.toString(),
    afterLamports: after.toString(),
    increaseLamports: (after - before).toString(),
  };
}

async function verifyPoolMathAndMigrationBuilder(params: {
  connection: Connection;
  payer: Keypair;
  configAddress: string;
  poolAddress: PublicKey;
}): Promise<{
  priceSol: string;
  marketCapSol: string;
  progressBps: number;
  quoteReserveSol: string;
  migrationBuilderReady: boolean;
  migrationInstructionCount: number;
}> {
  const { connection, payer, configAddress, poolAddress } = params;
  const account = await connection.getAccountInfo(poolAddress, 'confirmed');
  if (!account) throw new Error('The live DBC pool account could not be fetched for price/progress verification.');

  const threshold = 35_000_000_000n;
  const decoded = decodeMeteoraPoolTelemetry(
    poolAddress.toBase58(),
    account.owner.toBase58(),
    new Uint8Array(account.data),
    configAddress,
    threshold,
    6,
  );
  if (!decoded || !decoded.spotPriceQuotePerToken) {
    throw new Error('The live DBC pool account did not pass telemetry decoding or had no valid spot price.');
  }

  const supplyRaw = 1_000_000_000_000_000n;
  const marketCapSol = calculateMarketCapQuote(decoded.spotPriceQuotePerToken, supplyRaw, 6);
  const progressBps = quoteReserveProgressBps(decoded.quoteReserveRaw, threshold);
  if (!marketCapSol || Number(marketCapSol) <= 0) throw new Error('The Q64.64 spot price did not produce a positive market cap.');
  if (progressBps < 0 || progressBps > 10_000) throw new Error('The quote-reserve migration progress is outside 0–100%.');
  if (decoded.progressBps !== progressBps) throw new Error('Decoded migration progress differs from the independently calculated quote-reserve progress.');
  if (decoded.quoteReserveRaw >= threshold) throw new Error('The test pool unexpectedly reached the 35 SOL graduation quote threshold.');

  const client = new DynamicBondingCurveClient(connection, 'confirmed');
  const migrationBuild = await client.migration.migrateToDammV2({
    payer: payer.publicKey,
    pool: poolAddress,
  });
  const instructionCount = migrationBuild.transaction.instructions.length;
  if (instructionCount < 1) throw new Error('The DAMM v2 migration builder returned an empty transaction.');
  migrationBuild.firstPositionNftKeypair.secretKey.fill(0);
  migrationBuild.secondPositionNftKeypair.secretKey.fill(0);

  return {
    priceSol: decoded.spotPriceQuotePerToken,
    marketCapSol,
    progressBps,
    quoteReserveSol: solString(decoded.quoteReserveRaw),
    migrationBuilderReady: true,
    migrationInstructionCount: instructionCount,
  };
}

async function writeOutputs(report: Record<string, unknown>): Promise<void> {
  const outputPath = process.env.GITHUB_OUTPUT;
  const summaryPath = process.env.GITHUB_STEP_SUMMARY;
  const result = report as {
    configAddress: string;
    payerAddress: string;
    configSignature: string;
    mint: string;
    pool: string;
    firstBuySignature: string;
    buySignature: string;
    sellSignature: string;
    partnerClaimSignature: string;
    creatorClaimSignature: string;
    partnerClaimIncreaseLamports: string;
    creatorClaimIncreaseLamports: string;
    fundingBalanceLamports: string;
    marketCapSol: string;
    progressBps: number;
    priceSol: string;
    quoteReserveSol: string;
  };

  if (outputPath) {
    await appendFile(outputPath, [
      'config_address=' + result.configAddress,
      'payer_address=' + result.payerAddress,
      'mint=' + result.mint,
      'pool=' + result.pool,
      'config_signature=' + result.configSignature,
      'first_buy_signature=' + result.firstBuySignature,
      'buy_signature=' + result.buySignature,
      'sell_signature=' + result.sellSignature,
      'partner_claim_signature=' + result.partnerClaimSignature,
      'creator_claim_signature=' + result.creatorClaimSignature,
      'funding_balance_lamports=' + result.fundingBalanceLamports,
      'partner_claim_increase_lamports=' + result.partnerClaimIncreaseLamports,
      'creator_claim_increase_lamports=' + result.creatorClaimIncreaseLamports,
      'market_cap_sol=' + result.marketCapSol,
      'progress_bps=' + String(result.progressBps),
      'price_sol=' + result.priceSol,
      'quote_reserve_sol=' + result.quoteReserveSol,
    ].join('\n') + '\n');
  }

  const migration = report.migration as {
    priceSol: string;
    marketCapSol: string;
    progressBps: number;
    quoteReserveSol: string;
    migrationBuilderReady: boolean;
    migrationInstructionCount: number;
  };
  const markdown = [
    '## WELP-UP Stage 1 Devnet lifecycle',
    '',
    '- **Status:** on-chain lifecycle checks passed',
    '- **Cluster:** Devnet',
    '- **Ephemeral test signer / Devnet fee claimer:** [' + result.payerAddress + '](' + explorerAddress(result.payerAddress) + ')',
    '- **Funding at start:** ' + solString(BigInt(result.fundingBalanceLamports)) + ' SOL',
    '- **PoolConfig:** [' + result.configAddress + '](' + explorerAddress(result.configAddress) + ')',
    '- **PoolConfig creation:** [' + result.configSignature + '](' + explorerTx(result.configSignature) + ')',
    '- **Pool mint:** [' + result.mint + '](' + explorerAddress(result.mint) + ')',
    '- **DBC pool:** [' + result.pool + '](' + explorerAddress(result.pool) + ')',
    '- **Atomic first buy:** [' + result.firstBuySignature + '](' + explorerTx(result.firstBuySignature) + ')',
    '- **Follow-up buy:** [' + result.buySignature + '](' + explorerTx(result.buySignature) + ')',
    '- **Sell:** [' + result.sellSignature + '](' + explorerTx(result.sellSignature) + ')',
    '- **Partner fee claim:** [' + result.partnerClaimSignature + '](' + explorerTx(result.partnerClaimSignature) + '); net SOL increase ' + solString(BigInt(result.partnerClaimIncreaseLamports)) + ' SOL',
    '- **Creator fee claim:** [' + result.creatorClaimSignature + '](' + explorerTx(result.creatorClaimSignature) + '); net SOL increase ' + solString(BigInt(result.creatorClaimIncreaseLamports)) + ' SOL',
    '- **Pool-creation fee target:** 0.01 SOL (0.009 SOL partner / 0.001 SOL Meteora allocation basis)',
    '- **QuoteToken trading-fee allocation:** 50% creator / 50% partner',
    '- **Fee schedule:** 20% starting fee, 120 one-slot periods, reduction factor 247 (approximately 0.9945% at period 120)',
    '- **Graduation quote threshold:** 35 SOL',
    '- **Live spot price:** ' + migration.priceSol + ' SOL',
    '- **Total-supply FDV calculation:** ' + migration.marketCapSol + ' SOL',
    '- **Quote-reserve migration progress:** ' + (migration.progressBps / 100).toFixed(2) + '% (' + migration.quoteReserveSol + ' SOL reserve)',
    '- **DAMM v2 migration builder:** ' + (migration.migrationBuilderReady ? 'ready; ' + migration.migrationInstructionCount + ' instructions constructed' : 'not ready'),
    '- **DAMM v2 migration transaction:** not submitted; pool remains below the 35 SOL threshold',
    '',
    'All signer private material remained in process memory and was zeroed in the finally block. No keypair file or artifact was created.',
    '',
  ].join('\n');
  if (summaryPath) await appendFile(summaryPath, markdown + '\n');
  else process.stdout.write(markdown);
}

async function main(): Promise<void> {
  const payer = Keypair.generate();

  // This is the only signer-identifying value written to the job log.
  process.stdout.write(payer.publicKey.toBase58() + '\n');

  try {
    const { connection, balanceLamports } = await waitForFunding(payer);
    const source = await readFile(CONFIG_PATH, 'utf8');
    if (!/export const ACTIVE_CLUSTER: SolanaCluster = 'devnet';/.test(source)) {
      throw new Error("ACTIVE_CLUSTER must be the fixed 'devnet' value before running Stage 1.");
    }
    if (!/export const MAINNET_DBC_CONFIG = '';/.test(source)) {
      throw new Error('MAINNET_DBC_CONFIG must remain empty during the Devnet certification.');
    }
    if (!source.includes("export const PARTNER_FEE_CLAIMER = '" + MAINNET_PARTNER_FEE_CLAIMER + "';")) {
      throw new Error('PARTNER_FEE_CLAIMER must remain the configured Mainnet Trust Wallet address.');
    }
    if (!/export const DEVNET_DBC_CONFIG = '';/.test(source)) {
      throw new Error('DEVNET_DBC_CONFIG must be blank before creating a fresh Stage 1 test config.');
    }

    const config = await createAndVerifyDbcConfig(connection, payer);
    await saveVerifiedDevnetConfig(config.address);

    const pool = await createPoolWithFirstBuy({
      connection,
      payer,
      configAddress: config.address,
    });
    const client = new DynamicBondingCurveClient(connection, 'confirmed');
    const tokenAccount = getAssociatedTokenAddressSync(pool.mint, payer.publicKey);
    const tokenBalance = await getAccount(connection, tokenAccount);
    const sellAmount = tokenBalance.amount / 10n;
    if (sellAmount <= 0n) throw new Error('The payer has no positive token amount to sell after the first buy.');

    const buySignature = await performSwap({
      connection,
      payer,
      poolAddress: pool.pool,
      amountIn: new BN(FOLLOW_UP_BUY_LAMPORTS.toString()),
      swapBaseForQuote: false,
    });
    const sellSignature = await performSwap({
      connection,
      payer,
      poolAddress: pool.pool,
      amountIn: new BN(sellAmount.toString()),
      swapBaseForQuote: true,
    });

    const partnerClaim = await claimQuoteFee({
      connection,
      payer,
      poolAddress: pool.pool,
      claimType: 'partner',
    });
    const creatorClaim = await claimQuoteFee({
      connection,
      payer,
      poolAddress: pool.pool,
      claimType: 'creator',
    });

    const migration = await verifyPoolMathAndMigrationBuilder({
      connection,
      payer,
      configAddress: config.address,
      poolAddress: pool.pool,
    });

    const verifiedConfig = await client.state.getPoolConfig(new PublicKey(config.address));
    const verifiedPool = await client.state.getPool(pool.pool);
    if (!verifiedConfig || !verifiedPool) throw new Error('The confirmed config or pool could not be read back at the end of the lifecycle.');
    if (!verifiedPool.poolState.baseMint.equals(pool.mint)) throw new Error('The final DBC pool base mint changed unexpectedly.');

    const report = {
      configAddress: config.address,
      payerAddress: payer.publicKey.toBase58(),
      configSignature: config.signature,
      mint: pool.mint.toBase58(),
      pool: pool.pool.toBase58(),
      firstBuySignature: pool.signature,
      buySignature,
      sellSignature,
      partnerClaimSignature: partnerClaim.signature,
      creatorClaimSignature: creatorClaim.signature,
      partnerClaimIncreaseLamports: partnerClaim.increaseLamports,
      creatorClaimIncreaseLamports: creatorClaim.increaseLamports,
      fundingBalanceLamports: balanceLamports.toString(),
      migration,
      marketCapSol: migration.marketCapSol,
      progressBps: migration.progressBps,
      priceSol: migration.priceSol,
      quoteReserveSol: migration.quoteReserveSol,
      feeSplit: config.feeSplit,
    };
    await writeOutputs(report);
  } finally {
    payer.secretKey.fill(0);
  }
}

main().catch(async (error) => {
  const message = error instanceof Error ? error.message : 'Unknown Devnet Stage 1 failure.';
  if (process.env.GITHUB_STEP_SUMMARY) {
    await appendFile(process.env.GITHUB_STEP_SUMMARY, '\n## WELP-UP Stage 1 result\n\n**FAILED:** ' + message.replace(/[\r\n]+/g, ' ') + '\n');
  }
  process.stderr.write('WELP-UP Devnet Stage 1 failed: ' + message + '\n');
  process.exitCode = 1;
});
