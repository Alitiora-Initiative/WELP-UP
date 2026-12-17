import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { Keypair } from '@solana/web3.js';
import { validateCreatorLaunchRpcRequest } from '../lib/server/creator-launch-rpc-policy.ts';

const KEYS = Array.from({ length: 101 }, () => Keypair.generate().publicKey.toBase58());
const SAMPLE_TRANSACTION = Buffer.alloc(256, 7).toString('base64');
const SAMPLE_MESSAGE = Buffer.alloc(128, 9).toString('base64');
const SIGNATURE = '1'.repeat(64);

function validate(method, params = []) {
  return validateCreatorLaunchRpcRequest(method, params);
}

test('creator proxy accepts only its explicit read and simulation method set', () => {
  for (const method of [
    'getGenesisHash',
    'getVersion',
    'getAccountInfo',
    'getMultipleAccounts',
    'getLatestBlockhash',
    'getSlot',
    'getEpochInfo',
    'getBlockTime',
    'getMinimumBalanceForRentExemption',
    'getFeeForMessage',
    'getBalance',
    'getBlockHeight',
    'getSignatureStatuses',
    'getTransaction',
  ]) assert.equal(validate(method, method === 'getGenesisHash' ? [] : validParams(method)), null, method);

  for (const method of [
    'sendTransaction',
    'sendRawTransaction',
    'requestAirdrop',
    'getProgramAccounts',
    'getTokenAccountsByOwner',
    'getSupply',
    'simulateTransactionWithCommitment',
  ]) assert.match(validate(method, []), /not enabled|not enabled/i, method);
});

function validParams(method) {
  switch (method) {
    case 'getVersion': return [{ commitment: 'confirmed' }];
    case 'getAccountInfo': return [KEYS[0], { commitment: 'confirmed', encoding: 'base64' }];
    case 'getMultipleAccounts': return [[KEYS[0], KEYS[1]], { commitment: 'confirmed', encoding: 'base64' }];
    case 'getLatestBlockhash':
    case 'getSlot':
    case 'getBlockHeight': return [{ commitment: 'confirmed' }];
    case 'getEpochInfo': return [{ commitment: 'confirmed' }];
    case 'getBlockTime': return [123];
    case 'getMinimumBalanceForRentExemption': return [165, { commitment: 'confirmed' }];
    case 'getFeeForMessage': return [SAMPLE_MESSAGE, { commitment: 'confirmed', encoding: 'base64' }];
    case 'getBalance': return [KEYS[0], { commitment: 'confirmed' }];
    case 'getSignatureStatuses': return [[SIGNATURE], { searchTransactionHistory: true }];
    case 'getTransaction': return [SIGNATURE, { commitment: 'confirmed', maxSupportedTransactionVersion: 0 }];
    case 'simulateTransaction': return [SAMPLE_TRANSACTION, {
      commitment: 'confirmed',
      encoding: 'base64',
      replaceRecentBlockhash: true,
      accounts: { encoding: 'base64', addresses: [KEYS[0], KEYS[1]] },
    }];
    default: return [];
  }
}

test('creator account reads are bounded, canonical and duplicate-free', () => {
  assert.equal(validate('getAccountInfo', [KEYS[0]]), null);
  assert.equal(validate('getAccountInfo', ['not-a-key']), 'Account reads are limited to 1–100 valid Solana public keys.');
  assert.equal(validate('getAccountInfo', [KEYS[0], { commitment: 'confirmed', dataSlice: { offset: 0, length: 1 } }]), 'RPC options contain an unsupported field or are not a JSON object.');
  assert.equal(validate('getMultipleAccounts', [KEYS.slice(0, 100)]), null);
  assert.match(validate('getMultipleAccounts', [KEYS]), /1–100/);
  assert.match(validate('getMultipleAccounts', [[KEYS[0], KEYS[0]]]), /duplicate/);
  assert.match(validate('getBalance', [KEYS[0], { commitment: 'recent' }]), /commitment/);
});

