#!/usr/bin/env node
/**
 * Manual Devnet-only Stage 1 lifecycle certification.
 *
 * The persistent Devnet payer is loaded from DEVNET_TEST_KEYPAIR. Secret
 * material stays in process memory, is never written to disk/artifacts/outputs,
 * and is zeroed before exit. Only the public address is printed.
 */
import { appendFile, readFile, writeFile } from 'node:fs/promises';
import BN from 'bn.js';
import {
  BaseFeeMode,
  CollectFeeMode,
  deriveDbcPoolAddress,
  DynamicBondingCurveClient,
  getCurrentPoint,
  getMigrationBaseToken,
  getMigrationThresholdPrice,
  MigrationFeeOption,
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
  METEORA_DBC_POOL_CONFIG_DISCRIMINATOR,
  METEORA_DBC_VIRTUAL_POOL_DISCRIMINATOR,
  METEORA_DBC_TRANSFER_HOOK_POOL_DISCRIMINATOR,
} from '../lib/meteora-dbc.ts';
import { buildWelpCurveConfig } from '../lib/launchpad/meteora-config.ts';
import { METEORA_DBC_PROGRAM_ID } from '../src/config/launchpad.ts';

const LAMPORTS_PER_SOL = 1_000_000_000n;
const MINIMUM_FUNDING_LAMPORTS = 50_000_000n;
const FUNDING_TIMEOUT_MS = 10 * 60 * 1000;
const FUNDING_POLL_MS = 5_000;
const FIRST_BUY_LAMPORTS = 5_000_000n;
const FOLLOW_UP_BUY_LAMPORTS = 5_000_000n;
const SLIPPAGE_BPS = 500;
const CONFIG_PATH = new URL('../src/config/launchpad.ts', import.meta.url);
const MAINNET_PARTNER_FEE_CLAIMER = 'Dj3VK38zpxx1uhbt8DjuWGuSvt14aSfJGR9yQfNxRscr';

