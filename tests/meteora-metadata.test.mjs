import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildMeteoraTokenMetadata,
  uploadMeteoraTokenMetadataFromBytes,
} from '../lib/server/pump-metadata.ts';

const input = {
  name: 'WELP Token',
  symbol: 'WELP',
  description: 'A token launched through the WELP UP Meteora Launch Studio.',
  website: 'https://welpup.fun',
  twitter: 'https://x.com/welpup',
  telegram: 'https://t.me/welpup',
};
const imageUri = 'https://ipfs.io/ipfs/Qm' + 'a'.repeat(44);

test('Meteora metadata follows a Metaplex-compatible JSON shape and uses WELP UP links', () => {
  const metadata = buildMeteoraTokenMetadata(input, imageUri, 'image/png');
  assert.equal(metadata.name, input.name);
  assert.equal(metadata.symbol, input.symbol);
  assert.equal(metadata.image, imageUri);
  assert.equal(metadata.external_url, 'https://welpup.fun');
  assert.deepEqual(metadata.properties.files, [{ uri: imageUri, type: 'image/png' }]);
  assert.equal(metadata.website, 'https://welpup.fun/');
  assert.equal(metadata.twitter, input.twitter);
  assert.equal(metadata.telegram, input.telegram);
  assert.equal('createdOn' in metadata, false);
});

test('Meteora metadata rejects invalid token fields and insecure social links', () => {
  assert.throws(() => buildMeteoraTokenMetadata({ ...input, symbol: 'bad ticker' }, imageUri, 'image/png'));
  assert.throws(() => buildMeteoraTokenMetadata({ ...input, website: 'http://example.com' }, imageUri, 'image/png'));
  assert.throws(() => buildMeteoraTokenMetadata({ ...input, description: '' }, imageUri, 'image/png'));
});

test('Meteora uploader pins image before JSON and returns both immutable IPFS gateway URIs', async () => {
  const bytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);
  const cids = ['Qm' + 'b'.repeat(44), 'Qm' + 'c'.repeat(44)];
  const uploaded = [];
  const result = await uploadMeteoraTokenMetadataFromBytes(input, bytes, 'image/png', {
    jwt: 'test-token',
    fetch: async (_url, init) => {
      uploaded.push(init?.body);
      return new Response(JSON.stringify({ data: { cid: cids[uploaded.length - 1] } }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    },
  });
  assert.equal(uploaded.length, 2);
  assert.match(result.imageUri, new RegExp(cids[0] + '$'));
  assert.match(result.metadataUri, new RegExp(cids[1] + '$'));
});

test('Meteora uploader fails closed without Pinata credentials or valid image bytes', async () => {
  await assert.rejects(() => uploadMeteoraTokenMetadataFromBytes(input, new Uint8Array([1]), 'image/png', {
    jwt: '',
    fetch: async () => new Response('{}'),
  }), /metadata storage is not configured/i);
  await assert.rejects(() => uploadMeteoraTokenMetadataFromBytes(input, new Uint8Array([1]), 'image/png', {
    jwt: 'test-token',
    fetch: async () => new Response('{}'),
  }), /valid PNG, JPEG, or WebP image/i);
});
