import assert from 'node:assert/strict';
import test from 'node:test';
import { Buffer } from 'node:buffer';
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
  NATIVE_MINT,
  TOKEN_PROGRAM_ID,
  createAssociatedTokenAccountIdempotentInstruction,
  createCloseAccountInstruction,
  createSyncNativeInstruction,
  getAssociatedTokenAddressSync,
} from '@solana/spl-token';
import {
  inspectMainnetDbcTradeTransaction,
  validateMainnetDbcTradeAgainstVerifiedPool,
  validateMainnetDbcTradeRpcRequest,
} from '../lib/server/mainnet-dbc-trade-rpc-policy.ts';

const DBC_PROGRAM_ID = new PublicKey('dbcij3LWUppWqq96dh6gJWwBifmcGfLSB5D4DuSMaqN');
const SWAP2_DISCRIMINATOR = Buffer.from([65, 75, 63, 76, 235, 91, 91, 136]);
const poolAuthority = PublicKey.findProgramAddressSync(
  [Buffer.from('pool_authority')],
  DBC_PROGRAM_ID,
)[0];
const eventAuthority = PublicKey.findProgramAddressSync(
  [Buffer.from('__event_authority')],
  DBC_PROGRAM_ID,
)[0];

function createSwap(side) {
  const payer = Keypair.generate();
  const config = Keypair.generate().publicKey;
  const pool = Keypair.generate().publicKey;
  const baseMint = Keypair.generate().publicKey;
  const baseVault = Keypair.generate().publicKey;
  const quoteVault = Keypair.generate().publicKey;
  const wsolAta = getAssociatedTokenAddressSync(NATIVE_MINT, payer.publicKey, false, TOKEN_PROGRAM_ID);
  const baseAta = getAssociatedTokenAddressSync(baseMint, payer.publicKey, false, TOKEN_PROGRAM_ID);
  const amountIn = 100_000_000n;
  const minimumOut = 50_000n;

  const swapData = Buffer.alloc(25);
  SWAP2_DISCRIMINATOR.copy(swapData, 0);
  swapData.writeBigUInt64LE(amountIn, 8);
  swapData.writeBigUInt64LE(minimumOut, 16);
  swapData[24] = 0;

  const swapKeys = [
    { pubkey: poolAuthority, isSigner: false, isWritable: false },
    { pubkey: config, isSigner: false, isWritable: false },
    { pubkey: pool, isSigner: false, isWritable: true },
    { pubkey: side === 'buy' ? wsolAta : baseAta, isSigner: false, isWritable: true },
    { pubkey: side === 'buy' ? baseAta : wsolAta, isSigner: false, isWritable: true },
    { pubkey: baseVault, isSigner: false, isWritable: true },
    { pubkey: quoteVault, isSigner: false, isWritable: true },
    { pubkey: baseMint, isSigner: false, isWritable: false },
    { pubkey: NATIVE_MINT, isSigner: false, isWritable: false },
    { pubkey: payer.publicKey, isSigner: true, isWritable: true },
    { pubkey: TOKEN_PROGRAM_ID, isSigner: false, isWritable: false },
    { pubkey: TOKEN_PROGRAM_ID, isSigner: false, isWritable: false },
    { pubkey: DBC_PROGRAM_ID, isSigner: false, isWritable: false },
    { pubkey: eventAuthority, isSigner: false, isWritable: false },
    { pubkey: DBC_PROGRAM_ID, isSigner: false, isWritable: false },
    { pubkey: SYSVAR_INSTRUCTIONS_PUBKEY, isSigner: false, isWritable: false },
  ];
  const swapInstruction = new TransactionInstruction({
    programId: DBC_PROGRAM_ID,
    keys: swapKeys,
    data: swapData,
  });

  const tx = new Transaction();
  tx.add(ComputeBudgetProgram.setComputeUnitLimit({ units: 800_000 }));
  tx.add(createAssociatedTokenAccountIdempotentInstruction(
    payer.publicKey, wsolAta, payer.publicKey, NATIVE_MINT, TOKEN_PROGRAM_ID,
  ));
  if (side === 'buy') {
    tx.add(createAssociatedTokenAccountIdempotentInstruction(
      payer.publicKey, baseAta, payer.publicKey, baseMint, TOKEN_PROGRAM_ID,
    ));
    tx.add(SystemProgram.transfer({
      fromPubkey: payer.publicKey,
      toPubkey: wsolAta,
      lamports: Number(amountIn),
    }));
    tx.add(createSyncNativeInstruction(wsolAta, TOKEN_PROGRAM_ID));
  }
  tx.add(swapInstruction);
  tx.add(createCloseAccountInstruction(wsolAta, payer.publicKey, payer.publicKey, [], TOKEN_PROGRAM_ID));
  tx.feePayer = payer.publicKey;
  tx.recentBlockhash = Keypair.generate().publicKey.toBase58();

  const poolInfo = {
    poolAddress: pool.toBase58(),
    configAddress: config.toBase58(),
    baseMint: baseMint.toBase58(),
    baseVault: baseVault.toBase58(),
    quoteVault: quoteVault.toBase58(),
    poolKind: 'virtual',
    poolType: 'spl',
    migrated: false,
    hasSwap: true,
    creator: payer.publicKey.toBase58(),
    expectedCreator: payer.publicKey.toBase58(),
    quoteMint: NATIVE_MINT.toBase58(),
    partnerFeeClaimer: 'Dj3VK38zpxx1uhbt8DjuWGuSvt14aSfJGR9yQfNxRscr',
    expectedPartnerFeeClaimer: 'Dj3VK38zpxx1uhbt8DjuWGuSvt14aSfJGR9yQfNxRscr',
  };

  const encode = (signed = false) => {
    if (signed) tx.partialSign(payer);
    return tx.serialize({ requireAllSignatures: signed, verifySignatures: signed }).toString('base64');
  };

  return { tx, payer, poolInfo, encode, amountIn: amountIn.toString(), minimumOut: minimumOut.toString() };
}

