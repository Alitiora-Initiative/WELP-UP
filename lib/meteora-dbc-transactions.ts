import BN from 'bn.js';
import {
  BaseFeeMode,
  CollectFeeMode,
  DynamicBondingCurveClient,
  MigrationOption,
  SwapMode,
  TokenAuthorityOption,
  TokenType,
  deriveDbcPoolAddress,
  getCurrentPoint,
} from '@meteora-ag/dynamic-bonding-curve-sdk';
import { NATIVE_MINT } from '@solana/spl-token';
import {
  ComputeBudgetProgram,
  Connection,
  Keypair,
  PublicKey,
  Transaction,
  VersionedTransaction,
} from '@solana/web3.js';
import {
  signAndSendMeteoraTransaction,
  type MeteoraWallet,
  type MeteoraWalletAccount,
} from './meteora-wallet.ts';

const LAMPORTS_PER_SOL = 1_000_000_000n;
const U64_MAX = (1n << 64n) - 1n;
const MIN_SLIPPAGE_BPS = 50;
const MAX_SLIPPAGE_BPS = 2_500;
const DEFAULT_COMPUTE_UNITS = 1_000_000;
const MIGRATION_COMPUTE_UNITS = 1_400_000;

export type PreparedMeteoraTransaction = {
  transaction: Transaction;
  blockhash: string;
  lastValidBlockHeight: number;
  minimumAmountOutRaw?: string;
};

export type PreparedMeteoraLaunch = PreparedMeteoraTransaction & {
  client: DynamicBondingCurveClient;
  baseMint: Keypair;
  poolAddress: PublicKey;
  expectedTokenAmountRaw: string;
  tokenDecimals: number;
  firstBuyLamports: string;
  poolCreationFeeLamports: string;
};

export type PreparedMeteoraMigration = PreparedMeteoraTransaction & {
  client: DynamicBondingCurveClient;
  poolAddress: PublicKey;
  firstPositionNft: Keypair;
  secondPositionNft: Keypair;
};

export type MeteoraWalletExecution = {
  wallet: MeteoraWallet;
  account: MeteoraWalletAccount;
  chain: string;
};

export function parseSolToLamports(value: string, allowZero = false): bigint {
  const normalized = value.trim();
  if (!/^(?:0|[1-9]\d*)(?:\.\d{1,9})?$/.test(normalized)) {
    throw new RangeError('Enter a SOL amount with up to 9 decimal places.');
  }
  const [wholePart, fractionPart = ''] = normalized.split('.');
  const whole = BigInt(wholePart);
  const fraction = BigInt((fractionPart + '000000000').slice(0, 9));
  const amount = whole * LAMPORTS_PER_SOL + fraction;
  if ((!allowZero && amount === 0n) || amount > U64_MAX) {
    throw new RangeError('The SOL amount must fit in a positive Solana u64 lamport value.');
  }
  return amount;
}

export function validateMeteoraSlippageBps(value: number): number {
  if (!Number.isInteger(value) || value < MIN_SLIPPAGE_BPS || value > MAX_SLIPPAGE_BPS) {
    throw new RangeError('Slippage must be between 0.5% and 25%.');
  }
  return value;
}

export function formatLamports(value: bigint): string {
  const whole = value / LAMPORTS_PER_SOL;
  const fraction = (value % LAMPORTS_PER_SOL).toString().padStart(9, '0').replace(/0+$/, '');
  return fraction ? `${whole}.${fraction}` : whole.toString();
}

function asBN(value: bigint): BN {
  return new BN(value.toString(10), 10);
}

