import 'server-only';

import { Buffer } from 'node:buffer';
import BN from 'bn.js';
import {
  ComputeBudgetProgram,
  PublicKey,
  Transaction,
} from '@solana/web3.js';
import {
  CollectFeeMode,
  DynamicBondingCurveClient,
} from '@meteora-ag/dynamic-bonding-curve-sdk';
import {
  createAssociatedTokenAccountIdempotentInstruction,
  getAccount,
  getAssociatedTokenAddressSync,
  getMint,
  NATIVE_MINT,
  TOKEN_PROGRAM_ID,
} from '@solana/spl-token';
import {
  METEORA_DBC_PROGRAM_ID,
} from '@/lib/meteora-dbc';
import {
  ACTIVE_CLUSTER,
  getRpcUrl,
  isMainnetDbcFeeClaimAllowed,
  PARTNER_FEE_CLAIMER,
} from '@/src/config/launchpad';

const DBC_PROGRAM = new PublicKey(METEORA_DBC_PROGRAM_ID);
const PARTNER_TRADING_DISCRIMINATOR = Buffer.from('08ec5931987db151', 'hex');
const CREATOR_TRADING_DISCRIMINATOR = Buffer.from('52dcfabd03556b2d', 'hex');
const PARTNER_CREATION_DISCRIMINATOR = Buffer.from('faee1a048b0a65f8', 'hex');
const MAX_TRANSACTION_BYTES = 1_232;
const MAX_COMPUTE_UNITS = 800_000;
const POOL_AUTHORITY = PublicKey.findProgramAddressSync([Buffer.from('pool_authority')], DBC_PROGRAM)[0];
const EVENT_AUTHORITY = PublicKey.findProgramAddressSync([Buffer.from('__event_authority')], DBC_PROGRAM)[0];

type ClaimType = 'creator' | 'partner' | 'partner_creation';
type PoolRow = {
  poolAddress: string;
  configAddress: string;
  launchTier: 'blitz' | 'titan';
  partnerFeeClaimer: string;
  creator: string;
  baseMint: string;
  tokenDecimals: number;
  poolType: 'spl' | 'token-2022' | 'unknown';
  poolKind: 'virtual' | 'transfer-hook';
  migrated: boolean;
};
type ConfigRow = {
  tier: 'blitz' | 'titan';
  address: string;
  state: string;
  isPartnerOwned?: boolean;
  partnerFeeClaimer?: string;
};
type PoolFeed = {
  state?: string;
  error?: string;
  pagination?: { complete?: boolean; configDiscoveryComplete?: boolean };
  launchpadConfigs?: ConfigRow[];
  new?: PoolRow[];
  graduating?: PoolRow[];
  graduated?: PoolRow[];
};
type ClaimIntent = {
  claimType: ClaimType;
  payer: PublicKey;
  pool: PublicKey;
  config: PublicKey;
  maxQuoteAmount: bigint;
  maxBaseAmount: bigint;
};

function decodeTransaction(value: unknown): Transaction | null {
  if (
    typeof value !== 'string'
    || value.length === 0
    || value.length > 2_000
    || !/^[A-Za-z0-9+/]+={0,2}$/.test(value)
  ) return null;
  const bytes = Buffer.from(value, 'base64');
  if (bytes.length === 0 || bytes.length > MAX_TRANSACTION_BYTES || bytes.toString('base64') !== value) return null;
  try {
    return Transaction.from(bytes);
  } catch {
    return null;
  }
}

function sameInstructionIdentity(
  actual: Transaction['instructions'][number],
  expected: Transaction['instructions'][number],
): boolean {
  // Transaction.from() expands message-global privileges onto decompiled instructions.
  return actual.programId.equals(expected.programId)
    && actual.data.equals(expected.data)
    && actual.keys.length === expected.keys.length
    && actual.keys.every((meta, index) =>
      meta.pubkey.equals(expected.keys[index].pubkey),
    );
}

