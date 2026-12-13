import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildLaunchpadTokenMetadata,
  uploadLaunchpadMetadata,
  validateLaunchpadImage,
} from '../lib/server/launchpad-metadata.ts';

const input = {
  name: 'Curve Coin',
  symbol: 'CURVE',
  description: 'A token launched on WELP UP using Meteora DBC.',
  website: 'https://welpup.fun',
  twitter: 'https://x.com/welpup',
  telegram: 'https://t.me/welpup',
};

function png() {
  return Uint8Array.of(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0);
}

test('launch metadata is Metaplex-compatible and preserves the image MIME type', () => {
  const value = buildLaunchpadTokenMetadata(input, 'ipfs://bafybeigdyrzt', 'image/png');
  assert.equal(value.name, input.name);
  assert.equal(value.symbol, input.symbol);
  assert.equal(value.image, 'ipfs://bafybeigdyrzt');
  assert.deepEqual(value.properties.files, [{ uri: 'ipfs://bafybeigdyrzt', type: 'image/png' }]);
  assert.equal(value.external_url, input.website);
  assert.equal(value.extensions.twitter, input.twitter);
  assert.equal(value.extensions.telegram, input.telegram);
});

test('image validation accepts PNG JPEG WEBP and GIF signatures', () => {
  validateLaunchpadImage(png(), 'image/png');
  validateLaunchpadImage(Uint8Array.of(0xff, 0xd8, 0xff, 1), 'image/jpeg');
  validateLaunchpadImage(Uint8Array.of(82, 73, 70, 70, 1, 0, 0, 0, 87, 69, 66, 80), 'image/webp');
  validateLaunchpadImage(new TextEncoder().encode('GIF89a123'), 'image/gif');
  assert.throws(() => validateLaunchpadImage(png(), 'image/jpeg'), /does not match/i);
  assert.throws(() => validateLaunchpadImage(new Uint8Array(5 * 1024 * 1024 + 1), 'image/png'), /5 MB/i);
});

test('Pinata pins image before JSON and returns public IPFS URIs using only supplied JWT', async () => {
  const uploaded = [];
  const cids = ['bafyimage000000000000000000000000000000000000', 'bafymeta000000000000000000000000000000000000'];
  const result = await uploadLaunchpadMetadata(input, png(), 'image/png', {
    jwt: 'test-token',
    fetch: async (_url, init) => {
      uploaded.push(init?.body);
      return new Response(JSON.stringify({ data: { cid: cids[uploaded.length - 1] } }), { status: 200 });
    },
  });
  assert.equal(uploaded.length, 2);
  assert.equal(result.imageUri, 'ipfs://' + cids[0]);
  assert.equal(result.metadataUri, 'ipfs://' + cids[1]);
});

test('launch metadata refuses invalid fields, insecure links and a missing Pinata secret', async () => {
  assert.throws(() => buildLaunchpadTokenMetadata({ ...input, symbol: 'bad ticker' }, 'ipfs://bafy', 'image/png'));
  assert.throws(() => buildLaunchpadTokenMetadata({ ...input, website: 'http://example.com' }, 'ipfs://bafy', 'image/png'));
  await assert.rejects(() => uploadLaunchpadMetadata(input, png(), 'image/png', { jwt: '', fetch: async () => new Response('{}') }), /PINATA_JWT/i);
});
