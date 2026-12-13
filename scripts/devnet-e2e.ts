#!/usr/bin/env node
/**
 * Real Devnet lifecycle verification. All signing is performed by a temporary
 * Keypair generated in this process. No key material is written or logged.
 *
 * Creates/records the permanent WELP Devnet config using PARTNER_FEE_CLAIMER,
 * then uses a separate temporary config whose partner fee claimer is the
 * ephemeral signer so that the partner-claim instruction can be executed.
 */
import { appendFile, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { Buffer } from 'node:buffer';
import BN from 'bn.js';
import {
  BaseFeeMode,
  DynamicBondingCurveClient,
  getCurrentPoint,
  MigrationOption,
  deriveDbcPoolAddress,
  SwapMode,
} from '@meteora-ag/dynamic-bonding-curve-sdk';
import {
  getAccount,
  getAssociatedTokenAddressSync,
  getMint,
  NATIVE_MINT,
} from '@solana/spl-token';
import {
  ComputeBudgetProgram,
  Connection,
  Keypair,
  PublicKey,
  sendAndConfirmTransaction,
  SystemProgram,
  Transaction,
  TransactionInstruction,
} from '@solana/web3.js';
import { buildWelpCurveConfig } from '../lib/launchpad/meteora-config.ts';
import { calculateMarketCapQuote, priceFromSqrtPriceQ64, quoteReserveProgressBps } from '../lib/launchpad-economics.ts';
import {
  decodePowFaucetSpecAccounts,
  decodePowFaucetV2Page,
  POW_FAUCET_PROGRAM_ID,
  type PowFaucetCandidate,
  type PowFaucetSpecAccount,
} from './lib/devnet-pow.ts';
import {
  DEVNET_DBC_CONFIG,
  getRpcUrl,
  PARTNER_FEE_CLAIMER,
} from '../src/config/launchpad.ts';

const LAMPORTS_PER_SOL = 1_000_000_000;
const AIRDROP_LAMPORTS = 1 * LAMPORTS_PER_SOL;
type PowFaucet = PowFaucetCandidate & { balance: bigint };
const POW_DIFFICULTY_LIMIT = 3;
const POW_MAX_CLAIMS = 160;
const FIRST_BUY_LAMPORTS = 30_000_000;
const FOLLOW_UP_BUY_LAMPORTS = 10_000_000;
const SLIPPAGE_BPS = 500;
const EXPLORER = 'https://explorer.solana.com/tx/';

function explorer(signature: string): string {
  return EXPLORER + signature + '?cluster=devnet';
}

function asBN(value: bigint | number | string): BN {
  return new BN(String(value), 10);
}

function withComputeBudget(transaction: Transaction, units = 1_000_000): Transaction {
  transaction.instructions.unshift(ComputeBudgetProgram.setComputeUnitLimit({ units }));
  return transaction;
}

async function simulateAndSend(
  connection: Connection,
  payer: Keypair,
  transaction: Transaction,
  additionalSigners: Keypair[] = [],
): Promise<string> {
  const blockhash = await connection.getLatestBlockhash('confirmed');
  transaction.feePayer = payer.publicKey;
  transaction.recentBlockhash = blockhash.blockhash;

  const signers = [payer, ...additionalSigners];
  const simulation = await connection.simulateTransaction(transaction, signers);
  if (simulation.value.err) {
    throw new Error(
      'Devnet transaction simulation failed: ' + JSON.stringify(simulation.value.err) +
      '\\n' + (simulation.value.logs ?? []).slice(-15).join('\\n'),
    );
  }

  return sendAndConfirmTransaction(connection, transaction, signers, {
    commitment: 'confirmed',
    preflightCommitment: 'confirmed',
    maxRetries: 3,
  });
}

type DevnetFundingReport = {
  initialFunding: { method: 'rpc_requestAirdrop' | 'solana_com_devnet_airdrop_api' | 'pow_faucet_only'; amountLamports: string; signature: string; warning?: string };
  proofOfWorkClaims: Array<{ difficulty: number; rewardLamports: string; faucet: string; signature: string }>;
  fundedBalanceLamports: string;
};

function anchorDiscriminator(globalName: string): Buffer {
  return createHash('sha256').update('global:' + globalName).digest().subarray(0, 8);
}

async function requestInitialDevnetFunding(
  connection: Connection,
  payer: Keypair,
): Promise<DevnetFundingReport['initialFunding']> {
  const errors: string[] = [];
  const retryable = (message: string) => /429|rate.?limit|500|502|503|504|timeout|ECONNRESET|fetch failed/i.test(message);
  const pause = (attempt: number) => new Promise((resolve) => setTimeout(resolve, 1_500 * (2 ** attempt)));

  // Solana's bootstrap faucet has historically rate-limited CI. Use bounded
  // exponential backoff and preserve each response body/status verbatim.
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const response = await fetch('https://solana.com/api/devnet-airdrop', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ address: payer.publicKey.toBase58() }),
        signal: AbortSignal.timeout(20_000),
      });
      const responseText = await response.text();
      let payload: { signature?: string; error?: string } = {};
      try { payload = JSON.parse(responseText) as { signature?: string; error?: string }; } catch { /* Preserve non-JSON response text below. */ }
      if (response.ok && payload.signature) {
        const latest = await connection.getLatestBlockhash('confirmed');
        const confirmation = await connection.confirmTransaction({
          signature: payload.signature,
          blockhash: latest.blockhash,
          lastValidBlockHeight: latest.lastValidBlockHeight,
        }, 'confirmed');
        if (!confirmation.value.err) {
          return {
            method: 'solana_com_devnet_airdrop_api',
            amountLamports: '20000000',
            signature: payload.signature,
            warning: errors.length ? errors.join('\\n') : undefined,
          };
        }
        errors.push('solana.com faucet transaction confirmation error: ' + JSON.stringify(confirmation.value.err));
      } else {
        const message = 'solana.com Devnet faucet HTTP ' + response.status + ': ' + (responseText || payload.error || '(empty response body)');
        errors.push(message);
        if (!retryable(message)) break;
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      errors.push('solana.com Devnet faucet request error: ' + message);
      if (!retryable(message)) break;
    }
    if (attempt < 2) await pause(attempt);
  }

  // Fall back to the configured Devnet RPC (Helius when its existing key is
  // present) and then the public Solana Devnet RPC, retrying only transient
  // failures. No new secret or key file is used.
  const rpcConnections = [connection];
  const publicRpc = 'https://api.devnet.solana.com';
  if (connection.rpcEndpoint !== publicRpc) rpcConnections.push(new Connection(publicRpc, 'confirmed'));
  for (const rpcConnection of rpcConnections) {
    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        const signature = await rpcConnection.requestAirdrop(payer.publicKey, AIRDROP_LAMPORTS);
        const latest = await rpcConnection.getLatestBlockhash('confirmed');
        const confirmation = await rpcConnection.confirmTransaction({
          signature,
          blockhash: latest.blockhash,
          lastValidBlockHeight: latest.lastValidBlockHeight,
        }, 'confirmed');
        if (confirmation.value.err) {
          throw new Error('requestAirdrop confirmation error: ' + JSON.stringify(confirmation.value.err));
        }
        return {
          method: 'rpc_requestAirdrop',
          amountLamports: String(AIRDROP_LAMPORTS),
          signature,
          warning: errors.length ? errors.join('\\n') : undefined,
        };
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        errors.push('Devnet RPC ' + rpcConnection.rpcEndpoint + ' requestAirdrop: ' + message);
        if (!retryable(message)) break;
      }
      if (attempt < 2) await pause(attempt);
    }
  }

  return {
    method: 'pow_faucet_only',
    amountLamports: '0',
    signature: '',
    warning: errors.length
      ? errors.join('\\n') + '\\nNo bootstrap airdrop succeeded; continuing with the documented on-chain Devnet proof-of-work faucet.'
      : 'No bootstrap airdrop succeeded; continuing with the documented on-chain Devnet proof-of-work faucet.',
  };
}

