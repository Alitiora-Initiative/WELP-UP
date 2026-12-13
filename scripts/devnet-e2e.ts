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
import {
  decodePowFaucetSpecAccounts,
  decodePowFaucetV2Page,
  encodeBase58,
  POW_FAUCET_DIFFICULTY_DISCRIMINATOR_BASE58,
  POW_FAUCET_PROGRAM_ID,
  POW_MINIMUM_PAYER_BALANCE_LAMPORTS,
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
  // Public Devnet RPC airdrops now return HTTP 410. Keep the documented
  // bootstrap attempt as a best-effort first step, then continue to the
  // official on-chain PoW faucet instead of aborting on 429/closed responses.
  try {
    const signature = await connection.requestAirdrop(payer.publicKey, AIRDROP_LAMPORTS);
    const latest = await connection.getLatestBlockhash('confirmed');
    const confirmation = await connection.confirmTransaction({
      signature,
      blockhash: latest.blockhash,
      lastValidBlockHeight: latest.lastValidBlockHeight,
    }, 'confirmed');
    if (confirmation.value.err) throw new Error('The Devnet requestAirdrop transaction failed.');
    return { method: 'rpc_requestAirdrop', amountLamports: String(AIRDROP_LAMPORTS), signature };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (!/410|faucet is closed|requestairdrop|429|rate.?limit/i.test(message)) {
      console.warn('Direct Devnet requestAirdrop unavailable; falling back to the Solana PoW faucet: ' + message);
    }
  }

  // A one-time bootstrap can provide a small starter amount. It is optional:
  // HTTP 429, HTTP 410 or a transient fetch error must not prevent PoW mining.
  try {
    const response = await fetch('https://solana.com/api/devnet-airdrop', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ address: payer.publicKey.toBase58() }),
      signal: AbortSignal.timeout(30_000),
    });
    const payload = await response.json().catch(() => ({})) as { signature?: string; error?: string };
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
        };
      }
      console.warn('Solana bootstrap returned a signature that did not confirm; using the PoW faucet.');
    } else {
      console.warn(
        'Solana bootstrap endpoint unavailable (HTTP ' + response.status + '); continuing with the documented PoW faucet.',
      );
    }
  } catch (error) {
    console.warn(
      'Solana bootstrap endpoint failed; continuing with the documented PoW faucet: ' +
      (error instanceof Error ? error.message : String(error)),
    );
  }

  return {
    method: 'pow_faucet_only',
    amountLamports: '0',
    signature: '',
    warning: 'RPC airdrop and the optional bootstrap endpoint were unavailable; the wallet is funded only through the Solana on-chain proof-of-work faucet.',
  };
}

async function fetchPowFaucetSpecAccountsV2(
  connection: Connection,
  difficulty: number,
): Promise<PowFaucetSpecAccount[]> {
  const pageLimit = 10_000;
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
        id: 'welp-devnet-pow-' + String(difficulty) + '-' + String(page + 1),
        method: 'getProgramAccountsV2',
        params: [
          POW_FAUCET_PROGRAM_ID.toBase58(),
          {
            commitment: 'confirmed',
            encoding: 'base64',
            filters: [
              { dataSize: 17 },
              { memcmp: { offset: 0, bytes: POW_FAUCET_DIFFICULTY_DISCRIMINATOR_BASE58 } },
              { memcmp: { offset: 8, bytes: encodeBase58(Buffer.from([difficulty])) } },
            ],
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
        '-page limit for difficulty ' + difficulty + '; refusing a partial discovery result.',
      );
    }
  } while (paginationKey);

  console.info(
    'Helius Devnet PoW scan: ' + accounts.length +
    ' Difficulty=' + difficulty + ' account(s) across ' + page + ' page(s).',
  );
  return accounts;
}

