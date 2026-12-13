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

function makePngHeader(width, height) {
  const bytes = new Uint8Array(24);
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0);
  bytes.set([0x00, 0x00, 0x00, 0x0d], 8);
  bytes.set([0x49, 0x48, 0x44, 0x52], 12);
  new DataView(bytes.buffer).setUint32(16, width, false);
  new DataView(bytes.buffer).setUint32(20, height, false);
  return bytes;
}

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
  const bytes = makePngHeader(64, 64);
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

test('Meteora uploader rejects invalid or oversized image dimensions before pinning', async () => {
  let fetchCalls = 0;
  const fetch = async () => {
    fetchCalls += 1;
    return new Response(JSON.stringify({ data: { cid: 'Qm' + 'b'.repeat(44) } }), { status: 200 });
  };
  await assert.rejects(
    () => uploadMeteoraTokenMetadataFromBytes(input, makePngHeader(0, 64), 'image/png', { jwt: 'test-token', fetch }),
    /dimensions must be between/i,
  );
  await assert.rejects(
    () => uploadMeteoraTokenMetadataFromBytes(input, makePngHeader(5000, 5000), 'image/png', { jwt: 'test-token', fetch }),
    /4096×4096|16 megapixels/i,
  );
  assert.equal(fetchCalls, 0);
});