async function fetchPowFaucetSpecAccountsV2(
  connection: Connection,
): Promise<PowFaucetSpecAccount[]> {
  const pageLimit = 5_000;
  const maxPages = 20;
  const accounts: PowFaucetSpecAccount[] = [];
  let paginationKey: string | null = null;
  let page = 0;

  do {
    const response = await fetch(connection.rpcEndpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 'welp-devnet-pow-' + String(page + 1),
        method: 'getProgramAccountsV2',
        params: [
          POW_FAUCET_PROGRAM_ID.toBase58(),
          {
            commitment: 'confirmed',
            encoding: 'base64',
            filters: [{ dataSize: 17 }],
            limit: pageLimit,
            ...(paginationKey ? { paginationKey } : {}),
          },
        ],
      }),
    });
    const payload: unknown = await response.json().catch(() => null);
    if (!response.ok) {
      throw new Error('Helius getProgramAccountsV2 returned HTTP ' + response.status + '.');
    }
    const result = decodePowFaucetV2Page(payload);
    accounts.push(...result.accounts);
    paginationKey = result.paginationKey;
    page += 1;

    // The cursor, not the number of returned accounts, determines completion.
    if (paginationKey && page >= maxPages) {
      throw new Error(
        'Helius getProgramAccountsV2 exceeded the safe ' + maxPages +
        '-page Devnet faucet scan limit; refusing a partial discovery result.',
      );
    }
  } while (paginationKey);

  console.info(
    'Helius Devnet PoW scan: ' + accounts.length +
    ' registered 17-byte Difficulty account(s) across ' + page + ' page(s).',
  );
  return accounts;
}

