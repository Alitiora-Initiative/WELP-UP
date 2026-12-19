import { Buffer } from 'node:buffer';
import {
  ComputeBudgetProgram,
  PublicKey,
  SystemProgram,
  SYSVAR_INSTRUCTIONS_PUBKEY,
  Transaction,
} from '@solana/web3.js';
import {
  ASSOCIATED_TOKEN_PROGRAM_ID,
  NATIVE_MINT,
  TOKEN_PROGRAM_ID,
  getAssociatedTokenAddressSync,
} from '@solana/spl-token';

const DBC_PROGRAM_ID = new PublicKey('dbcij3LWUppWqq96dh6gJWwBifmcGfLSB5D4DuSMaqN');
const SWAP2_DISCRIMINATOR = Buffer.from([0x41, 0x4b, 0x3f, 0x4c, 0xeb, 0x5b, 0x5b, 0x88]);
const MAX_TRANSACTION_BYTES = 1_232;
const MAX_ENCODED_TRANSACTION_LENGTH = 2_000;
const MAX_ACCOUNT_KEYS = 100;
const MAX_RENT_SPACE_BYTES = 1_048_576;
const REQUIRED_COMPUTE_UNITS = 800_000;

export type MainnetDbcTradeIntent = {
  payerAddress: string;
  poolAddress: string;
  configAddress: string;
  baseMint: string;
  baseVault: string;
  quoteVault: string;
  side: 'buy' | 'sell';
  amountInRaw: string;
  minimumAmountOutRaw: string;
};

export type VerifiedMainnetDbcPool = {
  poolAddress: string;
  configAddress: string;
  baseMint: string;
  baseVault: string;
  quoteVault: string;
  poolKind: 'virtual' | 'transfer-hook';
  poolType: 'spl' | 'token-2022' | 'unknown';
  migrated: boolean;
  hasSwap: boolean;
  creator: string;
  expectedCreator: string;
  quoteMint: string;
  partnerFeeClaimer: string;
  expectedPartnerFeeClaimer: string;
};

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function validPublicKey(value: unknown): value is string {
  if (typeof value !== 'string' || value.length < 32 || value.length > 44) return false;
  try {
    return new PublicKey(value).toBase58() === value;
  } catch {
    return false;
  }
}

function validSignature(value: unknown): value is string {
  return typeof value === 'string' && /^[1-9A-HJ-NP-Za-km-z]{80,90}$/.test(value);
}

function validCommitment(value: unknown): boolean {
  return value === 'processed' || value === 'confirmed' || value === 'finalized';
}

function validOptions(
  value: unknown,
  allowed: string[],
  optional = true,
): value is Record<string, unknown> {
  if (value === undefined && optional) return true;
  if (!isObject(value) || Object.keys(value).some((key) => !allowed.includes(key))) return false;
  if (value.commitment !== undefined && !validCommitment(value.commitment)) return false;
  return true;
}

function decodeCanonicalBase64(value: unknown, maxBytes: number): Buffer | null {
  if (
    typeof value !== 'string'
    || value.length === 0
    || value.length > Math.ceil(maxBytes * 4 / 3) + 8
    || !/^[A-Za-z0-9+/]+={0,2}$/.test(value)
  ) return null;
  const decoded = Buffer.from(value, 'base64');
  return decoded.length > 0 && decoded.length <= maxBytes && decoded.toString('base64') === value
    ? decoded
    : null;
}

function instructionKeysMatch(
  instruction: Transaction['instructions'][number],
  addresses: string[],
): boolean {
  return instruction.keys.length === addresses.length
    && instruction.keys.every((account, index) => account.pubkey.toBase58() === addresses[index]);
}

function getAtaCreationMint(instruction: Transaction['instructions'][number], payer: PublicKey): string | null {
  if (!instruction.programId.equals(ASSOCIATED_TOKEN_PROGRAM_ID)
    || instruction.data.length !== 1
    || instruction.data[0] !== 1
    || instruction.keys.length !== 6) return null;

  const [payerMeta, ataMeta, ownerMeta, mintMeta, systemMeta, tokenProgramMeta] = instruction.keys;
  if (
    !payerMeta.pubkey.equals(payer)
    || !ownerMeta.pubkey.equals(payer)
    || !systemMeta.pubkey.equals(SystemProgram.programId)
    || !tokenProgramMeta.pubkey.equals(TOKEN_PROGRAM_ID)
  ) return null;

  const mint = mintMeta.pubkey;
  const expectedAta = getAssociatedTokenAddressSync(mint, payer, false, TOKEN_PROGRAM_ID);
  return ataMeta.pubkey.equals(expectedAta) ? mint.toBase58() : null;
}

