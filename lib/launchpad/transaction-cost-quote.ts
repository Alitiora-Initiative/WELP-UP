import { SYSVAR_INSTRUCTIONS_PUBKEY } from '@solana/web3.js';
import type { Commitment, Connection, PublicKey, Transaction } from '@solana/web3.js';

export type SolanaRentAccountQuote = {
  address: string;
  label: string;
  dataSizeBytes: number;
  minimumRentLamports: number;
  fundedLamports: number;
  rentSol: string;
};

export type SolanaCostCharge = {
  label: string;
  lamports: number;
  sol: string;
};

export type SolanaTransactionCostQuote = {
  network: 'devnet' | 'mainnet-beta';
  commitment: Commitment;
  simulationSlot: number;
  transactionFeeLamports: number;
  transactionFeeSol: string;
  permanentAccountRentLamports: number;
  permanentAccountRentSol: string;
  permanentAccounts: SolanaRentAccountQuote[];
  temporaryRentLamports: number;
  temporaryRentSol: string;
  temporaryRentAccounts: SolanaCostCharge[];
  accountRefundLamports: number;
  accountRefundSol: string;
  accountRefunds: SolanaCostCharge[];
  expectedCredits: SolanaCostCharge[];
  additionalCharges: SolanaCostCharge[];
  netWalletDebitLamports: number;
  netWalletDebitSol: string;
  payerBalanceLamports: number;
  payerBalanceSol: string;
  fundingGapLamports: number;
  fundingGapSol: string;
  minimumWalletBalanceForExecutionLamports: number;
  minimumWalletBalanceForExecutionSol: string;
  optionalPriorityFeeLamports: 0;
};

export type SolanaCostAccountHint = {
  address: PublicKey;
  label: string;
  temporaryRentSpaceBytes?: number;
  expectClosed?: boolean;
};

export type SolanaCostQuoteOptions = {
  network: 'devnet' | 'mainnet-beta';
  payer: PublicKey;
  transaction: Transaction;
  connection: Connection;
  commitment?: Commitment;
  accountHints?: SolanaCostAccountHint[];
  additionalCharges?: Array<{ label: string; lamports: number }>;
  /** Explicit, independently established SOL proceeds that simulation must confirm. */
  expectedCredits?: Array<{ label: string; lamports: number }>;
};

type SimulatedAccount = {
  executable?: boolean;
  lamports?: number;
  data?: Uint8Array | [string, string] | { space?: number };
  space?: number | null;
} | null;

function formatSol(lamports: number): string {
  if (!Number.isSafeInteger(lamports)) {
    throw new Error('Cannot format a lamport value outside JavaScript’s exact integer range.');
  }
  const raw = BigInt(lamports);
  const negative = raw < 0n;
  const absolute = negative ? -raw : raw;
  const whole = absolute / 1_000_000_000n;
  const fraction = (absolute % 1_000_000_000n).toString().padStart(9, '0');
  return (negative ? '-' : '') + whole.toString() + '.' + fraction;
}

function sumSafeLamports(values: number[], label: string): number {
  let total = 0n;
  for (const value of values) {
    if (!Number.isSafeInteger(value) || value < 0) {
      throw new Error(label + ' contains an invalid lamport amount.');
    }
    total += BigInt(value);
    if (total > BigInt(Number.MAX_SAFE_INTEGER)) {
      throw new Error(label + ' exceeds JavaScript’s exact lamport range.');
    }
  }
  return Number(total);
}

function exactLamportsNumber(value: bigint, label: string): number {
  if (value < 0n || value > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new Error(label + ' exceeds JavaScript’s exact lamport range.');
  }
  return Number(value);
}

