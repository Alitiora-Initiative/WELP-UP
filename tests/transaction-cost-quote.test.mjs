import assert from 'node:assert/strict';
import test from 'node:test';
import { Keypair, SYSVAR_INSTRUCTIONS_PUBKEY, SystemProgram, Transaction, TransactionInstruction } from '@solana/web3.js';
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

function fixture({
  debitAdjustment = 0,
  includeAccounts = true,
  includeTemporaryAccount = false,
  temporaryAfterIsNull = false,
  includeExistingTemporaryAccount = false,
  existingTemporaryLamports = 1_900_000,
  existingTemporaryZeroAfter = true,
  includeInstructionsSysvar = false,
  includeUnexplainedTransfer = false,
  createdLamports = 1_500_000,
  payerStartingBalanceLamports = 10_000_000,
  simulatedDebitLamports = 1_605_000,
} = {}) {
  const payer = Keypair.generate();
  const created = Keypair.generate();
  const temporary = Keypair.generate();
  const unexplainedRecipient = Keypair.generate();
  const transaction = new Transaction({
    feePayer: payer.publicKey,
    recentBlockhash: Keypair.generate().publicKey.toBase58(),
  });
  transaction.add(SystemProgram.createAccount({
    fromPubkey: payer.publicKey,
    newAccountPubkey: created.publicKey,
    lamports: createdLamports,
    space: 100,
    programId: SystemProgram.programId,
  }));
  if (includeUnexplainedTransfer) {
    transaction.add(SystemProgram.transfer({
      fromPubkey: payer.publicKey,
      toPubkey: unexplainedRecipient.publicKey,
      lamports: 10_000_000,
    }));
  }
  if (includeTemporaryAccount || includeExistingTemporaryAccount) {
    transaction.add(SystemProgram.transfer({
      fromPubkey: payer.publicKey,
      toPubkey: temporary.publicKey,
      lamports: 0,
    }));
  }
  if (includeInstructionsSysvar) {
    transaction.add(new TransactionInstruction({
      keys: [{ pubkey: SYSVAR_INSTRUCTIONS_PUBKEY, isSigner: false, isWritable: false }],
      programId: SystemProgram.programId,
      data: new Uint8Array(),
    }));
  }
  transaction.partialSign(created);

  const messageKeys = transaction.compileMessage().accountKeys;
  const before = messageKeys.map((key) => key.equals(payer.publicKey)
    ? account(payerStartingBalanceLamports)
    : key.equals(created.publicKey) ? null
      : includeTemporaryAccount && key.equals(temporary.publicKey) ? null
        : includeExistingTemporaryAccount && key.equals(temporary.publicKey) ? account(existingTemporaryLamports, new Uint8Array(165))
          : includeInstructionsSysvar && key.equals(SYSVAR_INSTRUCTIONS_PUBKEY) ? null
            : includeUnexplainedTransfer && key.equals(unexplainedRecipient.publicKey) ? account(1)
              : account(1, new Uint8Array(), true));
  const after = messageKeys.map((key) => key.equals(payer.publicKey)
    ? account(payerStartingBalanceLamports - simulatedDebitLamports - debitAdjustment)
    : key.equals(created.publicKey) ? account(createdLamports, new Uint8Array(100))
      : includeTemporaryAccount && key.equals(temporary.publicKey)
        ? (temporaryAfterIsNull ? null : account(0, new Uint8Array(165)))
        : includeExistingTemporaryAccount && key.equals(temporary.publicKey)
          ? (existingTemporaryZeroAfter ? account(0, new Uint8Array(165)) : account(existingTemporaryLamports, new Uint8Array(165)))
          : includeInstructionsSysvar && key.equals(SYSVAR_INSTRUCTIONS_PUBKEY) ? account(0, new Uint8Array(2129))
            : includeUnexplainedTransfer && key.equals(unexplainedRecipient.publicKey) ? account(10_000_001)
              : account(1, new Uint8Array(), true));
  const preBalances = messageKeys.map((key) => key.equals(payer.publicKey)
    ? payerStartingBalanceLamports
    : key.equals(created.publicKey) ? 0
      : includeTemporaryAccount && key.equals(temporary.publicKey) ? 0
        : includeExistingTemporaryAccount && key.equals(temporary.publicKey) ? existingTemporaryLamports : 1);
  const postBalances = messageKeys.map((key) => key.equals(payer.publicKey)
    ? payerStartingBalanceLamports - simulatedDebitLamports - debitAdjustment
    : key.equals(created.publicKey) ? createdLamports
      : includeTemporaryAccount && key.equals(temporary.publicKey) ? 0
        : includeExistingTemporaryAccount && key.equals(temporary.publicKey)
          ? (existingTemporaryZeroAfter ? 0 : existingTemporaryLamports)
          : includeUnexplainedTransfer && key.equals(unexplainedRecipient.publicKey) ? 10_000_001 : 1);

  let simulationCall;
  const connection = {
    getMultipleAccountsInfo: async () => before,
    getFeeForMessage: async () => ({ context: { slot: 500 }, value: 5_000 }),
    getMinimumBalanceForRentExemption: async (space) => space === 100 ? 1_500_000 : space === 165 ? 1_800_000 : 0,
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

  return { payer, created, temporary, unexplainedRecipient, transaction, connection, get simulationCall() { return simulationCall; } };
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

test('live quote treats a zero-lamport post-state for an expected-closed temporary account as refundable rent', async () => {
  const f = fixture({ includeTemporaryAccount: true });
  const quote = await quoteSolanaTransactionCosts({
    network: 'mainnet-beta',
    payer: f.payer.publicKey,
    transaction: f.transaction,
    connection: f.connection,
    accountHints: [{
      address: f.created.publicKey,
      label: 'New mint account',
    }, {
      address: f.temporary.publicKey,
      label: 'Temporary wrapped-SOL account',
      temporaryRentSpaceBytes: 165,
      expectClosed: true,
    }],
    additionalCharges: [{ label: 'WELP launch fee', lamports: 100_000 }],
  });

  assert.equal(quote.permanentAccounts.length, 1);
  assert.equal(quote.permanentAccounts[0].label, 'New mint account');
  assert.equal(quote.permanentAccountRentLamports, 1_500_000);
  assert.equal(quote.temporaryRentLamports, 1_800_000);
  assert.equal(quote.temporaryRentAccounts.length, 1);
  assert.equal(quote.temporaryRentAccounts[0].label,
    'Temporary wrapped-SOL account (temporary; rent is returned in the same transaction)');
  assert.equal(quote.minimumWalletBalanceForExecutionLamports, 3_405_000);
  assert.equal(quote.netWalletDebitLamports, 1_605_000);
});

test('live quote separates rent minimum from fee and first-buy lamports held by a new account', async () => {
  const feeAndFirstBuyLamports = 10_123_000;
  const rentMinimumLamports = 1_500_000;
  const f = fixture({
    createdLamports: rentMinimumLamports + feeAndFirstBuyLamports,
    payerStartingBalanceLamports: 30_000_000,
    simulatedDebitLamports: rentMinimumLamports + feeAndFirstBuyLamports + 5_000,
  });
  const quote = await quoteSolanaTransactionCosts({
    network: 'mainnet-beta',
    payer: f.payer.publicKey,
    transaction: f.transaction,
    connection: f.connection,
    accountHints: [{ address: f.created.publicKey, label: 'Meteora DBC virtual pool' }],
    additionalCharges: [
      { label: 'WELP pool-creation fee', lamports: 10_000_000 },
      { label: 'Creator initial buy', lamports: 123_000 },
    ],
  });

  assert.equal(quote.permanentAccounts[0].fundedLamports, rentMinimumLamports + feeAndFirstBuyLamports);
  assert.equal(quote.permanentAccounts[0].minimumRentLamports, rentMinimumLamports);
  assert.equal(quote.permanentAccounts[0].rentSol, '0.001500000');
  assert.equal(quote.permanentAccountRentLamports, rentMinimumLamports);
  assert.equal(quote.additionalCharges.reduce((sum, item) => sum + item.lamports, 0), feeAndFirstBuyLamports);
  assert.equal(quote.transactionFeeLamports, 5_000);
  assert.equal(quote.netWalletDebitLamports, rentMinimumLamports + feeAndFirstBuyLamports + 5_000);
});

test('live quote excludes the runtime Instructions sysvar from rent accounting', async () => {
  const f = fixture({ includeInstructionsSysvar: true });
  const quote = await quoteSolanaTransactionCosts({
    network: 'mainnet-beta',
    payer: f.payer.publicKey,
    transaction: f.transaction,
    connection: f.connection,
    accountHints: [{ address: f.created.publicKey, label: 'New SPL token mint' }],
    additionalCharges: [{ label: 'WELP launch fee', lamports: 100_000 }],
  });

  assert.equal(quote.permanentAccounts.length, 1);
  assert.equal(quote.permanentAccounts[0].label, 'New SPL token mint');
  assert.equal(quote.permanentAccounts.some((item) => item.address === SYSVAR_INSTRUCTIONS_PUBKEY.toBase58()), false);
  assert.equal(quote.permanentAccountRentLamports, 1_500_000);
  assert.equal(quote.netWalletDebitLamports, 1_605_000);
});

test('live quote still blocks genuinely underfunded permanent accounts with an actionable breakdown', async () => {
  const f = fixture();
  f.connection.getMinimumBalanceForRentExemption = async (space) => space === 100 ? 1_600_000 : 0;

  await assert.rejects(
    quoteSolanaTransactionCosts({
      network: 'mainnet-beta',
      payer: f.payer.publicKey,
      transaction: f.transaction,
      connection: f.connection,
      accountHints: [{ address: f.created.publicKey, label: 'New mint account' }],
      additionalCharges: [{ label: 'WELP launch fee', lamports: 100_000 }],
    }),
    /New mint account.*1500000 lamports.*1600000 lamports.*short by 100000/,
  );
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

test('live quote reports the recipient when simulation includes an unexplained 0.01 SOL debit', async () => {
  const f = fixture({
    includeUnexplainedTransfer: true,
    createdLamports: 11_623_000,
    payerStartingBalanceLamports: 30_000_000,
    simulatedDebitLamports: 21_628_000,
  });

  await assert.rejects(
    quoteSolanaTransactionCosts({
      network: 'mainnet-beta',
      payer: f.payer.publicKey,
      transaction: f.transaction,
      connection: f.connection,
      accountHints: [{ address: f.created.publicKey, label: 'Meteora DBC virtual pool' }],
      additionalCharges: [
        { label: 'WELP pool-creation fee', lamports: 10_000_000 },
        { label: 'Creator initial buy', lamports: 123_000 },
      ],
    }),
    (error) => {
      assert.match(error.message, /Expected 11628000 lamports; simulation reported 21628000/);
      assert.match(error.message, /unexplained difference 10000000/);
      assert.match(error.message, new RegExp(f.unexplainedRecipient.publicKey.toBase58()));
      assert.match(error.message, /\+10000000 lamports/);
      assert.match(error.message, /No wallet approval was opened/);
      return true;
    },
  );
});

test('live quote counts refund when an existing expected-closed account is returned as a zero-lamport object', async () => {
  const refundedLamports = 1_900_000;
  const f = fixture({
    includeExistingTemporaryAccount: true,
    existingTemporaryLamports: refundedLamports,
    existingTemporaryZeroAfter: true,
    simulatedDebitLamports: 1_605_000 - refundedLamports,
  });
  const quote = await quoteSolanaTransactionCosts({
    network: 'mainnet-beta',
    payer: f.payer.publicKey,
    transaction: f.transaction,
    connection: f.connection,
    accountHints: [
      { address: f.created.publicKey, label: 'New mint account' },
      {
        address: f.temporary.publicKey,
        label: 'Existing wrapped-SOL account',
        temporaryRentSpaceBytes: 165,
        expectClosed: true,
      },
    ],
    additionalCharges: [{ label: 'WELP launch fee', lamports: 100_000 }],
  });

  assert.equal(quote.accountRefundLamports, refundedLamports);
  assert.equal(quote.accountRefunds[0].label, 'Existing wrapped-SOL account (closed and refunded)');
  assert.equal(quote.netWalletDebitLamports, 1_605_000 - refundedLamports);
  assert.equal(quote.minimumWalletBalanceForExecutionLamports, 1_605_000);
});

test('live quote does not count an expected-closed account as refunded while it remains funded', async () => {
  const f = fixture({
    includeExistingTemporaryAccount: true,
    existingTemporaryLamports: 1_900_000,
    existingTemporaryZeroAfter: false,
    simulatedDebitLamports: 1_605_000,
  });
  const quote = await quoteSolanaTransactionCosts({
    network: 'mainnet-beta',
    payer: f.payer.publicKey,
    transaction: f.transaction,
    connection: f.connection,
    accountHints: [
      { address: f.created.publicKey, label: 'New mint account' },
      {
        address: f.temporary.publicKey,
        label: 'Existing wrapped-SOL account',
        temporaryRentSpaceBytes: 165,
        expectClosed: true,
      },
    ],
    additionalCharges: [{ label: 'WELP launch fee', lamports: 100_000 }],
  });

  assert.equal(quote.accountRefundLamports, 0);
  assert.equal(quote.accountRefunds.length, 0);
  assert.equal(quote.netWalletDebitLamports, 1_605_000);
});

test('live quote handles a newly created temporary account returned as null after close', async () => {
  const f = fixture({
    includeTemporaryAccount: true,
    temporaryAfterIsNull: true,
    simulatedDebitLamports: 1_605_000,
  });
  const quote = await quoteSolanaTransactionCosts({
    network: 'mainnet-beta',
    payer: f.payer.publicKey,
    transaction: f.transaction,
    connection: f.connection,
    accountHints: [
      { address: f.created.publicKey, label: 'New mint account' },
      {
        address: f.temporary.publicKey,
        label: 'Temporary wrapped-SOL account',
        temporaryRentSpaceBytes: 165,
        expectClosed: true,
      },
    ],
    additionalCharges: [{ label: 'WELP launch fee', lamports: 100_000 }],
  });

  assert.equal(quote.temporaryRentLamports, 1_800_000);
  assert.equal(quote.temporaryRentAccounts.length, 1);
  assert.equal(quote.netWalletDebitLamports, 1_605_000);
  assert.equal(quote.minimumWalletBalanceForExecutionLamports, 3_405_000);
});

test('live quote accepts reconciliation differences at the 1,000-lamport boundary', async () => {
  for (const delta of [-1_000, 1_000]) {
    const f = fixture({ debitAdjustment: delta });
    const quote = await quoteSolanaTransactionCosts({
      network: 'mainnet-beta',
      payer: f.payer.publicKey,
      transaction: f.transaction,
      connection: f.connection,
      accountHints: [{ address: f.created.publicKey, label: 'New mint account' }],
      additionalCharges: [{ label: 'WELP launch fee', lamports: 100_000 }],
    });
    assert.equal(quote.netWalletDebitLamports, 1_605_000 + delta);
  }
});

test('live quote rejects reconciliation differences beyond 1,000 lamports in either direction', async () => {
  for (const delta of [-1_001, 1_001]) {
    const f = fixture({ debitAdjustment: delta });
    await assert.rejects(
      quoteSolanaTransactionCosts({
        network: 'mainnet-beta',
        payer: f.payer.publicKey,
        transaction: f.transaction,
        connection: f.connection,
        accountHints: [{ address: f.created.publicKey, label: 'New mint account' }],
        additionalCharges: [{ label: 'WELP launch fee', lamports: 100_000 }],
      }),
      /could not reconcile the live wallet debit/,
    );
  }
});