async function discoverPowFaucets(connection: Connection): Promise<PowFaucet[]> {
  const program = await connection.getAccountInfo(POW_FAUCET_PROGRAM_ID, 'confirmed');
  if (!program?.executable) {
    throw new Error('The documented Solana proof-of-work faucet program is not executable on Devnet.');
  }

  let specAccounts;
  try {
    // Match the official devnet-pow CLI: discover every 17-byte Anchor
    // Difficulty account instead of guessing a short list of reward tiers.
    specAccounts = await fetchPowFaucetSpecAccountsV2(connection);
  } catch (error) {
    // Some public RPC nodes disable program-account scans. Retain a bounded
    // fallback probe for common tiers, but never treat a scan error as proof
    // that no faucet exists.
    console.warn(
      'Devnet PoW program-account scan failed; trying bounded known tiers: ' +
      (error instanceof Error ? error.message : String(error)),
    );
    const difficulties = [1, 2, 3];
    const rewardLamports = [
      10_000_000n,
      20_000_000n,
      50_000_000n,
      100_000_000n,
      200_000_000n,
      500_000_000n,
    ];
    const candidates = difficulties.flatMap((difficulty) => rewardLamports.map((amount) => {
      const amountBytes = Buffer.alloc(8);
      amountBytes.writeBigUInt64LE(amount);
      const [spec] = PublicKey.findProgramAddressSync(
        [Buffer.from('spec'), Buffer.from([difficulty]), amountBytes],
        POW_FAUCET_PROGRAM_ID,
      );
      return { spec, amount };
    }));
    const accounts = await connection.getMultipleAccountsInfo(
      candidates.map((item) => item.spec),
      'confirmed',
    );
    specAccounts = candidates.flatMap((candidate, index) => {
      const account = accounts[index];
      return account ? [{ pubkey: candidate.spec, account }] : [];
    });
  }

  const configured = decodePowFaucetSpecAccounts(specAccounts, POW_DIFFICULTY_LIMIT);
  if (configured.length === 0) return [];

  const sourceAccounts = await connection.getMultipleAccountsInfo(
    configured.map((item) => item.source),
    'confirmed',
  );
  return configured
    .map((item, index) => ({
      ...item,
      balance: BigInt(sourceAccounts[index]?.lamports ?? 0),
    }))
    .filter((item) => item.balance >= item.amount)
    .sort((a, b) => a.amount > b.amount ? -1 : a.amount < b.amount ? 1 : 0);
}

