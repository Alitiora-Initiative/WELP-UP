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
const MAX_ENCODED_TRANSACTION_LENGTH = 2_000;
const MAX_COMPUTE_UNITS = 1_000_000;
const MAX_MULTIPLE_ACCOUNT_READS = 16;
const MAX_READ_ACCOUNT_DATA_SLICE = 4_096;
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

type JsonObject = Record<string, unknown>;

function isObject(value: unknown): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function validPublicKey(value: unknown): value is string {
  if (typeof value !== 'string') return false;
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
  return value === undefined || value === 'processed' || value === 'confirmed' || value === 'finalized';
}

function validateReadOptions(value: unknown, allowDataSlice = false): string | null {
  if (value === undefined) return null;
  if (!isObject(value)) return 'RPC read options must be a JSON object.';
  if (value.encoding !== undefined && value.encoding !== 'base64') {
    return 'Creator-launch RPC reads support base64 encoding only.';
  }
  if (!validCommitment(value.commitment)) return 'Creator-launch RPC reads require a supported Solana commitment.';
  if (value.dataSlice !== undefined) {
    if (!allowDataSlice || !isObject(value.dataSlice)) return 'This creator-launch RPC method does not allow an account data slice.';
    const { offset, length } = value.dataSlice;
    if (
      !Number.isSafeInteger(offset)
      || Number(offset) < 0
      || !Number.isSafeInteger(length)
      || Number(length) < 0
      || Number(length) > MAX_READ_ACCOUNT_DATA_SLICE
    ) {
      return 'Account data slices are limited to 4,096 bytes with a non-negative offset.';
    }
  }
  return null;
}

function validateBoundedMultipleAccountRead(params: unknown[]): string | null {
  const addresses = params[0];
  if (
    !Array.isArray(addresses)
    || addresses.length < 1
    || addresses.length > MAX_MULTIPLE_ACCOUNT_READS
    || addresses.some((address) => !validPublicKey(address))
  ) {
    return 'Multiple-account reads are limited to 1–16 explicitly supplied Solana public keys.';
  }
  if (new Set(addresses).size !== addresses.length) {
    return 'Multiple-account reads must not contain duplicate public keys.';
  }
  return validateReadOptions(params[1], true);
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
    && owner.pubkey.equals(creator)
    && systemProgram.pubkey.equals(SystemProgram.programId)
    && tokenProgram.pubkey.equals(TOKEN_PROGRAM_ID)
    && (
      (mint.pubkey.equals(NATIVE_MINT) && ata.pubkey.equals(wrappedSolAta))
      || (mint.pubkey.equals(baseMint) && ata.pubkey.equals(baseAta))
    );
}

