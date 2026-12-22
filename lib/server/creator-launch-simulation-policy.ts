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
import { METEORA_DBC_PROGRAM_ID } from '../../src/config/launchpad.ts';

const MAX_TRANSACTION_BYTES = 1_232;
const MAX_ENCODED_TRANSACTION_LENGTH = 1_644;
const MAX_COMPUTE_UNITS = 1_000_000;
const DBC_PROGRAM = new PublicKey(METEORA_DBC_PROGRAM_ID);
const WELP_PARTNER_FEE_CLAIMER = new PublicKey('Dj3VK38zpxx1uhbt8DjuWGuSvt14aSfJGR9yQfNxRscr');
const POOL_AUTHORITY = new PublicKey('FhVo3mqL8PW5pH5U2CN4XE33DokiyZnUwuGpH2hmHLuM');
const METAPLEX_PROGRAM = new PublicKey('metaqbxxUerdq28cj1RbAWkYQm3ybzjb6a8bt518x1s');
const EVENT_AUTHORITY = PublicKey.findProgramAddressSync(
  [Buffer.from('__event_authority')],
  DBC_PROGRAM,
)[0];
const CREATE_CONFIG2 = Buffer.from([9, 202, 24, 203, 143, 212, 252, 81]);
const INITIALIZE_VIRTUAL_POOL_WITH_SPL_TOKEN = Buffer.from([140, 85, 215, 176, 102, 54, 104, 79]);
const SWAP = Buffer.from([248, 198, 158, 145, 225, 117, 135, 200]);

function decodeBoundedTransaction(encoded: unknown): Transaction | null {
  if (
    typeof encoded !== 'string'
    || encoded.length > MAX_ENCODED_TRANSACTION_LENGTH
    || !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(encoded)
  ) return null;
  try {
    const bytes = Buffer.from(encoded, 'base64');
    if (bytes.length === 0 || bytes.length > MAX_TRANSACTION_BYTES || bytes.toString('base64') !== encoded) return null;
    return Transaction.from(bytes);
  } catch {
    return null;
  }
}

function hasExactTransactionPrivileges(
  transaction: Transaction,
  expectedSigners: PublicKey[],
  expectedWritable: PublicKey[],
): boolean {
  const message = transaction.compileMessage();
  const { accountKeys, header } = message;
  const actualSigners = accountKeys.slice(0, header.numRequiredSignatures);
  const signedWritableEnd = header.numRequiredSignatures - header.numReadonlySignedAccounts;
  const unsignedWritableEnd = accountKeys.length - header.numReadonlyUnsignedAccounts;
  const actualWritable = accountKeys.filter((_, index) => (
    index < header.numRequiredSignatures
      ? index < signedWritableEnd
      : index < unsignedWritableEnd
  ));
  const sameSet = (actual: PublicKey[], expected: PublicKey[]) => (
    actual.length === expected.length
      && expected.every((address) => actual.some((key) => key.equals(address)))
  );
  return sameSet(actualSigners, expectedSigners)
    && sameSet(actualWritable, expectedWritable);
}

function isFixedComputeLimit(instruction: Transaction['instructions'][number]): boolean {
  return instruction.programId.equals(ComputeBudgetProgram.programId)
    && instruction.keys.length === 0
    && instruction.data.length === 5
    && instruction.data[0] === 2
    && instruction.data.readUInt32LE(1) === MAX_COMPUTE_UNITS;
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
    || keys[0].pubkey.equals(creator)
    || !keys[1].pubkey.equals(WELP_PARTNER_FEE_CLAIMER)
    || !keys[2].pubkey.equals(creator)
    || !keys[3].pubkey.equals(NATIVE_MINT)
    || !keys[4].pubkey.equals(creator)
    || !keys[5].pubkey.equals(SystemProgram.programId)
    || !keys[6].pubkey.equals(EVENT_AUTHORITY)
    || !keys[7].pubkey.equals(DBC_PROGRAM)
  ) {
    return 'Creator PoolConfig simulation accounts must match the creator, WELP fee-claimer, WSOL mint and Meteora DBC program.';
  }

  if (!hasExactTransactionPrivileges(
    transaction,
    [creator, keys[0].pubkey],
    [creator, keys[0].pubkey],
  )) {
    return 'Creator PoolConfig simulation must contain only the creator and temporary PoolConfig signers and no additional writable accounts.';
  }
  return null;
}

