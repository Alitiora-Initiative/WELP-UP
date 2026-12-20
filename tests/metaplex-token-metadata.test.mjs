import assert from 'node:assert/strict';
import test from 'node:test';
import { decodeMetaplexTokenMetadataAccount } from '../lib/launchpad/metaplex-token-metadata.ts';

function borshString(value) {
  const bytes = new TextEncoder().encode(value);
  const length = Buffer.alloc(4);
  length.writeUInt32LE(bytes.length);
  return Buffer.concat([length, Buffer.from(bytes)]);
}

function metadataAccount({ name = 'WELP Sample', symbol = 'SAMPLE', uri = 'ipfs://bafybeigdyrzt' } = {}) {
  return Buffer.concat([
    Buffer.from([4]),
    Buffer.alloc(64),
    borshString(name),
    borshString(symbol),
    borshString(uri),
  ]);
}

test('decodes name, symbol and URI from a Metaplex MetadataV1 account', () => {
  assert.deepEqual(
    decodeMetaplexTokenMetadataAccount(metadataAccount()),
    { name: 'WELP Sample', symbol: 'SAMPLE', uri: 'ipfs://bafybeigdyrzt' },
  );
});

test('trims Metaplex fixed-width string padding', () => {
  assert.deepEqual(
    decodeMetaplexTokenMetadataAccount(metadataAccount({
      name: 'WELP Sample'.padEnd(32, '\0'),
      symbol: 'SAMPLE'.padEnd(10, '\0'),
    })),
    { name: 'WELP Sample', symbol: 'SAMPLE', uri: 'ipfs://bafybeigdyrzt' },
  );
});

test('rejects wrong account keys, truncated strings and unreasonable lengths', () => {
  const wrongKey = metadataAccount();
  wrongKey[0] = 1;
  assert.equal(decodeMetaplexTokenMetadataAccount(wrongKey), null);
  assert.equal(decodeMetaplexTokenMetadataAccount(Buffer.from([4, 0, 0])), null);
  assert.equal(decodeMetaplexTokenMetadataAccount(metadataAccount({ name: 'x'.repeat(129) })), null);
  assert.equal(decodeMetaplexTokenMetadataAccount(metadataAccount({ uri: 'x'.repeat(201) })), null);
});