function dataSpace(account: SimulatedAccount): number {
  if (!account) return 0;
  if (Number.isSafeInteger(account.space) && Number(account.space) >= 0) {
    return Number(account.space);
  }
  const data = account.data;
  if (data instanceof Uint8Array) return data.byteLength;
  if (Array.isArray(data) && typeof data[0] === 'string') {
    const encoded = data[0];
    const padding = encoded.endsWith('==') ? 2 : encoded.endsWith('=') ? 1 : 0;
    return Math.max(0, Math.floor(encoded.length * 3 / 4) - padding);
  }
  if (
    data
    && typeof data === 'object'
    && !Array.isArray(data)
    && !(data instanceof Uint8Array)
    && Number.isSafeInteger((data as { space?: number }).space)
  ) {
    return Number((data as { space: number }).space);
  }
  throw new Error('The RPC returned a created account without a measurable data size. No wallet approval was requested.');
}

function charge(label: string, lamports: number): SolanaCostCharge {
  return { label, lamports, sol: formatSol(lamports) };
}

/**
 * Quote the exact transaction message before a wallet is asked to sign.
 *
 * This requests post-simulation account states for every message key, compares
 * them with pre-simulation account state, and queries current rent for each
 * newly funded account's exact data size. It fails closed if the RPC cannot
 * return the complete post-simulation account set.
 */
