import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ComputeBudgetProgram,
  Keypair,
  PublicKey,
  SystemProgram,
  Transaction,
  TransactionInstruction,
} from '@solana/web3.js';
import {
  normalizeValidatedMainnetConfigRpcParams,
  validateMainnetConfigRpcRequest,
} from '../lib/server/mainnet-config-rpc-policy.ts';

const PARTNER = Keypair.generate();
const CONFIG = Keypair.generate();
const DBC_PROGRAM = new PublicKey('dbcij3LWUppWqq96dh6gJWwBifmcgFLSB5D4DuSMaqN');
const WRAPPED_SOL = new PublicKey('So11111111111111111111111111111111111111112');
const EVENT_AUTHORITY = PublicKey.findProgramAddressSync(
  [Buffer.from('__event_authority')],
  DBC_PROGRAM,
)[0];
const CREATE_CONFIG2 = Buffer.from([9, 202, 24, 203, 143, 212, 252, 81]);

function makeTransaction({ signedByPartner = false, mutateInstruction } = {}) {
  const createConfig = new TransactionInstruction({
    programId: DBC_PROGRAM,
    keys: [
      { pubkey: CONFIG.publicKey, isSigner: true, isWritable: true },
      { pubkey: PARTNER.publicKey, isSigner: false, isWritable: false },
      { pubkey: PARTNER.publicKey, isSigner: false, isWritable: false },
      { pubkey: WRAPPED_SOL, isSigner: false, isWritable: false },
      { pubkey: PARTNER.publicKey, isSigner: true, isWritable: true },
      { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
      { pubkey: EVENT_AUTHORITY, isSigner: false, isWritable: false },
      { pubkey: DBC_PROGRAM, isSigner: false, isWritable: false },
    ],
    data: Buffer.concat([CREATE_CONFIG2, Buffer.from([0])]),
  });
  const transaction = new Transaction({
    feePayer: PARTNER.publicKey,
    recentBlockhash: SystemProgram.programId.toBase58(),
  });
  transaction.add(
    ComputeBudgetProgram.setComputeUnitLimit({ units: 1_000_000 }),
    mutateInstruction ? mutateInstruction(createConfig) : createConfig,
  );
  transaction.partialSign(CONFIG);
  if (signedByPartner) transaction.partialSign(PARTNER);
  return transaction;
}

function encode(transaction) {
  return transaction.serialize({
    requireAllSignatures: false,
    verifySignatures: false,
  }).toString('base64');
}

function validate(method, params) {
  return validateMainnetConfigRpcRequest(
    method,
    params,
    PARTNER.publicKey.toBase58(),
    DBC_PROGRAM.toBase58(),
  );
}

test('only a partially signed exact create_config2 transaction can be simulated', () => {
  const transaction = makeTransaction();
  assert.equal(validate('simulateTransaction', [encode(transaction)]), null);
});

test('only a fully signed exact create_config2 transaction can be submitted', () => {
  const transaction = makeTransaction({ signedByPartner: true });
  assert.equal(validate('sendTransaction', [encode(transaction), {
    encoding: 'base64',
    skipPreflight: false,
    preflightCommitment: 'confirmed',
    maxRetries: 3,
  }]), null);
});

test('Wallet Standard send options without JSON-RPC fields are normalized safely by the relay', () => {
  const transaction = makeTransaction({ signedByPartner: true });
  const params = [encode(transaction), {
    preflightCommitment: 'confirmed',
    skipPreflight: false,
  }];

  // Wallet Standard has no JSON-RPC encoding option; some providers also
  // omit maxRetries. The server pins base64 and a bounded retry count.
  assert.equal(validate('sendTransaction', params), null);
  assert.equal(params[1].encoding, undefined);
  assert.equal(params[1].maxRetries, undefined);

  const upstream = normalizeValidatedMainnetConfigRpcParams('sendTransaction', params);
  assert.deepEqual(upstream[1], {
    preflightCommitment: 'confirmed',
    skipPreflight: false,
    encoding: 'base64',
    maxRetries: 3,
  });

  const bareWalletParams = [encode(transaction)];
  assert.equal(validate('sendTransaction', bareWalletParams), null);
  assert.deepEqual(normalizeValidatedMainnetConfigRpcParams('sendTransaction', bareWalletParams)[1], {
    encoding: 'base64',
    skipPreflight: false,
    preflightCommitment: 'confirmed',
    maxRetries: 3,
  });

  const readParams = [['unused']];
  assert.equal(normalizeValidatedMainnetConfigRpcParams('getBalance', readParams), readParams);
});

test('simulation does not depend on signatures that are checked before broadcast', () => {
  const transaction = makeTransaction();
  const partnerSignature = transaction.signatures.find(
    (entry) => entry.publicKey.equals(PARTNER.publicKey),
  );
  assert.ok(partnerSignature);
  partnerSignature.signature = Buffer.alloc(64, 0x5a);

  assert.equal(validate('simulateTransaction', [encode(transaction)]), null);
  assert.match(validate('sendTransaction', [encode(transaction), {
    encoding: 'base64',
    skipPreflight: false,
    preflightCommitment: 'confirmed',
    maxRetries: 3,
  }]) ?? '', /One or more required PoolConfig transaction signatures are invalid/);
});

test('broadcast rejects missing and corrupted required signatures', () => {
  const missing = makeTransaction({ signedByPartner: true });
  const missingEntry = missing.signatures.find(
    (entry) => entry.publicKey.equals(CONFIG.publicKey),
  );
  assert.ok(missingEntry);
  missingEntry.signature = null;
  assert.equal(validate('simulateTransaction', [encode(missing)]), null);
  assert.match(validate('sendTransaction', [encode(missing), {
    encoding: 'base64',
    skipPreflight: false,
    preflightCommitment: 'confirmed',
    maxRetries: 3,
  }]) ?? '', /temporary PoolConfig signature is missing/);

  const corrupted = makeTransaction({ signedByPartner: true });
  const corruptedEntry = corrupted.signatures.find(
    (entry) => entry.publicKey.equals(CONFIG.publicKey),
  );
  assert.ok(corruptedEntry);
  corruptedEntry.signature = Buffer.alloc(64, 0x11);
  assert.equal(validate('simulateTransaction', [encode(corrupted)]), null);
  assert.match(validate('sendTransaction', [encode(corrupted), {
    encoding: 'base64',
    skipPreflight: false,
    preflightCommitment: 'confirmed',
    maxRetries: 3,
  }]) ?? '', /One or more required PoolConfig transaction signatures are invalid/);

  const missingPartner = makeTransaction();
  assert.match(validate('sendTransaction', [encode(missingPartner), {
    encoding: 'base64',
    skipPreflight: false,
    preflightCommitment: 'confirmed',
    maxRetries: 3,
  }]) ?? '', /configured partner wallet signature is missing/);
});

test('transaction relay rejects DBC swaps, claims, migrations and unrelated instructions', () => {
  const wrongDiscriminator = makeTransaction({
    mutateInstruction: (instruction) => new TransactionInstruction({
      ...instruction,
      data: Buffer.from([1, 2, 3, 4, 5, 6, 7, 8]),
    }),
  });
  assert.match(validate('simulateTransaction', [encode(wrongDiscriminator)]), /create_config2/);

  const extraInstruction = makeTransaction();
  extraInstruction.add(SystemProgram.transfer({
    fromPubkey: PARTNER.publicKey,
    toPubkey: Keypair.generate().publicKey,
    lamports: 1,
  }));
  // The added instruction changes the transaction message, so create fresh
  // signatures to keep this test focused on the instruction allowlist.
  extraInstruction.partialSign(PARTNER);
  assert.match(validate('sendTransaction', [encode(extraInstruction)]), /single create_config2/);
});

test('transaction relay rejects altered fee claimer, leftover receiver, quote mint and program accounts', () => {
  const wrongFeeClaimer = makeTransaction({
    mutateInstruction: (ix) => {
      ix.keys[1].pubkey = Keypair.generate().publicKey;
      return ix;
    },
  });
  assert.match(validate('simulateTransaction', [encode(wrongFeeClaimer)]), /account list or permissions/);

  const wrongLeftoverReceiver = makeTransaction({
    mutateInstruction: (ix) => {
      ix.keys[2].pubkey = Keypair.generate().publicKey;
      return ix;
    },
  });
  assert.match(validate('simulateTransaction', [encode(wrongLeftoverReceiver)]), /account list or permissions/);

  const wrongQuoteMint = makeTransaction({
    mutateInstruction: (ix) => {
      ix.keys[3].pubkey = Keypair.generate().publicKey;
      return ix;
    },
  });
  assert.match(validate('simulateTransaction', [encode(wrongQuoteMint)]), /account list or permissions/);

  const wrongEventAuthority = makeTransaction({
    mutateInstruction: (ix) => {
      ix.keys[6].pubkey = Keypair.generate().publicKey;
      return ix;
    },
  });
  assert.match(validate('simulateTransaction', [encode(wrongEventAuthority)]), /account list or permissions/);
});

test('transaction relay rejects priority fees, altered compute limits and unsafe send options', () => {
  const wrongComputeLimit = makeTransaction();
  wrongComputeLimit.instructions[0] = ComputeBudgetProgram.setComputeUnitLimit({ units: 1_400_000 });
  wrongComputeLimit.partialSign(CONFIG);
  assert.match(validate('simulateTransaction', [encode(wrongComputeLimit)]), /fixed 1,000,000-unit/);

  const priorityFee = makeTransaction();
  priorityFee.instructions.unshift(ComputeBudgetProgram.setComputeUnitPrice({ microLamports: 1 }));
  priorityFee.partialSign(CONFIG);
  assert.match(validate('simulateTransaction', [encode(priorityFee)]), /single create_config2/);

  const transaction = makeTransaction({ signedByPartner: true });
  const encoded = encode(transaction);
  assert.match(validate('sendTransaction', [encoded, { skipPreflight: true }]), /preflight enabled/);
  assert.match(validate('sendTransaction', [encoded, { maxRetries: 9 }]), /three retries/);
  assert.equal(validate('sendTransaction', [encoded]), null, 'the relay supplies safe defaults when wallet RPC options are omitted');
  assert.equal(validate('sendTransaction', [encoded, {
    encoding: 'base64',
    skipPreflight: false,
  }]), null, 'the relay supplies the bounded maxRetries default');
  assert.match(validate('sendTransaction', [encoded, {
    encoding: 'base58',
    skipPreflight: false,
    maxRetries: 3,
  }]), /accept only base64 encoding/);
  assert.match(validate('sendTransaction', [encoded, {
    encoding: 'base64',
    skipPreflight: false,
    maxRetries: 4,
  }]), /never exceed three retries/);
  assert.match(validate('sendTransaction', [encoded, {
    encoding: 'base64',
    skipPreflight: true,
    maxRetries: 3,
  }]), /keep preflight enabled/);
});

test('the read proxy restricts partner balance and exact WELP PoolConfig discovery filters', () => {
  const address = PARTNER.publicKey.toBase58();
  assert.equal(validate('getBalance', [address]), null);
  assert.match(validate('getBalance', [Keypair.generate().publicKey.toBase58()]), /partner wallet balance/);

  const adminFilters = [
    { dataSize: 1048 },
    { memcmp: { offset: 40, bytes: address, encoding: 'base58' } },
  ];
  assert.equal(validate('getProgramAccounts', [DBC_PROGRAM.toBase58(), {
    commitment: 'confirmed',
    encoding: 'base64',
    filters: adminFilters,
  }]), null);

  const discoveryFilters = [
    { dataSize: 1048 },
    { memcmp: { offset: 40, bytes: address, encoding: 'base58' } },
    { memcmp: { offset: 8, bytes: 'So11111111111111111111111111111111111111112', encoding: 'base58' } },
  ];
  assert.equal(validate('getProgramAccounts', [DBC_PROGRAM.toBase58(), {
    commitment: 'confirmed',
    encoding: 'base64',
    filters: discoveryFilters,
  }]), null);
  assert.match(validate('getProgramAccounts', [DBC_PROGRAM.toBase58(), {
    filters: [{ memcmp: { offset: 40, bytes: address } }],
  }]) ?? '', /account size, WELP partner fee-claimer/);
  assert.match(validate('getProgramAccounts', [DBC_PROGRAM.toBase58(), {
    filters: [
      { dataSize: 999 },
      { memcmp: { offset: 40, bytes: address } },
    ],
  }]) ?? '', /unsupported, duplicate or incorrect/);
  assert.match(validate('getProgramAccounts', [DBC_PROGRAM.toBase58(), {
    filters: [
      ...discoveryFilters.slice(0, 2),
      { memcmp: { offset: 8, bytes: Keypair.generate().publicKey.toBase58() } },
    ],
  }]) ?? '', /unsupported, duplicate or incorrect/);
  assert.match(validate('getProgramAccounts', [DBC_PROGRAM.toBase58(), {
    filters: discoveryFilters,
    dataSlice: { offset: 0, length: 128 },
  }]) ?? '', /complete account data/);
  assert.match(validate('getProgramAccounts', [Keypair.generate().publicKey.toBase58(), {
    filters: adminFilters,
  }]) ?? '', /WELP-owned Meteora PoolConfigs/);
});
