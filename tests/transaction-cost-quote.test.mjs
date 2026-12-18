import assert from 'node:assert/strict';
import test from 'node:test';
import { Keypair, SystemProgram, Transaction } from '@solana/web3.js';
import { quoteSolanaTransactionCosts } from '../lib/launchpad/transaction-cost-quote.ts';

function account(lamports, data = new Uint8Array(), executable = false) {
  return {
    lamports,
    data,
    executable,
    owner: SystemProgram.programId,
    rentEpoch: 0,
  };
}

function fixture({ debitAdjustment = 0, includeAccounts = true } = {}) {
  const payer = Keypair.generate();
  const created = Keypair.generate();
  const transaction = new Transaction({
    feePayer: payer.publicKey,
    recentBlockhash: Keypair.generate().publicKey.toBase58(),
  });
  transaction.add(SystemProgram.createAccount({
    fromPubkey: payer.publicKey,
    newAccountPubkey: created.publicKey,
    lamports: 1_500_000,
    space: 100,
    programId: SystemProgram.programId,
  }));
  transaction.partialSign(created);

  const messageKeys = transaction.compileMessage().accountKeys;
  const before = messageKeys.map((key) => key.equals(payer.publicKey)
    ? account(10_000_000)
    : key.equals(created.publicKey) ? null : account(1, new Uint8Array(), true));
  const after = messageKeys.map((key) => key.equals(payer.publicKey)
    ? account(8_395_000 - debitAdjustment)
    : key.equals(created.publicKey) ? account(1_500_000, new Uint8Array(100))
      : account(1, new Uint8Array(), true));
  const preBalances = messageKeys.map((key) => key.equals(payer.publicKey)
    ? 10_000_000
    : key.equals(created.publicKey) ? 0 : 1);
  const postBalances = messageKeys.map((key) => key.equals(payer.publicKey)
    ? 8_395_000 - debitAdjustment
    : key.equals(created.publicKey) ? 1_500_000 : 1);

  let simulationCall;
  const connection = {
    getMultipleAccountsInfo: async () => before,
    getFeeForMessage: async () => ({ context: { slot: 500 }, value: 5_000 }),
    getMinimumBalanceForRentExemption: async (space) => space === 100 ? 1_500_000 : 0,
    simulateTransaction: async (_transaction, signers, includeAccountsForSimulation) => {
      simulationCall = { signers, includeAccounts: includeAccountsForSimulation };
      return {
        context: { slot: 500 },
        value: {
          err: null,
          accounts: includeAccounts ? after : null,
          fee: 5_000,
          preBalances,
          postBalances,
          logs: [],
          unitsConsumed: 100_000,
        },
      };
    },
  };

  return { payer, created, transaction, connection, get simulationCall() { return simulationCall; } };
}

test('live quote enumerates created accounts and reconciles rent, fee and launch charges', async () => {
  const f = fixture();
  const quote = await quoteSolanaTransactionCosts({
    network: 'mainnet-beta',
    payer: f.payer.publicKey,
    transaction: f.transaction,
    connection: f.connection,
    accountHints: [{ address: f.created.publicKey, label: 'New mint account' }],
    additionalCharges: [{ label: 'WELP launch fee', lamports: 100_000 }],
  });

  assert.equal(f.simulationCall.signers, undefined, 'legacy simulation must omit the empty signer array');
  assert.deepEqual(f.simulationCall.includeAccounts, f.transaction.compileMessage().accountKeys);
  assert.equal(quote.network, 'mainnet-beta');
  assert.equal(quote.transactionFeeLamports, 5_000);
  assert.equal(quote.permanentAccountRentLamports, 1_500_000);
  assert.equal(quote.permanentAccounts.length, 1);
  assert.equal(quote.permanentAccounts[0].label, 'New mint account');
  assert.equal(quote.permanentAccounts[0].dataSizeBytes, 100);
  assert.equal(quote.netWalletDebitLamports, 1_605_000);
  assert.equal(quote.payerBalanceLamports, 10_000_000);
  assert.equal(quote.fundingGapLamports, 0);
  assert.equal(quote.optionalPriorityFeeLamports, 0);
});

test('live quote fails closed when RPC omits post-simulation account states', async () => {
  const f = fixture({ includeAccounts: false });
  await assert.rejects(
    quoteSolanaTransactionCosts({
      network: 'mainnet-beta',
      payer: f.payer.publicKey,
      transaction: f.transaction,
      connection: f.connection,
    }),
    /did not return every post-simulation account state/,
  );
});

test('live quote fails closed when the wallet debit cannot be reconciled', async () => {
  const f = fixture({ debitAdjustment: 25_000 });
  await assert.rejects(
    quoteSolanaTransactionCosts({
      network: 'mainnet-beta',
      payer: f.payer.publicKey,
      transaction: f.transaction,
      connection: f.connection,
      additionalCharges: [{ label: 'WELP launch fee', lamports: 100_000 }],
    }),
    /could not reconcile the live wallet debit/,
  );
});

test('live quote fails closed when the simulation and message fee disagree', async () => {
  const f = fixture();
  f.connection.getFeeForMessage = async () => ({ context: { slot: 500 }, value: 5_000 });
  f.connection.simulateTransaction = async (_transaction, _signers, include) => ({
    context: { slot: 500 },
    value: {
      err: null,
      accounts: include.map((key) => key.equals(f.created.publicKey)
        ? account(1_500_000, new Uint8Array(100))
        : key.equals(f.payer.publicKey) ? account(8_395_000)
          : account(1, new Uint8Array(), true)),
      fee: 6_000,
      preBalances: include.map((key) => key.equals(f.payer.publicKey) ? 10_000_000 : key.equals(f.created.publicKey) ? 0 : 1),
      postBalances: include.map((key) => key.equals(f.payer.publicKey) ? 8_395_000 : key.equals(f.created.publicKey) ? 1_500_000 : 1),
      logs: [],
      unitsConsumed: 100_000,
    },
  });
  await assert.rejects(
    quoteSolanaTransactionCosts({
      network: 'mainnet-beta',
      payer: f.payer.publicKey,
      transaction: f.transaction,
      connection: f.connection,
      additionalCharges: [{ label: 'WELP launch fee', lamports: 100_000 }],
    }),
    /simulation fee differs from getFeeForMessage/,
  );
});