async function claimPowReward(
  connection: Connection,
  payer: Keypair,
  faucet: PowFaucet,
): Promise<{ signature: string; signer: Keypair }> {
  let signer = Keypair.generate();
  let attempts = 0;
  while (!signer.publicKey.toBase58().startsWith('A'.repeat(faucet.difficulty))) {
    signer.secretKey.fill(0);
    signer = Keypair.generate();
    attempts += 1;
    if (attempts > 5_000_000) {
      signer.secretKey.fill(0);
      throw new Error('Could not find a Devnet proof-of-work signer for difficulty ' + faucet.difficulty + '.');
    }
  }

  const [receipt] = PublicKey.findProgramAddressSync(
    [Buffer.from('receipt'), signer.publicKey.toBuffer(), Buffer.from([faucet.difficulty])],
    POW_FAUCET_PROGRAM_ID,
  );
  const transaction = new Transaction().add(new TransactionInstruction({
    programId: POW_FAUCET_PROGRAM_ID,
    keys: [
      { pubkey: payer.publicKey, isSigner: true, isWritable: true },
      { pubkey: signer.publicKey, isSigner: true, isWritable: false },
      { pubkey: receipt, isSigner: false, isWritable: true },
      { pubkey: faucet.spec, isSigner: false, isWritable: false },
      { pubkey: faucet.source, isSigner: false, isWritable: true },
      { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
    ],
    data: anchorDiscriminator('airdrop'),
  }));

  try {
    const latest = await connection.getLatestBlockhash('confirmed');
    transaction.feePayer = payer.publicKey;
    transaction.recentBlockhash = latest.blockhash;
    const simulation = await connection.simulateTransaction(transaction, [payer, signer]);
    if (simulation.value.err) {
      throw new Error(
        'Proof-of-work faucet claim simulation failed: ' + JSON.stringify(simulation.value.err) +
        ' ' + (simulation.value.logs ?? []).slice(-6).join(' | '),
      );
    }
    const signature = await sendAndConfirmTransaction(connection, transaction, [payer, signer], {
      commitment: 'confirmed',
      preflightCommitment: 'confirmed',
      maxRetries: 3,
    });
    return { signature, signer };
  } catch (error) {
    signer.secretKey.fill(0);
    throw error;
  }
}

async function fundEphemeralDevnetWallet(
  connection: Connection,
  payer: Keypair,
): Promise<DevnetFundingReport> {
  const initialFunding = await requestInitialDevnetFunding(connection, payer);
  const target = BigInt(AIRDROP_LAMPORTS);
  const proofOfWorkClaims: DevnetFundingReport['proofOfWorkClaims'] = [];
  let balance = BigInt(await connection.getBalance(payer.publicKey, 'confirmed'));
  let faucets = await discoverPowFaucets(connection);

  while (balance < target && proofOfWorkClaims.length < POW_MAX_CLAIMS) {
    const faucet = faucets.find((item) => item.amount > 0n);
    if (!faucet) {
      throw new Error(
        'The ephemeral Devnet payer has only ' + balance.toString() +
        ' lamports, and the public proof-of-work faucets with difficulty ≤ ' + POW_DIFFICULTY_LIMIT +
        ' have no funded reward accounts. No WELP lifecycle transaction was sent.',
      );
    }

    const { signature, signer } = await claimPowReward(connection, payer, faucet);
    signer.secretKey.fill(0);
    proofOfWorkClaims.push({
      difficulty: faucet.difficulty,
      rewardLamports: faucet.amount.toString(),
      faucet: faucet.source.toBase58(),
      signature,
    });
    balance = BigInt(await connection.getBalance(payer.publicKey, 'confirmed'));

    // Refresh account balances: a faucet may be exhausted after a reward.
    if (balance < target) {
      faucets = await discoverPowFaucets(connection);
    }
  }

  if (balance < target) {
    throw new Error('The Devnet proof-of-work funding path stopped below the required 1 SOL test balance.');
  }
  return {
    initialFunding,
    proofOfWorkClaims,
    fundedBalanceLamports: balance.toString(),
  };
}

async function createPoolConfig(
  connection: Connection,
  payer: Keypair,
  feeClaimer: PublicKey,
): Promise<{ address: string; signature: string }> {
  const configKeypair = Keypair.generate();
  const client = new DynamicBondingCurveClient(connection, 'confirmed');
  try {
    const built = buildWelpCurveConfig();
    const transaction = await client.partner.createConfig2({
      config: configKeypair.publicKey,
      feeClaimer,
      leftoverReceiver: feeClaimer,
      payer: payer.publicKey,
      quoteMint: NATIVE_MINT,
      ...built.config,
    });
    withComputeBudget(transaction);
    const signature = await simulateAndSend(connection, payer, transaction, [configKeypair]);
    const confirmed = await client.state.getPoolConfig(configKeypair.publicKey);
    if (!confirmed) throw new Error('Devnet confirmed create_config2 but the PoolConfig was not readable.');
    if (!confirmed.feeClaimer.equals(feeClaimer)) {
      throw new Error('The confirmed PoolConfig fee claimer does not match the requested public key.');
    }
    if (confirmed.migrationOption !== MigrationOption.MET_DAMM_V2) {
      throw new Error('The confirmed PoolConfig is not configured for DAMM v2.');
    }
    if (confirmed.poolFees.baseFee.baseFeeMode !== BaseFeeMode.FeeSchedulerExponential) {
      throw new Error('The confirmed PoolConfig does not contain the WELP exponential fee scheduler.');
    }
    return { address: configKeypair.publicKey.toBase58(), signature };
  } finally {
    configKeypair.secretKey.fill(0);
  }
}

async function verifyOrCreatePermanentConfig(
  connection: Connection,
  payer: Keypair,
): Promise<{ address: string; signature: string | null }> {
  const expectedClaimer = new PublicKey(PARTNER_FEE_CLAIMER);
  if (DEVNET_DBC_CONFIG.trim()) {
    const client = new DynamicBondingCurveClient(connection, 'confirmed');
    const address = new PublicKey(DEVNET_DBC_CONFIG);
    const config = await client.state.getPoolConfig(address);
    if (!config) throw new Error('DEVNET_DBC_CONFIG is set but the PoolConfig does not exist on Devnet.');
    if (!config.feeClaimer.equals(expectedClaimer)) {
      throw new Error('The existing DEVNET_DBC_CONFIG has a different fee claimer; refusing to replace it.');
    }
    if (!config.quoteMint.equals(NATIVE_MINT) || config.migrationOption !== MigrationOption.MET_DAMM_V2) {
      throw new Error('The existing DEVNET_DBC_CONFIG does not match the WELP WSOL/DAMM v2 profile.');
    }
    return { address: address.toBase58(), signature: null };
  }

  const created = await createPoolConfig(connection, payer, expectedClaimer);
  const sourcePath = new URL('../src/config/launchpad.ts', import.meta.url);
  const source = await readFile(sourcePath, 'utf8');
  const next = source.replace(
    /export const DEVNET_DBC_CONFIG = '';?/,
    "export const DEVNET_DBC_CONFIG = '" + created.address + "';",
  );
  if (next === source) {
    throw new Error('Could not find the blank DEVNET_DBC_CONFIG constant to update.');
  }
  await writeFile(sourcePath, next, 'utf8');
  return created;
}

async function createPoolWithFirstBuy(params: {
  connection: Connection;
  payer: Keypair;
  configAddress: string;
  label: string;
}): Promise<{ mint: Keypair; poolAddress: PublicKey; signature: string }> {
  const { connection, payer, configAddress } = params;
  const client = new DynamicBondingCurveClient(connection, 'confirmed');
  const configAddressKey = new PublicKey(configAddress);
  const config = await client.state.getPoolConfig(configAddressKey);
  if (!config) throw new Error('The target Devnet PoolConfig could not be loaded.');

  const mint = Keypair.generate();
  const poolAddress = deriveDbcPoolAddress(NATIVE_MINT, mint.publicKey, configAddressKey);
  try {
    const currentPoint = await getCurrentPoint(connection, config.activationType);
    const quote = client.pool.getQuoteFromInputAmount({
      config,
      swapBaseForQuote: false,
      amountIn: asBN(FIRST_BUY_LAMPORTS),
      swapMode: SwapMode.ExactIn,
      slippageBps: SLIPPAGE_BPS,
      currentPoint,
      eligibleForFirstSwapWithMinFee: config.enableFirstSwapWithMinFee === 1,
    });
    if (!quote.minimumAmountOut || quote.minimumAmountOut.isZero()) {
      throw new Error('The SDK returned no positive minimum output for the initial buy.');
    }

    const transaction = await client.creator.createPoolWithFirstBuy({
      createPoolParam: {
        name: 'WELP Devnet E2E ' + params.label,
        symbol: 'WELPTEST',
        uri: 'https://example.com/welpup-devnet-e2e.json',
        payer: payer.publicKey,
        poolCreator: payer.publicKey,
        config: configAddressKey,
        baseMint: mint.publicKey,
      },
      firstBuyParam: {
        buyer: payer.publicKey,
        buyAmount: asBN(FIRST_BUY_LAMPORTS),
        minimumAmountOut: quote.minimumAmountOut,
        referralTokenAccount: null,
      },
    });
    withComputeBudget(transaction);
    const signature = await simulateAndSend(connection, payer, transaction, [mint]);
    const pool = await client.state.getPool(poolAddress);
    if (!pool || !pool.poolState.baseMint.equals(mint.publicKey)) {
      throw new Error('The first-buy transaction confirmed, but the new DBC pool/mint could not be verified.');
    }
    return { mint, poolAddress, signature };
  } catch (error) {
    mint.secretKey.fill(0);
    throw error;
  }
}

async function performSwap(params: {
  connection: Connection;
  payer: Keypair;
  poolAddress: PublicKey;
  amountIn: bigint;
  swapBaseForQuote: boolean;
}): Promise<string> {
  const { connection, payer, poolAddress, amountIn, swapBaseForQuote } = params;
  const client = new DynamicBondingCurveClient(connection, 'confirmed');
  const pool = await client.state.getPool(poolAddress);
  if (!pool) throw new Error('The test DBC pool disappeared before a swap.');
  if (pool.poolState.isMigrated === 1) throw new Error('Test pool unexpectedly migrated before the 35 SOL threshold.');
  const config = await client.state.getPoolConfig(pool.poolState.config);
  if (!config) throw new Error('The test pool PoolConfig is missing.');

  const currentPoint = await getCurrentPoint(connection, config.activationType);
  const quote = client.pool.swapQuote2({
    virtualPool: pool,
    config,
    swapBaseForQuote,
    amountIn: asBN(amountIn),
    swapMode: SwapMode.ExactIn,
    slippageBps: SLIPPAGE_BPS,
    currentPoint,
  });
  if (!quote.minimumAmountOut || quote.minimumAmountOut.isZero()) {
    throw new Error('The SDK returned no positive minimum output for the test swap.');
  }

  const transaction = await client.pool.swap2({
    owner: payer.publicKey,
    payer: payer.publicKey,
    pool: poolAddress,
    swapBaseForQuote,
    amountIn: asBN(amountIn),
    minimumAmountOut: quote.minimumAmountOut,
    swapMode: SwapMode.ExactIn,
    referralTokenAccount: null,
  });
  withComputeBudget(transaction);
  return simulateAndSend(connection, payer, transaction);
}

type ClaimBalanceReport = {
  signature: string;
  balanceBeforeLamports: string;
  balanceAfterLamports: string;
  transactionFeeLamports: string;
  claimNetLamports: string;
};

async function verifyNativeSolClaimBalance(
  connection: Connection,
  payer: Keypair,
  beforeLamports: bigint,
  signature: string,
): Promise<ClaimBalanceReport> {
  const confirmed = await connection.getTransaction(signature, {
    commitment: 'confirmed',
    maxSupportedTransactionVersion: 0,
  });
  if (!confirmed || !confirmed.meta || confirmed.meta.err) {
    throw new Error('Confirmed fee-claim transaction metadata is unavailable or reports an error: ' + signature);
  }
  const transactionFee = BigInt(confirmed.meta.fee);
  const afterLamports = BigInt(await connection.getBalance(payer.publicKey, 'confirmed'));
  // The DBC SDK unwraps native SOL quote fees to the receiver. Add back the
  // transaction fee so this check proves proceeds increased independently
  // of the network fee charged to the same wallet.
  const netClaim = afterLamports + transactionFee - beforeLamports;
  if (netClaim <= 0n) {
    throw new Error(
      'Fee claim ' + signature + ' confirmed, but the native SOL balance did not increase after accounting for its ' +
      transactionFee.toString() + ' lamport transaction fee.',
    );
  }
  return {
    signature,
    balanceBeforeLamports: beforeLamports.toString(),
    balanceAfterLamports: afterLamports.toString(),
    transactionFeeLamports: transactionFee.toString(),
    claimNetLamports: netClaim.toString(),
  };
}

async function claimTemporaryPartnerFees(params: {
  connection: Connection;
  payer: Keypair;
  poolAddress: PublicKey;
}): Promise<ClaimBalanceReport> {
  const { connection, payer, poolAddress } = params;
  const client = new DynamicBondingCurveClient(connection, 'confirmed');
  const pool = await client.state.getPool(poolAddress);
  if (!pool) throw new Error('Temporary partner-claim test pool was not found.');
  const config = await client.state.getPoolConfig(pool.poolState.config);
  if (!config || !config.feeClaimer.equals(payer.publicKey)) {
    throw new Error('Temporary partner-claim test config does not designate the ephemeral test wallet as fee claimer.');
  }
  const metrics = await client.state.getPoolFeeMetrics(poolAddress);
  if (metrics.current.partnerQuoteFee.isZero() && metrics.current.partnerBaseFee.isZero()) {
    throw new Error('No temporary partner fees accrued; refusing to report a successful claim.');
  }
  const transaction = await client.partner.claimPartnerTradingFee({
    feeClaimer: payer.publicKey,
    payer: payer.publicKey,
    pool: poolAddress,
    maxBaseAmount: metrics.current.partnerBaseFee,
    maxQuoteAmount: metrics.current.partnerQuoteFee,
    receiver: payer.publicKey,
  });
  withComputeBudget(transaction, 400_000);
  const before = BigInt(await connection.getBalance(payer.publicKey, 'confirmed'));
  const signature = await simulateAndSend(connection, payer, transaction);
  return verifyNativeSolClaimBalance(connection, payer, before, signature);
}

async function claimTemporaryCreatorFees(params: {
  connection: Connection;
  payer: Keypair;
  poolAddress: PublicKey;
}): Promise<ClaimBalanceReport> {
  const { connection, payer, poolAddress } = params;
  const client = new DynamicBondingCurveClient(connection, 'confirmed');
  const pool = await client.state.getPool(poolAddress);
  if (!pool || !pool.poolState.creator.equals(payer.publicKey)) {
    throw new Error('Temporary creator-claim test pool does not designate the ephemeral wallet as creator.');
  }
  const metrics = await client.state.getPoolFeeMetrics(poolAddress);
  if (metrics.current.creatorQuoteFee.isZero() && metrics.current.creatorBaseFee.isZero()) {
    throw new Error('No temporary creator fees accrued; refusing to report a successful claim.');
  }
  const transaction = await client.creator.claimCreatorTradingFee({
    creator: payer.publicKey,
    payer: payer.publicKey,
    pool: poolAddress,
    maxBaseAmount: metrics.current.creatorBaseFee,
    maxQuoteAmount: metrics.current.creatorQuoteFee,
    receiver: payer.publicKey,
  });
  withComputeBudget(transaction, 400_000);
  const before = BigInt(await connection.getBalance(payer.publicKey, 'confirmed'));
  const signature = await simulateAndSend(connection, payer, transaction);
  return verifyNativeSolClaimBalance(connection, payer, before, signature);
}

async function main(): Promise<void> {
  const payer = Keypair.generate();
  const connection = new Connection(getRpcUrl('devnet'), 'confirmed');
  const client = new DynamicBondingCurveClient(connection, 'confirmed');
  let permanentMint: Keypair | null = null;
  let temporaryMint: Keypair | null = null;
  let temporaryConfig: Keypair | null = null;

  try {
    const funding = await fundEphemeralDevnetWallet(connection, payer);

    const permanentConfig = await verifyOrCreatePermanentConfig(connection, payer);
    const permanentPool = await createPoolWithFirstBuy({
      connection,
      payer,
      configAddress: permanentConfig.address,
      label: 'WELP',
    });
    permanentMint = permanentPool.mint;
    const buySignature = await performSwap({
      connection,
      payer,
      poolAddress: permanentPool.poolAddress,
      amountIn: BigInt(FOLLOW_UP_BUY_LAMPORTS),
      swapBaseForQuote: false,
    });
    const userAta = getAssociatedTokenAddressSync(permanentMint.publicKey, payer.publicKey);
    const userTokenAccount = await getAccount(connection, userAta);
    const sellAmount = userTokenAccount.amount / 10n;
    if (sellAmount <= 0n) throw new Error('The test buyer has no positive token balance available for the sell.');
    const sellSignature = await performSwap({
      connection,
      payer,
      poolAddress: permanentPool.poolAddress,
      amountIn: sellAmount,
      swapBaseForQuote: true,
    });

    // The permanent WELP config retains the public partner claimer. A separate
    // isolated Devnet config assigns both creator and partner claim authority
    // to this ephemeral payer, so both claim instructions can execute on-chain.
    temporaryConfig = Keypair.generate();
    const temporaryConfigBuilder = buildWelpCurveConfig();
    const temporaryClient = new DynamicBondingCurveClient(connection, 'confirmed');
    const tempConfigTransaction = await temporaryClient.partner.createConfig2({
      config: temporaryConfig.publicKey,
      feeClaimer: payer.publicKey,
      leftoverReceiver: payer.publicKey,
      payer: payer.publicKey,
      quoteMint: NATIVE_MINT,
      ...temporaryConfigBuilder.config,
    });
    withComputeBudget(tempConfigTransaction);
    const temporaryConfigSignature = await simulateAndSend(connection, payer, tempConfigTransaction, [temporaryConfig]);

    const temporaryPool = await createPoolWithFirstBuy({
      connection,
      payer,
      configAddress: temporaryConfig.publicKey.toBase58(),
      label: 'CLAIM',
    });
    temporaryMint = temporaryPool.mint;
    const temporaryBuySignature = await performSwap({
      connection,
      payer,
      poolAddress: temporaryPool.poolAddress,
      amountIn: BigInt(FOLLOW_UP_BUY_LAMPORTS),
      swapBaseForQuote: false,
    });
    const temporaryUserAta = getAssociatedTokenAddressSync(temporaryMint.publicKey, payer.publicKey);
    const temporaryUserTokenAccount = await getAccount(connection, temporaryUserAta);
    const temporarySellAmount = temporaryUserTokenAccount.amount / 10n;
    if (temporarySellAmount <= 0n) {
      throw new Error('The isolated claim test wallet has no positive token balance available for the sell.');
    }
    const temporarySellSignature = await performSwap({
      connection,
      payer,
      poolAddress: temporaryPool.poolAddress,
      amountIn: temporarySellAmount,
      swapBaseForQuote: true,
    });

    const creatorClaim = await claimTemporaryCreatorFees({
      connection,
      payer,
      poolAddress: temporaryPool.poolAddress,
    });
    const partnerClaim = await claimTemporaryPartnerFees({
      connection,
      payer,
      poolAddress: temporaryPool.poolAddress,
    });

    const [confirmedPermanentPool, confirmedTemporaryPool, temporaryConfigState] = await Promise.all([
      client.state.getPool(permanentPool.poolAddress),
      temporaryClient.state.getPool(temporaryPool.poolAddress),
      temporaryClient.state.getPoolConfig(temporaryConfig.publicKey),
    ]);
    if (!confirmedPermanentPool || !confirmedTemporaryPool || !temporaryConfigState) {
      throw new Error('One or more test accounts could not be re-read after lifecycle transactions.');
    }

    const permanentConfigState = await client.state.getPoolConfig(confirmedPermanentPool.poolState.config);
    if (!permanentConfigState) throw new Error('The permanent WELP PoolConfig disappeared after the lifecycle.');
    const migrationReserve = BigInt(confirmedPermanentPool.poolState.quoteReserve.toString());
    const migrationThreshold = BigInt(permanentConfigState.migrationQuoteThreshold.toString());
    const migrationReady = migrationReserve >= migrationThreshold;
    const permanentMintState = await getMint(connection, permanentMint.publicKey, 'confirmed');
    const spotPriceQuotePerToken = priceFromSqrtPriceQ64(
      BigInt(confirmedPermanentPool.poolState.sqrtPrice.toString()),
      permanentMintState.decimals,
      9,
    );
    const marketCapSol = calculateMarketCapQuote(
      spotPriceQuotePerToken,
      permanentMintState.supply,
      permanentMintState.decimals,
    );
    const progressBps = quoteReserveProgressBps(migrationReserve, migrationThreshold);
    if (!marketCapSol || Number(marketCapSol) <= 0) {
      throw new Error('The independently calculated Devnet market cap was empty or non-positive.');
    }
    let migrationSignature: string | null = null;
    let migrationMintAddresses: string[] = [];
    let migrationVerified = false;
    if (migrationReady) {
      const migration = await client.migration.migrateToDammV2({
        payer: payer.publicKey,
        pool: permanentPool.poolAddress,
      });
      try {
        const signature = await simulateAndSend(connection, payer, migration.transaction, [
          migration.firstPositionNftKeypair,
          migration.secondPositionNftKeypair,
        ]);
        const migratedPool = await client.state.getPool(permanentPool.poolAddress);
        if (!migratedPool || migratedPool.poolState.isMigrated !== 1) {
          throw new Error('The DAMM v2 migration transaction confirmed, but DBC state does not report the pool as migrated.');
        }
        migrationSignature = signature;
        migrationMintAddresses = [
          migration.firstPositionNftKeypair.publicKey.toBase58(),
          migration.secondPositionNftKeypair.publicKey.toBase58(),
        ];
        migrationVerified = true;
      } finally {
        migration.firstPositionNftKeypair.secretKey.fill(0);
        migration.secondPositionNftKeypair.secretKey.fill(0);
      }
    }

    const report = {
      status: 'DEVNET_E2E_PASSED',
      cluster: 'devnet',
      payer: payer.publicKey.toBase58(),
      funding: {
        initialFunding: {
          method: funding.initialFunding.method,
          amountSol: (Number(funding.initialFunding.amountLamports) / LAMPORTS_PER_SOL).toString(),
          signature: funding.initialFunding.signature || null,
          explorer: funding.initialFunding.signature ? explorer(funding.initialFunding.signature) : null,
          warning: funding.initialFunding.warning ?? null,
        },
        proofOfWorkClaims: funding.proofOfWorkClaims.map((claim) => ({
          ...claim,
          rewardSol: (Number(claim.rewardLamports) / LAMPORTS_PER_SOL).toString(),
          explorer: explorer(claim.signature),
        })),
        finalPayerBalanceSol: (Number(funding.fundedBalanceLamports) / LAMPORTS_PER_SOL).toString(),
      },
      permanentWelPConfig: {
        address: permanentConfig.address,
        createdByThisRun: Boolean(permanentConfig.signature),
        createSignature: permanentConfig.signature,
        createExplorer: permanentConfig.signature ? explorer(permanentConfig.signature) : null,
        feeClaimer: PARTNER_FEE_CLAIMER,
      },
      permanentPoolLifecycle: {
        mint: permanentMint.publicKey.toBase58(),
        spotPriceQuotePerToken,
        marketCapSol,
        progressBps,
        pool: permanentPool.poolAddress.toBase58(),
        createWithFirstBuy: permanentPool.signature,
        createExplorer: explorer(permanentPool.signature),
        buy: buySignature,
        buyExplorer: explorer(buySignature),
        sell: sellSignature,
        sellExplorer: explorer(sellSignature),
        migrated: confirmedPermanentPool.poolState.isMigrated === 1,
      },
      isolatedFeeClaimTest: {
        config: temporaryConfig.publicKey.toBase58(),
        configCreate: temporaryConfigSignature,
        configCreateExplorer: explorer(temporaryConfigSignature),
        feeClaimer: payer.publicKey.toBase58(),
        creator: payer.publicKey.toBase58(),
        mint: temporaryMint.publicKey.toBase58(),
        pool: temporaryPool.poolAddress.toBase58(),
        poolCreateWithFirstBuy: temporaryPool.signature,
        poolCreateExplorer: explorer(temporaryPool.signature),
        buy: temporaryBuySignature,
        buyExplorer: explorer(temporaryBuySignature),
        sell: temporarySellSignature,
        sellExplorer: explorer(temporarySellSignature),
        creatorClaim,
        creatorClaimExplorer: explorer(creatorClaim.signature),
        partnerClaim,
        partnerClaimExplorer: explorer(partnerClaim.signature),
      },
      migrationCheck: {
        pool: permanentPool.poolAddress.toBase58(),
        poolExplorer: 'https://solscan.io/account/' + permanentPool.poolAddress.toBase58() + '?cluster=devnet',
        quoteReserveLamports: migrationReserve.toString(),
        thresholdLamports: migrationThreshold.toString(),
        ready: migrationReady,
        signature: migrationSignature,
        explorer: migrationSignature ? explorer(migrationSignature) : null,
        positionNftMints: migrationMintAddresses,
        migratedAndVerified: migrationVerified,
      },
      note: 'The permanent WELP Devnet config retains PARTNER_FEE_CLAIMER. Creator and partner claim transactions are tested against a separate ephemeral-fee-claimer config; the ephemeral keypair is erased from memory on exit.',
      verifiedAt: new Date().toISOString(),
    };

    const reportJson = JSON.stringify(report, null, 2);
    console.log(reportJson);
    await writeFile('devnet-e2e-report.json', reportJson + '\n', 'utf8');
    if (process.env.GITHUB_ENV) {
      await appendFile(process.env.GITHUB_ENV, 'WELP_DEVNET_TEST_MINT=' + permanentMint.publicKey.toBase58() + '\n');
    }
    if (process.env.GITHUB_OUTPUT) {
      await appendFile(process.env.GITHUB_OUTPUT, [
        'config_address=' + permanentConfig.address,
        'mint=' + permanentMint.publicKey.toBase58(),
        'market_cap_sol=' + marketCapSol,
        'progress_bps=' + progressBps,
      ].join('\n') + '\n');
    }
  } finally {
    permanentMint?.secretKey.fill(0);
    temporaryMint?.secretKey.fill(0);
    temporaryConfig?.secretKey.fill(0);
    payer.secretKey.fill(0);
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.stack ?? error.message : error);
  process.exitCode = 1;
});