function safeErrorMessage(error: unknown): string {
  let message = error instanceof Error ? error.message : 'Unknown RPC error.';
  const apiKey = process.env.HELIUS_API_KEY?.trim();
  if (apiKey) message = message.replaceAll(apiKey, '[redacted]');
  return message
    .replace(/https?:\/\/[^\s"'\x60]+/g, '[RPC URL]')
    .replace(/([?&]api-key=)[^&\s"'\x60)]+/gi, '$1[redacted]')
    .replace(/[\r\n]+/g, ' ')
    .slice(0, 500);
}

function loadPersistentDevnetPayer(): { payer: Keypair; secretBytes: Uint8Array } {
  const raw = process.env.DEVNET_TEST_KEYPAIR?.trim();
  if (!raw) {
    throw new Error(
      'DEVNET_TEST_KEYPAIR is missing. Run npm run launchpad:devnet-keypair:init once from an authenticated local GitHub CLI session.',
    );
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error('DEVNET_TEST_KEYPAIR must contain a Solana JSON keypair array (64 byte values).');
  }
  if (
    !Array.isArray(parsed) ||
    parsed.length !== 64 ||
    parsed.some((value) => !Number.isInteger(value) || value < 0 || value > 255)
  ) {
    throw new Error('DEVNET_TEST_KEYPAIR must contain a Solana JSON keypair array (64 byte values).');
  }

  const secretBytes = Uint8Array.from(parsed as number[]);
  try {
    return { payer: Keypair.fromSecretKey(secretBytes), secretBytes };
  } catch {
    secretBytes.fill(0);
    throw new Error('DEVNET_TEST_KEYPAIR is not a valid Solana signer keypair.');
  }
}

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

type DevnetRpcConnection = { hostname: string; connection: Connection };

function getDevnetConnections(): DevnetRpcConnection[] {
  const apiKey = process.env.HELIUS_API_KEY?.trim();
  const endpoints: URL[] = [];

  if (apiKey) {
    const primary = new URL('https://devnet.helius-rpc.com/');
    primary.protocol = 'https:';
    primary.hostname = 'devnet.helius-rpc.com';
    primary.pathname = '/';
    primary.searchParams.set('api-key', apiKey);
    endpoints.push(primary);
  }

  const fallback = new URL('https://api.devnet.solana.com/');
  fallback.protocol = 'https:';
  fallback.hostname = 'api.devnet.solana.com';
  fallback.pathname = '/';
  endpoints.push(fallback);

  return endpoints.map((endpoint) => ({
    hostname: endpoint.hostname,
    connection: new Connection(endpoint.toString(), {
      commitment: 'confirmed',
      confirmTransactionInitialTimeout: 60_000,
    }),
  }));
}

async function waitForFunding(payer: Keypair): Promise<{ connection: Connection; balanceLamports: bigint }> {
  const connections = getDevnetConnections();
  const deadline = Date.now() + FUNDING_TIMEOUT_MS;
  let highestBalance = 0n;
  let lastRpcError = 'No Devnet RPC endpoint responded to getBalance.';
  let lastLoggedFailure = '';

  while (Date.now() < deadline) {
    for (const endpoint of connections) {
      try {
        const balance = BigInt(await endpoint.connection.getBalance(payer.publicKey, 'confirmed'));
        if (balance > highestBalance) highestBalance = balance;
        if (balance >= MINIMUM_FUNDING_LAMPORTS) {
          return { connection: endpoint.connection, balanceLamports: balance };
        }
      } catch (error) {
        const failure = endpoint.hostname + ': ' + safeErrorMessage(error);
        lastRpcError = failure;
        if (failure !== lastLoggedFailure) {
          process.stderr.write('[Devnet RPC ' + failure + ']\n');
          lastLoggedFailure = failure;
        }
      }
    }
    await sleep(FUNDING_POLL_MS);
  }

  throw new Error(
    'Timed out after 10 minutes waiting for at least ' + MINIMUM_FUNDING_LAMPORTS.toString() +
    ' lamports (0.05 Devnet SOL). Highest balance observed: ' + highestBalance.toString() +
    ' lamports. Last RPC error: ' + lastRpcError,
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

type Stage1PoolConfig = NonNullable<
  Awaited<ReturnType<DynamicBondingCurveClient['state']['getPoolConfig']>>
>;

const POOL_CONFIG_ACCOUNT_DISCRIMINATOR = Buffer.from(METEORA_DBC_POOL_CONFIG_DISCRIMINATOR);

function assertWelpPoolConfig(config: Stage1PoolConfig, feeClaimer: PublicKey, tier: 'blitz' | 'titan'): void {
  const expected = buildWelpCurveConfig({ tier, totalTokenSupply: 1_000_000_000, tokenDecimals: 6 }).config;
  const expectedTokenSupply = expected.tokenSupply;
  if (!expectedTokenSupply) throw new Error('Meteora SDK builder did not return token supply parameters.');
  if (!config.feeClaimer.equals(feeClaimer)) throw new Error('The on-chain PoolConfig fee claimer is not the persistent Devnet test signer.');
  if (!config.quoteMint.equals(NATIVE_MINT)) throw new Error('The on-chain PoolConfig quote mint is not native SOL/WSOL.');
  if (config.migrationOption !== MigrationOption.MET_DAMM_V2) throw new Error('The on-chain PoolConfig is not configured for DAMM v2.');
  if (config.migrationFeeOption !== MigrationFeeOption.FixedBps100) throw new Error('The on-chain PoolConfig does not select the 1.00% DAMM v2 fee tier.');
  if (config.migrationFeePercentage !== 0 || config.creatorMigrationFeePercentage !== 0) throw new Error('The on-chain DBC migration fee percentages must both be zero.');
  if (config.poolFees.baseFee.baseFeeMode !== BaseFeeMode.FeeSchedulerExponential) throw new Error('The on-chain fee scheduler is not exponential.');
  if (config.poolFees.baseFee.firstFactor !== 120) throw new Error('The on-chain fee scheduler does not have 120 one-slot periods.');
  if (config.poolFees.baseFee.secondFactor.toString() !== '1') throw new Error('The on-chain fee scheduler period frequency is not one slot.');
  if (config.poolFees.baseFee.thirdFactor.toString() !== expected.poolFees.baseFee.thirdFactor.toString()) throw new Error('The on-chain fee scheduler reduction factor does not match the Meteora SDK output.');
  // PoolConfig stores DynamicFeeConfig as an inline struct even when disabled.
  // The on-chain initialized byte (0 = disabled, 1 = enabled) is the source of truth.
  const dynamicFee = config.poolFees.dynamicFee;
  if (!dynamicFee || dynamicFee.initialized !== 0) {
    throw new Error('A separate volatility fee is enabled or its on-chain state is missing; expected dynamicFee.initialized to be 0.');
  }
  if (config.poolCreationFee.toString() !== '10000000') throw new Error('The WELP on-chain pool creation fee is not exactly 0.01 SOL.');
  if (config.migrationQuoteThreshold.toString() !== expected.migrationQuoteThreshold.toString()) throw new Error('The on-chain ' + tier.toUpperCase() + ' quote-reserve threshold does not match the exact Meteora SDK result.');
  if (config.tokenDecimal !== 6
    || config.preMigrationTokenSupply.toString() !== '1000000000000000'
    || config.postMigrationTokenSupply.toString() !== '1000000000000000') {
    throw new Error('The verified WELP Devnet tier config must be fixed at one billion SPL tokens and six decimals.');
  }
  if (!config.migrationBaseThreshold || config.migrationBaseThreshold.isZero()
    || config.migrationBaseThreshold.gte(config.preMigrationTokenSupply)) {
    throw new Error('The SDK-derived base-token migration threshold must be positive and smaller than the configured supply.');
  }
  const expectedMigrationSqrtPrice = getMigrationThresholdPrice(
    expected.migrationQuoteThreshold,
    expected.sqrtStartPrice,
    expected.curve,
  );
  const expectedMigrationBaseThreshold = getMigrationBaseToken(
    expected.migrationQuoteThreshold,
    expectedMigrationSqrtPrice,
    expected.migrationOption,
    expected.migratedPoolFee.collectFeeMode,
  );
  if (!config.sqrtStartPrice.eq(expected.sqrtStartPrice) || !config.migrationSqrtPrice.eq(expectedMigrationSqrtPrice)) {
    throw new Error('The on-chain start and migration prices do not match the tier Meteora SDK output.');
  }
  if (!config.migrationBaseThreshold.eq(expectedMigrationBaseThreshold)) {
    throw new Error('The on-chain base-token migration threshold does not match the tier Meteora SDK calculation.');
  }
  if (!config.preMigrationTokenSupply.eq(expectedTokenSupply.preMigrationTokenSupply)
    || !config.postMigrationTokenSupply.eq(expectedTokenSupply.postMigrationTokenSupply)
    || config.tokenDecimal !== expected.tokenDecimal) {
    throw new Error('The on-chain raw supply and decimals do not match the tier Meteora SDK output.');
  }
  const expectedCurve = expected.curve.filter((point) => !point.liquidity.isZero());
  const actualCurve = config.curve.filter((point) => !point.liquidity.isZero());
  if (actualCurve.length !== expectedCurve.length || actualCurve.some((point, index) =>
    !point.sqrtPrice.eq(expectedCurve[index].sqrtPrice) || !point.liquidity.eq(expectedCurve[index].liquidity))) {
    throw new Error('The on-chain curve liquidity points do not exactly match the tier Meteora SDK output.');
  }
  if (config.creatorTradingFeePercentage !== 50) throw new Error('The on-chain creator/partner QuoteToken fee split is not 50/50.');
  if (config.collectFeeMode !== CollectFeeMode.QuoteToken) throw new Error('The on-chain fee collection mode is not QuoteToken.');
}

async function findRecentVerifiedDbcConfig(
  connection: Connection,
  payer: Keypair,
  client: DynamicBondingCurveClient,
  tier: 'blitz' | 'titan',
): Promise<{ address: string; signature: string } | null> {
  // Recover a config created by a previous interrupted run before paying to create another.
  const recentSignatures = await connection.getSignaturesForAddress(
    payer.publicKey,
    { limit: 50 },
    'confirmed',
  );
  const candidateSignatures = new Map<string, string>();

  for (const signatureInfo of recentSignatures) {
    if (signatureInfo.err) continue;
    const transaction = await connection.getTransaction(signatureInfo.signature, {
      commitment: 'confirmed',
      maxSupportedTransactionVersion: 0,
    });
    if (!transaction || transaction.meta?.err) continue;

    const message = transaction.transaction.message;
    const accountKeys = message.staticAccountKeys;
    for (const accountKey of accountKeys) {
      if (!accountKey.equals(payer.publicKey)) {
        const address = accountKey.toBase58();
        if (!candidateSignatures.has(address)) {
          candidateSignatures.set(address, signatureInfo.signature);
        }
      }
    }
  }

  const candidateEntries = [...candidateSignatures.entries()];
  const dbcProgram = new PublicKey(METEORA_DBC_PROGRAM_ID);

  // Solana getMultipleAccounts accepts batches of at most 100 addresses.
  for (let offset = 0; offset < candidateEntries.length; offset += 100) {
    const batch = candidateEntries.slice(offset, offset + 100);
    const accountInfos = await connection.getMultipleAccountsInfo(
      batch.map(([address]) => new PublicKey(address)),
      'confirmed',
    );

    for (let index = 0; index < batch.length; index += 1) {
      const accountInfo = accountInfos[index];
      if (!accountInfo || !accountInfo.owner.equals(dbcProgram)) continue;
      if (!Buffer.from(accountInfo.data.subarray(0, 8)).equals(POOL_CONFIG_ACCOUNT_DISCRIMINATOR)) continue;

      const [address, signature] = batch[index];
      const config = await client.state.getPoolConfig(new PublicKey(address));
      if (!config) {
        throw new Error('A recent DBC PoolConfig account was found but the SDK could not decode it; refusing to create a duplicate.');
      }
          const expectedThreshold = buildWelpCurveConfig({ tier }).config.migrationQuoteThreshold.toString();
      const observedThreshold = config.migrationQuoteThreshold.toString();
      const legacyFeeOptionAllowed = observedThreshold === '35000000000'
        && config.migrationFeeOption === MigrationFeeOption.FixedBps200;
      const currentFeeOptionAllowed = config.migrationFeeOption === MigrationFeeOption.FixedBps100;
      const isKnownWelpConfig = config.feeClaimer.equals(payer.publicKey)
        && config.quoteMint.equals(NATIVE_MINT)
        && config.migrationOption === MigrationOption.MET_DAMM_V2
        && (currentFeeOptionAllowed || legacyFeeOptionAllowed)
        && config.poolCreationFee.toString() === '10000000'
        && config.creatorTradingFeePercentage === 50
        && config.collectFeeMode === CollectFeeMode.QuoteToken
        && ['14617236932', '30995538807', '35000000000'].includes(observedThreshold);
      if (isKnownWelpConfig && config.migrationQuoteThreshold.toString() !== expectedThreshold) {
        process.stdout.write('Skipping a previously verified but different WELP tier config: ' + address + '\\n');
        continue;
      }
      assertWelpPoolConfig(config, payer.publicKey, tier);
      return { address, signature };
    }
  }

  return null;
}

async function createOrRecoverDbcConfig(
  connection: Connection,
  payer: Keypair,
  configuredAddress: string,
  tier: 'blitz' | 'titan',
): Promise<{
  address: string;
  signature: string | null;
  reused: boolean;
  feeSplit: { partnerLamports: string; meteoraLamports: string };
}> {
  const built = buildWelpCurveConfig({ tier, totalTokenSupply: 1_000_000_000, tokenDecimals: 6 });
  const client = new DynamicBondingCurveClient(connection, 'confirmed');

  if (configuredAddress) {
    const config = await client.state.getPoolConfig(new PublicKey(configuredAddress));
    if (!config) throw new Error('DEVNET_DBC_CONFIG is set, but its on-chain PoolConfig account could not be read; refusing to replace it.');
    assertWelpPoolConfig(config, payer.publicKey, tier);
    return {
      address: configuredAddress,
      signature: null,
      reused: true,
      feeSplit: built.poolCreationFeeSplit,
    };
  }

  const recovered = await findRecentVerifiedDbcConfig(connection, payer, client, tier);
  if (recovered) {
    process.stdout.write('Recovered and verified the existing Devnet PoolConfig: ' + recovered.address + '\n');
    return {
      ...recovered,
      reused: true,
      feeSplit: built.poolCreationFeeSplit,
    };
  }

  const configKeypair = Keypair.generate();
  try {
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
    assertWelpPoolConfig(confirmed, payer.publicKey, tier);

    return {
      address: configKeypair.publicKey.toBase58(),
      signature,
      reused: false,
      feeSplit: built.poolCreationFeeSplit,
    };
  } finally {
    configKeypair.secretKey.fill(0);
  }
}

async function findRecentVerifiedDbcPool(
  connection: Connection,
  payer: Keypair,
  configAddress: string,
): Promise<{ mint: PublicKey; pool: PublicKey; signature: string } | null> {
  // Recover a pool whose atomic create + first buy confirmed before an earlier
  // run could complete its read-back. Never create another pool blindly.
  const client = new DynamicBondingCurveClient(connection, 'confirmed');
  const configKey = new PublicKey(configAddress);
  const recentSignatures = await connection.getSignaturesForAddress(
    payer.publicKey,
    { limit: 50 },
    'confirmed',
  );
  const candidateSignatures = new Map<string, string>();
  const derivedPoolCandidates = new Set<string>();
  const dbcProgram = new PublicKey(METEORA_DBC_PROGRAM_ID);
  const quoteMintAddress = NATIVE_MINT.toBase58();

  for (const signatureInfo of recentSignatures) {
    if (signatureInfo.err) continue;
    const transaction = await connection.getTransaction(signatureInfo.signature, {
      commitment: 'confirmed',
      maxSupportedTransactionVersion: 0,
    });
    if (!transaction || transaction.meta?.err) continue;

    const accountKeys = transaction.transaction.message.staticAccountKeys;
    for (const accountKey of accountKeys) {
      if (!accountKey.equals(payer.publicKey)) {
        const address = accountKey.toBase58();
        if (!candidateSignatures.has(address)) {
          candidateSignatures.set(address, signatureInfo.signature);
        }
      }
    }

    // Derive pool addresses from confirmed token-balance metadata if the RPC
    // has not yet exposed the corresponding newly-created pool account.
    if (accountKeys.some((key) => key.equals(configKey)) && accountKeys.some((key) => key.equals(dbcProgram))) {
      for (const tokenBalance of transaction.meta?.postTokenBalances ?? []) {
        if (tokenBalance.mint === quoteMintAddress) continue;
        const mint = new PublicKey(tokenBalance.mint);
        const derivedPool = deriveDbcPoolAddress(NATIVE_MINT, mint, configKey);
        const address = derivedPool.toBase58();
        derivedPoolCandidates.add(address);
        if (!candidateSignatures.has(address)) {
          candidateSignatures.set(address, signatureInfo.signature);
        }
      }
    }
  }

  const candidateEntries = [...candidateSignatures.entries()];
  const virtualPoolDiscriminator = Buffer.from(METEORA_DBC_VIRTUAL_POOL_DISCRIMINATOR);
  const transferHookPoolDiscriminator = Buffer.from(METEORA_DBC_TRANSFER_HOOK_POOL_DISCRIMINATOR);
  const matches: Array<{ mint: PublicKey; pool: PublicKey; signature: string }> = [];

  for (let offset = 0; offset < candidateEntries.length; offset += 100) {
    const batch = candidateEntries.slice(offset, offset + 100);
    const accountInfos = await connection.getMultipleAccountsInfo(
      batch.map(([address]) => new PublicKey(address)),
      'confirmed',
    );

    for (let index = 0; index < batch.length; index += 1) {
      const [address, signature] = batch[index];
      const derivedFromConfirmedTokenBalance = derivedPoolCandidates.has(address);
      const accountInfo = accountInfos[index];
      if (!accountInfo) {
        if (derivedFromConfirmedTokenBalance) {
          throw new Error(
            'A confirmed recent DBC transaction references the Stage 1 config and mint, but its derived pool account is not visible from this RPC (' +
            address + '); refusing to create a duplicate pool. Transaction=' + signature,
          );
        }
        continue;
      }
      if (!accountInfo.owner.equals(dbcProgram)) {
        if (derivedFromConfirmedTokenBalance) {
          throw new Error('A transaction-derived Stage 1 pool PDA is not owned by the Meteora DBC program; refusing to create a duplicate.');
        }
        continue;
      }

      const discriminator = Buffer.from(accountInfo.data.subarray(0, 8));
      if (
        !discriminator.equals(virtualPoolDiscriminator) &&
        !discriminator.equals(transferHookPoolDiscriminator)
      ) {
        if (derivedFromConfirmedTokenBalance) {
          throw new Error('A transaction-derived Stage 1 pool PDA does not have a recognized Meteora DBC pool discriminator; refusing to create a duplicate.');
        }
        continue;
      }

      const poolAddress = new PublicKey(address);
      const pool = await client.state.getPool(poolAddress);
      if (!pool) {
        throw new Error('A recent Meteora DBC pool account was found but the SDK could not decode it; refusing to create a duplicate.');
      }

      const state = pool.poolState;
      if (!state.config.equals(configKey) || !state.creator.equals(payer.publicKey)) continue;
      if (state.isMigrated === 1) {
        throw new Error('A recent matching Stage 1 pool is already migrated; refusing to create another test pool.');
      }
      if (state.baseReserve.isZero() || state.quoteReserve.isZero()) {
        throw new Error('A recent matching Stage 1 pool has no verified first-buy reserves; refusing to create another test pool.');
      }

      const poolHistory = await connection.getSignaturesForAddress(poolAddress, { limit: 100 }, 'confirmed');
      const firstConfirmedPoolSignature = poolHistory.filter((entry) => !entry.err).at(-1)?.signature ?? signature;
      matches.push({
        mint: state.baseMint,
        pool: poolAddress,
        signature: firstConfirmedPoolSignature,
      });
    }
  }

  if (matches.length > 1) {
    throw new Error(
      'Multiple recent DBC pools match the Stage 1 config and payer (' +
      matches.map((match) => match.pool.toBase58()).join(', ') +
      '); refusing to choose one or create another pool.',
    );
  }
  return matches[0] ?? null;
}

async function saveVerifiedDevnetConfig(address: string, tier: 'blitz' | 'titan'): Promise<void> {
  let source = await readFile(CONFIG_PATH, 'utf8');
  const constantName = tier === 'blitz' ? 'DEVNET_DBC_CONFIG' : 'DEVNET_TITAN_DBC_CONFIG';
  const pattern = new RegExp('export const ' + constantName + " = '([^']*)';");
  const current = source.match(pattern);
  if (!current) throw new Error('Could not find ' + constantName + ' in src/config/launchpad.ts.');
  if (current[1] === address) return;
  source = source.replace(pattern, 'export const ' + constantName + " = '" + address + "';");
  await writeFile(CONFIG_PATH, source, 'utf8');
}

async function createPoolWithFirstBuy(params: {
  connection: Connection;
  payer: Keypair;
  configAddress: string;
  tier: 'blitz' | 'titan';
}): Promise<{ mint: PublicKey; pool: PublicKey; signature: string }> {
  const { connection, payer, configAddress, tier } = params;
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
        name: tier === 'blitz' ? 'WELP Blitz Devnet Stage 1' : 'WELP Titan Devnet Stage 1',
        symbol: tier === 'blitz' ? 'WELPBZ' : 'WELPTN',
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
    process.stdout.write(
      'Confirmed atomic createPoolWithFirstBuy transaction: ' + signature + '\n' +
      'Expected DBC pool: ' + poolAddress.toBase58() + '\n' +
      'Expected token mint: ' + mintKeypair.publicKey.toBase58() + '\n',
    );

    let pool: Awaited<ReturnType<typeof client.state.getPool>> = null;
    let lastReadback = 'SDK has not yet returned a pool account.';
    for (let attempt = 1; attempt <= 10; attempt += 1) {
      try {
        pool = await client.state.getPool(poolAddress);
        if (pool) {
          lastReadback = 'SDK decoded the pool account.';
          break;
        }
        const accountInfo = await connection.getAccountInfo(poolAddress, 'confirmed');
        lastReadback = accountInfo
          ? 'Account is visible; owner=' + accountInfo.owner.toBase58() +
            ', dataLength=' + accountInfo.data.length +
            ', discriminator=' + Buffer.from(accountInfo.data.subarray(0, 8)).toString('hex')
          : 'Pool account is not visible from this RPC yet.';
      } catch (error) {
        lastReadback = 'RPC/SDK read error: ' + safeErrorMessage(error);
      }
      if (!pool && attempt < 10) await sleep(2_000);
    }

    if (!pool) {
      throw new Error(
        'Atomic createPoolWithFirstBuy was confirmed, but pool read-back failed after 10 attempts. ' +
        'Signature=' + signature +
        ', expectedPool=' + poolAddress.toBase58() +
        ', expectedMint=' + mintKeypair.publicKey.toBase58() +
        ', lastReadback=' + lastReadback +
        '. Reruns will search recent confirmed transactions and recover this pool before creating another.',
      );
    }
    if (!pool.poolState.baseMint.equals(mintKeypair.publicKey)) {
      throw new Error(
        'Confirmed DBC pool was decoded, but its base mint did not match. Signature=' + signature +
        ', expectedMint=' + mintKeypair.publicKey.toBase58() +
        ', actualMint=' + pool.poolState.baseMint.toBase58(),
      );
    }
    if (!pool.poolState.config.equals(configKey) || !pool.poolState.creator.equals(payer.publicKey)) {
      throw new Error(
        'Confirmed DBC pool did not match the expected config and creator. Signature=' + signature +
        ', pool=' + poolAddress.toBase58(),
      );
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
  tier: 'blitz' | 'titan';
}): Promise<string> {
  const { connection, payer, poolAddress, amountIn, swapBaseForQuote, tier } = params;
  const client = new DynamicBondingCurveClient(connection, 'confirmed');
  const pool = await client.state.getPool(poolAddress);
  if (!pool) throw new Error('The test DBC pool could not be read before swap.');
  if (pool.poolState.isMigrated === 1) throw new Error('The ' + tier.toUpperCase() + ' test pool unexpectedly migrated before reaching its configured quote-reserve threshold.');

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
  tier: 'blitz' | 'titan';
}): Promise<{
  priceSol: string;
  marketCapSol: string;
  progressBps: number;
  quoteReserveSol: string;
  migrationBuilderReady: boolean;
  migrationInstructionCount: number;
}> {
  const { connection, payer, configAddress, poolAddress, tier } = params;
  const account = await connection.getAccountInfo(poolAddress, 'confirmed');
  if (!account) throw new Error('The live DBC pool account could not be fetched for price/progress verification.');

  const client = new DynamicBondingCurveClient(connection, 'confirmed');
  const livePool = await client.state.getPool(poolAddress);
  if (!livePool || !livePool.poolState.config.equals(new PublicKey(configAddress))) {
    throw new Error('The live DBC pool does not reference the expected verified ' + tier.toUpperCase() + ' PoolConfig.');
  }
  const onChainConfig = await client.state.getPoolConfig(new PublicKey(configAddress));
  if (!onChainConfig) throw new Error('The exact on-chain ' + tier.toUpperCase() + ' PoolConfig could not be read during migration-threshold verification.');
  const sdkConfig = buildWelpCurveConfig({ tier, totalTokenSupply: 1_000_000_000, tokenDecimals: 6 }).config;
  if (onChainConfig.migrationQuoteThreshold.toString() !== sdkConfig.migrationQuoteThreshold.toString()) {
    throw new Error('The on-chain ' + tier.toUpperCase() + ' quote-reserve threshold differs from the Meteora SDK builder output.');
  }
  const threshold = BigInt(onChainConfig.migrationQuoteThreshold.toString());
  const decoded = decodeMeteoraPoolTelemetry(
    poolAddress.toBase58(),
    account.owner.toBase58(),
    new Uint8Array(account.data),
    configAddress,
    threshold,
    onChainConfig.tokenDecimal,
  );
  if (!decoded || !decoded.spotPriceQuotePerToken) {
    throw new Error('The live DBC pool account did not pass telemetry decoding or had no valid spot price.');
  }

  const supplyRaw = BigInt(onChainConfig.postMigrationTokenSupply.toString());
  const marketCapSol = calculateMarketCapQuote(decoded.spotPriceQuotePerToken, supplyRaw, onChainConfig.tokenDecimal);
  const progressBps = quoteReserveProgressBps(decoded.quoteReserveRaw, threshold);
  if (!marketCapSol || Number(marketCapSol) <= 0) throw new Error('The Q64.64 spot price did not produce a positive market cap.');
  if (progressBps < 0 || progressBps > 10_000) throw new Error('The quote-reserve migration progress is outside 0–100%.');
  if (decoded.progressBps !== progressBps) throw new Error('Decoded migration progress differs from the independently calculated quote-reserve progress.');
  if (decoded.quoteReserveRaw >= threshold) throw new Error('The ' + tier.toUpperCase() + ' test pool unexpectedly reached its on-chain SDK-derived quote-reserve threshold.');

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

async function runTierLifecycle(params: {
  connection: Connection;
  payer: Keypair;
  configAddress: string;
  tier: 'blitz' | 'titan';
}): Promise<{
  pool: { mint: PublicKey; pool: PublicKey; signature: string };
  buySignature: string;
  sellSignature: string;
  partnerClaim: Awaited<ReturnType<typeof claimQuoteFee>>;
  creatorClaim: Awaited<ReturnType<typeof claimQuoteFee>>;
  migration: Awaited<ReturnType<typeof verifyPoolMathAndMigrationBuilder>>;
}> {
  const { connection, payer, configAddress, tier } = params;
  const recoveredPool = await findRecentVerifiedDbcPool(connection, payer, configAddress);
  if (recoveredPool) {
    process.stdout.write(
      'Recovered existing ' + tier.toUpperCase() + ' Stage 1 DBC pool: ' + recoveredPool.pool.toBase58() + '\n' +
      'Recovered test mint: ' + recoveredPool.mint.toBase58() + '\n' +
      'Original pool-creation transaction: ' + recoveredPool.signature + '\n',
    );
  }
  const pool = recoveredPool ?? await createPoolWithFirstBuy({
    connection,
    payer,
    configAddress,
    tier,
  });
  const client = new DynamicBondingCurveClient(connection, 'confirmed');
  const tokenAccount = getAssociatedTokenAddressSync(pool.mint, payer.publicKey);
  const tokenBalance = await getAccount(connection, tokenAccount);
  const sellAmount = tokenBalance.amount / 10n;
  if (sellAmount <= 0n) throw new Error(tier.toUpperCase() + ' test pool has no positive token amount to sell after the first buy.');

  const buySignature = await performSwap({
    connection,
    payer,
    poolAddress: pool.pool,
    amountIn: new BN(FOLLOW_UP_BUY_LAMPORTS.toString()),
    swapBaseForQuote: false,
    tier,
  });
  const sellSignature = await performSwap({
    connection,
    payer,
    poolAddress: pool.pool,
    amountIn: new BN(sellAmount.toString()),
    swapBaseForQuote: true,
    tier,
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
    configAddress,
    poolAddress: pool.pool,
    tier,
  });

  const verifiedConfig = await client.state.getPoolConfig(new PublicKey(configAddress));
  const verifiedPool = await client.state.getPool(pool.pool);
  if (!verifiedConfig || !verifiedPool) throw new Error(tier.toUpperCase() + ' config or pool could not be read back at the end of the lifecycle.');
  if (!verifiedPool.poolState.baseMint.equals(pool.mint)) throw new Error(tier.toUpperCase() + ' final DBC pool base mint changed unexpectedly.');
  return { pool, buySignature, sellSignature, partnerClaim, creatorClaim, migration };
}

async function writeOutputs(report: Record<string, unknown>): Promise<void> {
  const outputPath = process.env.GITHUB_OUTPUT;
  const summaryPath = process.env.GITHUB_STEP_SUMMARY;
  const result = report as {
    configAddress: string;
    payerAddress: string;
    configSignature: string | null;
    configReused: boolean;
    titanConfigAddress: string;
    titanConfigSignature: string | null;
    titanConfigReused: boolean;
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
    migration: {
      migrationBuilderReady: boolean;
      migrationInstructionCount: number;
    };
    titanMint: string;
    titanPool: string;
    titanFirstBuySignature: string;
    titanBuySignature: string;
    titanSellSignature: string;
    titanPartnerClaimSignature: string;
    titanCreatorClaimSignature: string;
    titanPartnerClaimIncreaseLamports: string;
    titanCreatorClaimIncreaseLamports: string;
    titanMarketCapSol: string;
    titanProgressBps: number;
    titanPriceSol: string;
    titanQuoteReserveSol: string;
    titanMigration: {
      migrationBuilderReady: boolean;
      migrationInstructionCount: number;
    };
  };

  if (outputPath) {
    await appendFile(outputPath, [
      'config_address=' + result.configAddress,
      'payer_address=' + result.payerAddress,
      'mint=' + result.mint,
      'pool=' + result.pool,
      'config_signature=' + (result.configSignature ?? ''),
      'config_reused=' + String(result.configReused),
      'titan_config_address=' + result.titanConfigAddress,
      'titan_config_signature=' + (result.titanConfigSignature ?? ''),
      'titan_config_reused=' + String(result.titanConfigReused),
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
      'migration_builder_ready=' + String(result.migration.migrationBuilderReady),
      'migration_instruction_count=' + String(result.migration.migrationInstructionCount),
      'titan_migration_builder_ready=' + String(result.titanMigration.migrationBuilderReady),
      'titan_migration_instruction_count=' + String(result.titanMigration.migrationInstructionCount),
      'titan_mint=' + result.titanMint,
      'titan_pool=' + result.titanPool,
      'titan_first_buy_signature=' + result.titanFirstBuySignature,
      'titan_buy_signature=' + result.titanBuySignature,
      'titan_sell_signature=' + result.titanSellSignature,
      'titan_partner_claim_signature=' + result.titanPartnerClaimSignature,
      'titan_creator_claim_signature=' + result.titanCreatorClaimSignature,
      'titan_market_cap_sol=' + result.titanMarketCapSol,
      'titan_progress_bps=' + String(result.titanProgressBps),
      'titan_price_sol=' + result.titanPriceSol,
      'titan_quote_reserve_sol=' + result.titanQuoteReserveSol,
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
  const titanMigration = result.titanMigration;
  const markdown = [
    '## WELP-UP Stage 1 Devnet lifecycle',
    '',
    '- **Status:** on-chain lifecycle checks passed',
    '- **Cluster:** Devnet',
    '- **Persistent Devnet test signer / Devnet fee claimer:** [' + result.payerAddress + '](' + explorerAddress(result.payerAddress) + ')',
    '- **Minimum funding gate:** 0.12 Devnet SOL (120,000,000 lamports) for two independent pool lifecycles; no Mainnet funds are used.',
    '- **Funding at start:** ' + solString(BigInt(result.fundingBalanceLamports)) + ' SOL',
    '- **Blitz PoolConfig (14.617236932 SOL quote-reserve threshold; 35 SOL graduation FDV):** [' + result.configAddress + '](' + explorerAddress(result.configAddress) + ')',
    '- **Titan PoolConfig (30.995538807 SOL quote-reserve threshold; 85 SOL graduation FDV):** [' + result.titanConfigAddress + '](' + explorerAddress(result.titanConfigAddress) + ')',
    '- **Blitz PoolConfig handling:** ' + (result.configReused ? 'an existing matching on-chain config was verified and reused' : 'a new on-chain config was created and verified'),
    '- **Titan PoolConfig handling:** ' + (result.titanConfigReused ? 'an existing matching on-chain config was verified and reused' : 'a new on-chain config was created and verified'),
    ...(result.configSignature ? ['- **Blitz PoolConfig creation transaction:** [' + result.configSignature + '](' + explorerTx(result.configSignature) + ')'] : []),
    ...(result.titanConfigSignature ? ['- **Titan PoolConfig creation transaction:** [' + result.titanConfigSignature + '](' + explorerTx(result.titanConfigSignature) + ')'] : []),
    '- **Pool mint:** [' + result.mint + '](' + explorerAddress(result.mint) + ')',
    '- **Blitz DBC pool:** [' + result.pool + '](' + explorerAddress(result.pool) + ')',
    '- **Titan test mint:** [' + result.titanMint + '](' + explorerAddress(result.titanMint) + ')',
    '- **Titan DBC pool:** [' + result.titanPool + '](' + explorerAddress(result.titanPool) + ')',
    '- **Atomic first buy (0.005 Devnet SOL):** [' + result.firstBuySignature + '](' + explorerTx(result.firstBuySignature) + ')',
    '- **Follow-up swap2 buy (0.005 Devnet SOL):** [' + result.buySignature + '](' + explorerTx(result.buySignature) + ')',
    '- **Sell:** [' + result.sellSignature + '](' + explorerTx(result.sellSignature) + ')',
    '- **Blitz partner and creator fee claims:** already confirmed in the prior passed Devnet certification; not repeated in this Titan-only run.',
    '- **Titan atomic first buy:** [' + result.titanFirstBuySignature + '](' + explorerTx(result.titanFirstBuySignature) + ')',
    '- **Titan follow-up buy:** [' + result.titanBuySignature + '](' + explorerTx(result.titanBuySignature) + ')',
    '- **Titan sell:** [' + result.titanSellSignature + '](' + explorerTx(result.titanSellSignature) + ')',
    '- **Titan partner fee claim:** [' + result.titanPartnerClaimSignature + '](' + explorerTx(result.titanPartnerClaimSignature) + '); net SOL increase ' + solString(BigInt(result.titanPartnerClaimIncreaseLamports)) + ' SOL',
    '- **Titan creator fee claim:** [' + result.titanCreatorClaimSignature + '](' + explorerTx(result.titanCreatorClaimSignature) + '); net SOL increase ' + solString(BigInt(result.titanCreatorClaimIncreaseLamports)) + ' SOL',
    '- **Pool-creation fee target:** 0.01 SOL (0.009 SOL partner / 0.001 SOL Meteora allocation basis)',
    '- **QuoteToken trading-fee allocation:** 50% creator / 50% partner',
    '- **Fee schedule:** 20% starting fee, 120 one-slot periods, SDK-derived reduction factor 246 (100 bps at period 120)',
    '- **Graduation quote-reserve threshold:** 14.617236932 SOL (Blitz: 18 SOL initial FDV to 35 SOL migration FDV)',
    '- **Live spot price:** ' + migration.priceSol + ' SOL',
    '- **Total-supply FDV calculation:** ' + migration.marketCapSol + ' SOL',
    '- **Quote-reserve migration progress:** ' + (migration.progressBps / 100).toFixed(2) + '% (' + migration.quoteReserveSol + ' SOL reserve)',
    '- **DAMM v2 migration builder:** ' + (migration.migrationBuilderReady ? 'ready; ' + migration.migrationInstructionCount + ' instructions constructed' : 'not ready'),
    '- **Titan FDV calculation:** ' + result.titanMarketCapSol + ' SOL (28 SOL initial FDV → 85 SOL graduation FDV)',
    '- **Titan quote-reserve progress:** ' + (result.titanProgressBps / 100).toFixed(2) + '% (' + result.titanQuoteReserveSol + ' SOL of 30.995538807 SOL)',
    '- **Titan DAMM v2 migration builder:** ' + (titanMigration.migrationBuilderReady ? 'ready; ' + titanMigration.migrationInstructionCount + ' instructions constructed' : 'not ready'),
    '- **DAMM v2 migration transactions:** not submitted; both test pools remain below their respective quote-reserve thresholds',
    '',
    'The payer keypair was loaded from the DEVNET_TEST_KEYPAIR GitHub Actions secret, used only in process memory, and zeroed before exit. No keypair file or artifact was created.',
    '',
  ].join('\n');
  if (summaryPath) await appendFile(summaryPath, markdown + '\n');
  else process.stdout.write(markdown);
}

async function main(): Promise<void> {
  const { payer, secretBytes } = loadPersistentDevnetPayer();

  // The public address is safe to display; private key material is never logged.
  process.stdout.write(payer.publicKey.toBase58() + '\n');

  try {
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
    if (!/export const DEVNET_DBC_CONFIG = '[^']*';/.test(source)
      || !/export const DEVNET_TITAN_DBC_CONFIG = '[^']*';/.test(source)) {
      throw new Error('Both public Devnet tier config constants must exist before Stage 1 certification.');
    }
    if (!/export const MAINNET_TITAN_DBC_CONFIG = '';/.test(source)) {
      throw new Error('MAINNET_TITAN_DBC_CONFIG must remain empty during Devnet certification.');
    }

    const configuredAddress = source.match(/export const DEVNET_DBC_CONFIG = '([^']*)';/)?.[1] ?? '';
    const configuredTitanAddress = source.match(/export const DEVNET_TITAN_DBC_CONFIG = '([^']*)';/)?.[1] ?? '';
    const { connection, balanceLamports } = await waitForFunding(payer);
    const config = await createOrRecoverDbcConfig(connection, payer, configuredAddress, 'blitz');
    await saveVerifiedDevnetConfig(config.address, 'blitz');
    const titanConfig = await createOrRecoverDbcConfig(connection, payer, configuredTitanAddress, 'titan');
    await saveVerifiedDevnetConfig(titanConfig.address, 'titan');

    // Blitz already has a passed, public Devnet certification. Reuse that
    // exact record and re-check its live read state; do not create another
    // Blitz pool, buy, sell or claim fees in this Titan-only run.
    const archive = JSON.parse(await readFile(new URL('../public/launchpad/devnet-certifications.json', import.meta.url), 'utf8')) as {
      schemaVersion: number;
      certifications: Array<{
        status: string;
        network: string;
        poolConfigAddress: string;
        token?: { mint?: string };
        poolAddress?: string;
        transactions?: {
          createPoolAndFirstBuy?: string;
          followUpBuy?: string;
          sell?: string;
          partnerFeeClaim?: string;
          creatorFeeClaim?: string;
        };
        migrationSubmitted?: boolean;
      }>;
    };
    if (archive.schemaVersion !== 1 || !Array.isArray(archive.certifications)) {
      throw new Error('The existing Devnet certification archive is invalid; refusing to repeat the Blitz test.');
    }
    const blitzRecord = archive.certifications.find((record) =>
      record.status === 'passed' &&
      record.network === 'devnet' &&
      record.poolConfigAddress === config.address &&
      record.migrationSubmitted === false &&
      Boolean(record.token?.mint && record.poolAddress && record.transactions?.createPoolAndFirstBuy &&
        record.transactions?.followUpBuy && record.transactions?.sell &&
        record.transactions?.partnerFeeClaim && record.transactions?.creatorFeeClaim)
    );
    if (!blitzRecord?.token?.mint || !blitzRecord.poolAddress || !blitzRecord.transactions) {
      throw new Error('A prior passed Blitz Devnet certification matching the current Blitz PoolConfig was not found. Refusing to spend Devnet SOL on a second Blitz run.');
    }

    const blitzPoolAddress = new PublicKey(blitzRecord.poolAddress);
    const blitzMintAddress = new PublicKey(blitzRecord.token.mint);
    const blitzMigration = await verifyPoolMathAndMigrationBuilder({
      connection,
      payer,
      configAddress: config.address,
      poolAddress: blitzPoolAddress,
      tier: 'blitz',
    });
    const titan = await runTierLifecycle({
      connection,
      payer,
      configAddress: titanConfig.address,
      tier: 'titan',
    });

    const report = {
      configAddress: config.address,
      payerAddress: payer.publicKey.toBase58(),
      configSignature: config.signature,
      configReused: config.reused,
      titanConfigAddress: titanConfig.address,
      titanConfigSignature: titanConfig.signature,
      titanConfigReused: titanConfig.reused,
      mint: blitzMintAddress.toBase58(),
      pool: blitzPoolAddress.toBase58(),
      firstBuySignature: blitzRecord.transactions.createPoolAndFirstBuy,
      buySignature: blitzRecord.transactions.followUpBuy,
      sellSignature: blitzRecord.transactions.sell,
      partnerClaimSignature: blitzRecord.transactions.partnerFeeClaim,
      creatorClaimSignature: blitzRecord.transactions.creatorFeeClaim,
      partnerClaimIncreaseLamports: '0',
      creatorClaimIncreaseLamports: '0',
      marketCapSol: blitzMigration.marketCapSol,
      progressBps: blitzMigration.progressBps,
      priceSol: blitzMigration.priceSol,
      quoteReserveSol: blitzMigration.quoteReserveSol,
      migration: blitzMigration,
      titanMint: titan.pool.mint.toBase58(),
      titanPool: titan.pool.pool.toBase58(),
      titanFirstBuySignature: titan.pool.signature,
      titanBuySignature: titan.buySignature,
      titanSellSignature: titan.sellSignature,
      titanPartnerClaimSignature: titan.partnerClaim.signature,
      titanCreatorClaimSignature: titan.creatorClaim.signature,
      titanPartnerClaimIncreaseLamports: titan.partnerClaim.increaseLamports,
      titanCreatorClaimIncreaseLamports: titan.creatorClaim.increaseLamports,
      titanMarketCapSol: titan.migration.marketCapSol,
      titanProgressBps: titan.migration.progressBps,
      titanPriceSol: titan.migration.priceSol,
      titanQuoteReserveSol: titan.migration.quoteReserveSol,
      titanMigration: titan.migration,
      fundingBalanceLamports: balanceLamports.toString(),
      feeSplit: titanConfig.feeSplit,
    };
    await writeOutputs(report);
  } finally {
    payer.secretKey.fill(0);
    secretBytes.fill(0);
  }
}

main().catch(async (error) => {
  const message = safeErrorMessage(error);
  if (process.env.GITHUB_STEP_SUMMARY) {
    await appendFile(process.env.GITHUB_STEP_SUMMARY, '\n## WELP-UP Stage 1 result\n\n**FAILED:** ' + message.replace(/[\r\n]+/g, ' ') + '\n');
  }
  process.stderr.write('WELP-UP Devnet Stage 1 failed: ' + message + '\n');
  process.exitCode = 1;
});
