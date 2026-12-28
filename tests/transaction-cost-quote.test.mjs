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
  temporaryAfterIsZeroSpace = false,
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
        ? (temporaryAfterIsNull ? null : account(0, temporaryAfterIsZeroSpace ? new Uint8Array() : new Uint8Array(165)))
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
  assert.equal(quote.netWalletDebitSol, '0.001605000');
  assert.equal(quote.payerBalanceLamports, 10_000_000);
  assert.equal(quote.payerBalanceSol, '0.010000000');
  assert.equal(quote.fundingGapLamports, 0);
  assert.equal(quote.optionalPriorityFeeLamports, 0);
});

test('live quote treats a zero-byte zero-lamport post-state for a newly closed wrapped-SOL account as temporary rent', async () => {
  const f = fixture({
    includeTemporaryAccount: true,
    temporaryAfterIsZeroSpace: true,
  });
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
    additionalCharges: [{ label: 'WELP trade input', lamports: 100_000 }],
  });

  assert.equal(quote.permanentAccounts.length, 1);
  assert.equal(quote.permanentAccountRentLamports, 1_500_000);
  assert.equal(quote.temporaryRentLamports, 1_800_000);
  assert.equal(quote.temporaryRentAccounts.length, 1);
  assert.equal(quote.temporaryRentAccounts[0].label,
    'Temporary wrapped-SOL account (temporary; rent is returned in the same transaction)');
  assert.equal(quote.netWalletDebitLamports, 1_605_000);
  assert.equal(quote.minimumWalletBalanceForExecutionLamports, 3_405_000);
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

test('live quote rejects even a one-lamport unexplained wallet debit', async () => {
  const f = fixture({ debitAdjustment: 1 });
  await assert.rejects(
    quoteSolanaTransactionCosts({
      network: 'mainnet-beta',
      payer: f.payer.publicKey,
      transaction: f.transaction,
      connection: f.connection,
      additionalCharges: [{ label: 'WELP launch fee', lamports: 100_000 }],
    }),
    /could not reconcile the live wallet debit to the exact lamport/,
  );
});