function validatePartnerConfig(
  config: Awaited<ReturnType<DynamicBondingCurveClient['state']['getPoolConfig']>>,
  configAddress: PublicKey,
): asserts config is NonNullable<typeof config> {
  if (!config) {
    throw new Error(`Meteora DBC PoolConfig was not found: ${configAddress.toBase58()}`);
  }
  if (!config.quoteMint.equals(NATIVE_MINT)) {
    throw new Error('This launch path currently supports native SOL (WSOL) quote configurations only.');
  }
  if (config.migrationOption !== MigrationOption.MET_DAMM_V2) {
    throw new Error('The selected partner configuration must migrate to Meteora DAMM v2.');
  }
  if (config.fixedTokenSupplyFlag !== 1) {
    throw new Error('The selected partner configuration does not enforce a fixed token supply.');
  }
  if (config.collectFeeMode !== CollectFeeMode.QuoteToken) {
    throw new Error('The selected partner configuration must collect trading fees in the quote token (SOL).');
  }
  if (config.tokenUpdateAuthority !== TokenAuthorityOption.Immutable) {
    throw new Error('The selected partner configuration does not make token metadata authority immutable.');
  }
  if (config.tokenDecimal < 6 || config.tokenDecimal > 9) {
    throw new Error('The configured base token decimals must be between 6 and 9.');
  }
  if (
    config.tokenType !== TokenType.SPLToken &&
    config.tokenType !== TokenType.Token2022
  ) {
    throw new Error('The selected partner configuration uses an unsupported token program.');
  }
  if (config.poolFees.baseFee.baseFeeMode === BaseFeeMode.RateLimiter) {
    throw new Error('New DBC pools cannot use the deprecated rate-limiter fee mode.');
  }
  if (config.migrationQuoteThreshold.lten(0)) {
    throw new Error('The DBC migration quote threshold is invalid.');
  }
}

function addComputeBudget(transaction: Transaction, units = DEFAULT_COMPUTE_UNITS): void {
  transaction.instructions.unshift(
    ComputeBudgetProgram.setComputeUnitLimit({ units }),
  );
}

async function attachFreshBlockhash(
  connection: Connection,
  transaction: Transaction,
  payer: PublicKey,
): Promise<{ blockhash: string; lastValidBlockHeight: number }> {
  const latest = await connection.getLatestBlockhash('confirmed');
  transaction.feePayer = payer;
  transaction.recentBlockhash = latest.blockhash;
  transaction.lastValidBlockHeight = latest.lastValidBlockHeight;
  return latest;
}

function asVersionedForSimulation(transaction: Transaction): VersionedTransaction {
  const message = transaction.compileMessage();
  const simulation = new VersionedTransaction(message);
  for (const partial of transaction.signatures) {
    if (!partial.signature) continue;
    const signerIndex = message.accountKeys
      .slice(0, message.header.numRequiredSignatures)
      .findIndex((key) => key.equals(partial.publicKey));
    if (signerIndex >= 0) {
      simulation.signatures[signerIndex] = new Uint8Array(partial.signature);
    }
  }
  return simulation;
}

export async function simulateMeteoraLegacyTransaction(
  connection: Connection,
  transaction: Transaction,
): Promise<{ unitsConsumed: number | null; logs: string[] }> {
  if (!transaction.feePayer || !transaction.recentBlockhash) {
    throw new Error('The transaction must have a fee payer and a fresh blockhash before simulation.');
  }
  const result = await connection.simulateTransaction(
    asVersionedForSimulation(transaction),
    {
      commitment: 'confirmed',
      sigVerify: false,
      replaceRecentBlockhash: false,
    },
  );
  if (result.value.err) {
    const logs = result.value.logs ?? [];
    const detail = logs.slice(-8).join('\n');
    throw new Error(
      `Meteora transaction simulation failed: ${JSON.stringify(result.value.err)}${detail ? `\n${detail}` : ''}`,
    );
  }
  return {
    unitsConsumed: result.value.unitsConsumed ?? null,
    logs: result.value.logs ?? [],
  };
}