function exactCompiledMessage(actual: Transaction, expected: Transaction): boolean {
  const actualMessage = actual.compileMessage().serialize();
  const expectedMessage = expected.compileMessage().serialize();
  return actualMessage.length === expectedMessage.length
    && actualMessage.every((byte, index) => byte === expectedMessage[index]);
}

function transactionWithInstructions(
  template: Transaction,
  instructions: Transaction['instructions'],
): Transaction {
  const candidate = new Transaction();
  candidate.feePayer = template.feePayer;
  candidate.recentBlockhash = template.recentBlockhash;
  candidate.add(...instructions);
  return candidate;
}

function instructionMismatchSummary(actual: Transaction, expected: Transaction): string {
  const actualInstructions = actual.instructions;
  const expectedInstructions = expected.instructions;
  const sharedLength = Math.min(actualInstructions.length, expectedInstructions.length);
  for (let index = 0; index < sharedLength; index += 1) {
    const actualInstruction = actualInstructions[index];
    const expectedInstruction = expectedInstructions[index];
    if (!actualInstruction.programId.equals(expectedInstruction.programId)) {
      return 'First program difference at instruction ' + (index + 1)
        + ': wallet ' + actualInstruction.programId.toBase58()
        + ', SDK ' + expectedInstruction.programId.toBase58() + '.';
    }
    if (!actualInstruction.data.equals(expectedInstruction.data)) {
      return 'First data difference at instruction ' + (index + 1) + '.';
    }
    if (actualInstruction.keys.length !== expectedInstruction.keys.length) {
      return 'First account-count difference at instruction ' + (index + 1) + '.';
    }
    for (let accountIndex = 0; accountIndex < actualInstruction.keys.length; accountIndex += 1) {
      if (!actualInstruction.keys[accountIndex].pubkey.equals(expectedInstruction.keys[accountIndex].pubkey)) {
        return 'First account-address difference at instruction ' + (index + 1)
          + ', account ' + (accountIndex + 1) + '.';
      }
    }
  }
  if (actualInstructions.length !== expectedInstructions.length) {
    return 'Instruction count differs: wallet sent ' + actualInstructions.length
      + ', reviewed SDK transaction has ' + expectedInstructions.length + '.';
  }
  return 'The compiled Solana message differs in its fee payer, blockhash, signer/writable privileges or message header.';
}
function parseClaimIntent(transaction: Transaction): ClaimIntent | string {
  if (!transaction.feePayer || !transaction.recentBlockhash) {
    return 'The fee-claim transaction is missing its fee payer or recent blockhash.';
  }
  const message = transaction.compileMessage();
  if (message.header.numRequiredSignatures !== 1 || !message.accountKeys[0].equals(transaction.feePayer)) {
    return 'A WELP fee claim must be signed only by the recorded creator or partner wallet.';
  }

  const claims = transaction.instructions.filter((ix) => ix.programId.equals(DBC_PROGRAM));
  if (claims.length !== 1) return 'The transaction must contain exactly one Meteora DBC fee-claim instruction.';
  const ix = claims[0];
  const accounts = ix.keys.map((meta) => meta.pubkey);
  const payer = transaction.feePayer;
  const data = ix.data;

  if (data.subarray(0, 8).equals(PARTNER_TRADING_DISCRIMINATOR)) {
    if (data.length !== 24 || accounts.length !== 14 || !accounts[9].equals(payer) || !ix.keys[9].isSigner) {
      return 'The partner trading-fee claim does not match the reviewed Meteora account layout.';
    }
    const maxBaseAmount = data.readBigUInt64LE(8);
    const maxQuoteAmount = data.readBigUInt64LE(16);
    if (maxBaseAmount !== 0n || maxQuoteAmount <= 0n) {
      return 'WELP partner claims must request a positive quote-token amount and no base-token amount.';
    }
    if (
      !accounts[0].equals(POOL_AUTHORITY)
      || !accounts[8].equals(NATIVE_MINT)
      || !accounts[10].equals(TOKEN_PROGRAM_ID)
      || !accounts[11].equals(TOKEN_PROGRAM_ID)
      || !accounts[12].equals(EVENT_AUTHORITY)
      || !accounts[13].equals(DBC_PROGRAM)
    ) return 'The partner claim contains an unexpected DBC authority, mint, token program or event account.';
    return {
      claimType: 'partner',
      payer,
      pool: accounts[2],
      config: accounts[1],
      maxBaseAmount,
      maxQuoteAmount,
    };
  }

  if (data.subarray(0, 8).equals(CREATOR_TRADING_DISCRIMINATOR)) {
    if (data.length !== 24 || accounts.length !== 13 || !accounts[8].equals(payer) || !ix.keys[8].isSigner) {
      return 'The creator trading-fee claim does not match the reviewed Meteora account layout.';
    }
    const maxBaseAmount = data.readBigUInt64LE(8);
    const maxQuoteAmount = data.readBigUInt64LE(16);
    if (maxBaseAmount !== 0n || maxQuoteAmount <= 0n) {
      return 'WELP creator claims must request a positive quote-token amount and no base-token amount.';
    }
    if (
      !accounts[0].equals(POOL_AUTHORITY)
      || !accounts[7].equals(NATIVE_MINT)
      || !accounts[9].equals(TOKEN_PROGRAM_ID)
      || !accounts[10].equals(TOKEN_PROGRAM_ID)
      || !accounts[11].equals(EVENT_AUTHORITY)
      || !accounts[12].equals(DBC_PROGRAM)
    ) return 'The creator claim contains an unexpected DBC authority, mint, token program or event account.';
    return {
      claimType: 'creator',
      payer,
      pool: accounts[1],
      config: PublicKey.default,
      maxBaseAmount,
      maxQuoteAmount,
    };
  }

  if (data.subarray(0, 8).equals(PARTNER_CREATION_DISCRIMINATOR)) {
    if (data.length !== 8 || accounts.length !== 6 || !accounts[2].equals(payer)
      || !ix.keys[2].isSigner || !accounts[3].equals(payer)) {
      return 'The partner pool-creation claim must be signed and received by the configured fee-claimer wallet.';
    }
    if (!accounts[4].equals(EVENT_AUTHORITY) || !accounts[5].equals(DBC_PROGRAM)) {
      return 'The pool-creation claim contains an unexpected event-authority or program account.';
    }
    return {
      claimType: 'partner_creation',
      payer,
      config: accounts[0],
      pool: accounts[1],
      maxBaseAmount: 0n,
      maxQuoteAmount: 0n,
    };
  }

  return 'This Meteora DBC instruction is not an approved WELP fee-claim instruction.';
}