function inspectSwapInstruction(
  transaction: Transaction,
): { intent: MainnetDbcTradeIntent; wsolAta: PublicKey; baseAta: PublicKey } | string {
  const swapInstructions = transaction.instructions.filter((instruction) =>
    instruction.programId.equals(DBC_PROGRAM_ID),
  );
  if (swapInstructions.length !== 1) {
    return 'The transaction must contain exactly one Meteora DBC swap2 instruction.';
  }

  const swap = swapInstructions[0];
  if (swap.data.length !== 25 || !swap.data.subarray(0, 8).equals(SWAP2_DISCRIMINATOR)) {
    return 'Only the Meteora DBC swap2 exact-input instruction is accepted.';
  }

  const amountIn = swap.data.readBigUInt64LE(8);
  const minimumAmountOut = swap.data.readBigUInt64LE(16);
  const swapMode = swap.data[24];
  if (swapMode !== 0 || amountIn <= 0n || minimumAmountOut <= 0n) {
    return 'The WELP trade proxy accepts positive ExactIn swaps with a positive minimum output only.';
  }

  const accounts = swap.keys.map((account) => account.pubkey);
  if (accounts.length < 14 || accounts.length > 16) {
    return 'The DBC swap2 account list is outside the reviewed WELP account layout.';
  }

  const feePayer = transaction.feePayer;
  if (!feePayer || !accounts[9].equals(feePayer) || !swap.keys[9].isSigner) {
    return 'The DBC swap2 payer must be the transaction fee payer and its sole signer.';
  }

  const expectedPoolAuthority = PublicKey.findProgramAddressSync(
    [Buffer.from('pool_authority')],
    DBC_PROGRAM_ID,
  )[0];
  const expectedEventAuthority = PublicKey.findProgramAddressSync(
    [Buffer.from('__event_authority')],
    DBC_PROGRAM_ID,
  )[0];
  if (!accounts[0].equals(expectedPoolAuthority)) {
    return 'The DBC swap2 pool-authority PDA is invalid.';
  }

  let eventAuthorityIndex: number;
  let programIndex: number;
  if (accounts[12]?.equals(DBC_PROGRAM_ID)) {
    // Anchor represents the omitted optional referral account with the
    // program ID; the instruction-sysvar may follow the fixed account list.
    eventAuthorityIndex = 13;
    programIndex = 14;
  } else {
    // Some Anchor IDL versions omit the optional referral account entirely.
    eventAuthorityIndex = 12;
    programIndex = 13;
  }
  if (
    !accounts[eventAuthorityIndex]?.equals(expectedEventAuthority)
    || !accounts[programIndex]?.equals(DBC_PROGRAM_ID)
  ) return 'The DBC swap2 event-authority or program account is invalid.';

  const remaining = accounts.slice(programIndex + 1);
  if (
    remaining.length > 1
    || remaining.some((account) => !account.equals(SYSVAR_INSTRUCTIONS_PUBKEY))
  ) {
    return 'The DBC swap2 instruction contains unsupported remaining accounts.';
  }

  const configAddress = accounts[1].toBase58();
  const poolAddress = accounts[2].toBase58();
  const baseVault = accounts[5].toBase58();
  const quoteVault = accounts[6].toBase58();
  const baseMint = accounts[7];
  const quoteMint = accounts[8];
  if (
    !quoteMint.equals(NATIVE_MINT)
    || !accounts[10].equals(TOKEN_PROGRAM_ID)
    || !accounts[11].equals(TOKEN_PROGRAM_ID)
  ) return 'Only standard SPL-token WELP pools paired with native SOL are supported.';

  const wsolAta = getAssociatedTokenAddressSync(NATIVE_MINT, feePayer, false, TOKEN_PROGRAM_ID);
  const baseAta = getAssociatedTokenAddressSync(baseMint, feePayer, false, TOKEN_PROGRAM_ID);
  const inputAccount = accounts[3];
  const outputAccount = accounts[4];
  const side = inputAccount.equals(wsolAta) && outputAccount.equals(baseAta)
    ? 'buy'
    : inputAccount.equals(baseAta) && outputAccount.equals(wsolAta)
      ? 'sell'
      : null;
  if (!side) {
    return 'The swap must move between the connected wallet’s canonical WELP and wrapped-SOL token accounts.';
  }

  return {
    intent: {
      payerAddress: feePayer.toBase58(),
      poolAddress,
      configAddress,
      baseMint: baseMint.toBase58(),
      baseVault,
      quoteVault,
      side,
      amountInRaw: amountIn.toString(),
      minimumAmountOutRaw: minimumAmountOut.toString(),
    },
    wsolAta,
    baseAta,
  };
}