export async function buildMeteoraLaunchTransaction(params: {
  connection: Connection;
  configAddress: string;
  payerAddress: string;
  name: string;
  symbol: string;
  metadataUri: string;
  firstBuySol: string;
  slippageBps: number;
}): Promise<PreparedMeteoraLaunch> {
  const payer = new PublicKey(params.payerAddress);
  const configAddress = new PublicKey(params.configAddress);
  const name = params.name.trim();
  const symbol = params.symbol.trim().toUpperCase();
  const metadataUri = params.metadataUri.trim();
  if (name.length < 2 || name.length > 32) throw new Error('Token name must contain 2–32 characters.');
  if (!/^[A-Z0-9]{2,10}$/.test(symbol)) throw new Error('Ticker must contain 2–10 uppercase letters or numbers.');
  if (!metadataUri.startsWith('https://') && !metadataUri.startsWith('ipfs://')) {
    throw new Error('Token metadata URI must use HTTPS or IPFS.');
  }
  if (new TextEncoder().encode(metadataUri).length > 200) {
    throw new Error('Token metadata URI exceeds the 200-byte on-chain metadata limit.');
  }
  const firstBuyLamports = parseSolToLamports(params.firstBuySol, true);
  const slippageBps = validateMeteoraSlippageBps(params.slippageBps);
  const client = new DynamicBondingCurveClient(params.connection, 'confirmed');
  const [config, isTransferHookConfig] = await Promise.all([
    client.state.getPoolConfig(configAddress),
    client.state.isTransferHookConfig(configAddress),
  ]);
  validatePartnerConfig(config, configAddress);
  if (isTransferHookConfig) {
    throw new Error('This PoolConfig requires a Token-2022 transfer-hook builder and cannot use the standard DBC pool path.');
  }

  const baseMint = Keypair.generate();
  const poolAddress = deriveDbcPoolAddress(NATIVE_MINT, baseMint.publicKey, configAddress);
  try {
    let transaction: Transaction;
    let expectedTokenAmountRaw = '0';
    if (firstBuyLamports > 0n) {
      const currentPoint = await getCurrentPoint(params.connection, config.activationType);
      const quote = client.pool.getQuoteFromInputAmount({
        config,
        swapBaseForQuote: false,
        amountIn: asBN(firstBuyLamports),
        swapMode: SwapMode.ExactIn,
        slippageBps,
        currentPoint,
        eligibleForFirstSwapWithMinFee: config.enableFirstSwapWithMinFee === 1,
      });
      // The SDK's ExactIn quote throws when the full input cannot be absorbed.
      if (!quote.minimumAmountOut || quote.minimumAmountOut.isZero()) {
        throw new Error('Meteora did not return a positive first-buy minimum output quote.');
      }
      expectedTokenAmountRaw = quote.minimumAmountOut.toString(10);
      transaction = await client.creator.createPoolWithFirstBuy({
        createPoolParam: {
          name,
          symbol,
          uri: metadataUri,
          payer,
          poolCreator: payer,
          config: configAddress,
          baseMint: baseMint.publicKey,
        },
        firstBuyParam: {
          buyer: payer,
          buyAmount: asBN(firstBuyLamports),
          minimumAmountOut: quote.minimumAmountOut,
          referralTokenAccount: null,
        },
      });
    } else {
      transaction = await client.creator.createPool({
        name,
        symbol,
        uri: metadataUri,
        payer,
        poolCreator: payer,
        config: configAddress,
        baseMint: baseMint.publicKey,
      });
    }

    addComputeBudget(transaction);
    const blockhash = await attachFreshBlockhash(params.connection, transaction, payer);
    transaction.partialSign(baseMint);
    await simulateMeteoraLegacyTransaction(params.connection, transaction);

    return {
      transaction,
      blockhash: blockhash.blockhash,
      lastValidBlockHeight: blockhash.lastValidBlockHeight,
      client,
      baseMint,
      poolAddress,
      expectedTokenAmountRaw,
      tokenDecimals: config.tokenDecimal,
      firstBuyLamports: firstBuyLamports.toString(10),
      poolCreationFeeLamports: config.poolCreationFee.toString(10),
    };
  } catch (error) {
    baseMint.secretKey.fill(0);
    throw error;
  }
}

