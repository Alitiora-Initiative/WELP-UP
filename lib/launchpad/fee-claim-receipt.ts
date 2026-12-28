/**
 * Reconstruct the SOL paid out by a DBC fee claim from transaction balance
 * deltas. The Meteora SDK may create the receiver's base-token ATA during the
 * claim; its rent is a real payer debit but is not part of the SOL fee payout.
 */
export type FeeClaimReceiptBalanceInput = {
  accountKeys: readonly string[];
  payerAddress: string;
  feeReceiverBaseTokenAta: string;
  preBalances: readonly number[];
  postBalances: readonly number[];
  transactionFeeLamports: number;
};

function checkedLamports(value: number, label: string): bigint {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new Error('The confirmed claim returned an invalid ' + label + ' balance.');
  }
  return BigInt(value);
}

export function calculateFeeClaimReceivedLamports(
  input: FeeClaimReceiptBalanceInput,
): bigint {
  const count = input.accountKeys.length;
  if (
    count === 0
    || input.preBalances.length !== count
    || input.postBalances.length !== count
  ) {
    throw new Error('The confirmed claim returned incomplete account balance changes.');
  }

  const payerIndex = input.accountKeys.indexOf(input.payerAddress);
  if (payerIndex < 0) {
    throw new Error('The confirmed claim balance changes do not include the connected wallet.');
  }

  if (!Number.isSafeInteger(input.transactionFeeLamports) || input.transactionFeeLamports < 0) {
    throw new Error('The confirmed claim returned an invalid network fee.');
  }

  const payerBefore = checkedLamports(input.preBalances[payerIndex], 'pre-transaction wallet');
  const payerAfter = checkedLamports(input.postBalances[payerIndex], 'post-transaction wallet');
  const fee = BigInt(input.transactionFeeLamports);

  // Only the canonical receiver ATA is adjusted. If it was created by this
  // transaction, its observed lamport increase is rent locked in the account.
  // If it already existed or was omitted, its delta is zero.
  const ataIndex = input.accountKeys.indexOf(input.feeReceiverBaseTokenAta);
  let ataLamportDelta = 0n;
  if (ataIndex >= 0) {
    const ataBefore = checkedLamports(input.preBalances[ataIndex], 'pre-transaction fee receiver ATA');
    const ataAfter = checkedLamports(input.postBalances[ataIndex], 'post-transaction fee receiver ATA');
    ataLamportDelta = ataAfter - ataBefore;
  }

  return payerAfter - payerBefore + fee + ataLamportDelta;
}
