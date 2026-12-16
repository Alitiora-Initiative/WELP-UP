import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { Keypair, PublicKey } from '@solana/web3.js';
import { validateMainnetConfigRpcRequest } from '../lib/server/mainnet-config-rpc-policy.ts';

const PARTNER = 'Dj3VK3nM2R7n6wWJ7HLZ8SzbjzX3fC3d9A3zj9QfNxRscr';
const DBC_PROGRAM = 'dbcij3LWUppWqq96dh6gJWwBifmcgFLSB5D4DuSMaqN';

function validate(method, params) {
  return validateMainnetConfigRpcRequest(method, params, PARTNER, DBC_PROGRAM);
}

test('Mainnet admin proxy permits bounded base64 multi-account reads used by config verification', () => {
  const addresses = [Keypair.generate().publicKey.toBase58(), Keypair.generate().publicKey.toBase58()];
  assert.equal(validate('getMultipleAccounts', [addresses, {
    commitment: 'confirmed',
    encoding: 'base64',
    dataSlice: { offset: 0, length: 256 },
  }]), null);
  assert.match(validate('getMultipleAccounts', [[], { encoding: 'base64' }]) ?? '', /1–16/);
  assert.match(validate('getMultipleAccounts', [Array.from({ length: 17 }, () => Keypair.generate().publicKey.toBase58())]) ?? '', /1–16/);
  assert.match(validate('getMultipleAccounts', [['not-a-public-key']]) ?? '', /invalid Solana public key/);
  assert.match(validate('getMultipleAccounts', [[addresses[0]], { encoding: 'jsonParsed' }]) ?? '', /base64/);
  assert.match(validate('getMultipleAccounts', [[addresses[0]], { dataSlice: { offset: 0, length: 1025 } }]) ?? '', /1,024 bytes/);
  assert.match(validate('getMultipleAccounts', [[addresses[0], addresses[0]]]) ?? '', /duplicate/);
});

test('Mainnet admin proxy read allowlist includes standard slot, epoch and version reads', () => {
  const route = readFileSync(new URL('../app/api/mainnet-config/rpc/route.ts', import.meta.url), 'utf8');
  for (const method of ['getGenesisHash', 'getProgramAccounts', 'getAccountInfo', 'getMultipleAccounts',
    'getLatestBlockhash', 'getSlot', 'getEpochInfo', 'getBlockTime', 'getVersion',
    'getMinimumBalanceForRentExemption', 'getFeeForMessage', 'getBalance', 'getBlockHeight',
    'getSignatureStatuses', 'getTransaction', 'simulateTransaction', 'sendTransaction']) {
    assert.ok(route.includes("'" + method + "'"), 'missing allowlisted RPC method: ' + method);
  }
  assert.match(route, /RPC method "' \+ body\.method \+ '" is not enabled/);
});

test('RPC transaction writes remain limited to config initialization', () => {
  const route = readFileSync(new URL('../app/api/mainnet-config/rpc/route.ts', import.meta.url), 'utf8');
  const policy = readFileSync(new URL('../lib/server/mainnet-config-rpc-policy.ts', import.meta.url), 'utf8');
  assert.match(route, /validateMainnetConfigRpcRequest/);
  assert.match(policy, /single create_config2 instruction/);
  assert.match(policy, /transaction\.verifySignatures\(true\)/);
  assert.doesNotMatch(policy, /createPoolWithFirstBuy|swap2|claimPartnerTradingFee|migratePool/);
});
