import { Buffer } from 'node:buffer';
import {
  ComputeBudgetProgram,
  PublicKey,
  SYSVAR_INSTRUCTIONS_PUBKEY,
  SystemInstruction,
  SystemProgram,
  Transaction,
} from '@solana/web3.js';
import {
  ASSOCIATED_TOKEN_PROGRAM_ID,
  getAssociatedTokenAddressSync,
  NATIVE_MINT,
  TOKEN_PROGRAM_ID,
} from '@solana/spl-token';
import {
  deriveDbcPoolAddress,
  deriveDbcTokenVaultAddress,
} from '@meteora-ag/dynamic-bonding-curve-sdk';

const MAX_TRANSACTION_BYTES = 1_232;
const MAX_ENCODED_TRANSACTION_LENGTH = 1_644;
const MAX_ACCOUNT_KEYS = 100;
const MAX_RENT_SPACE_BYTES = 1_048_576;
const BASE58_SIGNATURE = /^[1-9A-HJ-NP-Za-km-z]{64,90}$/;
const COMMITMENTS = new Set(['processed', 'confirmed', 'finalized']);
const READ_ONLY_METHODS = new Set([
  'getGenesisHash',
  'getVersion',
  'getAccountInfo',
  'getMultipleAccounts',
  'getLatestBlockhash',
  'getSlot',
  'getEpochInfo',
  'getBlockTime',
  'getMinimumBalanceForRentExemption',
  'getFeeForMessage',
  'getBalance',
  'getBlockHeight',
  'getSignatureStatuses',
  'getTransaction',
  'simulateTransaction',
]);

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function hasOnlyKeys(value: Record<string, unknown>, allowed: readonly string[]): boolean {
  return Object.keys(value).every((key) => allowed.includes(key));
}

function isNonNegativeSafeInteger(value: unknown): value is number {
  return Number.isSafeInteger(value) && Number(value) >= 0;
}

function validPublicKey(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  try {
    const key = new PublicKey(value);
    return key.toBase58() === value;
  } catch {
    return false;
  }
}

function validBase64(value: unknown, maxBytes: number): value is string {
  if (
    typeof value !== 'string'
    || value.length === 0
    || value.length > Math.ceil(maxBytes / 3) * 4
    || !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(value)
  ) return false;
  const decoded = Buffer.from(value, 'base64');
  return decoded.length > 0 && decoded.length <= maxBytes && decoded.toString('base64') === value;
}

function validateCommitment(value: unknown): string | null {
  return value === undefined || (typeof value === 'string' && COMMITMENTS.has(value))
    ? null
    : 'RPC commitment must be processed, confirmed or finalized.';
}

function validateConfig(
  value: unknown,
  allowedKeys: readonly string[],
  allowStringCommitment = false,
): string | null {
  if (value === undefined) return null;
  if (allowStringCommitment && typeof value === 'string') return validateCommitment(value);
  if (!isObject(value) || !hasOnlyKeys(value, allowedKeys)) {
    return 'RPC options contain an unsupported field or are not a JSON object.';
  }
  const commitmentError = validateCommitment(value.commitment);
  if (commitmentError) return commitmentError;
  if (value.minContextSlot !== undefined && !isNonNegativeSafeInteger(value.minContextSlot)) {
    return 'RPC minContextSlot must be a non-negative safe integer.';
  }
  if (value.encoding !== undefined && value.encoding !== 'base64') {
    return 'Creator RPC reads support base64 encoding only.';
  }
  return null;
}

function validateAccountRead(params: unknown[], multiple: boolean): string | null {
  if (params.length < 1 || params.length > 2) {
    return 'Account reads require a public key or public-key array and optional read options.';
  }
  const addresses = multiple ? params[0] : [params[0]];
  if (
    !Array.isArray(addresses)
    || addresses.length < 1
    || addresses.length > MAX_ACCOUNT_KEYS
    || addresses.some((address) => !validPublicKey(address))
  ) {
    return 'Account reads are limited to 1–100 valid Solana public keys.';
  }
  if (multiple && new Set(addresses).size !== addresses.length) {
    return 'Multiple-account reads must not contain duplicate public keys.';
  }
  return validateConfig(params[1], ['commitment', 'encoding', 'minContextSlot']);
}