function validateCreatorPoolSimulation(transaction: Transaction, creator: PublicKey): string | null {
  const instructions = transaction.instructions;
  if (instructions.length < 7 || instructions.length > 9 || !isFixedComputeLimit(instructions[0])) {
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
    || associatedInstructions.length < 1
    || associatedInstructions.length > 2
    || associatedInstructions.some((ix) => !isAssociatedTokenCreate(ix, creator, mint, wrappedSolAta, baseAta))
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
    || !Number.isSafeInteger(transfer.lamports)
    || transfer.lamports <= 0
    || BigInt(transfer.lamports) !== amountIn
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
    || close.keys.length !== 3
    || !close.keys[0].pubkey.equals(wrappedSolAta)
    || !close.keys[1].pubkey.equals(creator)
    || !close.keys[2].pubkey.equals(creator)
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

function validateSimulation(params: unknown[], partnerFeeClaimer: string, dbcProgramId: string): string | null {
  if (params.length > 2) return 'Creator-launch simulation accepts only a transaction and bounded options.';
  if (params[1] !== undefined) {
    if (!isObject(params[1])
      || (params[1].encoding !== undefined && params[1].encoding !== 'base64')
      || !validCommitment(params[1].commitment)
      || (params[1].sigVerify !== undefined && params[1].sigVerify !== false)
      || (params[1].replaceRecentBlockhash !== undefined && typeof params[1].replaceRecentBlockhash !== 'boolean')
      || (params[1].minContextSlot !== undefined && (!Number.isSafeInteger(params[1].minContextSlot) || Number(params[1].minContextSlot) < 0))) {
      return 'Creator-launch simulation options must preserve the reviewed blockhash, skip signature verification for the unsigned wallet portion and use bounded base64 options.';
    }
  }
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

function validateMessageOptions(value: unknown): string | null {
  if (value === undefined) return null;
  if (!isObject(value)) return 'RPC request options must be a JSON object.';
  return validCommitment(value.commitment) ? null : 'RPC request commitment is invalid.';
}

function validateReadRequest(method: string, params: unknown[]): string | null {
  if (method === 'getGenesisHash') return params.length === 0 ? null : 'getGenesisHash does not accept parameters.';
  if (method === 'getAccountInfo') {
    if (!validPublicKey(params[0])) return 'getAccountInfo requires one valid Solana public key.';
    return validateReadOptions(params[1], true);
  }
  if (method === 'getMultipleAccounts') return validateBoundedMultipleAccountRead(params);
  if (method === 'getBalance') {
    if (!validPublicKey(params[0])) return 'getBalance requires one valid Solana public key.';
    return validateMessageOptions(params[1]);
  }
  if (method === 'getLatestBlockhash' || method === 'getEpochInfo' || method === 'getSlot'
    || method === 'getBlockHeight' || method === 'getVersion') {
    return validateMessageOptions(params[0]);
  }
  if (method === 'getMinimumBalanceForRentExemption') {
    if (!Number.isSafeInteger(params[0]) || Number(params[0]) < 0 || Number(params[0]) > 1_000_000) {
      return 'Rent-exemption queries are limited to account sizes from 0 to 1,000,000 bytes.';
    }
    return params[1] === undefined || validCommitment(params[1])
      ? null
      : 'Rent-exemption commitment is invalid.';
  }
  if (method === 'getFeeForMessage') {
    const encoded = params[0];
    if (
      typeof encoded !== 'string'
      || encoded.length > MAX_ENCODED_TRANSACTION_LENGTH
      || !/^[A-Za-z0-9+/]+={0,2}$/.test(encoded)
      || Buffer.from(encoded, 'base64').toString('base64') !== encoded
      || Buffer.from(encoded, 'base64').length > MAX_TRANSACTION_BYTES
    ) return 'getFeeForMessage accepts only a bounded base64 Solana message.';
    return validateMessageOptions(params[1]);
  }
  if (method === 'getSignatureStatuses') {
    const signatures = params[0];
    if (!Array.isArray(signatures) || signatures.length < 1 || signatures.length > 10
      || signatures.some((signature) => !validSignature(signature))) {
      return 'Signature-status reads are limited to 1–10 valid transaction signatures.';
    }
    if (params[1] === undefined) return null;
    if (!isObject(params[1]) || (params[1].searchTransactionHistory !== undefined
      && typeof params[1].searchTransactionHistory !== 'boolean')) {
      return 'Signature-status options are invalid.';
    }
    return null;
  }
  if (method === 'getTransaction') {
    if (!validSignature(params[0])) return 'getTransaction requires one valid transaction signature.';
    if (params[1] !== undefined && (!isObject(params[1])
      || !validCommitment(params[1].commitment)
      || (params[1].maxSupportedTransactionVersion !== undefined
        && params[1].maxSupportedTransactionVersion !== 0))) {
      return 'getTransaction options must use a supported commitment and transaction version 0.';
    }
    return null;
  }
  return 'This RPC method is not enabled for creator-launch requests.';
}

/**
 * Creator launch proxy is deliberately read/simulation-only. It does not
 * accept sendTransaction, sendRawTransaction, requestAirdrop or arbitrary CPI.
 * A wallet or a separately reviewed broadcast path remains responsible for
 * submitting user-approved bytes.
 */
export function validateCreatorLaunchRpcRequest(
  method: string,
  params: unknown[],
  partnerFeeClaimer: string,
  dbcProgramId: string,
): string | null {
  if (method === 'simulateTransaction') {
    return validateSimulation(params, partnerFeeClaimer, dbcProgramId);
  }
  return validateReadRequest(method, params);
}