function isAssociatedTokenCreate(
  instruction: Transaction['instructions'][number],
  creator: PublicKey,
  baseMint: PublicKey,
  wrappedSolAta: PublicKey,
  baseAta: PublicKey,
): boolean {
  if (
    !instruction.programId.equals(ASSOCIATED_TOKEN_PROGRAM_ID)
    || instruction.data.length !== 1
    || instruction.data[0] !== 1
    || instruction.keys.length !== 6
  ) return false;
  const [payer, ata, owner, mint, systemProgram, tokenProgram] = instruction.keys;
  return payer.pubkey.equals(creator)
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
  if (instructions.length !== 8 || !isFixedComputeLimit(instructions[0])) {
    return 'Creator pool simulation accepts only the exact eight-instruction SDK pool-plus-first-buy sequence.';
  }

  const dbcInstructions = instructions
    .map((instruction, index) => ({ instruction, index }))
    .filter(({ instruction }) => instruction.programId.equals(DBC_PROGRAM));
  if (dbcInstructions.length !== 2) {
    return 'Creator pool simulation must contain exactly one DBC pool-initialization instruction and one DBC first-buy instruction.';
  }
  const initEntry = dbcInstructions.find(({ instruction }) => instruction.data.subarray(0, 8).equals(INITIALIZE_VIRTUAL_POOL_WITH_SPL_TOKEN));
  const swapEntry = dbcInstructions.find(({ instruction }) => instruction.data.subarray(0, 8).equals(SWAP));
  if (!initEntry || !swapEntry || initEntry.index !== 1 || swapEntry.index !== 6) {
    return 'Creator pool simulation must use the SDK SPL-token pool initialization followed by the first-buy swap in the exact SDK instruction order.';
  }

  const init = initEntry.instruction;
  const initKeys = init.keys;
  if (
    initKeys.length !== 16
    || init.data.length < 9
    || init.data.length > 1_100
    || initKeys[0].pubkey.equals(PublicKey.default)
    || !initKeys[1].pubkey.equals(POOL_AUTHORITY)
    || !initKeys[2].pubkey.equals(creator)
    || !initKeys[4].pubkey.equals(NATIVE_MINT)
    || !initKeys[5].pubkey.equals(deriveDbcPoolAddress(NATIVE_MINT, initKeys[3].pubkey, initKeys[0].pubkey))
    || !initKeys[6].pubkey.equals(deriveDbcTokenVaultAddress(initKeys[5].pubkey, initKeys[3].pubkey))
    || !initKeys[7].pubkey.equals(deriveDbcTokenVaultAddress(initKeys[5].pubkey, NATIVE_MINT))
    || !initKeys[8].pubkey.equals(PublicKey.findProgramAddressSync(
      [Buffer.from('metadata'), METAPLEX_PROGRAM.toBuffer(), initKeys[3].pubkey.toBuffer()],
      METAPLEX_PROGRAM,
    )[0])
    || !initKeys[9].pubkey.equals(METAPLEX_PROGRAM)
    || !initKeys[10].pubkey.equals(creator)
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

  if (!hasExactTransactionPrivileges(
    transaction,
    [creator, mint],
    [creator, mint, pool, baseVault, quoteVault, initKeys[8].pubkey, wrappedSolAta, baseAta],
  )) {
    return 'Creator pool simulation contains an unexpected signer or writable account outside the SDK launch account set.';
  }

  const swap = swapEntry.instruction;
  const swapKeys = swap.keys;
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
    || !swapKeys[10].pubkey.equals(TOKEN_PROGRAM_ID)
    || !swapKeys[11].pubkey.equals(TOKEN_PROGRAM_ID)
    || !swapKeys[12].pubkey.equals(DBC_PROGRAM)
    || !swapKeys[13].pubkey.equals(EVENT_AUTHORITY)
    || !swapKeys[14].pubkey.equals(DBC_PROGRAM)
    || !swapKeys[15].pubkey.equals(SYSVAR_INSTRUCTIONS_PUBKEY)
  ) {
    return 'Creator first-buy accounts must use the matching creator ATAs, DBC pool, vaults, WSOL mint and instruction sysvar.';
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
    || !isAssociatedTokenCreate(instructions[2], creator, mint, wrappedSolAta, baseAta)
    || !instructions[2].keys[1].pubkey.equals(wrappedSolAta)
    || !isAssociatedTokenCreate(instructions[3], creator, mint, wrappedSolAta, baseAta)
    || !instructions[3].keys[1].pubkey.equals(baseAta)
    || !instructions[4].programId.equals(SystemProgram.programId)
    || !instructions[5].programId.equals(TOKEN_PROGRAM_ID)
    || !instructions[6].programId.equals(DBC_PROGRAM)
    || !instructions[7].programId.equals(TOKEN_PROGRAM_ID)
    || associatedInstructions.length !== 2
    || associatedInstructions.some((ix) => !isAssociatedTokenCreate(ix, creator, mint, wrappedSolAta, baseAta))
    || systemInstructions.length !== 1
    || systemInstructions[0] !== instructions[4]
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
    transferIndex !== 4
    || syncIndex !== 5
    || swapEntry.index !== 6
    || closeIndex !== 7
  ) {
    return 'Creator pool simulation instructions are not ordered as the SDK launch builder requires.';
  }
  return null;
}

