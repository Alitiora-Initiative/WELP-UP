import test from 'node:test';
import assert from 'node:assert/strict';
import { Keypair, SystemProgram, Transaction } from '@solana/web3.js';
import {
  createMeteoraWalletSession,
  getMeteoraWalletCapability,
  getMeteoraWalletSignCapability,
  getMeteoraWalletSignOnlyCapability,
  signAndSendMeteoraTransaction,
  signMeteoraLegacyTransaction,
  waitForWalletApproval,
} from '../lib/meteora-wallet.ts';

const chain = 'solana:mainnet';
const walletKeypair = Keypair.generate();
const account = {
  address: walletKeypair.publicKey.toBase58(),
  chains: [chain],
  features: ['solana:signAndSendTransaction'],
};

function makeTransactionBytes(payer = walletKeypair.publicKey) {
  const transaction = new Transaction({
    feePayer: payer,
    recentBlockhash: Keypair.generate().publicKey.toBase58(),
  }).add(SystemProgram.transfer({
    fromPubkey: payer,
    toPubkey: payer,
    lamports: 0,
  }));
  return new Uint8Array(transaction.serialize({
    requireAllSignatures: false,
    verifySignatures: false,
  }));
}

function signForTest(transactionBytes, signer = walletKeypair) {
  const transaction = Transaction.from(transactionBytes);
  transaction.partialSign(signer);
  const signature = transaction.signatures.find((entry) => entry.publicKey.equals(signer.publicKey))?.signature;
  if (!signature) throw new Error('Test transaction did not produce the expected signature.');
  return new Uint8Array(signature);
}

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
    standardAccount: overrides.standardAccount ?? account,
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

test('sign-and-send passes the original transaction bytes and verifies the returned wallet signature', async () => {
  const transaction = makeTransactionBytes();
  let received;
  const wallet = makeWallet({
    signAndSendTransaction: async (...requests) => {
      received = requests[0];
      return [{ signature: signForTest(received.transaction) }];
    },
  });

  const result = await signAndSendMeteoraTransaction({ wallet, account, chain, transaction });
  assert.deepEqual(received.transaction, transaction);
  assert.equal(received.account, account);
  assert.equal(received.chain, chain);
  assert.equal(received.options.preflightCommitment, 'confirmed');
  assert.equal(received.options.skipPreflight, false);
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
    () => signAndSendMeteoraTransaction({ wallet, account, chain, transaction: makeTransactionBytes() }),
    /invalid Solana transaction signature/,
  );
});

test('sign-and-send rejects a 64-byte signature that does not verify for the reviewed transaction', async () => {
  const wallet = makeWallet({
    signAndSendTransaction: async () => [{ signature: new Uint8Array(64).fill(7) }],
  });
  await assert.rejects(
    () => signAndSendMeteoraTransaction({ wallet, account, chain, transaction: makeTransactionBytes() }),
    /does not verify against the exact transaction and connected wallet/,
  );
});

