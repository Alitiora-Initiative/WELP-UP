#!/usr/bin/env node
/**
 * WELP-UP Buyback & Burn acceptance test.
 * DEVNET ONLY. Partner test key comes from DEVNET_TEST_KEYPAIR; a temporary
 * creator signer is generated in memory and funded with free Devnet SOL.
 * No Mainnet RPC, key, configuration or submission route is read.
 * No key material is written to disk, logs or workflow artifacts.
 */
import { appendFile, writeFile } from 'node:fs/promises';
import { Buffer } from 'node:buffer';
import BN from 'bn.js';
import {
  createBurnCheckedInstruction, getAccount, getAssociatedTokenAddressSync,
  getMint, NATIVE_MINT, TOKEN_PROGRAM_ID,
} from '@solana/spl-token';
import {
  ComputeBudgetProgram, Connection, Keypair, PublicKey,
  sendAndConfirmTransaction, Transaction, TransactionInstruction,
} from '@solana/web3.js';
import {
  CollectFeeMode, deriveDbcPoolAddress, DynamicBondingCurveClient, getCurrentPoint, SwapMode,
} from '@meteora-ag/dynamic-bonding-curve-sdk';
import { buildWelpCurveConfig } from '../lib/launchpad/meteora-config.ts';
import {
  buildWelpBuybackAndBurnConfig,
  calculateWelpBuybackContributionPlan,
} from '../lib/launchpad/buyback-and-burn.ts';
import { METEORA_DBC_PROGRAM_ID } from '../src/config/launchpad.ts';

const LAMPORTS_PER_SOL = 1_000_000_000n;
const PARTNER_MINIMUM_LAMPORTS = 50_000_000n;
const CREATOR_AIRDROP_LAMPORTS = 250_000_000;
const FIRST_BUY_LAMPORTS = 5_000_000n;
const FOLLOW_UP_BUY_LAMPORTS = 5_000_000n;
const SLIPPAGE_BPS = 500;
const BUYBACK_SLIPPAGE_BPS = 100;
const MAX_TRANSACTION_BYTES = 1_232;
const MAX_COMPUTE_UNITS = 1_200_000;
const TOKEN_ACCOUNT_SIZE_BYTES = 165;
const DBC_PROGRAM_ID = new PublicKey(METEORA_DBC_PROGRAM_ID);
const MEMO_PROGRAM_ID = new PublicKey('MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr');
const SWAP2_DISCRIMINATOR = Buffer.from([0x41, 0x4b, 0x3f, 0x4c, 0xeb, 0x5b, 0x5b, 0x88]);
const BURN_CHECKED_DISCRIMINATOR = 15;

type Tier = 'blitz' | 'titan';
type Contributor = 'creator' | 'partner';
type FeeMetricsSnapshot = { creatorQuoteFee: bigint; partnerQuoteFee: bigint };

function safeErrorMessage(error: unknown): string {
  let message = error instanceof Error ? error.message : 'Unknown Devnet error.';
  const apiKey = process.env.HELIUS_API_KEY?.trim();
  if (apiKey) message = message.replaceAll(apiKey, '[redacted]');
  return message.replace(/[\r\n]+/g, ' ').slice(0, 700);
}

function loadDevnetPartnerSigner(): { signer: Keypair; secretBytes: Uint8Array } {
  const raw = process.env.DEVNET_TEST_KEYPAIR?.trim();
  if (!raw) throw new Error('DEVNET_TEST_KEYPAIR is missing. Configure the existing persistent Devnet signer as a GitHub Actions secret.');
  let parsed: unknown;
  try { parsed = JSON.parse(raw); } catch {
    throw new Error('DEVNET_TEST_KEYPAIR must contain a Solana JSON keypair array.');
  }
  if (!Array.isArray(parsed) || parsed.length !== 64
    || parsed.some((v) => !Number.isInteger(v) || v < 0 || v > 255)) {
    throw new Error('DEVNET_TEST_KEYPAIR must contain exactly 64 byte values.');
  }
  const secretBytes = Uint8Array.from(parsed as number[]);
  try { return { signer: Keypair.fromSecretKey(secretBytes), secretBytes }; }
  catch {
    secretBytes.fill(0);
    throw new Error('DEVNET_TEST_KEYPAIR is not a valid Solana keypair.');
  }
}

function makeDevnetConnection(): Connection {
  const apiKey = process.env.HELIUS_API_KEY?.trim();
  const endpoint = apiKey
    ? 'https://devnet.helius-rpc.com/?api-key=' + encodeURIComponent(apiKey)
    : 'https://api.devnet.solana.com';
  const parsed = new URL(endpoint);
  if (parsed.protocol !== 'https:'
    || !['devnet.helius-rpc.com', 'api.devnet.solana.com'].includes(parsed.hostname)) {
    throw new Error('Buyback acceptance tests may connect to Devnet RPC endpoints only.');
  }
  return new Connection(endpoint, {
    commitment: 'confirmed',
    confirmTransactionInitialTimeout: 60_000,
  });
}