/**
 * Parse and structurally validate the precise Meteora swap transaction used by
 * WELP. A simulation may be unsigned; broadcast is accepted only with the
 * connected wallet's valid signature. The route separately verifies the pool
 * and config against the live WELP directory before simulation or broadcast.
 */
export function inspectMainnetDbcTradeTransaction(
  method: 'simulateTransaction' | 'sendTransaction',
  params: unknown[],
): { ok: true; intent: MainnetDbcTradeIntent } | { ok: false; error: string } {
  const encoded = decodeCanonicalBase64(params[0], MAX_TRANSACTION_BYTES);
  if (!encoded || (params[0] as string).length > MAX_ENCODED_TRANSACTION_LENGTH) {
    return { ok: false, error: 'WELP accepts only a canonical, bounded base64 legacy Solana transaction.' };
  }

  let transaction: Transaction;
  try {
    transaction = Transaction.from(encoded);
  } catch {
    return { ok: false, error: 'The WELP DBC transaction could not be decoded.' };
  }

  if (!transaction.feePayer) {
    return { ok: false, error: 'The WELP DBC transaction is missing its fee payer.' };
  }

  const message = transaction.compileMessage();
  if (
    message.header.numRequiredSignatures !== 1
    || !message.accountKeys[0]?.equals(transaction.feePayer)
  ) {
    return { ok: false, error: 'The WELP DBC trade must require only the connected wallet as signer.' };
  }

  const inspected = inspectSwapInstruction(transaction);
  if (typeof inspected === 'string') return { ok: false, error: inspected };

  const instructions = transaction.instructions;
  const dbcIndex = instructions.findIndex((instruction) => instruction.programId.equals(DBC_PROGRAM_ID));
  if (dbcIndex < 2 || dbcIndex !== instructions.length - 2) {
    return { ok: false, error: 'The WELP DBC swap must be preceded by its reviewed setup instructions and followed only by wrapped-SOL cleanup.' };
  }

  const computeLimit = instructions[0];
  if (
    !computeLimit.programId.equals(ComputeBudgetProgram.programId)
    || computeLimit.keys.length !== 0
    || computeLimit.data.length !== 5
    || computeLimit.data[0] !== 2
    || computeLimit.data.readUInt32LE(1) !== REQUIRED_COMPUTE_UNITS
  ) {
    return { ok: false, error: 'WELP trade transactions must use the fixed 800,000-unit compute limit and no priority-fee instruction.' };
  }

  const close = instructions[instructions.length - 1];
  if (
    !close.programId.equals(TOKEN_PROGRAM_ID)
    || close.data.length !== 1
    || close.data[0] !== 9
    || !instructionKeysMatch(close, [
      inspected.wsolAta.toBase58(),
      transaction.feePayer.toBase58(),
      transaction.feePayer.toBase58(),
    ])
  ) {
    return { ok: false, error: 'The transaction must close only the connected wallet’s wrapped-SOL account back to that wallet.' };
  }

  const preInstructions = instructions.slice(1, dbcIndex);
  const ataInstructions = preInstructions.filter((instruction) =>
    instruction.programId.equals(ASSOCIATED_TOKEN_PROGRAM_ID),
  );
  const expectedAtaMints = new Set<string>([NATIVE_MINT.toBase58(), inspected.intent.baseMint]);
  const createdMints = new Set<string>();
  for (const instruction of ataInstructions) {
    const mint = getAtaCreationMint(instruction, transaction.feePayer);
    if (!mint || !expectedAtaMints.has(mint) || createdMints.has(mint)) {
      return { ok: false, error: 'The swap may create only the connected wallet’s canonical WELP or wrapped-SOL associated token account.' };
    }
    createdMints.add(mint);
  }
  if (!createdMints.has(NATIVE_MINT.toBase58())) {
    return { ok: false, error: 'The SDK-built swap must include the idempotent wrapped-SOL account setup.' };
  }

  const nonAtaInstructions = preInstructions.filter((instruction) =>
    !instruction.programId.equals(ASSOCIATED_TOKEN_PROGRAM_ID),
  );
  if (inspected.intent.side === 'buy') {
    if (
      nonAtaInstructions.length !== 2
      || !nonAtaInstructions[0].programId.equals(SystemProgram.programId)
      || nonAtaInstructions[0].data.length !== 12
      || nonAtaInstructions[0].data.readUInt32LE(0) !== 2
      || !instructionKeysMatch(nonAtaInstructions[0], [
        transaction.feePayer.toBase58(),
        inspected.wsolAta.toBase58(),
      ])
      || nonAtaInstructions[0].data.readBigUInt64LE(4) !== BigInt(inspected.intent.amountInRaw)
      || !nonAtaInstructions[1].programId.equals(TOKEN_PROGRAM_ID)
      || nonAtaInstructions[1].data.length !== 1
      || nonAtaInstructions[1].data[0] !== 17
      || !instructionKeysMatch(nonAtaInstructions[1], [inspected.wsolAta.toBase58()])
    ) {
      return { ok: false, error: 'A WELP buy may wrap only the quoted SOL amount into the wallet’s wrapped-SOL account.' };
    }
  } else if (nonAtaInstructions.length !== 0) {
    return { ok: false, error: 'A WELP sell must not include a SOL transfer or unrelated token setup instruction.' };
  }

  if (method === 'sendTransaction') {
    if (
      transaction.signatures.length !== 1
      || !transaction.signatures[0]?.signature
      || !transaction.verifySignatures(true)
    ) {
      return { ok: false, error: 'WELP will relay only a fully signed trade transaction returned by the connected wallet.' };
    }
  }

  return { ok: true, intent: inspected.intent };
}