async function prepareExistingPoolTransaction(params: {
  connection: Connection;
  client: DynamicBondingCurveClient;
  transaction: Transaction;
  payer: PublicKey;
  computeUnits?: number;
}): Promise<PreparedMeteoraTransaction> {
  addComputeBudget(params.transaction, params.computeUnits);
  const blockhash = await attachFreshBlockhash(
    params.connection,
    params.transaction,
    params.payer,
  );
  await simulateMeteoraLegacyTransaction(params.connection, params.transaction);
  return {
    transaction: params.transaction,
    blockhash: blockhash.blockhash,
    lastValidBlockHeight: blockhash.lastValidBlockHeight,
  };
}

export async function buildMeteoraSwapTransaction(params: {
  connection: Connection;
  poolAddress: string;
  payerAddress: string;
  amountInRaw: string;
  swapBaseForQuote: boolean;
  slippageBps: number;
}): Promise<PreparedMeteoraTransaction> {
  if (!/^[1-9]\d*$/.test(params.amountInRaw)) {
    throw new RangeError('Swap input must be a positive integer in raw token units.');
  }
  const amount = BigInt(params.amountInRaw);
  if (amount > U64_MAX) throw new RangeError('Swap input exceeds the Solana u64 token amount range.');
  const slippageBps = validateMeteoraSlippageBps(params.slippageBps);
  const payer = new PublicKey(params.payerAddress);
  const poolAddress = new PublicKey(params.poolAddress);
  const client = new DynamicBondingCurveClient(params.connection, 'confirmed');
  const [pool, isTransferHookPool] = await Promise.all([
    client.state.getPool(poolAddress),
    client.state.isTransferHookPool(poolAddress),
  ]);
  if (!pool) throw new Error('Meteora DBC pool was not found.');
  if (pool.poolState.isMigrated === 1) {
    throw new Error('This pool has graduated to DAMM v2. A DAMM v2/Jupiter route is required instead of a DBC swap.');
  }
  if (isTransferHookPool) {
    throw new Error('This pool uses Token-2022 transfer hooks. The transfer-hook swap builder is not yet enabled.');
  }
  const config = await client.state.getPoolConfig(pool.poolState.config);
  if (!config) throw new Error('The DBC PoolConfig for this pool could not be loaded.');
  if (config.migrationOption !== MigrationOption.MET_DAMM_V2) {
    throw new Error('This pool is not configured for DAMM v2 graduation.');
  }
  const currentPoint = await getCurrentPoint(params.connection, config.activationType);
  const amountIn = asBN(amount);
  const quote = client.pool.swapQuote2({
    virtualPool: pool,
    config,
    swapBaseForQuote: params.swapBaseForQuote,
    amountIn,
    swapMode: SwapMode.ExactIn,
    slippageBps,
    currentPoint,
  });
  // The SDK's ExactIn quote throws if curve liquidity cannot absorb the full input.
  if (!quote.minimumAmountOut || quote.minimumAmountOut.isZero()) {
    throw new Error('Meteora did not return a positive swap minimum output quote.');
  }
  const transaction = await client.pool.swap2({
    owner: payer,
    payer,
    pool: poolAddress,
    swapBaseForQuote: params.swapBaseForQuote,
    amountIn,
    minimumAmountOut: quote.minimumAmountOut,
    swapMode: SwapMode.ExactIn,
    referralTokenAccount: null,
  });
  const prepared = await prepareExistingPoolTransaction({
    connection: params.connection,
    client,
    transaction,
    payer,
    computeUnits: 450_000,
  });
  return {
    ...prepared,
    minimumAmountOutRaw: quote.minimumAmountOut.toString(10),
  };
}