async function discoverPowFaucets(connection: Connection): Promise<PowFaucet[]> {
  const program = await connection.getAccountInfo(POW_FAUCET_PROGRAM_ID, 'confirmed');
  if (!program?.executable) {
    throw new Error('The documented Solana proof-of-work faucet program is not executable on Devnet.');
  }

  const specAccounts: PowFaucetSpecAccount[] = [];
  const oversizedDifficulties: number[] = [];
  let rpcScanUnavailable = false;

  // The most valuable test faucet tiers are typically harder to mine, and
  // high-volume difficulty-1 specs must not block difficulty 2 or 3 discovery.
  for (const difficulty of [3, 2, 1]) {
    try {
      const pageAccounts = await fetchPowFaucetSpecAccountsV2(connection, difficulty);
      specAccounts.push(...pageAccounts);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (message.includes('exceeded the safe')) {
        oversizedDifficulties.push(difficulty);
        console.warn('Skipping oversized Devnet PoW difficulty ' + difficulty + ': ' + message);
        continue;
      }
      rpcScanUnavailable = true;
      console.warn('Devnet PoW V2 scan unavailable; using bounded fallback: ' + message);
      break;
    }
  }

  // A deterministic small probe complements the complete V2 scans; it is
  // not used as evidence that other, unscanned faucet configurations do not exist.
  const fallbackDifficulties = [1, 2, 3];
  const rewardLamports = [
    10_000_000n,
    20_000_000n,
    50_000_000n,
    100_000_000n,
    200_000_000n,
    500_000_000n,
  ];
  const candidates = fallbackDifficulties.flatMap((difficulty) => rewardLamports.map((amount) => {
    const amountBytes = Buffer.alloc(8);
    amountBytes.writeBigUInt64LE(amount);
    const [spec] = PublicKey.findProgramAddressSync(
      [Buffer.from('spec'), Buffer.from([difficulty]), amountBytes],
      POW_FAUCET_PROGRAM_ID,
    );
    return { spec, amount };
  }));
  const fallbackAccounts = await connection.getMultipleAccountsInfo(
    candidates.map((item) => item.spec),
    'confirmed',
  );
  const discoveredByAddress = new Map<string, PowFaucetSpecAccount>();
  for (const account of specAccounts) discoveredByAddress.set(account.pubkey.toBase58(), account);
  for (let index = 0; index < candidates.length; index += 1) {
    const account = fallbackAccounts[index];
    if (!account) continue;
    const candidate = candidates[index];
    discoveredByAddress.set(candidate.spec.toBase58(), {
      pubkey: candidate.spec,
      account,
    });
  }
  const completeAndFallbackAccounts = [...discoveredByAddress.values()];
  if (oversizedDifficulties.length > 0) {
    console.warn(
      'Some PoW difficulty tiers exceeded the complete-scan cap; no partial accounts from those scans were used: ' +
      oversizedDifficulties.join(', '),
    );
  }
  if (rpcScanUnavailable) {
    console.warn('PoW faucet discovery used complete earlier tiers plus the bounded fallback probes.');
  }

  const configured = decodePowFaucetSpecAccounts(completeAndFallbackAccounts, POW_DIFFICULTY_LIMIT);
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
  if (balance < POW_MINIMUM_PAYER_BALANCE_LAMPORTS) {
    throw new Error(
      'The ephemeral Devnet payer has ' + balance.toString() +
      ' lamports; the upstream devnet-pow flow requires at least ' +
      POW_MINIMUM_PAYER_BALANCE_LAMPORTS.toString() +
      ' lamports before it can submit a PoW claim transaction. The RPC airdrop/bootstrap did not provide a starter fee balance. No WELP lifecycle transaction was sent.',
    );
  }
  let faucets = await discoverPowFaucets(connection);

  while (balance < target && proofOfWorkClaims.length < POW_MAX_CLAIMS) {
    const faucet = faucets.find((item) => item.amount > 0n);
    if (!faucet) {
      throw new Error(
        'The ephemeral Devnet payer has only ' + balance.toString() +
        ' lamports. No funded faucet was found in the completed difficulty scans or bounded fallback checks; oversized tiers, if any, were skipped rather than treated as empty. No WELP lifecycle transaction was sent.',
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

async function claimTemporaryPartnerFees(params: {
  connection: Connection;
  payer: Keypair;
  poolAddress: PublicKey;
}): Promise<string> {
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
  return simulateAndSend(connection, payer, transaction);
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

    // The Trust Wallet key is intentionally never available to automation.
    // A second temporary config proves the partner-claim instruction using
    // the ephemeral test wallet as that config's fee claimer.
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
    const partnerClaimSignature = await claimTemporaryPartnerFees({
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
        pool: permanentPool.poolAddress.toBase58(),
        createWithFirstBuy: permanentPool.signature,
        createExplorer: explorer(permanentPool.signature),
        buy: buySignature,
        buyExplorer: explorer(buySignature),
        sell: sellSignature,
        sellExplorer: explorer(sellSignature),
        migrated: confirmedPermanentPool.poolState.isMigrated === 1,
      },
      temporaryPartnerClaimTest: {
        config: temporaryConfig.publicKey.toBase58(),
        configCreate: temporaryConfigSignature,
        configCreateExplorer: explorer(temporaryConfigSignature),
        feeClaimer: payer.publicKey.toBase58(),
        mint: temporaryMint.publicKey.toBase58(),
        pool: temporaryPool.poolAddress.toBase58(),
        createWithFirstBuy: temporaryPool.signature,
        partnerClaim: partnerClaimSignature,
        partnerClaimExplorer: explorer(partnerClaimSignature),
      },
      note: 'The partner claim was executed against the isolated temporary config. The permanent WELP config correctly retains the founder Trust Wallet fee-claimer address.',
      verifiedAt: new Date().toISOString(),
    };

    console.log(JSON.stringify(report, null, 2));
    if (process.env.GITHUB_ENV) {
      await appendFile(process.env.GITHUB_ENV, 'WELP_DEVNET_TEST_MINT=' + permanentMint.publicKey.toBase58() + '\\n');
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
