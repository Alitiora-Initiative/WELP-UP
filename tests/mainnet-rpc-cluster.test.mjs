import assert from 'node:assert/strict';
import test from 'node:test';
import { getRpcUrl } from '../src/config/launchpad.ts';

const keys = ['HELIUS_RPC_URL', 'HELIUS_API_KEY'];
const original = Object.fromEntries(keys.map((key) => [key, process.env[key]]));

function restoreEnvironment() {
  for (const key of keys) {
    if (original[key] === undefined) delete process.env[key];
    else process.env[key] = original[key];
  }
}

test('Mainnet never reuses a Devnet Helius endpoint when an API key is available', () => {
  try {
    process.env.HELIUS_RPC_URL = 'https://devnet.helius-rpc.com/?api-key=devnet-example';
    process.env.HELIUS_API_KEY = 'mainnet-example';
    assert.equal(
      getRpcUrl('mainnet-beta'),
      'https://mainnet.helius-rpc.com/?api-key=mainnet-example',
    );
  } finally {
    restoreEnvironment();
  }
});

test('Mainnet accepts only an explicit Mainnet Helius endpoint without an API key', () => {
  try {
    delete process.env.HELIUS_API_KEY;
    process.env.HELIUS_RPC_URL = 'https://mainnet.helius-rpc.com/?api-key=mainnet-example';
    assert.equal(getRpcUrl('mainnet-beta'), process.env.HELIUS_RPC_URL);
    process.env.HELIUS_RPC_URL = 'https://devnet.helius-rpc.com/?api-key=devnet-example';
    assert.equal(getRpcUrl('mainnet-beta'), 'https://api.mainnet-beta.solana.com');
  } finally {
    restoreEnvironment();
  }
});

test('Devnet continues to use its explicitly configured Devnet Helius endpoint', () => {
  try {
    process.env.HELIUS_RPC_URL = 'https://devnet.helius-rpc.com/?api-key=devnet-example';
    process.env.HELIUS_API_KEY = 'shared-example';
    assert.equal(getRpcUrl('devnet'), process.env.HELIUS_RPC_URL);
  } finally {
    restoreEnvironment();
  }
});