function rpcOptions() {
  return { encoding: 'base64', commitment: 'confirmed', sigVerify: false, replaceRecentBlockhash: false };
}

test('the Mainnet trade proxy recognizes the exact Meteora DBC ExactIn buy transaction', () => {
  const draft = createSwap('buy');
  const params = [draft.encode(), rpcOptions()];
  const inspected = inspectMainnetDbcTradeTransaction('simulateTransaction', params);
  assert.equal(inspected.ok, true);
  if (!inspected.ok) return;
  assert.equal(inspected.intent.side, 'buy');
  assert.equal(inspected.intent.payerAddress, draft.payer.publicKey.toBase58());
  assert.equal(inspected.intent.poolAddress, draft.poolInfo.poolAddress);
  assert.equal(inspected.intent.amountInRaw, draft.amountIn);
  assert.equal(inspected.intent.minimumAmountOutRaw, draft.minimumOut);
  assert.equal(validateMainnetDbcTradeRpcRequest('simulateTransaction', params), null);
});

test('the Mainnet trade proxy recognizes the exact Meteora DBC ExactIn sell transaction', () => {
  const draft = createSwap('sell');
  const params = [draft.encode(), rpcOptions()];
  const inspected = inspectMainnetDbcTradeTransaction('simulateTransaction', params);
  assert.equal(inspected.ok, true);
  if (!inspected.ok) return;
  assert.equal(inspected.intent.side, 'sell');
  assert.equal(inspected.intent.payerAddress, draft.payer.publicKey.toBase58());
  assert.equal(inspected.intent.poolAddress, draft.poolInfo.poolAddress);
  assert.equal(validateMainnetDbcTradeRpcRequest('simulateTransaction', params), null);
});

test('broadcast accepts only a fully wallet-signed transaction and safe preflight options', () => {
  const draft = createSwap('buy');
  const unsignedParams = [draft.encode(), {
    encoding: 'base64',
    skipPreflight: false,
    preflightCommitment: 'confirmed',
    maxRetries: 3,
  }];
  assert.match(
    validateMainnetDbcTradeRpcRequest('sendTransaction', unsignedParams) ?? '',
    /fully signed trade transaction/,
  );

  const signedParams = [draft.encode(true), unsignedParams[1]];
  assert.equal(validateMainnetDbcTradeRpcRequest('sendTransaction', signedParams), null);
  assert.equal(inspectMainnetDbcTradeTransaction('sendTransaction', signedParams).ok, true);
  assert.match(
    validateMainnetDbcTradeRpcRequest('sendTransaction', [signedParams[0], {
      ...unsignedParams[1],
      skipPreflight: true,
    }]) ?? '',
    /confirmed preflight/,
  );
});

test('the transaction validator rejects unrelated transfers and unknown RPC methods', () => {
  const draft = createSwap('buy');
  const unrelated = Keypair.generate().publicKey;
  draft.tx.instructions.splice(2, 0, SystemProgram.transfer({
    fromPubkey: draft.payer.publicKey,
    toPubkey: unrelated,
    lamports: 1,
  }));
  const params = [draft.encode(), rpcOptions()];
  assert.equal(inspectMainnetDbcTradeTransaction('simulateTransaction', params).ok, false);
  assert.match(validateMainnetDbcTradeRpcRequest('requestAirdrop', [] ) ?? '', /not enabled/);
  assert.match(validateMainnetDbcTradeRpcRequest('sendTransaction', [
    draft.encode(),
    { encoding: 'base64', skipPreflight: false, preflightCommitment: 'confirmed', maxRetries: 3 },
  ]) ?? '', /fully signed/);
});

test('a WELP swap must match every live decoded pool account and verified launch invariant', () => {
  const draft = createSwap('buy');
  const inspected = inspectMainnetDbcTradeTransaction('simulateTransaction', [draft.encode(), rpcOptions()]);
  assert.equal(inspected.ok, true);
  if (!inspected.ok) return;
  assert.equal(validateMainnetDbcTradeAgainstVerifiedPool(inspected.intent, draft.poolInfo), null);

  assert.match(
    validateMainnetDbcTradeAgainstVerifiedPool(inspected.intent, {
      ...draft.poolInfo,
      quoteVault: Keypair.generate().publicKey.toBase58(),
    }) ?? '',
    /do not match/,
  );
  assert.match(
    validateMainnetDbcTradeAgainstVerifiedPool(inspected.intent, {
      ...draft.poolInfo,
      migrated: true,
    }) ?? '',
    /Only active/,
  );
});

test('the trade RPC bounds account reads and refuses write methods outside the reviewed swap path', () => {
  assert.equal(validateMainnetDbcTradeRpcRequest('getAccountInfo', [
    Keypair.generate().publicKey.toBase58(),
    { commitment: 'confirmed', encoding: 'base64' },
  ]), null);
  assert.match(validateMainnetDbcTradeRpcRequest('getMultipleAccounts', [
    ['not-a-public-key'],
    { commitment: 'confirmed', encoding: 'base64' },
  ]) ?? '', /unique valid Solana public keys/);
  assert.match(validateMainnetDbcTradeRpcRequest('sendRawTransaction', ['AA==']) ?? '', /not enabled/);
});
