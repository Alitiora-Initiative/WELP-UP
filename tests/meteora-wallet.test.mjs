import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getMeteoraWalletCapability,
  signAndSendMeteoraTransaction,
  simulateAndSignAndSendMeteoraTransaction,
  MeteoraSimulationError,
} from '../lib/meteora-wallet.ts';
import { Keypair, SystemProgram, Transaction } from '@solana/web3.js';

const chain = 'solana:devnet';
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
  const capability = getMeteoraWalletCapability({ ...makeWallet(), chains: ['solana:mainnet'] }, account, chain);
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


test('Meteora transaction is simulated before Wallet Standard signing and confirmed afterward', async () => {
  const payer = account.address;
  const transaction = new Transaction().add(SystemProgram.transfer({
    fromPubkey: new (await import('@solana/web3.js')).PublicKey(payer),
    toPubkey: Keypair.generate().publicKey,
    lamports: 1,
  }));
  const blockhash = Keypair.generate().publicKey.toBase58();
  const steps = [];
  const connection = {
    getLatestBlockhash: async () => ({ blockhash, lastValidBlockHeight: 123 }),
    simulateTransaction: async (tx, options) => {
      steps.push({ step: 'simulate', tx, options });
      return { value: { err: null, logs: ['simulation ok'] } };
    },
    confirmTransaction: async (strategy, commitment) => {
      steps.push({ step: 'confirm', strategy, commitment });
      return { value: { err: null } };
    },
  };
  const wallet = makeWallet({
    signAndSendTransaction: async (...requests) => {
      steps.push({ step: 'wallet-sign-and-send', request: requests[0] });
      return [{ signature: new Uint8Array(64).fill(9) }];
    },
  });

  const result = await simulateAndSignAndSendMeteoraTransaction({
    connection,
    wallet,
    account,
    chain,
    transaction,
  });

  assert.deepEqual(steps.map((entry) => entry.step), ['simulate', 'wallet-sign-and-send', 'confirm']);
  assert.equal(steps[0].options.sigVerify, false);
  assert.equal(steps[0].options.replaceRecentBlockhash, false);
  assert.deepEqual(result.simulationLogs, ['simulation ok']);
  assert.equal(steps[2].strategy.signature, result.signature);
  assert.equal(steps[2].strategy.blockhash, blockhash);
  assert.equal(steps[2].commitment, 'confirmed');
});

test('failed simulation prevents wallet signing and transaction submission', async () => {
  const transaction = new Transaction();
  const connection = {
    getLatestBlockhash: async () => ({ blockhash: Keypair.generate().publicKey.toBase58(), lastValidBlockHeight: 2 }),
    simulateTransaction: async () => ({ value: { err: { InstructionError: [0, 'Custom'] }, logs: ['program rejected'] } }),
    confirmTransaction: async () => { throw new Error('should not confirm'); },
  };
  let walletInvoked = false;
  const wallet = makeWallet({
    signAndSendTransaction: async () => {
      walletInvoked = true;
      return [{ signature: new Uint8Array(64).fill(9) }];
    },
  });
  await assert.rejects(
    () => simulateAndSignAndSendMeteoraTransaction({ connection, wallet, account, chain, transaction }),
    (error) => error instanceof MeteoraSimulationError && error.logs[0] === 'program rejected',
  );
  assert.equal(walletInvoked, false);
});