test('sign-and-send refuses a transaction whose fee payer differs from the connected wallet', async () => {
  const otherWallet = Keypair.generate();
  let called = false;
  const wallet = makeWallet({
    signAndSendTransaction: async () => {
      called = true;
      return [{ signature: signForTest(makeTransactionBytes(otherWallet.publicKey), otherWallet) }];
    },
  });
  await assert.rejects(
    () => signAndSendMeteoraTransaction({
      wallet,
      account,
      chain,
      transaction: makeTransactionBytes(otherWallet.publicKey),
    }),
    /not the fee payer of the reviewed transaction/,
  );
  assert.equal(called, false);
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


test('sign-only Wallet Standard capability accepts legacy signing', () => {
  const signAccount = { ...account, features: ['solana:signTransaction'] };
  const signWallet = {
    chains: [chain],
    standardAccount: signAccount,
    features: {
      'solana:signTransaction': {
        version: '1.0.0',
        supportedTransactionVersions: ['legacy'],
        signTransaction: async () => [{ signedTransaction: Uint8Array.of(5, 6, 7) }],
      },
    },
  };
  const capability = getMeteoraWalletSignCapability(signWallet, signAccount, chain);
  assert.equal(capability.supported, true);
});

test('sign-only transaction passes original bytes to the wallet without broadcasting', async () => {
  const signAccount = { ...account, features: ['solana:signTransaction'] };
  const transaction = Uint8Array.of(9, 8, 7);
  let received;
  const signWallet = {
    chains: [chain],
    standardAccount: signAccount,
    features: {
      'solana:signTransaction': {
        version: '1.0.0',
        supportedTransactionVersions: ['legacy'],
        signTransaction: async (...requests) => {
          received = requests[0];
          return [{ signedTransaction: Uint8Array.of(1, 2, 3, 4) }];
        },
      },
    },
  };
  const result = await signMeteoraLegacyTransaction({
    wallet: signWallet,
    account: signAccount,
    chain,
    transaction,
    expectedWalletAddress: account.address,
  });
  assert.deepEqual(received.transaction, transaction);
  assert.equal(received.account.address, account.address);
  assert.equal(received.chain, chain);
  assert.deepEqual(result, Uint8Array.of(1, 2, 3, 4));
});

test('sign-only transaction rejects a wallet account mismatch before signing', async () => {
  let called = false;
  const signWallet = {
    chains: [chain],
    standardAccount: account,
    features: {
      'solana:signTransaction': {
        version: '1.0.0',
        supportedTransactionVersions: ['legacy'],
        signTransaction: async () => {
          called = true;
          return [{ signedTransaction: Uint8Array.of(1) }];
        },
      },
    },
  };
  await assert.rejects(
    () => signMeteoraLegacyTransaction({
      wallet: signWallet,
      account,
      chain,
      transaction: Uint8Array.of(1),
      expectedWalletAddress: '11111111111111111111111111111111',
    }),
    /does not match the required WELP partner fee-claimer wallet/,
  );
  assert.equal(called, false);
});

test('sign-only transaction rejects wallets returning no signed transaction bytes', async () => {
  const signAccount = { ...account, features: ['solana:signTransaction'] };
  const signWallet = {
    chains: [chain],
    standardAccount: signAccount,
    features: {
      'solana:signTransaction': {
        version: '1.0.0',
        supportedTransactionVersions: ['legacy'],
        signTransaction: async () => [{ signedTransaction: new Uint8Array() }],
      },
    },
  };
  await assert.rejects(
    () => signMeteoraLegacyTransaction({
      wallet: signWallet,
      account: signAccount,
      chain,
      transaction: Uint8Array.of(1),
    }),
    /did not return a signed Solana transaction/,
  );
});


test('Mainnet config capability accepts a legacy sign-and-send-only wallet', () => {
  const capability = getMeteoraWalletSignCapability(makeWallet(), account, chain);
  assert.equal(capability.supported, true);
  assert.equal(capability.method, 'sign-and-send');
});

test('Mainnet config capability refuses sign-and-send when the account does not advertise the feature', () => {
  const capability = getMeteoraWalletSignCapability(makeWallet(), {
    ...account,
    features: [],
  }, chain);
  assert.equal(capability.supported, false);
  assert.equal(capability.method, null);
});


test('Kit wallet adapter resolves account-scoped Wallet Standard feature implementations', () => {
  const uiAccount = {
    address: account.address,
    chains: [chain],
    features: ['solana:signTransaction'],
  };
  const signFeature = {
    version: '1.0.0',
    supportedTransactionVersions: ['legacy'],
    signTransaction: async () => [{ signedTransaction: Uint8Array.of(1, 2, 3) }],
  };
  const standardAccount = { ...account, features: ['solana:signTransaction'], publicKey: new Uint8Array(32).fill(4) };
  const uiWallet = { chains: [chain], features: ['solana:signTransaction'] };

  const session = createMeteoraWalletSession(
    uiWallet,
    uiAccount,
    chain,
    (receivedAccount, featureName) => {
      assert.equal(receivedAccount, uiAccount);
      assert.equal(featureName, 'solana:signTransaction');
      return signFeature;
    },
    () => standardAccount,
  );

  assert.equal(session.account, uiAccount);
  assert.equal(session.wallet.standardAccount, standardAccount);
  assert.deepEqual(session.wallet.chains, [chain]);
  assert.equal(session.wallet.features['solana:signTransaction'], signFeature);
  assert.equal(getMeteoraWalletSignCapability(session.wallet, session.account, chain).method, 'sign');
});

test('Kit wallet adapter reports account feature resolution failure without pretending the feature is absent', () => {
  const uiAccount = {
    address: account.address,
    chains: [chain],
    features: ['solana:signAndSendTransaction'],
  };
  const session = createMeteoraWalletSession(
    { chains: [chain], features: ['solana:signAndSendTransaction'] },
    uiAccount,
    chain,
    () => { throw new Error('Wallet Standard feature lookup failed'); },
    () => ({ ...account }),
  );

  const capability = getMeteoraWalletSignCapability(session.wallet, session.account, chain);
  assert.equal(capability.supported, false);
  assert.match(capability.reason, /advertises Solana sign-and-send.*could not resolve/);
});



test('wallet signing receives the original Wallet Standard account, not the Kit UI wrapper', async () => {
  const uiAccount = {
    address: account.address,
    chains: [chain],
    features: ['solana:signAndSendTransaction'],
  };
  const standardAccount = {
    ...account,
    publicKey: walletKeypair.publicKey.toBytes(),
  };
  let receivedAccount;
  const transaction = makeTransactionBytes();
  const feature = {
    version: '1.0.0',
    supportedTransactionVersions: ['legacy'],
    signAndSendTransaction: async (...requests) => {
      receivedAccount = requests[0].account;
      return [{ signature: signForTest(requests[0].transaction) }];
    },
  };
  const session = createMeteoraWalletSession(
    { chains: [chain] },
    uiAccount,
    chain,
    () => feature,
    () => standardAccount,
  );

  const result = await signAndSendMeteoraTransaction({
    wallet: session.wallet,
    account: session.account,
    chain,
    transaction,
  });
  assert.equal(receivedAccount, standardAccount);
  assert.notEqual(receivedAccount, uiAccount);
  assert.equal(result.signature.length > 80, true);
});

test('wallet signing fails closed when the original Wallet Standard account cannot be resolved', async () => {
  let called = false;
  const session = createMeteoraWalletSession(
    { chains: [chain] },
    account,
    chain,
    () => ({
      version: '1.0.0',
      supportedTransactionVersions: ['legacy'],
      signAndSendTransaction: async () => {
        called = true;
        return [{ signature: new Uint8Array(64).fill(7) }];
      },
    }),
    () => { throw new Error('UI account mapping was not found'); },
  );
  const capability = getMeteoraWalletSignCapability(session.wallet, session.account, chain);
  assert.equal(capability.supported, false);
  assert.match(capability.reason, /original Wallet Standard account/);
  await assert.rejects(
    () => signAndSendMeteoraTransaction({
      wallet: session.wallet,
      account: session.account,
      chain,
      transaction: Uint8Array.of(1),
    }),
    /original Wallet Standard account/,
  );
  assert.equal(called, false);
});

test('wallet capability accepts legacy signers that omit supportedTransactionVersions', () => {
  const wallet = makeWallet({ supportedTransactionVersions: undefined });
  const capability = getMeteoraWalletCapability(wallet, account, chain);
  assert.equal(capability.supported, true);

  const signCapability = getMeteoraWalletSignCapability(
    {
      chains: [chain],
      standardAccount: account,
      features: {
        'solana:signTransaction': {
          version: '1.0.0',
          signTransaction: async () => [{ signedTransaction: Uint8Array.of(1) }],
        },
      },
    },
    { ...account, features: ['solana:signTransaction'] },
    chain,
  );
  assert.equal(signCapability.supported, true);
  assert.equal(signCapability.method, 'sign');
});

test('session falls back to a UI account that is provably the wallet account', async () => {
  const uiKeypair = Keypair.generate();
  const publicKey = uiKeypair.publicKey.toBytes();
  const uiAccount = {
    address: uiKeypair.publicKey.toBase58(),
    publicKey,
    chains: [chain],
    features: ['solana:signAndSendTransaction'],
  };
  let receivedAccount;
  const transaction = makeTransactionBytes(uiKeypair.publicKey);
  const feature = {
    version: '1.0.0',
    signAndSendTransaction: async (...requests) => {
      receivedAccount = requests[0].account;
      return [{ signature: signForTest(requests[0].transaction, uiKeypair) }];
    },
  };
  const session = createMeteoraWalletSession(
    { chains: [chain] },
    uiAccount,
    chain,
    () => feature,
    () => { throw new Error('UI account mapping was not found'); },
  );

  const capability = getMeteoraWalletSignCapability(session.wallet, session.account, chain);
  assert.equal(capability.supported, true);
  assert.equal(capability.method, 'sign-and-send');

  await signAndSendMeteoraTransaction({
    wallet: session.wallet,
    account: session.account,
    chain,
    transaction,
  });
  assert.equal(receivedAccount, uiAccount);
});


test('Trust Wallet exposes a sign-only route for pre-broadcast claim verification while generic flows prefer sign-and-send', () => {
  const trustAccount = {
    ...account,
    features: ['solana:signTransaction', 'solana:signAndSendTransaction'],
  };
  const wallet = {
    name: 'Trust',
    chains: [chain],
    standardAccount: trustAccount,
    features: {
      'solana:signTransaction': {
        version: '1.0.0',
        supportedTransactionVersions: ['legacy'],
        signTransaction: async () => [{ signedTransaction: Uint8Array.of(1) }],
      },
      'solana:signAndSendTransaction': {
        version: '1.0.0',
        supportedTransactionVersions: ['legacy'],
        signAndSendTransaction: async () => [{ signature: new Uint8Array(64).fill(7) }],
      },
    },
  };
  assert.equal(getMeteoraWalletSignCapability(wallet, trustAccount, chain).method, 'sign-and-send');
  const claimCapability = getMeteoraWalletSignOnlyCapability(wallet, trustAccount, chain);
  assert.equal(claimCapability.supported, true);
  assert.equal(claimCapability.method, 'sign');
  assert.match(claimCapability.reason, /without broadcasting/);
});

test('Trust Wallet prefers its native sign-and-send method when both legacy methods are advertised', () => {
  const trustAccount = {
    ...account,
    features: ['solana:signTransaction', 'solana:signAndSendTransaction'],
  };
  const wallet = {
    name: 'Trust',
    chains: [chain],
    standardAccount: trustAccount,
    features: {
      'solana:signTransaction': {
        version: '1.0.0',
        supportedTransactionVersions: ['legacy'],
        signTransaction: async () => [{ signedTransaction: Uint8Array.of(1) }],
      },
      'solana:signAndSendTransaction': {
        version: '1.0.0',
        supportedTransactionVersions: ['legacy'],
        signAndSendTransaction: async () => [{ signature: new Uint8Array(64).fill(7) }],
      },
    },
  };
  const capability = getMeteoraWalletSignCapability(wallet, trustAccount, chain);
  assert.equal(capability.supported, true);
  assert.equal(capability.method, 'sign-and-send');
  assert.match(capability.reason, /Trust Wallet/);
});

test('wallet approval wait ends with a safe warning when the provider never responds', async () => {
  const neverResponds = new Promise(() => {});
  await assert.rejects(
    waitForWalletApproval(neverResponds, 'sign-and-send', 5),
    /may still be processing or may have submitted the transaction/,
  );
});