export async function buildMeteoraCreatorFeeClaim(params: {
  connection: Connection;
  poolAddress: string;
  payerAddress: string;
}): Promise<PreparedMeteoraTransaction> {
  const payer = new PublicKey(params.payerAddress);
  const poolAddress = new PublicKey(params.poolAddress);
  const client = new DynamicBondingCurveClient(params.connection, 'confirmed');
  const pool = await client.state.getPool(poolAddress);
  if (!pool) throw new Error('Meteora DBC pool was not found.');
  if (!pool.poolState.creator.equals(payer)) {
    throw new Error('Only the pool creator can claim this pool’s creator trading fees.');
  }
  const metrics = await client.state.getPoolFeeMetrics(poolAddress);
  if (metrics.current.creatorBaseFee.isZero() && metrics.current.creatorQuoteFee.isZero()) {
    throw new Error('There are no unclaimed creator trading fees in this pool.');
  }
  const isTransferHookPool = await client.state.isTransferHookPool(poolAddress);
  const claim = {
    creator: payer,
    payer,
    pool: poolAddress,
    maxBaseAmount: metrics.current.creatorBaseFee,
    maxQuoteAmount: metrics.current.creatorQuoteFee,
    receiver: payer,
  };
  const transaction = isTransferHookPool
    ? await client.creator.claimCreatorTradingFee2(claim)
    : await client.creator.claimCreatorTradingFee(claim);
  return prepareExistingPoolTransaction({ connection: params.connection, client, transaction, payer, computeUnits: 350_000 });
}

export async function buildMeteoraPartnerFeeClaim(params: {
  connection: Connection;
  poolAddress: string;
  payerAddress: string;
}): Promise<PreparedMeteoraTransaction> {
  const payer = new PublicKey(params.payerAddress);
  const poolAddress = new PublicKey(params.poolAddress);
  const client = new DynamicBondingCurveClient(params.connection, 'confirmed');
  const pool = await client.state.getPool(poolAddress);
  if (!pool) throw new Error('Meteora DBC pool was not found.');
  const config = await client.state.getPoolConfig(pool.poolState.config);
  if (!config) throw new Error('The DBC PoolConfig for this pool could not be loaded.');
  if (!config.feeClaimer.equals(payer)) {
    throw new Error('Only the configured partner fee-claimer wallet can claim partner trading fees.');
  }
  const metrics = await client.state.getPoolFeeMetrics(poolAddress);
  if (metrics.current.partnerBaseFee.isZero() && metrics.current.partnerQuoteFee.isZero()) {
    throw new Error('There are no unclaimed partner trading fees in this pool.');
  }
  const isTransferHookPool = await client.state.isTransferHookPool(poolAddress);
  const claim = {
    feeClaimer: payer,
    payer,
    pool: poolAddress,
    maxBaseAmount: metrics.current.partnerBaseFee,
    maxQuoteAmount: metrics.current.partnerQuoteFee,
    receiver: payer,
  };
  const transaction = isTransferHookPool
    ? await client.partner.claimPartnerTradingFee2(claim)
    : await client.partner.claimPartnerTradingFee(claim);
  return prepareExistingPoolTransaction({ connection: params.connection, client, transaction, payer, computeUnits: 350_000 });
}

