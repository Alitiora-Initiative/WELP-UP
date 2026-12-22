import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  ComputeBudgetProgram,
  Keypair,
  PublicKey,
  SystemProgram,
  SYSVAR_INSTRUCTIONS_PUBKEY,
  Transaction,
  TransactionInstruction,
} from '@solana/web3.js';
import {
  ASSOCIATED_TOKEN_PROGRAM_ID,
  createAssociatedTokenAccountIdempotentInstruction,
  createCloseAccountInstruction,
  createSyncNativeInstruction,
  getAssociatedTokenAddressSync,
  NATIVE_MINT,
  TOKEN_PROGRAM_ID,
} from '@solana/spl-token';
import {
  deriveDbcPoolAddress,
  deriveDbcTokenVaultAddress,
} from '@meteora-ag/dynamic-bonding-curve-sdk';
import { validateCreatorLaunchBroadcastRequest, validateCreatorLaunchRpcRequest } from '../lib/server/creator-launch-rpc-policy.ts';
import { METEORA_DBC_PROGRAM_ID } from '../src/config/launchpad.ts';

const PARTNER = new PublicKey('Dj3VK38zpxx1uhbt8DjuWGuSvt14aSfJGR9yQfNxRscr');
const DBC_PROGRAM = new PublicKey(METEORA_DBC_PROGRAM_ID);
const POOL_AUTHORITY = new PublicKey('FhVo3mqL8PW5pH5U2CN4XE33DokiyZnUwuGpH2hmHLuM');
const METAPLEX_PROGRAM = new PublicKey('metaqbxxUerdq28cj1RbAWkYQm3ybzjb6a8bt518x1s');
const EVENT_AUTHORITY = PublicKey.findProgramAddressSync(
  [Buffer.from('__event_authority')],
  DBC_PROGRAM,
)[0];
const CREATE_CONFIG2 = Buffer.from([9, 202, 24, 203, 143, 212, 252, 81]);
const INITIALIZE_POOL = Buffer.from([140, 85, 215, 176, 102, 54, 104, 79]);
const SWAP = Buffer.from([248, 198, 158, 145, 225, 117, 135, 200]);
const CREATOR = Keypair.generate();

function validate(method, params) {
  return validateCreatorLaunchRpcRequest(
    method,
    params,
    PARTNER.toBase58(),
    DBC_PROGRAM.toBase58(),
  );
}

function validateBroadcast(transaction, options = {
  encoding: 'base64',
  preflightCommitment: 'confirmed',
  maxRetries: 3,
}) {
  return validateCreatorLaunchBroadcastRequest(
    [encode(transaction), options],
    PARTNER.toBase58(),
    DBC_PROGRAM.toBase58(),
  );
}

function encode(transaction) {
  return transaction.serialize({
    requireAllSignatures: false,
    verifySignatures: false,
  }).toString('base64');
}

function instruction(programId, keys, data) {
  return new TransactionInstruction({ programId, keys, data });
}

