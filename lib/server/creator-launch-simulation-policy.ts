import { Buffer } from 'node:buffer';
import {
  ComputeBudgetProgram,
  PublicKey,
  SystemProgram,
  Transaction,
} from '@solana/web3.js';
import {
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

function validateCreatorPoolSimulation(transaction: Transaction, creator: PublicKey): string | null {
  const instructions = transaction.instructions;
  if (instructions.length !== 2 || !isFixedComputeLimit(instructions[0])) {
    return 'Creator pool simulation accepts only the fixed compute limit followed by one no-purchase DBC pool initialization.';
  }

  const dbcInstructions = instructions
    .map((instruction, index) => ({ instruction, index }))
    .filter(({ instruction }) => instruction.programId.equals(DBC_PROGRAM));
  if (dbcInstructions.length !== 1) {
    return 'Creator pool simulation must contain exactly one DBC pool-initialization instruction and no swap instruction.';
  }
  const initEntry = dbcInstructions[0];
  if (
    initEntry.index !== 1
    || !initEntry.instruction.data.subarray(0, 8).equals(INITIALIZE_VIRTUAL_POOL_WITH_SPL_TOKEN)
  ) {
    return 'Creator pool simulation accepts only the SDK SPL-token pool initialization with no bundled purchase.';
  }

  const initKeys = initEntry.instruction.keys;
  if (
    initKeys.length !== 16
    || initEntry.instruction.data.length < 9
    || initEntry.instruction.data.length > 1_100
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

  const config = initKeys[0].pubkey;
  const mint = initKeys[3].pubkey;
  const pool = initKeys[5].pubkey;
  const baseVault = initKeys[6].pubkey;
  const quoteVault = initKeys[7].pubkey;
  const metadata = initKeys[8].pubkey;
  if (!hasExactTransactionPrivileges(
    transaction,
    [creator, mint],
    [creator, mint, pool, baseVault, quoteVault, metadata],
  )) {
    return 'Creator pool transaction contains an unexpected signer or writable account outside the no-purchase SDK pool-create account set.';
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
    return validateCreatorPoolSimulation(transaction, creator);
  }
  return 'Creator-launch simulation accepts only a WELP create_config2 or no-purchase SPL pool-creation transaction.';
}