export async function buildMeteoraDammV2Migration(params: {
  connection: Connection;
  poolAddress: string;
  payerAddress: string;
}): Promise<PreparedMeteoraMigration> {
  const payer = new PublicKey(params.payerAddress);
  const poolAddress = new PublicKey(params.poolAddress);
  const client = new DynamicBondingCurveClient(params.connection, 'confirmed');
  const pool = await client.state.getPool(poolAddress);
  if (!pool) throw new Error('Meteora DBC pool was not found.');
  if (pool.poolState.isMigrated === 1) {
    throw new Error('This DBC pool has already migrated to DAMM v2.');
  }
  const config = await client.state.getPoolConfig(pool.poolState.config);
  if (!config) throw new Error('The DBC PoolConfig for this pool could not be loaded.');
  if (config.migrationOption !== MigrationOption.MET_DAMM_V2) {
    throw new Error('This pool is not configured for DAMM v2 migration.');
  }
  if (pool.poolState.quoteReserve.lt(config.migrationQuoteThreshold)) {
    throw new Error('This pool has not yet reached its configured DAMM v2 migration threshold.');
  }
  const built = await client.migration.migrateToDammV2({ payer, pool: poolAddress });
  addComputeBudget(built.transaction, MIGRATION_COMPUTE_UNITS);
  const blockhash = await attachFreshBlockhash(params.connection, built.transaction, payer);
  built.transaction.partialSign(
    built.firstPositionNftKeypair,
    built.secondPositionNftKeypair,
  );
  try {
    await simulateMeteoraLegacyTransaction(params.connection, built.transaction);
  } catch (error) {
    built.firstPositionNftKeypair.secretKey.fill(0);
    built.secondPositionNftKeypair.secretKey.fill(0);
    throw error;
  }
  return {
    transaction: built.transaction,
    blockhash: blockhash.blockhash,
    lastValidBlockHeight: blockhash.lastValidBlockHeight,
    client,
    poolAddress,
    firstPositionNft: built.firstPositionNftKeypair,
    secondPositionNft: built.secondPositionNftKeypair,
  };
}

async function signAndConfirmPreparedTransaction(
  params: MeteoraWalletExecution & {
    connection: Connection;
    prepared: PreparedMeteoraTransaction;
    additionalSigners?: Keypair[];
  },
): Promise<string> {
  const { signature } = await signAndSendMeteoraTransaction({
    wallet: params.wallet,
    account: params.account,
    chain: params.chain,
    transaction: params.prepared.transaction.serialize({
      requireAllSignatures: false,
      verifySignatures: false,
    }),
  });
  const confirmation = await params.connection.confirmTransaction({
    signature,
    blockhash: params.prepared.blockhash,
    lastValidBlockHeight: params.prepared.lastValidBlockHeight,
  }, 'confirmed');
  if (confirmation.value.err) {
    throw new Error(`Meteora transaction failed after submission: ${JSON.stringify(confirmation.value.err)}`);
  }
  return signature;
}

export async function executeMeteoraLaunch(params: MeteoraWalletExecution & {
  connection: Connection;
  prepared: PreparedMeteoraLaunch;
}): Promise<{ signature: string; mint: string; pool: string }> {
  const prepared = params.prepared;
  try {
    const signature = await signAndConfirmPreparedTransaction({
      ...params,
      prepared,
    });
    const created = await prepared.client.state.getPool(prepared.poolAddress);
    if (!created || !created.poolState.baseMint.equals(prepared.baseMint.publicKey)) {
      throw new Error('The transaction confirmed but the new DBC pool could not yet be verified from Solana RPC.');
    }
    return {
      signature,
      mint: prepared.baseMint.publicKey.toBase58(),
      pool: prepared.poolAddress.toBase58(),
    };
  } finally {
    prepared.baseMint.secretKey.fill(0);
  }
}

export async function executeMeteoraTransaction(params: MeteoraWalletExecution & {
  connection: Connection;
  prepared: PreparedMeteoraTransaction;
}): Promise<string> {
  return signAndConfirmPreparedTransaction(params);
}

export async function executeMeteoraMigration(params: MeteoraWalletExecution & {
  connection: Connection;
  prepared: PreparedMeteoraMigration;
}): Promise<{ signature: string; migrated: boolean }> {
  const { prepared } = params;
  try {
    const signature = await signAndConfirmPreparedTransaction({
      ...params,
      prepared,
    });
    const pool = await prepared.client.state.getPool(prepared.poolAddress);
    return { signature, migrated: pool?.poolState.isMigrated === 1 };
  } finally {
    prepared.firstPositionNft.secretKey.fill(0);
    prepared.secondPositionNft.secretKey.fill(0);
  }
}
