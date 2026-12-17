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
import { validateCreatorLaunchRpcRequest } from '../lib/server/creator-launch-rpc-policy.ts';

const PARTNER = new PublicKey('Dj3VK38zpxx1uhbt8DjuWGuSvt14aSfJGR9yQfNxRscr');
const DBC_PROGRAM = new PublicKey('dbcij3LWUppWqq96dh6gJWwBifmcgFLSB5D4DuSMaqN');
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

function encode(transaction) {
  return transaction.serialize({
    requireAllSignatures: false,
    verifySignatures: false,
  }).toString('base64');
}

function instruction(programId, keys, data) {
  return new TransactionInstruction({ programId, keys, data });
}

function makeConfigSimulation({ wrongFeeClaimer = false, writableFeeClaimer = false, signCreator = false } = {}) {
  const config = Keypair.generate();
  const tx = new Transaction({
    feePayer: CREATOR.publicKey,
    recentBlockhash: SystemProgram.programId.toBase58(),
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
  if (signCreator) tx.partialSign(CREATOR);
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
  referralSentinel = DBC_PROGRAM,
  wrongMintMetadata = false,
  writableSwapConfig = false,
  extraProgramSigner = false,
  signCreator = false,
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
    recentBlockhash: SystemProgram.programId.toBase58(),
  });
  tx.add(
    ComputeBudgetProgram.setComputeUnitLimit({ units: 1_000_000 }),
    initialize,
  );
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
  if (signCreator) tx.partialSign(CREATOR);
  return tx;
}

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

test('creator pool simulation accepts SDK pool plus first buy with a new WSOL ATA', () => {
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

const BROADCAST_OPTIONS = {
  encoding: 'base64',
  preflightCommitment: 'confirmed',
  maxRetries: 3,
};

function encodeFullySigned(transaction) {
  return transaction.serialize().toString('base64');
}

test('creator PoolConfig broadcast accepts only a fully signed exact SDK transaction', () => {
  const tx = makeConfigSimulation({ signCreator: true });
  assert.equal(validate('sendTransaction', [encodeFullySigned(tx), BROADCAST_OPTIONS]), null);
});

test('creator pool first-buy broadcast accepts only a fully signed exact SDK transaction', () => {
  const tx = makePoolSimulation({ signCreator: true });
  assert.equal(validate('sendTransaction', [encodeFullySigned(tx), BROADCAST_OPTIONS]), null);
});

test('creator broadcast rejects a missing creator signature', () => {
  const tx = makeConfigSimulation();
  assert.match(
    validate('sendTransaction', [encode(tx), BROADCAST_OPTIONS]),
    /every expected creator and temporary-account signature/,
  );
});

test('creator broadcast rejects a tampered signature', () => {
  const tx = makeConfigSimulation({ signCreator: true });
  const creatorSignature = tx.signatures.find((entry) => entry.publicKey.equals(CREATOR.publicKey));
  creatorSignature.signature[0] ^= 1;
  assert.match(
    validate('sendTransaction', [encode(tx), BROADCAST_OPTIONS]),
    /every expected creator and temporary-account signature/,
  );
});

test('creator broadcast rejects altered preflight, retry or encoding options', () => {
  const tx = makeConfigSimulation({ signCreator: true });
  const encoded = encodeFullySigned(tx);
  assert.match(validate('sendTransaction', [encoded, { ...BROADCAST_OPTIONS, skipPreflight: true }]), /options must use base64/);
  assert.match(validate('sendTransaction', [encoded, { ...BROADCAST_OPTIONS, maxRetries: 4 }]), /options must use base64/);
  assert.match(validate('sendTransaction', [encoded, { ...BROADCAST_OPTIONS, preflightCommitment: 'processed' }]), /options must use base64/);
  assert.match(validate('sendTransaction', [encoded, { ...BROADCAST_OPTIONS, encoding: 'jsonParsed' }]), /options must use base64/);
  assert.match(validate('sendTransaction', [encoded, { ...BROADCAST_OPTIONS, extra: true }]), /options must use base64/);
});

test('creator broadcast rejects unsupported methods and malformed transactions', () => {
  const tx = makeConfigSimulation({ signCreator: true });
  assert.match(validate('sendTransaction', [encodeFullySigned(tx)]), /one bounded, canonical base64 signed transaction/);
  assert.match(validate('sendTransaction', [encodeFullySigned(tx), BROADCAST_OPTIONS, {}]), /one bounded, canonical base64 signed transaction/);
  assert.match(validate('sendRawTransaction', [encodeFullySigned(tx), BROADCAST_OPTIONS]), /not enabled/);
  assert.match(validate('requestAirdrop', [CREATOR.publicKey.toBase58(), 1]), /not enabled/);
});

test('creator RPC route stays same-origin and broadcast-disabled', () => {
  const route = readFileSync(new URL('../app/api/creator-launch/rpc/route.ts', import.meta.url), 'utf8');
  const simulationPolicy = readFileSync(new URL('../lib/server/creator-launch-simulation-policy.ts', import.meta.url), 'utf8');
  assert.match(route, /isSameOrigin/);
  assert.match(route, /validateCreatorLaunchRpcRequest/);
  assert.match(route, /PARTNER_FEE_CLAIMER/);
  assert.match(route, /launchpadRpc<unknown>\(body.method, body.params, 20_000\)/);
  assert.match(simulationPolicy, /verifySignatures\(true\)/);
  assert.match(route, /METEORA_DBC_PROGRAM_ID/);
  assert.match(route, /isHeliusCredentialConfigured/);
  assert.match(route, /server-side Helius Mainnet RPC credential is not configured/);
  assert.doesNotMatch(route, /sendTransaction|sendRawTransaction|requestAirdrop/);
  assert.match(simulationPolicy, /deriveDbcPoolAddress/);
  assert.match(simulationPolicy, /validateCreatorPoolSimulation/);
  assert.match(simulationPolicy, /validateCreatorConfigSimulation/);
  assert.match(simulationPolicy, /hasExactTransactionPrivileges/);
});