function assertDevnetConnection(connection: Connection): void {
  const endpoint = new URL(connection.rpcEndpoint);
  if (endpoint.protocol !== 'https:'
    || !['devnet.helius-rpc.com', 'api.devnet.solana.com'].includes(endpoint.hostname)) {
    throw new Error('Refusing to run a Buyback test outside the approved Devnet RPC hosts.');
  }
}

function parseTiers(): Tier[] {
  const arg = process.argv.slice(2).find((item) => item.startsWith('--tier='));
  const value = arg ? arg.slice('--tier='.length).toLowerCase() : 'all';
  if (value === 'all') return ['blitz', 'titan'];
  if (value === 'blitz' || value === 'titan') return [value];
  throw new Error('Use --tier=all, --tier=blitz or --tier=titan.');
}

function solString(lamports: bigint): string {
  const whole = lamports / LAMPORTS_PER_SOL;
  const fraction = (lamports % LAMPORTS_PER_SOL).toString().padStart(9, '0').replace(/0+$/, '');
  return fraction ? whole.toString() + '.' + fraction : whole.toString();
}

function withComputeBudget(transaction: Transaction, units = MAX_COMPUTE_UNITS): Transaction {
  transaction.instructions.unshift(ComputeBudgetProgram.setComputeUnitLimit({ units }));
  return transaction;
}

async function simulateAndSend(
  connection: Connection,
  payer: Keypair,
  transaction: Transaction,
  extraSigners: Keypair[] = [],
): Promise<{ signature: string; feeLamports: string; serializedBytes: number }> {
  assertDevnetConnection(connection);
  const latest = await connection.getLatestBlockhash('confirmed');
  transaction.feePayer = payer.publicKey;
  transaction.recentBlockhash = latest.blockhash;
  const serialized = transaction.serialize({ requireAllSignatures: false, verifySignatures: false });
  if (serialized.length > MAX_TRANSACTION_BYTES) {
    throw new Error('Buyback transaction size ' + serialized.length + ' exceeds ' + MAX_TRANSACTION_BYTES + ' bytes.');
  }
  if (transaction.compileMessage().header.numRequiredSignatures !== 1 + extraSigners.length) {
    throw new Error('Devnet transaction has an unexpected signer count.');
  }
  const fee = await connection.getFeeForMessage(transaction.compileMessage(), 'confirmed');
  if (fee.value === null) throw new Error('Devnet RPC did not return an exact transaction fee quote.');
  const signers = [payer, ...extraSigners];
  const simulation = await connection.simulateTransaction(transaction, signers);
  if (simulation.value.err) {
    throw new Error('Devnet simulation failed: ' + JSON.stringify(simulation.value.err)
      + '\n' + (simulation.value.logs?.slice(-10).join('\n') ?? ''));
  }
  const signature = await sendAndConfirmTransaction(connection, transaction, signers, {
    commitment: 'confirmed',
    preflightCommitment: 'confirmed',
    maxRetries: 3,
  });
  const status = await connection.getSignatureStatuses([signature], { searchTransactionHistory: true });
  if (!status.value[0] || status.value[0].err) throw new Error('Devnet transaction did not confirm successfully: ' + signature);
  return { signature, feeLamports: String(fee.value), serializedBytes: serialized.length };
}

async function fundEphemeralCreator(
  creator: Keypair,
): Promise<{ signature: string; amountLamports: string }> {
  const faucet = new Connection('https://api.devnet.solana.com', 'confirmed');
  const signature = await faucet.requestAirdrop(creator.publicKey, CREATOR_AIRDROP_LAMPORTS);
  const latest = await faucet.getLatestBlockhash('confirmed');
  const confirmed = await faucet.confirmTransaction({
    signature,
    blockhash: latest.blockhash,
    lastValidBlockHeight: latest.lastValidBlockHeight,
  }, 'confirmed');
  if (confirmed.value.err) throw new Error('Devnet faucet airdrop failed: ' + JSON.stringify(confirmed.value.err));
  return { signature, amountLamports: String(CREATOR_AIRDROP_LAMPORTS) };
}

async function requirePartnerFunding(connection: Connection, partner: Keypair): Promise<string> {
  const balance = BigInt(await connection.getBalance(partner.publicKey, 'confirmed'));
  if (balance < PARTNER_MINIMUM_LAMPORTS) {
    throw new Error('Devnet partner test wallet needs at least ' + solString(PARTNER_MINIMUM_LAMPORTS)
      + ' Devnet SOL. Current balance: ' + solString(balance) + '. Use Devnet faucet SOL only.');
  }
  return balance.toString();
}