export function validateMainnetDbcTradeAgainstVerifiedPool(
  intent: MainnetDbcTradeIntent,
  pool: VerifiedMainnetDbcPool,
): string | null {
  if (
    pool.poolAddress !== intent.poolAddress
    || pool.configAddress !== intent.configAddress
    || pool.baseMint !== intent.baseMint
    || pool.baseVault !== intent.baseVault
    || pool.quoteVault !== intent.quoteVault
  ) return 'The signed or simulated swap accounts do not match the live Meteora DBC pool state.';
  if (
    pool.poolKind !== 'virtual'
    || pool.poolType !== 'spl'
    || pool.migrated
    || !pool.hasSwap
    || pool.quoteMint !== NATIVE_MINT.toBase58()
    || pool.partnerFeeClaimer !== pool.expectedPartnerFeeClaimer
    || pool.creator !== pool.expectedCreator
  ) return 'Only active, standard-SPL, non-graduated DBC pools in the verified WELP launch directory can be traded.';
  return null;
}

function validateAccountRead(params: unknown[], multiple: boolean): string | null {
  if (params.length < 1 || params.length > 2) return 'The RPC account-read parameters are invalid.';
  const addresses = multiple ? params[0] : [params[0]];
  if (
    !Array.isArray(addresses)
    || addresses.length < 1
    || addresses.length > MAX_ACCOUNT_KEYS
    || addresses.some((address) => !validPublicKey(address))
    || new Set(addresses).size !== addresses.length
  ) return 'RPC account reads are limited to 1–100 unique valid Solana public keys.';
  const options = params[1];
  if (!validOptions(options, ['commitment', 'encoding', 'dataSlice', 'minContextSlot'])) {
    return 'The RPC account-read options contain an unsupported field.';
  }
  if (isObject(options) && options.encoding !== undefined && !['base64', 'base64+zstd', 'jsonParsed'].includes(String(options.encoding))) {
    return 'RPC account reads require a supported encoding.';
  }
  return null;
}

