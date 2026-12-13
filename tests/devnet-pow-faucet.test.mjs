import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { Keypair, PublicKey } from '@solana/web3.js';
import {
  decodePowFaucetSpecAccounts,
  encodeBase58,
  decodePowFaucetV2Page,
  POW_FAUCET_MIN_REWARD_LAMPORTS,
  POW_MINIMUM_PAYER_BALANCE_LAMPORTS,
  POW_FAUCET_PROGRAM_ID,
} from '../scripts/lib/devnet-pow.ts';

function makeSpec(difficulty, amount, overrides = {}) {
  const amountBytes = Buffer.alloc(8);
  amountBytes.writeBigUInt64LE(BigInt(amount));
  const difficultyBytes = Buffer.from([difficulty]);
  const [pubkey] = PublicKey.findProgramAddressSync(
    [Buffer.from('spec'), difficultyBytes, amountBytes],
    POW_FAUCET_PROGRAM_ID,
  );
  const discriminator = createHash('sha256')
    .update('account:Difficulty')
    .digest()
    .subarray(0, 8);
  const data = Buffer.concat([discriminator, difficultyBytes, amountBytes]);
  return {
    pubkey,
    account: { owner: POW_FAUCET_PROGRAM_ID, data, ...overrides.account },
    ...overrides.entry,
  };
}

test('decodes registered Difficulty accounts and derives the canonical source PDA', () => {
  const amount = 100_000_000n;
  const entry = makeSpec(3, amount);
  const [expectedSource] = PublicKey.findProgramAddressSync(
    [Buffer.from('source'), entry.pubkey.toBuffer()],
    POW_FAUCET_PROGRAM_ID,
  );

  const [decoded] = decodePowFaucetSpecAccounts([entry]);

  assert.equal(decoded.spec.toBase58(), entry.pubkey.toBase58());
  assert.equal(decoded.source.toBase58(), expectedSource.toBase58());
  assert.equal(decoded.difficulty, 3);
  assert.equal(decoded.amount, amount);
});

test('rejects wrong owner, Anchor discriminator, account size and noncanonical PDA', () => {
  const valid = makeSpec(2, 100_000_000n);
  const wrongOwner = makeSpec(2, 100_000_000n, {
    account: { owner: Keypair.generate().publicKey },
  });
  const wrongDiscriminator = makeSpec(2, 100_000_000n);
  wrongDiscriminator.account.data[0] ^= 0xff;
  const wrongSize = makeSpec(2, 100_000_000n);
  wrongSize.account.data = wrongSize.account.data.subarray(0, 16);
  const noncanonical = makeSpec(2, 100_000_000n);
  noncanonical.pubkey = Keypair.generate().publicKey;

  const decoded = decodePowFaucetSpecAccounts([
    valid,
    wrongOwner,
    wrongDiscriminator,
    wrongSize,
    noncanonical,
  ]);

  assert.equal(decoded.length, 1);
  assert.equal(decoded[0].spec.toBase58(), valid.pubkey.toBase58());
});

test('keeps faucet mining bounded and rejects unprofitable or over-limit specs', () => {
  const tooDifficult = makeSpec(4, 100_000_000n);
  const tooSmall = makeSpec(3, POW_FAUCET_MIN_REWARD_LAMPORTS - 1n);
  const valid = makeSpec(3, POW_FAUCET_MIN_REWARD_LAMPORTS);
  const decoded = decodePowFaucetSpecAccounts([tooDifficult, tooSmall, valid], 3);

  assert.equal(decoded.length, 1);
  assert.equal(decoded[0].amount, POW_FAUCET_MIN_REWARD_LAMPORTS);
});

test('decodes a paginated Helius V2 base64 response and preserves its cursor', () => {
  const entry = makeSpec(3, 100_000_000n);
  const payload = {
    jsonrpc: '2.0',
    id: 'test',
    result: {
      accounts: [{
        pubkey: entry.pubkey.toBase58(),
        account: {
          lamports: 1_000_000,
          owner: POW_FAUCET_PROGRAM_ID.toBase58(),
          data: [entry.account.data.toString('base64'), 'base64'],
          executable: false,
          rentEpoch: 0,
          space: 17,
        },
      }],
      paginationKey: 'next-page-cursor',
    },
  };
  const decoded = decodePowFaucetV2Page(payload);

  assert.equal(decoded.accounts.length, 1);
  assert.equal(decoded.accounts[0].pubkey.toBase58(), entry.pubkey.toBase58());
  assert.equal(Buffer.from(decoded.accounts[0].account.data).toString('hex'), entry.account.data.toString('hex'));
  assert.equal(decoded.paginationKey, 'next-page-cursor');
});

test('treats a null V2 pagination cursor as the end of the scan', () => {
  const decoded = decodePowFaucetV2Page({
    jsonrpc: '2.0',
    id: 'test',
    result: { accounts: [], paginationKey: null },
  });
  assert.deepEqual(decoded, { accounts: [], paginationKey: null });
});

test('rejects malformed V2 account data and RPC errors', () => {
  assert.throws(
    () => decodePowFaucetV2Page({ result: { accounts: [{ pubkey: 'bad', account: {} }] } }),
    /unsupported account data/,
  );
  assert.throws(
    () => decodePowFaucetV2Page({ error: { code: -32601, message: 'Method not found' } }),
    /Method not found/,
  );
});

test('base58 encodes the leading-zero prefix needed by Solana memcmp filters', () => {
  assert.equal(encodeBase58(Buffer.from([3])), '4');
  assert.equal(encodeBase58(Buffer.from([0, 0, 3])), '114');
  assert.equal(encodeBase58(Buffer.from([0, 0, 0])), '111');
});

test('declares the minimum starter balance needed before the upstream PoW CLI submits', () => {
  assert.equal(POW_MINIMUM_PAYER_BALANCE_LAMPORTS, 5_000n);
});