async function createOptInMemo(
  connection: Connection,
  signer: Keypair,
  role: Contributor,
  tier: Tier,
  config: PublicKey,
  pool: PublicKey,
  mint: PublicKey,
): Promise<{ signature: string; slot: number }> {
  const memo = [
    'WELP_BUYBACK_BURN', 'version=1', 'role=' + role,
    'tier=' + tier.toUpperCase(), 'pool=' + pool.toBase58(),
    'mint=' + mint.toBase58(), 'config=' + config.toBase58(),
    'creatorAllocationBps=2500', 'partnerAllocationBps=2500',
    'burnPurchasedTokensBps=10000',
  ].join('|');
  const tx = new Transaction().add(new TransactionInstruction({
    programId: MEMO_PROGRAM_ID, keys: [], data: Buffer.from(memo, 'utf8'),
  }));
  const receipt = await simulateAndSend(connection, signer, withComputeBudget(tx, 100_000));
  const status = await connection.getSignatureStatuses([receipt.signature], { searchTransactionHistory: true });
  const slot = status.value[0]?.slot;
  if (!slot) throw new Error('Buyback opt-in memo has no confirmed Devnet slot.');
  return { signature: receipt.signature, slot };
}

async function createTierConfig(
  connection: Connection,
  partner: Keypair,
  creator: Keypair,
  tier: Tier,
): Promise<{ address: PublicKey; signature: string; rentLamports: string }> {
  const client = new DynamicBondingCurveClient(connection, 'confirmed');
  const keypair = Keypair.generate();
  try {
    const built = buildWelpCurveConfig({ tier, totalTokenSupply: 1_000_000_000, tokenDecimals: 6 });
    const tx = await client.partner.createConfig2({
      config: keypair.publicKey,
      feeClaimer: partner.publicKey,
      leftoverReceiver: creator.publicKey,
      payer: partner.publicKey,
      quoteMint: NATIVE_MINT,
      ...built.config,
    });
    const sent = await simulateAndSend(connection, partner, withComputeBudget(tx), [keypair]);
    const verified = await client.state.getPoolConfig(keypair.publicKey);
    const info = await connection.getAccountInfo(keypair.publicKey, 'confirmed');
    if (!verified || !info) throw new Error(tier.toUpperCase() + ' Devnet PoolConfig read-back failed.');
    if (
      !verified.feeClaimer.equals(partner.publicKey)
      || !verified.leftoverReceiver.equals(creator.publicKey)
      || !verified.quoteMint.equals(NATIVE_MINT)
      || verified.tokenType !== 0
      || verified.tokenDecimal !== 6
      || verified.creatorTradingFeePercentage !== 50
      || verified.migrationQuoteThreshold.toString() !== built.config.migrationQuoteThreshold.toString()
      || verified.preMigrationTokenSupply.toString() !== '1000000000000000'
      || verified.postMigrationTokenSupply.toString() !== '1000000000000000'
    ) throw new Error(tier.toUpperCase() + ' Devnet PoolConfig does not match the expected WELP profile.');
    const rent = await connection.getMinimumBalanceForRentExemption(info.data.length);
    if (BigInt(info.lamports) < BigInt(rent)) throw new Error('Devnet PoolConfig is not rent exempt.');
    return { address: keypair.publicKey, signature: sent.signature, rentLamports: String(rent) };
  } finally {
    keypair.secretKey.fill(0);
  }
}

async function createTierPool(
  connection: Connection,
  creator: Keypair,
  tier: Tier,
  configAddress: PublicKey,
): Promise<{ mint: PublicKey; pool: PublicKey; signature: string; firstBuyLamports: string }> {
  const client = new DynamicBondingCurveClient(connection, 'confirmed');
  const config = await client.state.getPoolConfig(configAddress);
  if (!config) throw new Error(tier.toUpperCase() + ' DBC PoolConfig could not be read.');
  const mint = Keypair.generate();
  const pool = deriveDbcPoolAddress(NATIVE_MINT, mint.publicKey, configAddress);
  try {
    const firstBuy = new BN(FIRST_BUY_LAMPORTS.toString());
    const point = await getCurrentPoint(connection, config.activationType);
    const quote = client.pool.getQuoteFromInputAmount({
      config, swapBaseForQuote: false, amountIn: firstBuy, swapMode: SwapMode.ExactIn,
      slippageBps: SLIPPAGE_BPS, currentPoint: point,
      eligibleForFirstSwapWithMinFee: config.enableFirstSwapWithMinFee === 1,
    });
    if (!quote.minimumAmountOut || quote.minimumAmountOut.isZero()) {
      throw new Error('Meteora returned no positive first-buy quote for ' + tier.toUpperCase() + '.');
    }
    const tx = await client.creator.createPoolWithFirstBuy({
      createPoolParam: {
        name: 'WELP ' + tier.toUpperCase() + ' Buyback Burn Devnet Test',
        symbol: tier === 'blitz' ? 'WBBZ' : 'WBTN',
        uri: 'https://welpup.fun/metadata/devnet-buyback-burn.json',
        payer: creator.publicKey,
        poolCreator: creator.publicKey,
        config: configAddress,
        baseMint: mint.publicKey,
      },
      firstBuyParam: {
        buyer: creator.publicKey,
        buyAmount: firstBuy,
        minimumAmountOut: quote.minimumAmountOut,
        referralTokenAccount: null,
      },
    });
    const sent = await simulateAndSend(connection, creator, withComputeBudget(tx), [mint]);
    const decodedPool = await client.state.getPool(pool);
    const decodedMint = await getMint(connection, mint.publicKey, 'confirmed', TOKEN_PROGRAM_ID);
    if (
      !decodedPool
      || !decodedPool.poolState.config.equals(configAddress)
      || !decodedPool.poolState.baseMint.equals(mint.publicKey)
      || !decodedPool.poolState.creator.equals(creator.publicKey)
      || decodedMint.decimals !== 6
      || decodedMint.mintAuthority !== null
      || decodedMint.freezeAuthority !== null
    ) throw new Error(tier.toUpperCase() + ' pool or immutable SPL mint failed Devnet read-back.');
    return { mint: mint.publicKey, pool, signature: sent.signature, firstBuyLamports: FIRST_BUY_LAMPORTS.toString() };
  } finally {
    mint.secretKey.fill(0);
  }
}

