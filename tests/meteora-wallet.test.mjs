import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getMeteoraWalletCapability,
  signAndSendMeteoraTransaction,
} from '../lib/meteora-wallet.ts';

const chain = 'solana:mainnet';
const account = {
  address: 'Vote111111111111111111111111111111111111111',
  chains: [chain],
  features: ['solana:signAndSendTransaction'],
};

function makeWallet(overrides = {}) {
  const feature = {
    version: '1.0.0',
    supportedTransactionVersions: ['legacy'],
    signAndSendTransaction: async () => [{ signature: new Uint8Array(64).fill(7) }],
    ...overrides,
  };
  return {
    chains: [chain],
    features: { 'solana:signAndSendTransaction': feature },
  };
}

test('wallet capability accepts a Wallet Standard legacy signer on the selected chain', () => {
  const capability = getMeteoraWalletCapability(makeWallet(), account, chain);
  assert.equal(capability.supported, true);
  assert.equal(capability.transactionVersion, 'legacy');
});

test('wallet capability rejects a missing connection', () => {
  const capability = getMeteoraWalletCapability(null, null, chain);
  assert.equal(capability.supported, false);
  assert.match(capability.reason, /Connect a Solana wallet/);
});

test('wallet capability rejects a wallet that does not support the target chain', () => {
  const capability = getMeteoraWalletCapability({ ...makeWallet(), chains: ['solana:devnet'] }, account, chain);
  assert.equal(capability.supported, false);
  assert.match(capability.reason, /does not support/);
});

test('wallet capability rejects a wallet without sign-and-send', () => {
  const capability = getMeteoraWalletCapability({ chains: [chain], features: {} }, account, chain);
  assert.equal(capability.supported, false);
  assert.match(capability.reason, /does not expose/);
});

test('wallet capability rejects wallets that do not advertise legacy transactions', () => {
  const capability = getMeteoraWalletCapability(makeWallet({ supportedTransactionVersions: [0] }), account, chain);
  assert.equal(capability.supported, false);
  assert.match(capability.reason, /legacy transaction support/);
});

test('wallet capability rejects an account that omits the sign-and-send feature', () => {
  const capability = getMeteoraWalletCapability(makeWallet(), { ...account, features: [] }, chain);
  assert.equal(capability.supported, false);
  assert.match(capability.reason, /selected wallet account/);
});

test('sign-and-send passes the original transaction bytes and returns the wallet signature', async () => {
  const transaction = Uint8Array.of(1, 2, 3, 4);
  let received;
  const wallet = makeWallet({
    signAndSendTransaction: async (...requests) => {
      received = requests[0];
      return [{ signature: new Uint8Array(64).fill(7) }];
    },
  });

  const result = await signAndSendMeteoraTransaction({ wallet, account, chain, transaction });
  assert.deepEqual(received.transaction, transaction);
  assert.equal(received.account, account);
  assert.equal(received.chain, chain);
  assert.equal(received.options.preflightCommitment, 'confirmed');
  assert.equal(typeof result.signature, 'string');
  assert.ok(result.signature.length > 80);
});

test('sign-and-send rejects empty transaction bytes before wallet invocation', async () => {
  await assert.rejects(
    () => signAndSendMeteoraTransaction({ wallet: makeWallet(), account, chain, transaction: new Uint8Array() }),
    /serialized legacy transaction is required/,
  );
});

test('sign-and-send rejects malformed wallet signatures', async () => {
  const wallet = makeWallet({ signAndSendTransaction: async () => [{ signature: new Uint8Array(32) }] });
  await assert.rejects(
    () => signAndSendMeteoraTransaction({ wallet, account, chain, transaction: Uint8Array.of(1) }),
    /invalid Solana transaction signature/,
  );
});


test('sign-and-send refuses a connected account that does not match the required fee-claimer wallet', async () => {
  let called = false;
  const wallet = makeWallet({
    signAndSendTransaction: async () => {
      called = true;
      return [{ signature: new Uint8Array(64).fill(7) }];
    },
  });
  await assert.rejects(
    () => signAndSendMeteoraTransaction({
      wallet,
      account,
      chain,
      transaction: Uint8Array.of(1),
      expectedWalletAddress: '11111111111111111111111111111111',
    }),
    /does not match the required WELP partner fee-claimer wallet/,
  );
  assert.equal(called, false);
});
