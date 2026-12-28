import assert from 'node:assert/strict';
import test from 'node:test';
import {
  validateAndNormalizeMainnetFeeClaimRpcRequest,
} from '../lib/server/mainnet-fee-claim-rpc-options.ts';

const SIGNED_TRANSACTION = 'YWJj';

test('fee-claim broadcast restores the JSON-RPC default when web3.js omits skipPreflight=false', () => {
  const result = validateAndNormalizeMainnetFeeClaimRpcRequest('sendTransaction', [
    SIGNED_TRANSACTION,
    {
      encoding: 'base64',
      preflightCommitment: 'confirmed',
      maxRetries: 3,
    },
  ]);

  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.deepEqual(result.params[0], SIGNED_TRANSACTION);
  assert.deepEqual(result.params[1], {
    encoding: 'base64',
    preflightCommitment: 'confirmed',
    maxRetries: 3,
    skipPreflight: false,
  });
});

test('fee-claim broadcast preserves explicit safe false and a lower retry limit', () => {
  const result = validateAndNormalizeMainnetFeeClaimRpcRequest('sendTransaction', [
    SIGNED_TRANSACTION,
    {
      encoding: 'base64',
      skipPreflight: false,
      preflightCommitment: 'confirmed',
      maxRetries: 1,
      minContextSlot: 123,
    },
  ]);

  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.deepEqual(result.params[1], {
    encoding: 'base64',
    skipPreflight: false,
    preflightCommitment: 'confirmed',
    maxRetries: 1,
    minContextSlot: 123,
  });
});

test('fee-claim broadcast defaults an omitted retry count to the bounded maximum of three', () => {
  const result = validateAndNormalizeMainnetFeeClaimRpcRequest('sendTransaction', [
    SIGNED_TRANSACTION,
    { encoding: 'base64', preflightCommitment: 'confirmed' },
  ]);

  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal((result.params[1] as { maxRetries: number }).maxRetries, 3);
  assert.equal((result.params[1] as { skipPreflight: boolean }).skipPreflight, false);
});

test('fee-claim broadcast rejects disabled preflight and malformed skipPreflight values', () => {
  for (const skipPreflight of [true, null, 'false', 0]) {
    const result = validateAndNormalizeMainnetFeeClaimRpcRequest('sendTransaction', [
      SIGNED_TRANSACTION,
      {
        encoding: 'base64',
        preflightCommitment: 'confirmed',
        skipPreflight,
      },
    ]);
    assert.equal(result.ok, false, 'skipPreflight=' + String(skipPreflight) + ' must be rejected');
  }
});

test('fee-claim broadcast rejects unsafe retry counts, commitment overrides and extra options', () => {
  const invalidOptions = [
    { encoding: 'base64', preflightCommitment: 'confirmed', maxRetries: 4 },
    { encoding: 'base64', preflightCommitment: 'processed', maxRetries: 3 },
    { encoding: 'base64', preflightCommitment: 'confirmed', maxRetries: -1 },
    { encoding: 'base64', preflightCommitment: 'confirmed', maxRetries: 3, skipConfirmation: true },
  ];

  for (const options of invalidOptions) {
    const result = validateAndNormalizeMainnetFeeClaimRpcRequest('sendTransaction', [
      SIGNED_TRANSACTION,
      options,
    ]);
    assert.equal(result.ok, false);
  }
});

test('fee-claim simulations retain their separate unsigned simulation options', () => {
  const params = [
    SIGNED_TRANSACTION,
    {
      encoding: 'base64',
      commitment: 'confirmed',
      sigVerify: false,
      replaceRecentBlockhash: false,
    },
  ];
  const result = validateAndNormalizeMainnetFeeClaimRpcRequest('simulateTransaction', params);

  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.deepEqual(result.params, params);
});

test('fee-claim RPC rejects unknown methods and malformed options', () => {
  assert.equal(
    validateAndNormalizeMainnetFeeClaimRpcRequest('requestAirdrop', []).ok,
    false,
  );
  assert.equal(
    validateAndNormalizeMainnetFeeClaimRpcRequest('sendTransaction', [SIGNED_TRANSACTION]).ok,
    false,
  );
  assert.equal(
    validateAndNormalizeMainnetFeeClaimRpcRequest('sendTransaction', [
      SIGNED_TRANSACTION,
      { encoding: 'json', preflightCommitment: 'confirmed' },
    ]).ok,
    false,
  );
});