async function performTestSwap(
  connection: Connection,
  owner: Keypair,
  poolAddress: PublicKey,
  amountIn: bigint,
  swapBaseForQuote: boolean,
): Promise<string> {
  const client = new DynamicBondingCurveClient(connection, 'confirmed');
  const pool = await client.state.getPool(poolAddress);
  if (!pool || pool.poolState.isMigrated === 1) throw new Error('Devnet DBC pool missing or migrated.');
  const config = await client.state.getPoolConfig(pool.poolState.config);
  if (!config) throw new Error('Devnet DBC PoolConfig missing before test trade.');
  const point = await getCurrentPoint(connection, config.activationType);
  const quote = client.pool.swapQuote2({
    virtualPool: pool, config, swapBaseForQuote,
    amountIn: new BN(amountIn.toString()), swapMode: SwapMode.ExactIn,
    slippageBps: SLIPPAGE_BPS, currentPoint: point,
  });
  if (!quote.minimumAmountOut || quote.minimumAmountOut.isZero()) throw new Error('No positive DBC test-trade output quote.');
  const tx = await client.pool.swap2({
    owner: owner.publicKey, payer: owner.publicKey, pool: poolAddress,
    swapBaseForQuote, amountIn: new BN(amountIn.toString()),
    minimumAmountOut: quote.minimumAmountOut, swapMode: SwapMode.ExactIn,
    referralTokenAccount: null,
  });
  return (await simulateAndSend(connection, owner, withComputeBudget(tx))).signature;
}

async function readFeeMetrics(client: DynamicBondingCurveClient, pool: PublicKey): Promise<FeeMetricsSnapshot> {
  const metrics = await client.state.getPoolFeeMetrics(pool);
  return {
    creatorQuoteFee: BigInt(metrics.current.creatorQuoteFee.toString()),
    partnerQuoteFee: BigInt(metrics.current.partnerQuoteFee.toString()),
  };
}

function delta(after: bigint, before: bigint, label: string): bigint {
  if (after < before) throw new Error(label + ' decreased unexpectedly; refusing buyback calculation.');
  return after - before;
}