function validateBalance(params: unknown[]): string | null {
  if (params.length < 1 || params.length > 2 || !validPublicKey(params[0])) {
    return 'Balance reads require one valid Solana public key and optional read options.';
  }
  return validateConfig(params[1], ['commitment', 'minContextSlot']);
}

function validateReadOptions(params: unknown[], allowedKeys: readonly string[]): string | null {
  if (params.length > 1) return 'This RPC method accepts only one optional configuration object.';
  return validateConfig(params[0], allowedKeys, true);
}

function validateSignatureStatuses(params: unknown[]): string | null {
  if (params.length < 1 || params.length > 2) {
    return 'Signature-status reads require a bounded signature array and optional history setting.';
  }
  const signatures = params[0];
  if (
    !Array.isArray(signatures)
    || signatures.length < 1
    || signatures.length > 10
    || signatures.some((signature) => typeof signature !== 'string' || !BASE58_SIGNATURE.test(signature))
  ) {
    return 'Signature-status reads are limited to 1–10 base58 transaction signatures.';
  }
  if (new Set(signatures).size !== signatures.length) {
    return 'Signature-status reads must not contain duplicate signatures.';
  }
  const options = params[1];
  if (options === undefined) return null;
  if (!isObject(options) || !hasOnlyKeys(options, ['searchTransactionHistory'])) {
    return 'Signature-status options support only searchTransactionHistory.';
  }
  return options.searchTransactionHistory === undefined || typeof options.searchTransactionHistory === 'boolean'
    ? null
    : 'searchTransactionHistory must be a boolean.';
}

function validateTransactionRead(params: unknown[]): string | null {
  if (params.length < 1 || params.length > 2 || typeof params[0] !== 'string' || !BASE58_SIGNATURE.test(params[0])) {
    return 'Transaction reads require one base58 transaction signature and optional read options.';
  }
  const options = params[1];
  if (options === undefined) return null;
  if (!isObject(options) || !hasOnlyKeys(options, ['commitment', 'maxSupportedTransactionVersion', 'encoding'])) {
    return 'Transaction read options contain an unsupported field.';
  }
  const commitmentError = validateCommitment(options.commitment);
  if (commitmentError) return commitmentError;
  if (
    options.maxSupportedTransactionVersion !== undefined
    && options.maxSupportedTransactionVersion !== 0
  ) {
    return 'Transaction reads support legacy and version-0 transactions only.';
  }
  if (options.encoding !== undefined && !['json', 'base64'].includes(String(options.encoding))) {
    return 'Transaction reads support json or base64 encoding only.';
  }
  return null;
}



const MAX_COMPUTE_UNITS = 1_000_000;
const DBC_PROGRAM = new PublicKey('dbcij3LWUppWqq96dh6gJWwBifmcgFLSB5D4DuSMaqN');
const PARTNER_FEE_CLAIMER = new PublicKey('Dj3VK38zpxx1uhbt8DjuWGuSvt14aSfJGR9yQfNxRscr');
const POOL_AUTHORITY = new PublicKey('FhVo3mqL8PW5pH5U2CN4XE33DokiyZnUwuGpH2hmHLuM');
const METAPLEX_PROGRAM = new PublicKey('metaqbxxUerdq28cj1RbAWkYQm3ybzjb6a8bt518x1s');
const EVENT_AUTHORITY = PublicKey.findProgramAddressSync(
  [Buffer.from('__event_authority')],
  DBC_PROGRAM,
)[0];
const CREATE_CONFIG2 = Buffer.from([9, 202, 24, 203, 143, 212, 252, 81]);
const INITIALIZE_VIRTUAL_POOL_WITH_SPL_TOKEN = Buffer.from([140, 85, 215, 176, 102, 54, 104, 79]);
const SWAP = Buffer.from([248, 198, 158, 145, 225, 117, 135, 200]);