test('live quote rejects incomplete simulation balance arrays instead of guessing missing values', async () => {
  const f = fixture();
  const original = f.connection.simulateTransaction;
  f.connection.simulateTransaction = async (...args) => {
    const response = await original(...args);
    response.value.postBalances = response.value.postBalances.slice(1);
    return response;
  };
  await assert.rejects(
    quoteSolanaTransactionCosts({
      network: 'mainnet-beta',
      payer: f.payer.publicKey,
      transaction: f.transaction,
      connection: f.connection,
    }),
    /complete, exact pre\/post lamport balances/,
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

test('live quote reconciles simulated SOL claim proceeds and still requires temporary wrapped-SOL rent up front', async () => {
  const claimLamports = 9_000_000;
  const f = fixture({
    includeTemporaryAccount: true,
    temporaryAfterIsZeroSpace: true,
    simulatedDebitLamports: 1_500_000 + 5_000 - claimLamports,
  });
  const quote = await quoteSolanaTransactionCosts({
    network: 'mainnet-beta',
    payer: f.payer.publicKey,
    transaction: f.transaction,
    connection: f.connection,
    accountHints: [
      { address: f.created.publicKey, label: 'Claim instruction account' },
      {
        address: f.temporary.publicKey,
        label: 'Meteora temporary wrapped-SOL claim account',
        temporaryRentSpaceBytes: 165,
        expectClosed: true,
      },
    ],
    expectedCredits: [{ label: 'Verified SOL fee-claim proceeds', lamports: claimLamports }],
  });

  assert.equal(quote.expectedCredits[0].lamports, claimLamports);
  assert.equal(quote.temporaryRentLamports, 1_800_000);
  assert.equal(quote.netWalletDebitLamports, 1_500_000 + 5_000 - claimLamports);
  assert.equal(quote.minimumWalletBalanceForExecutionLamports, 3_305_000);
});

test('live quote rejects expected claim proceeds that do not match simulated wallet balance', async () => {
  const f = fixture({ simulatedDebitLamports: 1_500_000 + 5_000 - 9_000_000 });
  await assert.rejects(
    quoteSolanaTransactionCosts({
      network: 'mainnet-beta',
      payer: f.payer.publicKey,
      transaction: f.transaction,
      connection: f.connection,
      accountHints: [{ address: f.created.publicKey, label: 'Claim instruction account' }],
      expectedCredits: [{ label: 'Verified SOL fee-claim proceeds', lamports: 8_990_000 }],
    }),
    /could not reconcile the live wallet debit/,
  );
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


test('creator launch quote reconciles the DBC fee and separate Metaplex metadata creation fee', async () => {
  const payer = Keypair.generate();
  const pool = Keypair.generate();
  const metadata = Keypair.generate();
  const quoteVault = Keypair.generate();
  const rent = new Map([
    [424, 1_421_400],
    [607, 1_892_625],
    [165, 754_475],
  ]);
  const poolFee = 10_000_000;
  const metadataFee = 10_000_000;
  const firstBuy = 123_000;
  const networkFee = 10_000;
  const poolLamports = rent.get(424) + poolFee;
  const metadataLamports = rent.get(607) + metadataFee;
  const quoteVaultLamports = rent.get(165) + firstBuy;
  const expectedDebit = poolLamports + metadataLamports + quoteVaultLamports + networkFee;
  const startingBalance = 100_000_000;

  const transaction = new Transaction({
    feePayer: payer.publicKey,
    recentBlockhash: Keypair.generate().publicKey.toBase58(),
  });
  transaction.add(
    SystemProgram.createAccount({
      fromPubkey: payer.publicKey,
      newAccountPubkey: pool.publicKey,
      lamports: poolLamports,
      space: 424,
      programId: SystemProgram.programId,
    }),
    SystemProgram.createAccount({
      fromPubkey: payer.publicKey,
      newAccountPubkey: metadata.publicKey,
      lamports: metadataLamports,
      space: 607,
      programId: SystemProgram.programId,
    }),
    SystemProgram.createAccount({
      fromPubkey: payer.publicKey,
      newAccountPubkey: quoteVault.publicKey,
      lamports: quoteVaultLamports,
      space: 165,
      programId: SystemProgram.programId,
    }),
  );
  transaction.partialSign(pool, metadata, quoteVault);

  const keys = transaction.compileMessage().accountKeys;
  const accountKeys = new Map([
    [pool.publicKey.toBase58(), { lamports: poolLamports, space: 424 }],
    [metadata.publicKey.toBase58(), { lamports: metadataLamports, space: 607 }],
    [quoteVault.publicKey.toBase58(), { lamports: quoteVaultLamports, space: 165 }],
  ]);
  const before = keys.map((key) => key.equals(payer.publicKey)
    ? account(startingBalance)
    : accountKeys.has(key.toBase58()) ? null
      : account(1, new Uint8Array(), true));
  const preBalances = keys.map((key) => key.equals(payer.publicKey)
    ? startingBalance
    : accountKeys.has(key.toBase58()) ? 0 : 1);
  const postBalances = keys.map((key) => {
    if (key.equals(payer.publicKey)) return startingBalance - expectedDebit;
    return accountKeys.get(key.toBase58())?.lamports ?? 1;
  });
  const connection = {
    getMultipleAccountsInfo: async () => before,
    getFeeForMessage: async () => ({ context: { slot: 900 }, value: networkFee }),
    getMinimumBalanceForRentExemption: async (space) => rent.get(space) ?? 0,
    simulateTransaction: async (_transaction, _signers, requestedKeys) => ({
      context: { slot: 900 },
      value: {
        err: null,
        accounts: requestedKeys.map((key) => {
          const created = accountKeys.get(key.toBase58());
          if (created) return account(created.lamports, new Uint8Array(created.space));
          if (key.equals(payer.publicKey)) return account(startingBalance - expectedDebit);
          return account(1, new Uint8Array(), true);
        }),
        fee: networkFee,
        preBalances,
        postBalances,
        logs: [],
        unitsConsumed: 250_000,
      },
    }),
  };

  const quote = await quoteSolanaTransactionCosts({
    network: 'mainnet-beta',
    payer: payer.publicKey,
    transaction,
    connection,
    accountHints: [
      { address: pool.publicKey, label: 'Meteora DBC virtual pool' },
      { address: metadata.publicKey, label: 'New Metaplex token metadata account' },
      { address: quoteVault.publicKey, label: 'New SOL quote vault' },
    ],
    additionalCharges: [
      { label: 'WELP pool-creation fee', lamports: poolFee },
      { label: 'Metaplex Token Metadata creation fee', lamports: metadataFee },
      { label: 'Creator initial buy', lamports: firstBuy },
    ],
  });

  assert.equal(quote.permanentAccountRentLamports, 4_068_500);
  assert.equal(quote.additionalCharges.reduce((sum, item) => sum + item.lamports, 0), 20_123_000);
  assert.equal(quote.permanentAccounts.find((item) => item.address === metadata.publicKey.toBase58()).label,
    'New Metaplex token metadata account');
  assert.equal(quote.netWalletDebitLamports, 24_201_500);
  assert.equal(quote.netWalletDebitLamports,
    quote.permanentAccountRentLamports + networkFee + 20_123_000);
});