async function fetchVerifiedPool(poolAddress: string): Promise<{ row: PoolRow; configRow: ConfigRow } | null> {
  const base = new URL(process.env.WELP_PUBLIC_URL?.trim() || 'https://welpup.fun');
  if (base.protocol !== 'https:') throw new Error('The WELP public pool directory must use HTTPS.');
  const response = await fetch(new URL('/api/pools', base), {
    headers: { accept: 'application/json' },
    cache: 'no-store',
    signal: AbortSignal.timeout(20_000),
  });
  if (!response.ok) throw new Error('The verified WELP pool directory returned HTTP ' + response.status + '.');
  const feed = await response.json() as PoolFeed;
  if (feed.state !== 'operational' || feed.pagination?.complete !== true || feed.pagination.configDiscoveryComplete !== true) {
    throw new Error('The WELP pool or creator PoolConfig directory is not fully operational and completely paginated. No claim was relayed.');
  }
  const rows = [...(feed.new ?? []), ...(feed.graduating ?? []), ...(feed.graduated ?? [])];
  const row = rows.find((item) => item.poolAddress === poolAddress);
  if (!row) return null;
  const configRow = (feed.launchpadConfigs ?? []).find((item) =>
    item.address === row.configAddress
    && item.state === 'ready'
    && item.tier === row.launchTier
    && item.partnerFeeClaimer === PARTNER_FEE_CLAIMER,
  );
  return configRow ? { row, configRow } : null;
}

