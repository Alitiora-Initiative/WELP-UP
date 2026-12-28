import assert from 'node:assert/strict';
import test from 'node:test';
import { calculateFeeClaimReceivedLamports } from '../lib/launchpad/fee-claim-receipt.ts';

const payer = 'creator-or-partner-wallet';
const receiverAta = 'fee-receiver-base-token-ata';

test('fee claim receipt restores persistent ATA rent to isolate the SOL proceeds', () => {
  const claimLamports = 24_206;
  const networkFeeLamports = 5_000;
  const permanentAtaRentLamports = 754_475;
  const payerBefore = 9_400_000;
  const payerAfter = payerBefore
    + claimLamports
    - networkFeeLamports
    - permanentAtaRentLamports;

  const received = calculateFeeClaimReceivedLamports({
    accountKeys: [payer, receiverAta],
    payerAddress: payer,
    feeReceiverBaseTokenAta: receiverAta,
    preBalances: [payerBefore, 0],
    postBalances: [payerAfter, permanentAtaRentLamports],
    transactionFeeLamports: networkFeeLamports,
  });

  assert.equal(received, BigInt(claimLamports));
});

test('fee claim receipt does not add rent when the receiver ATA already existed', () => {
  const claimLamports = 24_202;
  const networkFeeLamports = 5_000;
  const payerBefore = 9_400_000;

  const received = calculateFeeClaimReceivedLamports({
    accountKeys: [payer, receiverAta],
    payerAddress: payer,
    feeReceiverBaseTokenAta: receiverAta,
    preBalances: [payerBefore, 754_475],
    postBalances: [payerBefore + claimLamports - networkFeeLamports, 754_475],
    transactionFeeLamports: networkFeeLamports,
  });

  assert.equal(received, BigInt(claimLamports));
});

test('fee claim receipt works when the existing receiver ATA is omitted from the message', () => {
  const claimLamports = 24_206;
  const networkFeeLamports = 5_000;
  const payerBefore = 9_400_000;

  const received = calculateFeeClaimReceivedLamports({
    accountKeys: [payer],
    payerAddress: payer,
    feeReceiverBaseTokenAta: receiverAta,
    preBalances: [payerBefore],
    postBalances: [payerBefore + claimLamports - networkFeeLamports],
    transactionFeeLamports: networkFeeLamports,
  });

  assert.equal(received, BigInt(claimLamports));
});

test('fee claim receipt removes rent refunded by a closed receiver ATA from the payout', () => {
  const claimLamports = 24_206;
  const networkFeeLamports = 5_000;
  const ataRentRefundLamports = 754_475;
  const payerBefore = 9_400_000;

  const received = calculateFeeClaimReceivedLamports({
    accountKeys: [payer, receiverAta],
    payerAddress: payer,
    feeReceiverBaseTokenAta: receiverAta,
    preBalances: [payerBefore, ataRentRefundLamports],
    postBalances: [payerBefore + claimLamports - networkFeeLamports + ataRentRefundLamports, 0],
    transactionFeeLamports: networkFeeLamports,
  });

  assert.equal(received, BigInt(claimLamports));
});

test('fee claim receipt rejects incomplete or malformed confirmation balances', () => {
  assert.throws(() => calculateFeeClaimReceivedLamports({
    accountKeys: [payer, receiverAta],
    payerAddress: payer,
    feeReceiverBaseTokenAta: receiverAta,
    preBalances: [100],
    postBalances: [95, 5],
    transactionFeeLamports: 5,
  }), /incomplete account balance changes/);

  assert.throws(() => calculateFeeClaimReceivedLamports({
    accountKeys: [payer],
    payerAddress: 'different-wallet',
    feeReceiverBaseTokenAta: receiverAta,
    preBalances: [100],
    postBalances: [95],
    transactionFeeLamports: 5,
  }), /do not include the connected wallet/);
});