async function claimPostOptInFeeShare(
  connection: Connection,
  client: DynamicBondingCurveClient,
  pool: PublicKey,
  mint: PublicKey,
  owner: Keypair,
  contributor: Contributor,
  lifetimeEarned: bigint,
  currentClaimable: bigint,
  tier: Tier,
): Promise<{ signature: string; claimedLamports: string; feeLamports: string; ataRentLamports: string; allocationPlan: unknown }> {
  const livePool = await client.state.getPool(pool);
  const liveConfig = livePool
    ? await client.state.getPoolConfig(livePool.poolState.config)
    : null;
  if (!livePool || !liveConfig) {
    throw new Error(tier.toUpperCase() + ' live pool and PoolConfig must be readable before claiming.');
  }
  if (contributor === 'creator' && !livePool.poolState.creator.equals(owner.publicKey)) {
    throw new Error('Only the recorded on-chain creator wallet can claim the creator buyback share.');
  }
  if (contributor === 'partner' && !liveConfig.feeClaimer.equals(owner.publicKey)) {
    throw new Error('Only the configured DBC partner fee-claimer can claim the partner buyback share.');
  }
  const plan = calculateWelpBuybackContributionPlan({
    config: buildWelpBuybackAndBurnConfig(tier, true),
    contributor,
    lifetimeFeeShareEarnedLamports: lifetimeEarned,
    verifiedBuybackSpendLamports: 0n,
    currentlyClaimableFeeShareLamports: currentClaimable,
    maximumSpendLamports: lifetimeEarned,
    minimumSpendLamports: 1n,
  });
  if (!plan.canPrepareTransaction || BigInt(plan.eligibleSpendLamports) <= 0n) {
    throw new Error(tier.toUpperCase() + ' ' + contributor + ' fee allocation blocked: ' + String(plan.blockedReason));
  }
  const amount = new BN(plan.eligibleSpendLamports);
  const receiverAta = getAssociatedTokenAddressSync(mint, owner.publicKey, false, TOKEN_PROGRAM_ID);
  const ataBefore = await connection.getAccountInfo(receiverAta, 'confirmed');
  const tx = contributor === 'partner'
    ? await client.partner.claimPartnerTradingFee({
        feeClaimer: owner.publicKey, payer: owner.publicKey, pool,
        maxBaseAmount: new BN(0), maxQuoteAmount: amount, receiver: owner.publicKey,
      })
    : await client.creator.claimCreatorTradingFee({
        creator: owner.publicKey, payer: owner.publicKey, pool,
        maxBaseAmount: new BN(0), maxQuoteAmount: amount, receiver: owner.publicKey,
      });
  const before = BigInt(await connection.getBalance(owner.publicKey, 'confirmed'));
  const sent = await simulateAndSend(connection, owner, withComputeBudget(tx, 800_000));
  const after = BigInt(await connection.getBalance(owner.publicKey, 'confirmed'));
  const transaction = await connection.getTransaction(sent.signature, {
    commitment: 'confirmed', maxSupportedTransactionVersion: 0,
  });
  if (!transaction?.meta || transaction.meta.err) throw new Error('Confirmed fee claim receipt is unavailable.');
  const ataAfter = await connection.getAccountInfo(receiverAta, 'confirmed');
  const ataRent = !ataBefore && ataAfter
    ? BigInt(await connection.getMinimumBalanceForRentExemption(TOKEN_ACCOUNT_SIZE_BYTES, 'confirmed'))
    : 0n;
  const received = after - before + BigInt(transaction.meta.fee) + ataRent;
  if (received !== BigInt(plan.eligibleSpendLamports)) {
    throw new Error(
      tier.toUpperCase() + ' ' + contributor + ' claim did not match the exact 25% allocation. Expected '
      + plan.eligibleSpendLamports + ', received ' + received.toString() + '.',
    );
  }
  return {
    signature: sent.signature,
    claimedLamports: received.toString(),
    feeLamports: String(transaction.meta.fee),
    ataRentLamports: ataRent.toString(),
    allocationPlan: plan,
  };
}