function fixedComputeLimit(): Transaction['instructions'][number] {
  return ComputeBudgetProgram.setComputeUnitLimit({ units: MAX_COMPUTE_UNITS });
}

/**
 * Rebuild the claim instruction from live Mainnet state and the pinned Meteora
 * SDK, then compare every instruction/account/flag/data byte before simulation
 * or relay. No arbitrary DBC program instruction is ever forwarded.
 */
export async function inspectMainnetDbcFeeClaimTransaction(
  method: 'simulateTransaction' | 'sendTransaction',
  params: unknown[],
): Promise<{ ok: true; intent: ClaimIntent } | { ok: false; error: string }> {
  if (ACTIVE_CLUSTER !== 'mainnet-beta') {
    return { ok: false, error: 'The WELP fee-claim proxy is available only on Solana Mainnet.' };
  }
  const transaction = decodeTransaction(params[0]);
  if (!transaction) return { ok: false, error: 'WELP accepts only a bounded, canonical base64 legacy transaction.' };
  const parsed = parseClaimIntent(transaction);
  if (typeof parsed === 'string') return { ok: false, error: parsed };
  if (!isMainnetDbcFeeClaimAllowed(parsed.pool.toBase58(), parsed.payer.toBase58(), undefined, parsed.claimType)) {
    return { ok: false, error: parsed.claimType === 'creator'
      ? 'Creator claims are enabled only for verified WELP pools and the original on-chain creator.'
      : 'This partner fee claim is outside the approved WELP partner claim scope.' };
  }

  if (method === 'sendTransaction') {
    if (transaction.signatures.length !== 1 || !transaction.signatures[0]?.signature || !transaction.verifySignatures(true)) {
      return { ok: false, error: 'WELP relays only a fully signed claim returned by the connected wallet.' };
    }
  }

  const verified = await fetchVerifiedPool(parsed.pool.toBase58());
  if (!verified) return { ok: false, error: 'This pool is not a currently verified WELP Mainnet launch. No claim was relayed.' };
  const { row, configRow } = verified;
  if (!isMainnetDbcFeeClaimAllowed(parsed.pool.toBase58(), parsed.payer.toBase58(), row.baseMint, parsed.claimType)) {
    return { ok: false, error: parsed.claimType === 'creator'
      ? 'This creator claim does not belong to the connected wallet for this verified WELP launch.'
      : 'The verified pool mint is outside the approved WELP partner fee-claim scope.' };
  }
  if (
    row.poolKind !== 'virtual'
    || row.poolType !== 'spl'
    || row.partnerFeeClaimer !== PARTNER_FEE_CLAIMER
    || row.configAddress !== configRow.address
  ) return { ok: false, error: 'The pool directory failed the WELP standard-SPL authority checks.' };

  const connection = new (await import('@solana/web3.js')).Connection(getRpcUrl('mainnet-beta'), 'confirmed');
  const client = new DynamicBondingCurveClient(connection, 'confirmed');
  const [poolInfo, configInfo, pool, config] = await Promise.all([
    connection.getAccountInfo(parsed.pool, 'confirmed'),
    connection.getAccountInfo(new PublicKey(row.configAddress), 'confirmed'),
    client.state.getPool(parsed.pool),
    client.state.getPoolConfig(new PublicKey(row.configAddress)),
  ]);
  if (
    !poolInfo || !poolInfo.owner.equals(DBC_PROGRAM) || poolInfo.executable
    || !configInfo || !configInfo.owner.equals(DBC_PROGRAM) || configInfo.executable
    || !pool || !config
  ) {
    return { ok: false, error: 'The live Mainnet pool or PoolConfig could not be verified as a Meteora DBC account.' };
  }
  if (
    !pool.poolState.config.equals(new PublicKey(row.configAddress))
    || pool.poolState.baseMint.toBase58() !== row.baseMint
    || pool.poolState.creator.toBase58() !== row.creator
    || pool.poolState.creator.toBase58() !== config.leftoverReceiver.toBase58()
    || !config.feeClaimer.equals(new PublicKey(PARTNER_FEE_CLAIMER))
    || !config.quoteMint.equals(NATIVE_MINT)
    || config.collectFeeMode !== CollectFeeMode.QuoteToken
    || config.tokenType !== 0
    || config.tokenDecimal !== row.tokenDecimals
    || config.poolCreationFee.toString() !== '10000000'
  ) return { ok: false, error: 'The live pool or PoolConfig does not match the verified WELP Mainnet launch settings.' };

  const mint = await getMint(connection, new PublicKey(row.baseMint), 'confirmed', TOKEN_PROGRAM_ID);
  if (mint.decimals !== row.tokenDecimals || pool.poolState.isMigrated !== (row.migrated ? 1 : 0)) {
    return { ok: false, error: 'The live mint decimals or DBC migration state differs from the verified pool directory.' };
  }
  const intentConfig = parsed.claimType === 'creator' ? new PublicKey(row.configAddress) : parsed.config;
  if (!intentConfig.equals(new PublicKey(row.configAddress))) {
    return { ok: false, error: 'The claim transaction PoolConfig does not match the verified WELP pool.' };
  }

  let expected: Transaction;
  if (parsed.claimType === 'partner_creation') {
    if (!config.feeClaimer.equals(parsed.payer) || config.poolCreationFee.isZero()) {
      return { ok: false, error: 'Only the configured WELP partner fee-claimer can claim a nonzero pool-creation fee.' };
    }
    expected = await client.partner.claimPartnerPoolCreationFee({
      pool: parsed.pool,
      feeReceiver: parsed.payer,
    });
  } else {
    if (pool.poolState.isMigrated === 1) {
      return { ok: false, error: 'DBC trading-fee claims are unavailable after migration. DAMM v2 fees require their own claim flow.' };
    }
    const metrics = await client.state.getPoolFeeMetrics(parsed.pool);
    const currentAmount = parsed.claimType === 'partner'
      ? BigInt(metrics.current.partnerQuoteFee.toString())
      : BigInt(metrics.current.creatorQuoteFee.toString());
    if (
      currentAmount <= 0n
      || parsed.maxQuoteAmount <= 0n
      || parsed.maxQuoteAmount > currentAmount
    ) {
      return { ok: false, error: 'The signed claim amount exceeds the live on-chain claimable SOL balance. Refresh the claim quote.' };
    }
    if (parsed.claimType === 'partner') {
      if (!config.feeClaimer.equals(parsed.payer)) {
        return { ok: false, error: 'Only the recorded WELP partner fee-claimer can claim partner trading fees.' };
      }
      expected = await client.partner.claimPartnerTradingFee({
        feeClaimer: parsed.payer,
        payer: parsed.payer,
        pool: parsed.pool,
        maxBaseAmount: new BN(0),
        maxQuoteAmount: new BN(parsed.maxQuoteAmount.toString()),
        receiver: parsed.payer,
      });
    } else {
      if (!pool.poolState.creator.equals(parsed.payer)) {
        return { ok: false, error: 'Only the original on-chain pool creator can claim creator trading fees.' };
      }
      expected = await client.creator.claimCreatorTradingFee({
        creator: parsed.payer,
        payer: parsed.payer,
        pool: parsed.pool,
        maxBaseAmount: new BN(0),
        maxQuoteAmount: new BN(parsed.maxQuoteAmount.toString()),
        receiver: parsed.payer,
      });
    }
  }

  const rebuilt = new Transaction();
  rebuilt.feePayer = parsed.payer;
  rebuilt.recentBlockhash = transaction.recentBlockhash;
  rebuilt.add(fixedComputeLimit(), ...expected.instructions);

  // Meteora's claim SDK conditionally appends an idempotent associated-token
  // account creation for the fee receiver's base-token ATA. Browser and server
  // RPCs can briefly disagree about whether that ATA already exists. When the
  // canonical ATA is already present and decoded for this mint/owner, that
  // optional idempotent no-op may appear on either side; no other setup
  // instruction is relaxed and the DBC claim instruction remains byte-exact.
  let optionalExistingAtaCreate: Transaction['instructions'][number] | null = null;
  if (parsed.claimType !== 'partner_creation') {
    const baseMint = new PublicKey(row.baseMint);
    const feeReceiverAta = getAssociatedTokenAddressSync(
      baseMint,
      parsed.payer,
      false,
      TOKEN_PROGRAM_ID,
    );
    const feeReceiverAtaInfo = await connection.getAccountInfo(feeReceiverAta, 'confirmed');
    if (feeReceiverAtaInfo) {
      if (!feeReceiverAtaInfo.owner.equals(TOKEN_PROGRAM_ID) || feeReceiverAtaInfo.executable) {
        return { ok: false, error: 'The fee receiver token account is not a standard SPL Token account.' };
      }
      let tokenAccount;
      try {
        tokenAccount = await getAccount(connection, feeReceiverAta, 'confirmed', TOKEN_PROGRAM_ID);
      } catch {
        return { ok: false, error: 'The existing fee receiver token account could not be verified.' };
      }
      if (!tokenAccount.mint.equals(baseMint) || !tokenAccount.owner.equals(parsed.payer)) {
        return { ok: false, error: 'The fee receiver associated token account belongs to a different mint or wallet.' };
      }
      optionalExistingAtaCreate = createAssociatedTokenAccountIdempotentInstruction(
        parsed.payer,
        feeReceiverAta,
        parsed.payer,
        baseMint,
        TOKEN_PROGRAM_ID,
      );
    }
  }

  const actualInstructions = [...transaction.instructions];
  const expectedInstructions = [...rebuilt.instructions];
  let actualForComparison = transaction;
  let expectedForComparison = rebuilt;

  if (optionalExistingAtaCreate) {
    const actualAtaIndexes = actualInstructions
      .map((instruction, index) => sameInstructionIdentity(instruction, optionalExistingAtaCreate!) ? index : -1)
      .filter((index) => index >= 0);
    const expectedAtaIndexes = expectedInstructions
      .map((instruction, index) => sameInstructionIdentity(instruction, optionalExistingAtaCreate!) ? index : -1)
      .filter((index) => index >= 0);
    if (
      actualAtaIndexes.length > 1
      || expectedAtaIndexes.length > 1
      || actualAtaIndexes.some((index) => index !== 1)
      || expectedAtaIndexes.some((index) => index !== 1)
    ) {
      return { ok: false, error: 'The claim contains duplicate or misplaced associated-token-account setup instructions.' };
    }

    // If only one side includes the verified optional ATA no-op, add the exact
    // canonical instruction to the other comparison transaction. Do not remove
    // it: compiled-message comparison still checks its transaction-wide privileges.
    if (actualAtaIndexes.length !== expectedAtaIndexes.length) {
      const addCanonicalAtaWhenMissing = (
        template: Transaction,
        instructions: Transaction['instructions'],
        ataIndexes: number[],
      ) => {
        const normalized = [...instructions];
        if (ataIndexes.length === 0) normalized.splice(1, 0, optionalExistingAtaCreate!);
        return transactionWithInstructions(template, normalized);
      };
      actualForComparison = addCanonicalAtaWhenMissing(transaction, actualInstructions, actualAtaIndexes);
      expectedForComparison = addCanonicalAtaWhenMissing(rebuilt, expectedInstructions, expectedAtaIndexes);
    }
  }

  // Transaction.from() reconstructs instruction metas from message-global
  // privileges. Comparing serialized compiled messages preserves exactness
  // without rejecting a valid message for different decompiled meta flags.
  if (!exactCompiledMessage(actualForComparison, expectedForComparison)) {
    return {
      ok: false,
      error: 'The wallet transaction differs from the exact SDK-built WELP fee-claim message. '
        + instructionMismatchSummary(actualForComparison, expectedForComparison)
        + ' Nothing was simulated or relayed.',
    };
  }

  return { ok: true, intent: parsed };
}