function makeConfigSimulation({ wrongFeeClaimer = false, writableFeeClaimer = false } = {}) {
  const config = Keypair.generate();
  const tx = new Transaction({
    feePayer: CREATOR.publicKey,
    recentBlockhash: PARTNER.toBase58(),
  });
  tx.add(
    ComputeBudgetProgram.setComputeUnitLimit({ units: 1_000_000 }),
    instruction(DBC_PROGRAM, [
      { pubkey: config.publicKey, isSigner: true, isWritable: true },
      { pubkey: wrongFeeClaimer ? Keypair.generate().publicKey : PARTNER, isSigner: false, isWritable: writableFeeClaimer },
      { pubkey: CREATOR.publicKey, isSigner: false, isWritable: false },
      { pubkey: NATIVE_MINT, isSigner: false, isWritable: false },
      { pubkey: CREATOR.publicKey, isSigner: true, isWritable: true },
      { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
      { pubkey: EVENT_AUTHORITY, isSigner: false, isWritable: false },
      { pubkey: DBC_PROGRAM, isSigner: false, isWritable: false },
    ], Buffer.concat([CREATE_CONFIG2, Buffer.alloc(32, 3), Buffer.from([0])])),
  );
  tx.partialSign(config);
  return tx;
}

function deriveMintMetadata(mint) {
  return PublicKey.findProgramAddressSync(
    [Buffer.from('metadata'), METAPLEX_PROGRAM.toBuffer(), mint.toBuffer()],
    METAPLEX_PROGRAM,
  )[0];
}

function makePoolSimulation({
  includeWrappedSolAta = true,
  includeFirstBuy = true,
  referralSentinel = DBC_PROGRAM,
  wrongMintMetadata = false,
  writableSwapConfig = false,
  extraProgramSigner = false,
} = {}) {
  const mint = Keypair.generate();
  const config = Keypair.generate().publicKey;
  const pool = deriveDbcPoolAddress(NATIVE_MINT, mint.publicKey, config);
  const baseVault = deriveDbcTokenVaultAddress(pool, mint.publicKey);
  const quoteVault = deriveDbcTokenVaultAddress(pool, NATIVE_MINT);
  const wrappedSolAta = getAssociatedTokenAddressSync(NATIVE_MINT, CREATOR.publicKey, true, TOKEN_PROGRAM_ID);
  const baseAta = getAssociatedTokenAddressSync(mint.publicKey, CREATOR.publicKey, true, TOKEN_PROGRAM_ID);
  const amountIn = 25_000_000n;

  const initialize = instruction(DBC_PROGRAM, [
    { pubkey: config, isSigner: false, isWritable: false },
    { pubkey: POOL_AUTHORITY, isSigner: false, isWritable: false },
    { pubkey: CREATOR.publicKey, isSigner: true, isWritable: false },
    { pubkey: mint.publicKey, isSigner: true, isWritable: true },
    { pubkey: NATIVE_MINT, isSigner: false, isWritable: false },
    { pubkey: pool, isSigner: false, isWritable: true },
    { pubkey: baseVault, isSigner: false, isWritable: true },
    { pubkey: quoteVault, isSigner: false, isWritable: true },
    { pubkey: wrongMintMetadata ? Keypair.generate().publicKey : deriveMintMetadata(mint.publicKey), isSigner: false, isWritable: true },
    { pubkey: METAPLEX_PROGRAM, isSigner: false, isWritable: false },
    { pubkey: CREATOR.publicKey, isSigner: true, isWritable: true },
    { pubkey: TOKEN_PROGRAM_ID, isSigner: false, isWritable: false },
    { pubkey: TOKEN_PROGRAM_ID, isSigner: false, isWritable: false },
    { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
    { pubkey: EVENT_AUTHORITY, isSigner: false, isWritable: false },
    { pubkey: DBC_PROGRAM, isSigner: false, isWritable: false },
  ], Buffer.concat([INITIALIZE_POOL, Buffer.alloc(1, 1)]));

  const swapData = Buffer.alloc(24);
  SWAP.copy(swapData, 0);
  swapData.writeBigUInt64LE(amountIn, 8);
  swapData.writeBigUInt64LE(1n, 16);
  const swap = instruction(DBC_PROGRAM, [
    { pubkey: POOL_AUTHORITY, isSigner: false, isWritable: false },
    { pubkey: config, isSigner: false, isWritable: writableSwapConfig },
    { pubkey: pool, isSigner: false, isWritable: true },
    { pubkey: wrappedSolAta, isSigner: false, isWritable: true },
    { pubkey: baseAta, isSigner: false, isWritable: true },
    { pubkey: baseVault, isSigner: false, isWritable: true },
    { pubkey: quoteVault, isSigner: false, isWritable: true },
    { pubkey: mint.publicKey, isSigner: false, isWritable: false },
    { pubkey: NATIVE_MINT, isSigner: false, isWritable: false },
    { pubkey: CREATOR.publicKey, isSigner: true, isWritable: true },
    { pubkey: TOKEN_PROGRAM_ID, isSigner: false, isWritable: false },
    { pubkey: TOKEN_PROGRAM_ID, isSigner: false, isWritable: false },
    { pubkey: referralSentinel, isSigner: false, isWritable: false },
    { pubkey: EVENT_AUTHORITY, isSigner: false, isWritable: false },
    { pubkey: DBC_PROGRAM, isSigner: extraProgramSigner, isWritable: false },
    { pubkey: SYSVAR_INSTRUCTIONS_PUBKEY, isSigner: false, isWritable: false },
  ], swapData);

  const tx = new Transaction({
    feePayer: CREATOR.publicKey,
    recentBlockhash: PARTNER.toBase58(),
  });
  tx.add(
    ComputeBudgetProgram.setComputeUnitLimit({ units: 1_000_000 }),
    initialize,
  );
  if (!includeFirstBuy) {
    tx.partialSign(mint);
    return tx;
  }
  if (includeWrappedSolAta) {
    tx.add(createAssociatedTokenAccountIdempotentInstruction(
      CREATOR.publicKey,
      wrappedSolAta,
      CREATOR.publicKey,
      NATIVE_MINT,
      TOKEN_PROGRAM_ID,
      ASSOCIATED_TOKEN_PROGRAM_ID,
    ));
  }
  tx.add(
    createAssociatedTokenAccountIdempotentInstruction(
      CREATOR.publicKey,
      baseAta,
      CREATOR.publicKey,
      mint.publicKey,
      TOKEN_PROGRAM_ID,
      ASSOCIATED_TOKEN_PROGRAM_ID,
    ),
    SystemProgram.transfer({
      fromPubkey: CREATOR.publicKey,
      toPubkey: wrappedSolAta,
      lamports: Number(amountIn),
    }),
    createSyncNativeInstruction(wrappedSolAta, TOKEN_PROGRAM_ID),
    swap,
    createCloseAccountInstruction(wrappedSolAta, CREATOR.publicKey, CREATOR.publicKey, [], TOKEN_PROGRAM_ID),
  );
  tx.partialSign(mint);
  return tx;
}

test('creator launch simulation validator uses the canonical configured Meteora DBC program ID', () => {
  const policy = readFileSync(new URL('../lib/server/creator-launch-simulation-policy.ts', import.meta.url), 'utf8');
  assert.equal(DBC_PROGRAM.toBase58(), METEORA_DBC_PROGRAM_ID);
  assert.match(policy, /new PublicKey\(METEORA_DBC_PROGRAM_ID\)/);
  assert.doesNotMatch(policy, /dbcij3LWUppWqq96dh6gJWwBifmcgFLS/);
});

test('creator PoolConfig simulation accepts exact WELP create_config2 transaction shape', () => {
  const tx = makeConfigSimulation();
  assert.equal(validate('simulateTransaction', [encode(tx), {
    encoding: 'base64',
    commitment: 'confirmed',
    sigVerify: false,
    replaceRecentBlockhash: true,
  }]), null);
});

test('creator PoolConfig simulation rejects a different WELP fee-claimer account', () => {
  const tx = makeConfigSimulation({ wrongFeeClaimer: true });
  assert.match(validate('simulateTransaction', [encode(tx)]), /fee-claimer/);
});

test('creator PoolConfig simulation rejects a fee-claimer with writable privileges', () => {
  const tx = makeConfigSimulation({ writableFeeClaimer: true });
  assert.match(validate('simulateTransaction', [encode(tx)]), /no additional writable accounts/);
});

test('creator PoolConfig simulation rejects an unexpected instruction', () => {
  const tx = makeConfigSimulation();
  tx.add(SystemProgram.transfer({
    fromPubkey: CREATOR.publicKey,
    toPubkey: Keypair.generate().publicKey,
    lamports: 1,
  }));
  assert.match(validate('simulateTransaction', [encode(tx)]), /fixed compute limit followed by one create_config2/);
});

test('creator pool simulation accepts DBC pool creation when first buy is left blank', () => {
  const tx = makePoolSimulation({ includeFirstBuy: false });
  assert.equal(validate('simulateTransaction', [encode(tx), {
    encoding: 'base64',
    commitment: 'confirmed',
    sigVerify: false,
    replaceRecentBlockhash: true,
  }]), null);
});

test('creator pool simulation accepts the optional SDK pool plus first-buy transaction', () => {
  const tx = makePoolSimulation();
  assert.equal(validate('simulateTransaction', [encode(tx), {
    encoding: 'base64',
    commitment: 'confirmed',
    sigVerify: false,
    replaceRecentBlockhash: true,
  }]), null);
});

test('creator pool simulation rejects a missing idempotent WSOL ATA instruction', () => {
  const tx = makePoolSimulation({ includeWrappedSolAta: false });
  assert.match(validate('simulateTransaction', [encode(tx)]), /exact eight-instruction/);
});

test('creator pool simulation rejects an invalid referral sentinel', () => {
  const tx = makePoolSimulation({ referralSentinel: PublicKey.default });
  assert.match(validate('simulateTransaction', [encode(tx)]), /instruction sysvar/);
});

test('creator pool simulation rejects a non-derived Metaplex metadata PDA', () => {
  const tx = makePoolSimulation({ wrongMintMetadata: true });
  assert.match(validate('simulateTransaction', [encode(tx)]), /pool initialization accounts/);
});

test('creator pool simulation rejects an unexpected writable DBC config account', () => {
  const tx = makePoolSimulation({ writableSwapConfig: true });
  assert.match(validate('simulateTransaction', [encode(tx)]), /unexpected signer or writable account/);
});

test('creator pool simulation rejects an unexpected additional signer', () => {
  const tx = makePoolSimulation({ extraProgramSigner: true });
  assert.match(validate('simulateTransaction', [encode(tx)]), /unexpected signer or writable account/);
});

test('creator pool simulation rejects extra instructions outside the SDK bundle', () => {
  const tx = makePoolSimulation();
  tx.add(SystemProgram.transfer({
    fromPubkey: CREATOR.publicKey,
    toPubkey: Keypair.generate().publicKey,
    lamports: 1,
  }));
  assert.match(validate('simulateTransaction', [encode(tx)]), /exact eight-instruction/);
});

test('creator simulation rejects a different runtime protocol address', () => {
  const tx = makeConfigSimulation();
  assert.match(
    validateCreatorLaunchRpcRequest('simulateTransaction', [encode(tx)], Keypair.generate().publicKey.toBase58(), DBC_PROGRAM.toBase58()),
    /pinned WELP Mainnet protocol addresses/,
  );
});

test('creator broadcast accepts a fully signed exact create_config2 transaction', () => {
  const tx = makeConfigSimulation();
  tx.partialSign(CREATOR);
  assert.equal(validateBroadcast(tx), null);
});

test('creator broadcast accepts a fully signed exact atomic pool plus first-buy transaction', () => {
  const tx = makePoolSimulation();
  tx.partialSign(CREATOR);
  assert.equal(validateBroadcast(tx), null);
});

test('creator broadcast rejects transactions missing a required wallet signature', () => {
  const tx = makeConfigSimulation();
  assert.match(validateBroadcast(tx), /valid signatures for every required signer/);
});

test('creator broadcast rejects a modified or invalid signature', () => {
  const tx = makeConfigSimulation();
  tx.partialSign(CREATOR);
  tx.signatures[0].signature[0] ^= 0xff;
  assert.match(validateBroadcast(tx), /valid signatures for every required signer/);
});

test('creator broadcast rejects preflight bypass, extra retries and non-confirmed options', () => {
  const tx = makeConfigSimulation();
  tx.partialSign(CREATOR);
  assert.match(validateBroadcast(tx, {
    encoding: 'base64',
    skipPreflight: true,
    preflightCommitment: 'confirmed',
    maxRetries: 3,
  }), /preflight simulation enabled/);
  assert.match(validateBroadcast(tx, {
    encoding: 'base64',
    preflightCommitment: 'confirmed',
    maxRetries: 4,
  }), /maximum of three/);
  assert.match(validateBroadcast(tx, {
    encoding: 'base64',
    preflightCommitment: 'processed',
    maxRetries: 3,
  }), /confirmed preflight commitment/);
  assert.match(validateBroadcast(tx, {
    encoding: 'base58',
    preflightCommitment: 'confirmed',
    maxRetries: 3,
  }), /base64 transaction encoding/);
});

test('creator broadcast rejects unsupported programs and instructions', () => {
  const tx = new Transaction({
    feePayer: CREATOR.publicKey,
    recentBlockhash: PARTNER.toBase58(),
  });
  tx.add(ComputeBudgetProgram.setComputeUnitLimit({ units: 1_000_000 }));
  tx.add(SystemProgram.transfer({
    fromPubkey: CREATOR.publicKey,
    toPubkey: Keypair.generate().publicKey,
    lamports: 1,
  }));
  tx.partialSign(CREATOR);
  assert.match(validateBroadcast(tx), /exact WELP SDK instruction policy/);
});

test('creator RPC still rejects every transaction broadcast method', () => {
  const tx = makeConfigSimulation();
  assert.match(validate('sendTransaction', [encode(tx)]), /not enabled/);
  assert.match(validate('sendRawTransaction', [encode(tx)]), /not enabled/);
  assert.match(validate('requestAirdrop', [CREATOR.publicKey.toBase58(), 1]), /not enabled/);
});

test('creator RPC route stays same-origin and broadcast-disabled', () => {
  const route = readFileSync(new URL('../app/api/creator-launch/rpc/route.ts', import.meta.url), 'utf8');
  const simulationPolicy = readFileSync(new URL('../lib/server/creator-launch-simulation-policy.ts', import.meta.url), 'utf8');
  assert.match(route, /isSameOrigin/);
  assert.match(route, /validateCreatorLaunchRpcRequest/);
  assert.match(route, /PARTNER_FEE_CLAIMER/);
  assert.match(route, /METEORA_DBC_PROGRAM_ID/);
  assert.match(route, /isHeliusCredentialConfigured/);
  assert.match(route, /server-side Helius Mainnet RPC credential is not configured/);
  assert.match(route, /body.method === 'sendTransaction'/);
  assert.match(route, /validateCreatorLaunchBroadcastRequest/);
  assert.doesNotMatch(route, /sendRawTransaction|requestAirdrop/);
  assert.match(simulationPolicy, /deriveDbcPoolAddress/);
  assert.match(simulationPolicy, /validateCreatorPoolSimulation/);
  assert.match(simulationPolicy, /validateCreatorConfigSimulation/);
  assert.match(simulationPolicy, /hasExactTransactionPrivileges/);
});