async function exactOutBuyAndBurn(
  connection: Connection,
  owner: Keypair,
  poolAddress: PublicKey,
  mintAddress: PublicKey,
  contributor: Contributor,
  tier: Tier,
  partnerAddress: PublicKey,
  claimedLamports: bigint,
): Promise<Record<string, unknown>> {
  if (claimedLamports <= 0n) throw new Error('Buyback input budget must be positive.');
  const client = new DynamicBondingCurveClient(connection, 'confirmed');
  const pool = await client.state.getPool(poolAddress);
  if (!pool || pool.poolState.isMigrated === 1 || !pool.poolState.baseMint.equals(mintAddress)) {
    throw new Error('Buyback pool/mint verification failed or pool already migrated.');
  }
  const config = await client.state.getPoolConfig(pool.poolState.config);
  if (!config || !config.feeClaimer.equals(partnerAddress)
    || !config.quoteMint.equals(NATIVE_MINT)
    || config.collectFeeMode !== CollectFeeMode.QuoteToken
    || config.tokenType !== 0 || config.tokenDecimal !== 6) {
    throw new Error('Buyback requires a standard SPL token with SOL quote mint and six decimals in this Devnet test.');
  }
  const mint = await getMint(connection, mintAddress, 'confirmed', TOKEN_PROGRAM_ID);
  if (mint.decimals !== 6 || mint.mintAuthority !== null || mint.freezeAuthority !== null) {
    throw new Error('Buyback mint failed immutable standard-SPL verification.');
  }
  const point = await getCurrentPoint(connection, config.activationType);
  const preview = client.pool.swapQuote2({
    virtualPool: pool, config, swapBaseForQuote: false,
    amountIn: new BN(claimedLamports.toString()), swapMode: SwapMode.ExactIn,
    slippageBps: BUYBACK_SLIPPAGE_BPS, currentPoint: point,
  });
  const previewOutput = BigInt(preview.outputAmount.toString());
  if (previewOutput <= 0n) throw new Error('Claimed SOL does not quote a positive buyback output.');
  let amountOut = previewOutput * 95n / 100n;
  let maximumAmountIn = 0n;
  let accepted = false;
  for (let attempt = 0; attempt < 12 && amountOut > 0n; attempt += 1) {
    const quote = client.pool.swapQuote2({
      virtualPool: pool, config, swapBaseForQuote: false,
      amountOut: new BN(amountOut.toString()), swapMode: SwapMode.ExactOut,
      slippageBps: BUYBACK_SLIPPAGE_BPS, currentPoint: point,
    });
    if (quote.maximumAmountIn && BigInt(quote.maximumAmountIn.toString()) <= claimedLamports) {
      maximumAmountIn = BigInt(quote.maximumAmountIn.toString());
      accepted = true;
      break;
    }
    amountOut = amountOut * 90n / 100n;
  }
  if (!accepted || amountOut <= 0n) throw new Error('No ExactOut buy fits within the actual claim proceeds.');

  const tokenAccount = getAssociatedTokenAddressSync(mintAddress, owner.publicKey, false, TOKEN_PROGRAM_ID);
  const tokenInfoBefore = await connection.getAccountInfo(tokenAccount, 'confirmed');
  let tokenBefore = 0n;
  if (tokenInfoBefore) {
    const account = await getAccount(connection, tokenAccount, 'confirmed', TOKEN_PROGRAM_ID);
    if (!account.mint.equals(mintAddress) || !account.owner.equals(owner.publicKey)) {
      throw new Error('Buyback token account is not owned by the expected contributor.');
    }
    tokenBefore = account.amount;
  }
  const preSupply = mint.supply;
  const preSol = BigInt(await connection.getBalance(owner.publicKey, 'confirmed'));
  const wsolAccount = getAssociatedTokenAddressSync(NATIVE_MINT, owner.publicKey, false, TOKEN_PROGRAM_ID);
  const wsolInfoBefore = await connection.getAccountInfo(wsolAccount, 'confirmed');
  const ataRent = tokenInfoBefore ? 0n
    : BigInt(await connection.getMinimumBalanceForRentExemption(TOKEN_ACCOUNT_SIZE_BYTES, 'confirmed'));
  const wsolRentMinimum = wsolInfoBefore ? 0n
    : BigInt(await connection.getMinimumBalanceForRentExemption(TOKEN_ACCOUNT_SIZE_BYTES, 'confirmed'));

  const tx = await client.pool.swap2({
    owner: owner.publicKey, payer: owner.publicKey, pool: poolAddress,
    swapBaseForQuote: false, amountOut: new BN(amountOut.toString()),
    maximumAmountIn: new BN(maximumAmountIn.toString()),
    swapMode: SwapMode.ExactOut, referralTokenAccount: null,
  });
  tx.add(createBurnCheckedInstruction(
    tokenAccount, mintAddress, owner.publicKey, amountOut, mint.decimals, [], TOKEN_PROGRAM_ID,
  ));
  withComputeBudget(tx);

  const dBCSwapIxs = tx.instructions.filter((ix) => ix.programId.equals(DBC_PROGRAM_ID));
  if (dBCSwapIxs.length !== 1 || !dBCSwapIxs[0].data.subarray(0, 8).equals(SWAP2_DISCRIMINATOR)) {
    throw new Error('Buyback accepts exactly one Meteora DBC swap2 instruction.');
  }
  const burnIxs = tx.instructions.filter((ix) =>
    ix.programId.equals(TOKEN_PROGRAM_ID) && ix.data.length === 10 && ix.data[0] === BURN_CHECKED_DISCRIMINATOR,
  );
  if (
    burnIxs.length !== 1
    || !burnIxs[0].keys[0]?.pubkey.equals(tokenAccount)
    || !burnIxs[0].keys[1]?.pubkey.equals(mintAddress)
    || !burnIxs[0].keys[2]?.pubkey.equals(owner.publicKey)
    || burnIxs[0].data.readBigUInt64LE(1) !== amountOut
    || burnIxs[0].data[9] !== mint.decimals
  ) throw new Error('Buyback must BurnChecked exactly the purchased amount from the same contributor wallet.');
  const swapInstructionIndex = tx.instructions.indexOf(dBCSwapIxs[0]);
  const burnInstructionIndex = tx.instructions.indexOf(burnIxs[0]);
  if (burnInstructionIndex <= swapInstructionIndex) {
    throw new Error('BurnChecked must execute after the exact-output DBC purchase in the same transaction.');
  }

  const feeQuote = await connection.getFeeForMessage(tx.compileMessage(), 'confirmed');
  if (feeQuote.value === null) throw new Error('No exact Devnet fee quote for the Buyback transaction.');
  const sent = await simulateAndSend(connection, owner, tx);
  const transaction = await connection.getTransaction(sent.signature, {
    commitment: 'confirmed', maxSupportedTransactionVersion: 0,
  });
  if (!transaction?.meta || transaction.meta.err) throw new Error('Buyback signature is missing a successful confirmed transaction receipt.');
  const postMint = await getMint(connection, mintAddress, 'confirmed', TOKEN_PROGRAM_ID);
  const postToken = await getAccount(connection, tokenAccount, 'confirmed', TOKEN_PROGRAM_ID);
  const postSol = BigInt(await connection.getBalance(owner.publicKey, 'confirmed'));
  const wsolInfoAfter = await connection.getAccountInfo(wsolAccount, 'confirmed');
  const wsolRent = !wsolInfoBefore && wsolInfoAfter ? wsolRentMinimum : 0n;
  const supplyDrop = preSupply - postMint.supply;
  const tokenDelta = postToken.amount - tokenBefore;
  const actualInput = preSol - postSol - BigInt(transaction.meta.fee) - ataRent - wsolRent;
  if (supplyDrop !== amountOut) throw new Error('Mint supply did not fall by exactly the purchased token amount.');
  if (tokenDelta !== 0n) throw new Error('Contributor token balance changed after buy-and-burn; some bought tokens were not burned.');
  if (actualInput <= 0n || actualInput > maximumAmountIn || maximumAmountIn > claimedLamports) {
    throw new Error('SOL input exceeded the claimed 25% allocation cap.');
  }
  return {
    signature: sent.signature,
    contributor,
    tier,
    mint: mintAddress.toBase58(),
    pool: poolAddress.toBase58(),
    amountOutRaw: amountOut.toString(),
    amountBurnedRaw: supplyDrop.toString(),
    maximumAmountInLamports: maximumAmountIn.toString(),
    actualSwapInputLamports: actualInput.toString(),
    transactionFeeLamports: String(transaction.meta.fee),
    quotedFeeLamports: String(feeQuote.value),
    tokenAccountRentLamports: ataRent.toString(),
    wrappedSolAccountRentLamports: wsolRent.toString(),
    preMintSupplyRaw: preSupply.toString(),
    postMintSupplyRaw: postMint.supply.toString(),
    preTokenBalanceRaw: tokenBefore.toString(),
    postTokenBalanceRaw: postToken.amount.toString(),
    transactionBytes: sent.serializedBytes,
  };
}