function validateCreatorPoolCreationNoBuy(transaction: Transaction, creator: PublicKey): string | null {
  const instructions = transaction.instructions;
  if (instructions.length !== 2 || !isFixedComputeLimit(instructions[0])) {
    return 'Creator pool simulation accepts only the fixed compute limit followed by one no-purchase DBC pool initialization.';
  }
  const init = instructions[1];
  const initKeys = init.keys;
  if (
    !init.programId.equals(DBC_PROGRAM)
    || !init.data.subarray(0, 8).equals(INITIALIZE_VIRTUAL_POOL_WITH_SPL_TOKEN)
    || init.data.length < 9
    || init.data.length > 1_100
    || initKeys.length !== 16
    || initKeys[0].pubkey.equals(PublicKey.default)
    || !initKeys[1].pubkey.equals(POOL_AUTHORITY)
    || !initKeys[2].pubkey.equals(creator)
    || !initKeys[4].pubkey.equals(NATIVE_MINT)
    || !initKeys[5].pubkey.equals(deriveDbcPoolAddress(NATIVE_MINT, initKeys[3].pubkey, initKeys[0].pubkey))
    || !initKeys[6].pubkey.equals(deriveDbcTokenVaultAddress(initKeys[5].pubkey, initKeys[3].pubkey))
    || !initKeys[7].pubkey.equals(deriveDbcTokenVaultAddress(initKeys[5].pubkey, NATIVE_MINT))
    || !initKeys[8].pubkey.equals(PublicKey.findProgramAddressSync(
      [Buffer.from('metadata'), METAPLEX_PROGRAM.toBuffer(), initKeys[3].pubkey.toBuffer()],
      METAPLEX_PROGRAM,
    )[0])
    || !initKeys[9].pubkey.equals(METAPLEX_PROGRAM)
    || !initKeys[10].pubkey.equals(creator)
    || !initKeys[11].pubkey.equals(TOKEN_PROGRAM_ID)
    || !initKeys[12].pubkey.equals(TOKEN_PROGRAM_ID)
    || !initKeys[13].pubkey.equals(SystemProgram.programId)
    || !initKeys[14].pubkey.equals(EVENT_AUTHORITY)
    || !initKeys[15].pubkey.equals(DBC_PROGRAM)
  ) {
    return 'Creator pool initialization accounts do not match the SDK-derived pool, vaults, metadata PDA, creator, WSOL mint and Meteora program.';
  }
  if (!hasExactTransactionPrivileges(
    transaction,
    [creator, initKeys[3].pubkey],
    [creator, initKeys[3].pubkey, initKeys[5].pubkey, initKeys[6].pubkey, initKeys[7].pubkey, initKeys[8].pubkey],
  )) {
    return 'Creator no-purchase pool transaction contains an unexpected signer or writable account.';
  }
  return null;
}

export function validateCreatorLaunchSimulationTransaction(
  encoded: unknown,
  partnerFeeClaimer: string,
  dbcProgramId: string,
): string | null {
  const transaction = decodeBoundedTransaction(encoded);
  if (!transaction?.feePayer) {
    return 'Only a bounded serialized legacy Solana creator-launch transaction can be simulated.';
  }
  if (!transaction.instructions[0] || !isFixedComputeLimit(transaction.instructions[0])) {
    return 'Creator-launch simulation requires the fixed 1,000,000-unit compute limit and rejects priority fees.';
  }
  if (
    partnerFeeClaimer !== WELP_PARTNER_FEE_CLAIMER.toBase58()
    || dbcProgramId !== DBC_PROGRAM.toBase58()
  ) {
    return 'Creator-launch RPC policy does not match the pinned WELP Mainnet protocol addresses.';
  }

  const creator = transaction.feePayer;
  const dbcInstructions = transaction.instructions.filter((ix) => ix.programId.equals(DBC_PROGRAM));
  if (
    dbcInstructions.length === 1
    && dbcInstructions[0].data.subarray(0, 8).equals(CREATE_CONFIG2)
  ) {
    return validateCreatorConfigSimulation(transaction, creator);
  }
  if (
    dbcInstructions.length === 1
    && dbcInstructions[0].data.subarray(0, 8).equals(INITIALIZE_VIRTUAL_POOL_WITH_SPL_TOKEN)
  ) {
    return validateCreatorPoolCreationNoBuy(transaction, creator);
  }
  if (
    dbcInstructions.length === 2
    && dbcInstructions.some((ix) => ix.data.subarray(0, 8).equals(INITIALIZE_VIRTUAL_POOL_WITH_SPL_TOKEN))
    && dbcInstructions.some((ix) => ix.data.subarray(0, 8).equals(SWAP))
  ) {
    return validateCreatorPoolSimulation(transaction, creator);
  }
  return 'Creator-launch simulation accepts only a WELP create_config2, DBC pool creation without a purchase, or the exact SDK pool-plus-optional-first-buy transaction.';
}