/** Narrow JSON-RPC allowlist for WELP's Mainnet quote, simulation and receipt checks. */
export function validateMainnetDbcTradeRpcRequest(
  method: string,
  params: unknown[],
): string | null {
  if (!Array.isArray(params) || params.length > 3) return 'The RPC parameters are outside the supported WELP trade request shape.';

  switch (method) {
    case 'getAccountInfo':
    case 'getMultipleAccounts':
      return validateAccountRead(params, method === 'getMultipleAccounts');
    case 'getTokenAccountBalance':
    case 'getBalance':
      if (params.length < 1 || params.length > 2 || !validPublicKey(params[0])) {
        return 'This RPC method requires one valid Solana account address.';
      }
      return validOptions(params[1], ['commitment'])
        ? null
        : 'The account-read options contain an unsupported field.';
    case 'getLatestBlockhash':
    case 'getSlot':
    case 'getBlockHeight':
    case 'getEpochInfo':
      return params.length <= 1 && validOptions(params[0], ['commitment', 'minContextSlot'])
        ? null
        : 'The RPC commitment or slot options are invalid.';
    case 'getBlockTime':
      return params.length === 1 && Number.isSafeInteger(params[0]) && Number(params[0]) >= 0
        ? null
        : 'getBlockTime requires one non-negative slot number.';
    case 'getMinimumBalanceForRentExemption':
      return params.length >= 1
        && params.length <= 2
        && Number.isSafeInteger(params[0])
        && Number(params[0]) >= 0
        && Number(params[0]) <= MAX_RENT_SPACE_BYTES
        && validOptions(params[1], ['commitment'])
        ? null
        : 'Rent quotes require a bounded account size and supported commitment.';
    case 'getFeeForMessage':
      return params.length >= 1
        && params.length <= 2
        && decodeCanonicalBase64(params[0], MAX_TRANSACTION_BYTES) !== null
        && validOptions(params[1], ['commitment', 'encoding'])
        ? null
        : 'Fee quotes require a bounded base64 Solana message.';
    case 'getSignatureStatuses':
      return params.length >= 1
        && params.length <= 2
        && Array.isArray(params[0])
        && params[0].length >= 1
        && params[0].length <= 10
        && params[0].every(validSignature)
        && validOptions(params[1], ['searchTransactionHistory'])
        && (!isObject(params[1]) || params[1].searchTransactionHistory === undefined || typeof params[1].searchTransactionHistory === 'boolean')
        ? null
        : 'Signature-status reads require 1–10 valid signatures.';
    case 'getTransaction':
      return params.length === 2
        && validSignature(params[0])
        && validOptions(params[1], ['commitment', 'encoding', 'maxSupportedTransactionVersion'])
        && (!isObject(params[1]) || params[1].encoding === undefined || params[1].encoding === 'json' || params[1].encoding === 'jsonParsed')
        && (!isObject(params[1]) || params[1].maxSupportedTransactionVersion === undefined || params[1].maxSupportedTransactionVersion === 0)
        ? null
        : 'Transaction receipt reads require a valid signature and supported parsed-transaction options.';
    case 'simulateTransaction': {
      if (params.length !== 2 || !isObject(params[1])) return 'Transaction simulation requires a bounded transaction and reviewed simulation options.';
      const options = params[1];
      if (
        Object.keys(options).some((key) => ![
          'encoding', 'commitment', 'sigVerify', 'replaceRecentBlockhash',
          'minContextSlot', 'accounts',
        ].includes(key))
        || options.encoding !== 'base64'
        || (options.commitment !== undefined && !validCommitment(options.commitment))
        || (options.sigVerify !== undefined && options.sigVerify !== false)
        || (options.replaceRecentBlockhash !== undefined && options.replaceRecentBlockhash !== false)
      ) return 'Only base64, non-signature-verifying WELP swap simulations are supported.';
      if (options.accounts !== undefined) {
        if (
          !isObject(options.accounts)
          || options.accounts.encoding !== 'base64'
          || !Array.isArray(options.accounts.addresses)
          || options.accounts.addresses.length < 1
          || options.accounts.addresses.length > MAX_ACCOUNT_KEYS
          || options.accounts.addresses.some((address) => !validPublicKey(address))
        ) return 'Simulation post-state reads are limited to 1–100 account keys using base64 encoding.';
      }
      const inspected = inspectMainnetDbcTradeTransaction('simulateTransaction', params);
      return inspected.ok ? null : inspected.error;
    }
    case 'sendTransaction': {
      if (params.length !== 2 || !isObject(params[1])) return 'A wallet-signed WELP swap and reviewed send options are required.';
      const options = params[1];
      if (
        Object.keys(options).some((key) => ![
          'encoding', 'skipPreflight', 'preflightCommitment', 'maxRetries',
          'minContextSlot', 'maxSupportedTransactionVersion',
        ].includes(key))
        || options.encoding !== 'base64'
        || options.skipPreflight === true
        || options.preflightCommitment !== 'confirmed'
        || (options.maxRetries !== undefined && (
          !Number.isSafeInteger(options.maxRetries)
          || Number(options.maxRetries) < 0
          || Number(options.maxRetries) > 3
        ))
        || (options.minContextSlot !== undefined && (
          !Number.isSafeInteger(options.minContextSlot)
          || Number(options.minContextSlot) < 0
        ))
      ) return 'Trade broadcast must use base64, confirmed preflight, skipPreflight=false and no more than three retries.';
      const inspected = inspectMainnetDbcTradeTransaction('sendTransaction', params);
      return inspected.ok ? null : inspected.error;
    }
    default:
      return 'RPC method "' + method + '" is not enabled by the WELP Mainnet trade proxy. No transaction was submitted.';
  }
}