function validateSimulationOptions(params: unknown[]): string | null {
  if (
    params.length < 1
    || params.length > 2
    || !validBase64(params[0], MAX_TRANSACTION_BYTES)
    || (params[0] as string).length > MAX_ENCODED_TRANSACTION_LENGTH
  ) {
    return 'Simulation accepts one bounded, canonical base64 transaction and optional simulation settings.';
  }
  const options = params[1];
  if (options === undefined) return null;
  const allowed = [
    'commitment',
    'encoding',
    'sigVerify',
    'replaceRecentBlockhash',
    'accounts',
    'innerInstructions',
    'minContextSlot',
  ] as const;
  if (!isObject(options) || !hasOnlyKeys(options, allowed)) {
    return 'Simulation options contain an unsupported field.';
  }
  const commitmentError = validateCommitment(options.commitment);
  if (commitmentError) return commitmentError;
  if (options.encoding !== undefined && options.encoding !== 'base64') {
    return 'Simulation supports base64 encoding only.';
  }
  if (options.sigVerify === true) {
    return 'Creator launch simulation must not verify signatures before the wallet approval step.';
  }
  if (options.sigVerify !== undefined && typeof options.sigVerify !== 'boolean') {
    return 'Simulation sigVerify must be a boolean.';
  }
  if (options.replaceRecentBlockhash !== undefined && typeof options.replaceRecentBlockhash !== 'boolean') {
    return 'Simulation replaceRecentBlockhash must be a boolean.';
  }
  if (options.innerInstructions !== undefined && typeof options.innerInstructions !== 'boolean') {
    return 'Simulation innerInstructions must be a boolean.';
  }
  if (options.minContextSlot !== undefined && !isNonNegativeSafeInteger(options.minContextSlot)) {
    return 'Simulation minContextSlot must be a non-negative safe integer.';
  }
  if (options.accounts !== undefined) {
    const accounts = options.accounts;
    if (
      !isObject(accounts)
      || !hasOnlyKeys(accounts, ['encoding', 'addresses'])
      || accounts.encoding !== 'base64'
      || !Array.isArray(accounts.addresses)
      || accounts.addresses.length < 1
      || accounts.addresses.length > MAX_ACCOUNT_KEYS
      || accounts.addresses.some((address) => !validPublicKey(address))
      || new Set(accounts.addresses).size !== accounts.addresses.length
    ) {
      return 'Simulation post-state reads are limited to 1–100 unique public keys with base64 encoding.';
    }
  }
  return null;
}


function validCommitment(value: unknown): boolean {
  return validateCommitment(value) === null;
}


function requiredSignerKeys(transaction: Transaction): PublicKey[] {
  const message = transaction.compileMessage();
  return message.accountKeys.slice(0, message.header.numRequiredSignatures);
}

function hasExactRequiredSigners(transaction: Transaction, expected: PublicKey[]): boolean {
  const actual = requiredSignerKeys(transaction);
  return actual.length === expected.length
    && expected.every((address) => actual.some((key) => key.equals(address)));
}

function isFixedComputeLimit(instruction: Transaction['instructions'][number]): boolean {
  return instruction.programId.equals(ComputeBudgetProgram.programId)
    && instruction.keys.length === 0
    && instruction.data.length === 5
    && instruction.data[0] === 2
    && instruction.data.readUInt32LE(1) === MAX_COMPUTE_UNITS;
}

function decodeBoundedTransaction(encoded: unknown): Transaction | null {
  if (
    typeof encoded !== 'string'
    || encoded.length > MAX_ENCODED_TRANSACTION_LENGTH
    || !/^[A-Za-z0-9+/]+={0,2}$/.test(encoded)
  ) return null;
  try {
    const bytes = Buffer.from(encoded, 'base64');
    if (bytes.length === 0 || bytes.length > MAX_TRANSACTION_BYTES || bytes.toString('base64') !== encoded) return null;
    return Transaction.from(bytes);
  } catch {
    return null;
  }
}

