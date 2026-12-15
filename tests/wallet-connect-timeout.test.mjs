import assert from 'node:assert/strict';
import test from 'node:test';
import { connectWalletWithTimeout } from '../lib/client/wallet-connect.ts';

test('wallet connection resolves without resetting a successful request', async () => {
  let resetCount = 0;
  const result = await connectWalletWithTimeout(
    async () => 'connected',
    () => { resetCount += 1; },
    100,
  );
  assert.equal(result, 'connected');
  assert.equal(resetCount, 0);
});

test('wallet connection timeout resets the pending action so the user can retry', async () => {
  let resetCount = 0;
  await assert.rejects(
    connectWalletWithTimeout(
      () => new Promise(() => {}),
      () => { resetCount += 1; },
      5,
    ),
    /Wallet connection timed out/,
  );
  assert.equal(resetCount, 1);
});

test('wallet provider errors are propagated and the action is reset', async () => {
  let resetCount = 0;
  await assert.rejects(
    connectWalletWithTimeout(
      async () => { throw new Error('provider returned invalid response'); },
      () => { resetCount += 1; },
      100,
    ),
    /provider returned invalid response/,
  );
  assert.equal(resetCount, 1);
});