export async function quoteSolanaTransactionCosts(
  options: SolanaCostQuoteOptions,
): Promise<SolanaTransactionCostQuote> {
  const commitment = options.commitment ?? 'confirmed';
  const transaction = options.transaction;
  const payer = options.payer;
  const message = transaction.compileMessage();
  const keys = message.accountKeys;
  if (!transaction.feePayer?.equals(payer)) {
    throw new Error('The reviewed transaction fee payer does not match the connected wallet.');
  }
  if (keys.length === 0 || keys.length > 100) {
    throw new Error('The transaction account set is outside the supported live-cost quote range.');
  }

  const [before, feeResponse] = await Promise.all([
    options.connection.getMultipleAccountsInfo(keys, commitment),
    options.connection.getFeeForMessage(message, commitment),
  ]);
  if (!Array.isArray(before) || before.length !== keys.length) {
    throw new Error('Solana RPC did not return the pre-transaction state for every message account. No wallet approval was requested.');
  }
  if (!Number.isSafeInteger(feeResponse.value) || feeResponse.value === null || feeResponse.value < 0) {
    throw new Error('Solana RPC did not return an exact, safe transaction fee for the prepared message.');
  }

  const addresses = keys.map((key) => key.toBase58());
  // The legacy Transaction overload accepts the requested post-simulation
  // account set as its third argument. The versioned-transaction config-object
  // overload is not compatible with this Meteora SDK's legacy transactions.
  // Omit the signer array for legacy Transaction simulation. Passing [] makes
  // web3.js call transaction.sign() with zero signers and throws "No signers".
  // The transaction already contains any required non-wallet partial signatures.
  const simulation = await options.connection.simulateTransaction(transaction, undefined, keys);
  if (simulation.value.err) {
    const logs = simulation.value.logs?.filter(Boolean).slice(-10).join('\n');
    throw new Error(
      'The exact transaction failed simulation. Nothing was signed or sent. '
      + JSON.stringify(simulation.value.err)
      + (logs ? '\n' + logs : ''),
    );
  }

  const after = simulation.value.accounts as unknown as SimulatedAccount[] | null;
  if (!after || after.length !== keys.length) {
    throw new Error(
      'This Solana RPC did not return every post-simulation account state. WELP cannot verify all account rent costs, so no wallet approval was opened.',
    );
  }

  const payerIndex = keys.findIndex((key) => key.equals(payer));
  const simulatedBalances = simulation.value as unknown as {
    preBalances?: number[] | null;
    postBalances?: number[] | null;
    fee?: number | null;
  };
  if (
    payerIndex < 0
    || !Array.isArray(simulatedBalances.preBalances)
    || !Array.isArray(simulatedBalances.postBalances)
    || simulatedBalances.preBalances.length !== keys.length
    || simulatedBalances.postBalances.length !== keys.length
    || simulatedBalances.preBalances.some((value) => !Number.isSafeInteger(value) || value < 0)
    || simulatedBalances.postBalances.some((value) => !Number.isSafeInteger(value) || value < 0)
    || simulatedBalances.preBalances[payerIndex] === undefined
    || simulatedBalances.postBalances[payerIndex] === undefined
  ) {
    throw new Error('The Solana RPC did not return complete, exact pre/post lamport balances for every simulated account. WELP cannot verify the total debit, so no wallet approval was requested.');
  }
  if (simulatedBalances.fee !== null && simulatedBalances.fee !== undefined
    && (!Number.isSafeInteger(simulatedBalances.fee)
      || simulatedBalances.fee < 0
      || simulatedBalances.fee !== feeResponse.value)) {
    throw new Error('The Solana simulation fee differs from getFeeForMessage. Refresh the quote before approving.');
  }

  const hints = new Map((options.accountHints ?? []).map((hint) => [
    hint.address.toBase58(),
    hint,
  ]));
  const permanentAccounts: SolanaRentAccountQuote[] = [];
  const temporaryRentAccounts: SolanaCostCharge[] = [];
  const accountRefunds: SolanaCostCharge[] = [];
  const rentSizes = new Set<number>();

  for (let index = 0; index < keys.length; index += 1) {
    const prior = before[index];
    const simulated = after[index];
    const hint = hints.get(addresses[index]);

    // The Instructions sysvar is injected by the Solana runtime, not created
    // or funded as a rent-paying account by this transaction. Some RPCs omit
    // it from the pre-state but return its transient instruction data in the
    // post-simulation account list, so it must never enter rent accounting.
    if (keys[index].equals(SYSVAR_INSTRUCTIONS_PUBKEY)) continue;

    // Some RPC simulation implementations return a zero-lamport account
    // object for an account that was created and closed within this same
    // transaction. Treat only an explicitly hinted, expected-to-close
    // temporary account this way; all other newly created accounts remain
    // subject to the normal rent-exemption check below.
    const closedTemporaryAccount = Boolean(
      hint?.temporaryRentSpaceBytes
      && hint.expectClosed
      && !prior
      && (!simulated || Number(simulated.lamports ?? 0) === 0),
    );
    if (closedTemporaryAccount && hint?.temporaryRentSpaceBytes) {
      rentSizes.add(hint.temporaryRentSpaceBytes);
      temporaryRentAccounts.push(charge(
        hint.label + ' (temporary; rent is returned in the same transaction)',
        0,
      ));
      continue;
    }

    if (!prior && simulated && simulated.executable !== true) {
      const space = dataSpace(simulated);
      rentSizes.add(space);
      const fundedLamports = Number(simulated.lamports ?? 0);
      if (!Number.isSafeInteger(fundedLamports) || fundedLamports < 0) {
        throw new Error('The simulation returned an invalid lamport balance for a newly created account.');
      }
      permanentAccounts.push({
        address: addresses[index],
        label: hint?.label ?? 'New on-chain account',
        dataSizeBytes: space,
        minimumRentLamports: 0,
        fundedLamports,
        rentSol: formatSol(fundedLamports),
      });
      continue;
    }

    if (hint?.temporaryRentSpaceBytes && !prior && !simulated) {
      rentSizes.add(hint.temporaryRentSpaceBytes);
      temporaryRentAccounts.push(charge(
        hint.label + ' (temporary; rent is returned in the same transaction)',
        0,
      ));
    }

    // An existing account closed by this transaction may be represented
    // either as null or as a zero-lamport account object by different RPC
    // simulation implementations. Only explicit expectClosed hints qualify.
    if (hint?.expectClosed && prior && (!simulated || Number(simulated.lamports ?? 0) === 0)) {
      const refundedLamports = Number(prior.lamports ?? 0);
      if (!Number.isSafeInteger(refundedLamports) || refundedLamports < 0) {
        throw new Error('The RPC returned an invalid pre-transaction balance for a closed temporary account.');
      }
      if (refundedLamports > 0) {
        accountRefunds.push(charge(hint.label + ' (closed and refunded)', refundedLamports));
      }
    }
  }

  const rentBySize = new Map<number, number>();
  await Promise.all([...rentSizes].map(async (space) => {
    const minimum = await options.connection.getMinimumBalanceForRentExemption(space, commitment);
    if (!Number.isSafeInteger(minimum) || minimum < 0) {
      throw new Error('Solana RPC returned an invalid rent-exemption quote for an account of ' + space + ' bytes.');
    }
    rentBySize.set(space, minimum);
  }));

  for (const account of permanentAccounts) {
    const minimum = rentBySize.get(account.dataSizeBytes);
    if (minimum === undefined) throw new Error('A newly created account is missing its rent-exemption quote.');
    if (account.fundedLamports < minimum) {
      throw new Error(
        'The simulated ' + account.label + ' (' + account.address + ', '
        + account.dataSizeBytes + ' bytes) holds ' + account.fundedLamports
        + ' lamports, below the current rent-exempt minimum of ' + minimum
        + ' lamports (short by ' + (minimum - account.fundedLamports)
        + '). WELP will not request a wallet signature.',
      );
    }
    account.minimumRentLamports = minimum;
    account.rentSol = formatSol(minimum);
  }

  for (const entry of temporaryRentAccounts) {
    const hint = (options.accountHints ?? []).find((item) =>
      entry.label.startsWith(item.label),
    );
    if (!hint?.temporaryRentSpaceBytes) continue;
    const minimum = rentBySize.get(hint.temporaryRentSpaceBytes);
    if (minimum === undefined) throw new Error('Temporary account rent could not be quoted.');
    entry.lamports = minimum;
    entry.sol = formatSol(minimum);
  }

  // A newly created account may hold more than its rent reserve. For example,
  // Meteora can route the pool-creation fee and the creator's first-buy SOL
  // through an account that is created in the same transaction. Those values
  // are itemized separately in additionalCharges, so counting the account's
  // full funded balance here would double-count them in debit reconciliation.
  // The full simulated balance is still checked against the rent minimum above.
  const permanentAccountRentLamports = sumSafeLamports(
    permanentAccounts.map((account) => account.minimumRentLamports),
    'Permanent account rent',
  );
  const temporaryRentLamports = sumSafeLamports(
    temporaryRentAccounts.map((item) => item.lamports),
    'Temporary account rent',
  );
  const accountRefundLamports = sumSafeLamports(
    accountRefunds.map((item) => item.lamports),
    'Account refunds',
  );
  const additionalCharges = (options.additionalCharges ?? []).map((item) => {
    if (!Number.isSafeInteger(item.lamports) || item.lamports < 0) {
      throw new Error('A transaction charge is invalid.');
    }
    return charge(item.label, item.lamports);
  });
  const expectedCredits = (options.expectedCredits ?? []).map((item) => {
    if (!Number.isSafeInteger(item.lamports) || item.lamports < 0) {
      throw new Error('An expected transaction credit is invalid.');
    }
    return charge(item.label, item.lamports);
  });
  const additionalChargeLamports = sumSafeLamports(
    additionalCharges.map((item) => item.lamports),
    'Additional transaction charges',
  );
  const expectedCreditLamports = sumSafeLamports(
    expectedCredits.map((item) => item.lamports),
    'Expected transaction credits',
  );
  const transactionFeeLamports = feeResponse.value;
  const payerBalanceLamports = Number(simulatedBalances.preBalances[payerIndex]);
  const postWalletBalanceLamports = Number(simulatedBalances.postBalances[payerIndex]);
  const netWalletDebitLamports = payerBalanceLamports - postWalletBalanceLamports;
  if (!Number.isSafeInteger(netWalletDebitLamports)) {
    throw new Error('The simulated wallet debit is outside the safe lamport range.');
  }

  // Every lamport must be explained. A tolerance, even a small one, can hide
  // an unquoted payment, omitted rent, or an incorrect expected-credit amount.
  const explainedNetDebit = BigInt(permanentAccountRentLamports)
    + BigInt(transactionFeeLamports)
    + BigInt(additionalChargeLamports)
    - BigInt(expectedCreditLamports)
    - BigInt(accountRefundLamports);
  const reconciliationDifference = BigInt(netWalletDebitLamports) - explainedNetDebit;
  const unmatchedAccountDeltas = keys
    .map((key, index) => {
      const beforeLamports = Number(simulatedBalances.preBalances?.[index] ?? 0);
      const afterLamports = Number(simulatedBalances.postBalances?.[index] ?? 0);
      return {
        address: addresses[index],
        label: hints.get(addresses[index])?.label ?? 'Unlabelled account',
        beforeLamports,
        afterLamports,
        deltaLamports: afterLamports - beforeLamports,
        index,
      };
    })
    .filter((item) => item.index !== payerIndex && item.deltaLamports !== 0)
    .sort((a, b) => Math.abs(b.deltaLamports) - Math.abs(a.deltaLamports))
    .slice(0, 12)
    .map((item) =>
      item.label + ' ' + item.address + ': ' + item.beforeLamports
      + ' -> ' + item.afterLamports + ' (' + (item.deltaLamports > 0 ? '+' : '')
      + item.deltaLamports + ' lamports)',
    );
  const reconciliationBreakdown = [
    'permanent rent ' + permanentAccountRentLamports,
    'network fee ' + transactionFeeLamports,
    'additional charges [' + additionalCharges.map((item) => item.label + '=' + item.lamports).join(', ') + ']',
    'account refunds [' + accountRefunds.map((item) => item.label + '=' + item.lamports).join(', ') + ']',
    'expected credits [' + expectedCredits.map((item) => item.label + '=' + item.lamports).join(', ') + ']',
    'temporary rent (returned in-transaction) ' + temporaryRentLamports,
    'unexplained difference ' + reconciliationDifference.toString(),
    'other account deltas [' + (unmatchedAccountDeltas.join('; ') || 'none returned') + ']',
  ].join('; ');
  if (reconciliationDifference !== 0n) {
    throw new Error(
      'WELP could not reconcile the live wallet debit to the exact lamport. '
      + 'Expected ' + explainedNetDebit.toString() + ' lamports; simulation reported ' + netWalletDebitLamports
      + '. Diagnostic: ' + reconciliationBreakdown
      + '. No wallet approval was opened.',
    );
  }

  const minimumWalletBalanceForExecutionLamports = exactLamportsNumber(
    BigInt(netWalletDebitLamports)
      + BigInt(accountRefundLamports)
      + BigInt(temporaryRentLamports)
      + BigInt(expectedCreditLamports) > 0n
      ? BigInt(netWalletDebitLamports)
        + BigInt(accountRefundLamports)
        + BigInt(temporaryRentLamports)
        + BigInt(expectedCreditLamports)
      : 0n,
    'Minimum wallet balance for transaction execution',
  );
  const fundingGapLamports = exactLamportsNumber(
    BigInt(minimumWalletBalanceForExecutionLamports) > BigInt(payerBalanceLamports)
      ? BigInt(minimumWalletBalanceForExecutionLamports) - BigInt(payerBalanceLamports)
      : 0n,
    'Additional wallet funding requirement',
  );

  return {
    network: options.network,
    commitment,
    simulationSlot: simulation.context.slot,
    transactionFeeLamports,
    transactionFeeSol: formatSol(transactionFeeLamports),
    permanentAccountRentLamports,
    permanentAccountRentSol: formatSol(permanentAccountRentLamports),
    permanentAccounts,
    temporaryRentLamports,
    temporaryRentSol: formatSol(temporaryRentLamports),
    temporaryRentAccounts,
    accountRefundLamports,
    accountRefundSol: formatSol(accountRefundLamports),
    accountRefunds,
    expectedCredits,
    additionalCharges,
    netWalletDebitLamports,
    netWalletDebitSol: formatSol(netWalletDebitLamports),
    payerBalanceLamports,
    payerBalanceSol: formatSol(payerBalanceLamports),
    fundingGapLamports,
    fundingGapSol: formatSol(fundingGapLamports),
    minimumWalletBalanceForExecutionLamports,
    minimumWalletBalanceForExecutionSol: formatSol(minimumWalletBalanceForExecutionLamports),
    optionalPriorityFeeLamports: 0,
  };
}