function isReadonlyNonSigner(meta: Transaction['instructions'][number]['keys'][number]): boolean {
  return !meta.isSigner && !meta.isWritable;
}

function isWritableNonSigner(meta: Transaction['instructions'][number]['keys'][number]): boolean {
  return !meta.isSigner && meta.isWritable;
}

function isReadonlySigner(meta: Transaction['instructions'][number]['keys'][number]): boolean {
  return meta.isSigner && !meta.isWritable;
}

function isWritableSigner(meta: Transaction['instructions'][number]['keys'][number]): boolean {
  return meta.isSigner && meta.isWritable;
}

function validateCreatorConfigSimulation(transaction: Transaction, creator: PublicKey): string | null {
  if (transaction.instructions.length !== 2 || !isFixedComputeLimit(transaction.instructions[0])) {
    return 'Creator PoolConfig simulation accepts only the fixed compute limit followed by one create_config2 instruction.';
  }
  const instruction = transaction.instructions[1];
  if (
    !instruction.programId.equals(DBC_PROGRAM)
    || !instruction.data.subarray(0, 8).equals(CREATE_CONFIG2)
    || instruction.data.length < 9
    || instruction.data.length > 1_100
    || instruction.data[instruction.data.length - 1] !== 0
  ) {
    return 'Creator PoolConfig simulation accepts only the SDK create_config2 instruction with no transfer-fee extension.';
  }
  const keys = instruction.keys;
  if (
    keys.length !== 8
    || !keys[0].isSigner
    || !keys[0].isWritable
    || keys[0].pubkey.equals(creator)
    || !keys[1].pubkey.equals(PARTNER_FEE_CLAIMER)
    || !keys[2].pubkey.equals(creator)
    || !keys[3].pubkey.equals(NATIVE_MINT)
    || !keys[4].pubkey.equals(creator)
    || !keys[4].isSigner
    || !keys[4].isWritable
    || !keys[5].pubkey.equals(SystemProgram.programId)
    || !keys[6].pubkey.equals(EVENT_AUTHORITY)
    || !keys[7].pubkey.equals(DBC_PROGRAM)
    || !isWritableSigner(keys[0])
    || !isReadonlyNonSigner(keys[1])
    || !isReadonlyNonSigner(keys[2])
    || !isReadonlyNonSigner(keys[3])
    || !isWritableSigner(keys[4])
    || !isReadonlyNonSigner(keys[5])
    || !isReadonlyNonSigner(keys[6])
    || !isReadonlyNonSigner(keys[7])
  ) {
    return 'Creator PoolConfig simulation accounts must match the creator, WELP fee-claimer, WSOL mint and Meteora DBC program.';
  }
  if (!hasExactRequiredSigners(transaction, [creator, keys[0].pubkey])) {
    return 'Creator PoolConfig simulation may require only the creator wallet and its temporary PoolConfig account to sign.';
  }
  return null;
}

function isAssociatedTokenCreate(instruction: Transaction['instructions'][number], creator: PublicKey, baseMint: PublicKey, wrappedSolAta: PublicKey, baseAta: PublicKey): boolean {
  if (
    !instruction.programId.equals(ASSOCIATED_TOKEN_PROGRAM_ID)
    || instruction.data.length !== 1
    || instruction.data[0] !== 1
    || instruction.keys.length !== 6
  ) return false;
  const [payer, ata, owner, mint, systemProgram, tokenProgram] = instruction.keys;
  return payer.pubkey.equals(creator)
    && payer.isSigner
    && payer.isWritable
    && isWritableSigner(payer)
    && isWritableNonSigner(ata)
    && isReadonlyNonSigner(owner)
    && isReadonlyNonSigner(mint)
    && owner.pubkey.equals(creator)
    && systemProgram.pubkey.equals(SystemProgram.programId)
    && isReadonlyNonSigner(systemProgram)
    && tokenProgram.pubkey.equals(TOKEN_PROGRAM_ID)
    && isReadonlyNonSigner(tokenProgram)
    && (
      (mint.pubkey.equals(NATIVE_MINT) && ata.pubkey.equals(wrappedSolAta))
      || (mint.pubkey.equals(baseMint) && ata.pubkey.equals(baseAta))
    );
}