async function runTier(
  connection: Connection,
  partner: Keypair,
  creator: Keypair,
  tier: Tier,
): Promise<Record<string, unknown>> {
  const client = new DynamicBondingCurveClient(connection, 'confirmed');
  const config = await createTierConfig(connection, partner, creator, tier);
  const pool = await createTierPool(connection, creator, tier, config.address);
  const creatorOptIn = await createOptInMemo(connection, creator, 'creator', tier, config.address, pool.pool, pool.mint);
  const partnerOptIn = await createOptInMemo(connection, partner, 'partner', tier, config.address, pool.pool, pool.mint);
  const activationSlot = Math.max(creatorOptIn.slot, partnerOptIn.slot);
  const baseline = await readFeeMetrics(client, pool.pool);

  const followUpBuy = await performTestSwap(connection, creator, pool.pool, FOLLOW_UP_BUY_LAMPORTS, false);
  const creatorAta = getAssociatedTokenAddressSync(pool.mint, creator.publicKey, false, TOKEN_PROGRAM_ID);
  const creatorTokens = await getAccount(connection, creatorAta, 'confirmed');
  const sellAmount = creatorTokens.amount / 10n;
  if (sellAmount <= 0n) throw new Error(tier.toUpperCase() + ' did not accrue tokens for the test sell.');
  const sell = await performTestSwap(connection, creator, pool.pool, sellAmount, true);
  const afterTrading = await readFeeMetrics(client, pool.pool);
  const creatorEarned = delta(afterTrading.creatorQuoteFee, baseline.creatorQuoteFee, 'Creator post-opt-in fees');
  const partnerEarned = delta(afterTrading.partnerQuoteFee, baseline.partnerQuoteFee, 'Partner post-opt-in fees');
  if (creatorEarned <= 0n || partnerEarned <= 0n) {
    throw new Error(tier.toUpperCase() + ' did not accrue positive creator and partner SOL fees after opt-in.');
  }

  // Snapshot both parties at the same point, then claim both allocations
  // before either buyback creates a new round of trading fees.
  const creatorClaim = await claimPostOptInFeeShare(
    connection, client, pool.pool, pool.mint, creator, 'creator',
    creatorEarned, afterTrading.creatorQuoteFee, tier,
  );
  const partnerClaim = await claimPostOptInFeeShare(
    connection, client, pool.pool, pool.mint, partner, 'partner',
    partnerEarned, afterTrading.partnerQuoteFee, tier,
  );
  const creatorBurn = await exactOutBuyAndBurn(
    connection, creator, pool.pool, pool.mint, 'creator', tier, partner.publicKey, BigInt(creatorClaim.claimedLamports),
  );
  const partnerBurn = await exactOutBuyAndBurn(
    connection, partner, pool.pool, pool.mint, 'partner', tier, partner.publicKey, BigInt(partnerClaim.claimedLamports),
  );

  const finalPool = await client.state.getPool(pool.pool);
  const finalMint = await getMint(connection, pool.mint, 'confirmed', TOKEN_PROGRAM_ID);
  const finalMetrics = await readFeeMetrics(client, pool.pool);
  if (!finalPool || !finalPool.poolState.baseMint.equals(pool.mint)) {
    throw new Error(tier.toUpperCase() + ' final DBC pool read-back failed.');
  }
  return {
    network: 'devnet',
    status: 'passed',
    tier: tier.toUpperCase(),
    pool: pool.pool.toBase58(),
    mint: pool.mint.toBase58(),
    config: config.address.toBase58(),
    partnerWallet: partner.publicKey.toBase58(),
    creatorWallet: creator.publicKey.toBase58(),
    configSignature: config.signature,
    poolSignature: pool.signature,
    creatorOptInSignature: creatorOptIn.signature,
    partnerOptInSignature: partnerOptIn.signature,
    activationSlot,
    firstBuyLamports: pool.firstBuyLamports,
    followUpBuySignature: followUpBuy,
    sellSignature: sell,
    baselineCreatorFeeLamports: baseline.creatorQuoteFee.toString(),
    baselinePartnerFeeLamports: baseline.partnerQuoteFee.toString(),
    creatorFeesSinceOptInLamports: creatorEarned.toString(),
    partnerFeesSinceOptInLamports: partnerEarned.toString(),
    creatorClaim,
    creatorBurn,
    partnerClaim,
    partnerBurn,
    finalCreatorUnclaimedLamports: finalMetrics.creatorQuoteFee.toString(),
    finalPartnerUnclaimedLamports: finalMetrics.partnerQuoteFee.toString(),
    finalMintSupplyRaw: finalMint.supply.toString(),
    configRentLamports: config.rentLamports,
    customProgramDeploymentRequired: false,
  };
}