test('creator fee, rent and slot requests reject invalid values and unexpected options', () => {
  assert.equal(validate('getMinimumBalanceForRentExemption', [1_048_576]), null);
  assert.match(validate('getMinimumBalanceForRentExemption', [1_048_577]), /bounded account size/);
  assert.match(validate('getMinimumBalanceForRentExemption', [-1]), /bounded account size/);
  assert.equal(validate('getFeeForMessage', [SAMPLE_MESSAGE]), null);
  assert.match(validate('getFeeForMessage', ['not-base64']), /canonical base64/);
  assert.match(validate('getSlot', [{ commitment: 'confirmed', votePubkey: KEYS[0] }]), /unsupported field/);
  assert.match(validate('getBlockTime', [-1]), /non-negative slot/);
  assert.match(validate('getBlockHeight', [{ minContextSlot: Number.MAX_SAFE_INTEGER + 1 }]), /minContextSlot/);
});

test('creator confirmation reads accept bounded signatures and reject malformed inputs', () => {
  assert.equal(validate('getSignatureStatuses', [[SIGNATURE], { searchTransactionHistory: true }]), null);
  assert.match(validate('getSignatureStatuses', [[SIGNATURE, SIGNATURE]]), /duplicate/);
  assert.match(validate('getSignatureStatuses', [Array(11).fill(SIGNATURE)]), /1–10/);
  assert.match(validate('getSignatureStatuses', [['not a signature']]), /base58/);
  assert.equal(validate('getTransaction', [SIGNATURE, { commitment: 'confirmed', maxSupportedTransactionVersion: 0 }]), null);
  assert.match(validate('getTransaction', [SIGNATURE, { commitment: 'confirmed', encoding: 'jsonParsed' }]), /json or base64/);
  assert.match(validate('getTransaction', [SIGNATURE, { maxSupportedTransactionVersion: 1 }]), /version-0/);
});

test('creator simulation rejects malformed transaction bytes after validating bounded options', () => {
  assert.match(validate('simulateTransaction', [SAMPLE_TRANSACTION, {
    replaceRecentBlockhash: true,
    commitment: 'confirmed',
    accounts: { encoding: 'base64', addresses: KEYS.slice(0, 100) },
  }]), /bounded serialized legacy Solana creator-launch transaction/);
  assert.match(validate('simulateTransaction', [SAMPLE_TRANSACTION, { sigVerify: true }]), /must not verify signatures/);
  assert.match(validate('simulateTransaction', [SAMPLE_TRANSACTION, {
    accounts: { encoding: 'base64', addresses: KEYS },
  }]), /1–100/);
  assert.match(validate('simulateTransaction', [SAMPLE_TRANSACTION, { encoding: 'jsonParsed' }]), /base64 encoding/);
  assert.match(validate('simulateTransaction', [SAMPLE_TRANSACTION, { skipPreflight: true }]), /unsupported field/);
  const oversized = Buffer.alloc(1_233, 1).toString('base64');
  assert.match(validate('simulateTransaction', [oversized]), /bounded, canonical base64 transaction/);
});

test('creator proxy rejects malformed messages and unsupported write capabilities', () => {
  assert.match(validate('sendTransaction', [SAMPLE_TRANSACTION]), /No transaction was submitted/);
  assert.match(validate('sendRawTransaction', [SAMPLE_TRANSACTION]), /No transaction was submitted/);
  assert.match(validate('requestAirdrop', [KEYS[0], 1]), /No transaction was submitted/);
  assert.match(validate('getAccountInfo', [KEYS[0], { commitment: 'confirmed', encoding: 'base58' }]), /base64 encoding/);
  assert.match(validate('simulateTransaction', [SAMPLE_TRANSACTION, { minContextSlot: -1 }]), /minContextSlot/);
});

test('creator Mainnet reads use the new proxy while wallet broadcasts remain separate', () => {
  const source = readFileSync(new URL('../lib/launchpad/browser-transactions.ts', import.meta.url), 'utf8');
  const route = readFileSync(new URL('../app/api/creator-launch/rpc/route.ts', import.meta.url), 'utf8');
  const factory = source.slice(
    source.indexOf('function connectionForActiveCluster'),
    source.indexOf('function assertCreatorWallet'),
  );
  assert.match(factory, /\/api\/creator-launch\/rpc/);
  assert.match(source, /internal\.connection\.sendRawTransaction/);
  assert.match(source, /encodeBase58/);
  assert.match(source, /Do not automatically replay the transaction/);
  assert.match(source, /signAndSendMeteoraTransaction/);
  assert.match(route, /body\.method === 'sendTransaction'/);
  assert.match(route, /validateCreatorLaunchBroadcastRequest/);
  assert.doesNotMatch(route, /sendRawTransaction|requestAirdrop/);
});