function validateCreatorPoolSimulation(transaction: Transaction, creator: PublicKey): string | null {
  const instructions = transaction.instructions;
  if (instructions.length < 7 || instructions.length > 8 || !isFixedComputeLimit(instructions[0])) {
    return 'Creator pool simulation accepts only the fixed compute limit and the SDK pool-plus-first-buy instruction sequence.';
  }

  const dbcInstructions = instructions
    .map((instruction, index) => ({ instruction, index }))
    .filter(({ instruction }) => instruction.programId.equals(DBC_PROGRAM));
  if (dbcInstructions.length !== 2) {
    return 'Creator pool simulation must contain exactly one DBC pool-initialization instruction and one DBC first-buy instruction.';
  }
  const initEntry = dbcInstructions.find(({ instruction }) => instruction.data.subarray(0, 8).equals(INITIALIZE_VIRTUAL_POOL_WITH_SPL_TOKEN));
  const swapEntry = dbcInstructions.find(({ instruction }) => instruction.data.subarray(0, 8).equals(SWAP));
  if (!initEntry || !swapEntry || initEntry.index !== 1 || swapEntry.index <= initEntry.index) {
    return 'Creator pool simulation must use the SDK SPL-token pool initialization followed by one DBC first-buy swap.';
  }

  const init = initEntry.instruction;
  const initKeys = init.keys;
  if (
    initKeys.length !== 16
    || init.data.length < 9
    || init.data.length > 1_100
    || initKeys[0].pubkey.equals(PublicKey.default)
    || initKeys[0].isSigner
    || initKeys[0].isWritable
    || !initKeys[1].pubkey.equals(POOL_AUTHORITY)
    || !initKeys[2].pubkey.equals(creator)
    || !initKeys[2].isSigner
    || !initKeys[3].isSigner
    || !initKeys[3].isWritable
    || !initKeys[4].pubkey.equals(NATIVE_MINT)
    || !initKeys[5].pubkey.equals(deriveDbcPoolAddress(NATIVE_MINT, initKeys[3].pubkey, initKeys[0].pubkey))
    || !initKeys[6].pubkey.equals(deriveDbcTokenVaultAddress(initKeys[5].pubkey, initKeys[3].pubkey))
    || !initKeys[7].pubkey.equals(deriveDbcTokenVaultAddress(initKeys[5].pubkey, NATIVE_MINT))
    || !initKeys[8].pubkey.equals(PublicKey.findProgramAddressSync(
      [Buffer.from('metadata'), METAPLEX_PROGRAM.toBuffer(), initKeys[3].pubkey.toBuffer()],
      METAPLEX_PROGRAM,
    )[0])
    || !initKeys[8].isWritable
    || !initKeys[9].pubkey.equals(METAPLEX_PROGRAM)
    || !initKeys[10].pubkey.equals(creator)
    || !initKeys[10].isSigner
    || !initKeys[10].isWritable
    || !initKeys[11].pubkey.equals(TOKEN_PROGRAM_ID)
    || !initKeys[12].pubkey.equals(TOKEN_PROGRAM_ID)
    || !initKeys[13].pubkey.equals(SystemProgram.programId)
    || !initKeys[14].pubkey.equals(EVENT_AUTHORITY)
    || !initKeys[15].pubkey.equals(DBC_PROGRAM)
    || !isReadonlyNonSigner(initKeys[0])
    || !isReadonlyNonSigner(initKeys[1])
    || !isReadonlySigner(initKeys[2])
    || !isWritableSigner(initKeys[3])
    || !isReadonlyNonSigner(initKeys[4])
    || !isWritableNonSigner(initKeys[5])
    || !isWritableNonSigner(initKeys[6])
    || !isWritableNonSigner(initKeys[7])
    || !isWritableNonSigner(initKeys[8])
    || !isReadonlyNonSigner(initKeys[9])
    || !isWritableSigner(initKeys[10])
    || !isReadonlyNonSigner(initKeys[11])
    || !isReadonlyNonSigner(initKeys[12])
    || !isReadonlyNonSigner(initKeys[13])
    || !isReadonlyNonSigner(initKeys[14])
    || !isReadonlyNonSigner(initKeys[15])
  ) {
    return 'Creator pool initialization accounts do not match the SDK-derived pool, vaults, creator, WSOL quote mint and Meteora program.';
  }

  const config = initKeys[0].pubkey;
  const mint = initKeys[3].pubkey;
  const pool = initKeys[5].pubkey;
  const baseVault = initKeys[6].pubkey;
  const quoteVault = initKeys[7].pubkey;
  const wrappedSolAta = getAssociatedTokenAddressSync(NATIVE_MINT, creator, true, TOKEN_PROGRAM_ID);
  const baseAta = getAssociatedTokenAddressSync(mint, creator, true, TOKEN_PROGRAM_ID);

  const swap = swapEntry.instruction;
  const swapKeys = swap.keys;
  const eventAuthorityIndex = 13;
  const programIndex = 14;
  const instructionSysvarIndex = 15;
  if (
    swapKeys.length !== 16
    || swap.data.length !== 24
    || !swapKeys[0].pubkey.equals(POOL_AUTHORITY)
    || !swapKeys[1].pubkey.equals(config)
    || !swapKeys[2].pubkey.equals(pool)
    || !swapKeys[3].pubkey.equals(wrappedSolAta)
    || !swapKeys[4].pubkey.equals(baseAta)
    || !swapKeys[5].pubkey.equals(baseVault)
    || !swapKeys[6].pubkey.equals(quoteVault)
    || !swapKeys[7].pubkey.equals(mint)
    || !swapKeys[8].pubkey.equals(NATIVE_MINT)
    || !swapKeys[9].pubkey.equals(creator)
    || !swapKeys[9].isSigner
    || !swapKeys[10].pubkey.equals(TOKEN_PROGRAM_ID)
    || !swapKeys[11].pubkey.equals(TOKEN_PROGRAM_ID)
    || !swapKeys[12].pubkey.equals(DBC_PROGRAM)
    || !swapKeys[eventAuthorityIndex].pubkey.equals(EVENT_AUTHORITY)
    || !swapKeys[programIndex].pubkey.equals(DBC_PROGRAM)
    || !swapKeys[instructionSysvarIndex].pubkey.equals(SYSVAR_INSTRUCTIONS_PUBKEY)
    || !isReadonlyNonSigner(swapKeys[0])
    || !isReadonlyNonSigner(swapKeys[1])
    || !isWritableNonSigner(swapKeys[2])
    || !isWritableNonSigner(swapKeys[3])
    || !isWritableNonSigner(swapKeys[4])
    || !isWritableNonSigner(swapKeys[5])
    || !isWritableNonSigner(swapKeys[6])
    || !isReadonlyNonSigner(swapKeys[7])
    || !isReadonlyNonSigner(swapKeys[8])
    || !isReadonlySigner(swapKeys[9])
    || !isReadonlyNonSigner(swapKeys[10])
    || !isReadonlyNonSigner(swapKeys[11])
    || !isReadonlyNonSigner(swapKeys[12])
    || !isReadonlyNonSigner(swapKeys[13])
    || !isReadonlyNonSigner(swapKeys[14])
    || !isReadonlyNonSigner(swapKeys[15])
  ) {
    return 'Creator first-buy accounts must use the matching creator ATAs, DBC pool, vaults, WSOL mint and instruction sysvar.';
  }

  if (!hasExactRequiredSigners(transaction, [creator, mint])) {
    return 'Creator pool simulation may require only the creator wallet and the temporary token-mint account to sign.';
  }

  const otherInstructions = instructions.slice(2);
  const associatedInstructions = otherInstructions.filter((ix) => ix.programId.equals(ASSOCIATED_TOKEN_PROGRAM_ID));
  const systemInstructions = otherInstructions.filter((ix) => ix.programId.equals(SystemProgram.programId));
  const tokenInstructions = otherInstructions.filter((ix) => ix.programId.equals(TOKEN_PROGRAM_ID));
  if (
    otherInstructions.some((ix) => !ix.programId.equals(ASSOCIATED_TOKEN_PROGRAM_ID)
      && !ix.programId.equals(SystemProgram.programId)
      && !ix.programId.equals(TOKEN_PROGRAM_ID)
      && !ix.programId.equals(DBC_PROGRAM))
    || associatedInstructions.length !== 2
    || associatedInstructions.some((ix) => !isAssociatedTokenCreate(ix, creator, mint, wrappedSolAta, baseAta))
    || !associatedInstructions.some((ix) => ix.keys[1].pubkey.equals(wrappedSolAta))
    || !associatedInstructions.some((ix) => ix.keys[1].pubkey.equals(baseAta))
    || systemInstructions.length !== 1
    || tokenInstructions.length !== 2
  ) {
    return 'Creator pool simulation contains an unexpected program or token-account instruction.';
  }

  let transfer: ReturnType<typeof SystemInstruction.decodeTransfer>;
  try {
    transfer = SystemInstruction.decodeTransfer(systemInstructions[0]);
  } catch {
    return 'Creator pool simulation must contain only the SDK wrapped-SOL transfer.';
  }
  const amountIn = swap.data.readBigUInt64LE(8);
  const minimumAmountOut = swap.data.readBigUInt64LE(16);
  if (
    !transfer.fromPubkey.equals(creator)
    || !transfer.toPubkey.equals(wrappedSolAta)
    || systemInstructions[0].keys.length !== 2
    || !isWritableSigner(systemInstructions[0].keys[0])
    || !isWritableNonSigner(systemInstructions[0].keys[1])
    || transfer.lamports <= 0n
    || transfer.lamports !== amountIn
    || minimumAmountOut <= 0n
  ) {
    return 'Creator pool simulation wrapped-SOL funding must match the DBC first-buy input amount.';
  }

  const sync = tokenInstructions.find((ix) => ix.data.length === 1 && ix.data[0] === 17);
  const close = tokenInstructions.find((ix) => ix.data.length === 1 && ix.data[0] === 9);
  if (
    tokenInstructions.length !== 2
    || !sync
    || !close
    || sync.keys.length !== 1
    || !sync.keys[0].pubkey.equals(wrappedSolAta)
    || !isWritableNonSigner(sync.keys[0])
    || close.keys.length !== 3
    || !close.keys[0].pubkey.equals(wrappedSolAta)
    || !close.keys[1].pubkey.equals(creator)
    || !close.keys[2].pubkey.equals(creator)
    || !isWritableNonSigner(close.keys[0])
    || !isWritableNonSigner(close.keys[1])
    || !isReadonlySigner(close.keys[2])
  ) {
    return 'Creator pool simulation must wrap and close only the creator temporary WSOL account.';
  }

  const transferIndex = instructions.indexOf(systemInstructions[0]);
  const syncIndex = instructions.indexOf(sync);
  const closeIndex = instructions.indexOf(close);
  if (
    transferIndex !== swapEntry.index - 2
    || syncIndex !== swapEntry.index - 1
    || closeIndex <= swapEntry.index
    || closeIndex !== instructions.length - 1
  ) {
    return 'Creator pool simulation instructions are not ordered as the SDK launch builder requires.';
  }
  return null;
}