function markdownSummary(records: Record<string, unknown>[]): string {
  const lines = [
    '## WELP-UP Buyback & Burn — Devnet Acceptance',
    '',
    '- **Network:** Solana Devnet only',
    '- **Mainnet:** no Mainnet RPC, transaction, signer, config change or feature-flag update',
    '- **Custom WELP program deployment:** not required for this existing-program test path',
    '- **Funding:** each contributor claims 25% of its own verified post-opt-in DBC fee share',
    '- **Burn:** 100% of the exact-output purchase is burned with SPL BurnChecked in the same transaction',
    '',
  ];
  for (const record of records) {
    const creatorBurn = record.creatorBurn as Record<string, unknown>;
    const partnerBurn = record.partnerBurn as Record<string, unknown>;
    lines.push(
      '### ' + String(record.tier),
      '',
      '- Status: ' + String(record.status),
      '- Pool: ' + String(record.pool),
      '- Mint: ' + String(record.mint),
      '- Creator buyback signature: ' + String(creatorBurn.signature),
      '- Creator tokens burned: ' + String(creatorBurn.amountBurnedRaw) + ' raw units',
      '- Partner buyback signature: ' + String(partnerBurn.signature),
      '- Partner tokens burned: ' + String(partnerBurn.amountBurnedRaw) + ' raw units',
      '- Creator opt-in memo signature: ' + String(record.creatorOptInSignature),
      '- Partner opt-in memo signature: ' + String(record.partnerOptInSignature),
      '',
    );
  }
  return lines.join('\n');
}

async function main(): Promise<void> {
  const connection = makeDevnetConnection();
  assertDevnetConnection(connection);
  const tiers = parseTiers();
  const { signer: partner, secretBytes } = loadDevnetPartnerSigner();
  const creator = Keypair.generate();
  try {
    const partnerBalance = await requirePartnerFunding(connection, partner);
    const airdrop = await fundEphemeralCreator(creator);
    process.stdout.write('Buyback Devnet partner wallet: ' + partner.publicKey.toBase58() + '\n');
    process.stdout.write('Buyback Devnet ephemeral creator wallet: ' + creator.publicKey.toBase58() + '\n');
    process.stdout.write('Creator faucet signature: ' + airdrop.signature + '\n');
    process.stdout.write('Partner starting balance: ' + solString(BigInt(partnerBalance)) + ' Devnet SOL\n');
    const records: Record<string, unknown>[] = [];
    for (const tier of tiers) records.push(await runTier(connection, partner, creator, tier));
    const evidence = {
      generatedAt: new Date().toISOString(),
      network: 'devnet',
      status: 'passed',
      mainnetConfigured: false,
      records,
    };
    await writeFile('devnet-buyback-burn-evidence.json', JSON.stringify(evidence, null, 2) + '\n', { mode: 0o644 });
    const summary = markdownSummary(records);
    if (process.env.GITHUB_STEP_SUMMARY) await appendFile(process.env.GITHUB_STEP_SUMMARY, '\n' + summary + '\n');
    process.stdout.write(JSON.stringify({
      network: 'devnet',
      status: 'passed',
      mainnetConfigured: false,
      evidenceFile: 'devnet-buyback-burn-evidence.json',
      records,
    }, null, 2) + '\n');
  } finally {
    partner.secretKey.fill(0);
    secretBytes.fill(0);
    creator.secretKey.fill(0);
  }
}

main().catch((error) => {
  process.stderr.write('WELP Buyback & Burn Devnet acceptance failed: ' + safeErrorMessage(error) + '\n');
  process.exitCode = 1;
});