function validateCreatorSimulation(params: unknown[], partnerFeeClaimer: string, dbcProgramId: string): string | null {
  const optionsError = validateSimulationOptions(params);
  if (optionsError) return optionsError;
  const transaction = decodeBoundedTransaction(params[0]);
  if (!transaction?.feePayer || !validPublicKey(transaction.feePayer.toBase58())) {
    return 'Only a bounded serialized legacy Solana launch transaction can be simulated.';
  }
  if (!transaction.instructions[0] || !isFixedComputeLimit(transaction.instructions[0])) {
    return 'Creator-launch simulation requires the fixed 1,000,000-unit compute limit and rejects priority fees.';
  }

  // Runtime configuration and the validator constants must agree; fail closed
  // if the route is ever pointed at another cluster or protocol.
  if (
    partnerFeeClaimer !== PARTNER_FEE_CLAIMER.toBase58()
    || dbcProgramId !== DBC_PROGRAM.toBase58()
  ) return 'Creator-launch RPC policy does not match the pinned WELP Mainnet protocol addresses.';

  const creator = transaction.feePayer;
  const dbcInstructions = transaction.instructions.filter((ix) => ix.programId.equals(DBC_PROGRAM));
  if (
    dbcInstructions.length === 1
    && dbcInstructions[0].data.subarray(0, 8).equals(CREATE_CONFIG2)
  ) {
    return validateCreatorConfigSimulation(transaction, creator);
  }
  if (
    dbcInstructions.length === 2
    && dbcInstructions.some((ix) => ix.data.subarray(0, 8).equals(INITIALIZE_VIRTUAL_POOL_WITH_SPL_TOKEN))
    && dbcInstructions.some((ix) => ix.data.subarray(0, 8).equals(SWAP))
  ) {
    return validateCreatorPoolSimulation(transaction, creator);
  }
  return 'Creator-launch simulation accepts only a WELP create_config2 or atomic SPL pool-plus-first-buy transaction.';
}






/**
 * Strict policy for the creator-launch RPC boundary. It permits bounded
 * account reads, fee/blockhash/status lookups and transaction simulation only.
 * It deliberately rejects every transaction-broadcast or account-write RPC.
 */
export function validateCreatorLaunchRpcRequest(
  method: string,
  params: unknown[],
  partnerFeeClaimer: string = PARTNER_FEE_CLAIMER.toBase58(),
  dbcProgramId: string = DBC_PROGRAM.toBase58(),
): string | null {
  if (!READ_ONLY_METHODS.has(method)) {
    return 'RPC method "' + method + '" is not enabled by the WELP creator-launch read/simulation proxy. No transaction was submitted.';
  }
  switch (method) {
    case 'getGenesisHash':
      return params.length === 0 ? null : 'getGenesisHash does not accept parameters.';
    case 'getAccountInfo':
      return validateAccountRead(params, false);
    case 'getMultipleAccounts':
      return validateAccountRead(params, true);
    case 'getBalance':
      return validateBalance(params);
    case 'getLatestBlockhash':
    case 'getSlot':
    case 'getBlockHeight':
      return validateReadOptions(params, ['commitment', 'minContextSlot']);
    case 'getEpochInfo':
      return validateReadOptions(params, ['commitment']);
    case 'getMinimumBalanceForRentExemption':
      if (
        params.length < 1
        || params.length > 2
        || !isNonNegativeSafeInteger(params[0])
        || Number(params[0]) > MAX_RENT_SPACE_BYTES
      ) return 'Rent quotes require a bounded account size from 0 to 1 MiB.';
      return validateReadOptions(params.slice(1), ['commitment']);
    case 'getBlockTime':
      return params.length === 1 && isNonNegativeSafeInteger(params[0])
        ? null
        : 'Block-time reads require one non-negative slot number.';
    case 'getFeeForMessage':
      if (params.length < 1 || params.length > 2 || !validBase64(params[0], MAX_TRANSACTION_BYTES)) {
        return 'Fee quotes require one bounded, canonical base64 message and optional commitment.';
      }
      return validateReadOptions(params.slice(1), ['commitment', 'encoding']);
    case 'getSignatureStatuses':
      return validateSignatureStatuses(params);
    case 'getTransaction':
      return validateTransactionRead(params);
    case 'simulateTransaction':
      return validateCreatorSimulation(params, partnerFeeClaimer, dbcProgramId);
    case 'getVersion':
      return validateReadOptions(params, ['commitment']);
    default:
      return 'This RPC method is not enabled by the WELP creator-launch proxy.';
  }
}
