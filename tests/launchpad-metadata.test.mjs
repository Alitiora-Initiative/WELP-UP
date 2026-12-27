import assert from 'node:assert/strict';
import test from 'node:test';
import { resolvePublicIpfsMetadataUri } from '../lib/launchpad/metadata-gateway-uri.ts';
import {
  buildLaunchpadTokenMetadata,
  createLaunchpadImageUploadUrl,
  pinLaunchpadMetadataJson,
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
  assert.equal(value.external_url, input.website + '/');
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
  const cids = ['bafybeigdyrzt' + 'a'.repeat(35), 'bafybeigdyrzt' + 'b'.repeat(35)];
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


test('signed image uploads allow bounded multipart overhead and enforce the image-size and MIME limits', async () => {
  const requests = [];
  const result = await createLaunchpadImageUploadUrl(input, 'image/png', 5 * 1024 * 1024, png(), {
    jwt: 'server-only-test-jwt',
    fetch: async (url, init) => {
      requests.push({ url, init });
      return new Response(JSON.stringify({
        data: 'https://uploads.pinata.cloud/v3/files?X-Algorithm=PINATA1&X-Signature=test',
      }), { status: 200 });
    },
  });
  assert.equal(result.expiresInSeconds, 300);
  assert.match(result.uploadUrl, /^https:\/\/uploads\.pinata\.cloud\/v3\/files\?/);
  assert.equal(requests.length, 1);
  const sent = JSON.parse(String(requests[0].init.body));
  assert.equal(sent.network, 'public');
  assert.equal(sent.max_file_size, 5 * 1024 * 1024 + 64 * 1024);
  assert.deepEqual(sent.allow_mime_types, ['image/png']);
  assert.equal(requests[0].init.headers.Authorization, 'Bearer server-only-test-jwt');

  await assert.rejects(
    () => createLaunchpadImageUploadUrl(input, 'image/png', 5 * 1024 * 1024 + 1, png(), {
      jwt: 'server-only-test-jwt',
      fetch: async () => new Response(JSON.stringify({ data: 'https://uploads.pinata.cloud/v3/files?sig=x' }), { status: 200 }),
    }),
    /5 MB/i,
  );
  await assert.rejects(
    () => createLaunchpadImageUploadUrl(input, 'image/jpeg', 12, png(), {
      jwt: 'server-only-test-jwt',
      fetch: async () => new Response(JSON.stringify({ data: 'https://uploads.pinata.cloud/v3/files/123?sig=x' }), { status: 200 }),
    }),
    /does not match/i,
  );
});

test('signed upload URL must be an HTTPS Pinata v3 file URL', async () => {
  await assert.rejects(
    () => createLaunchpadImageUploadUrl(input, 'image/png', png().length, png(), {
      jwt: 'test-token',
      fetch: async () => new Response(JSON.stringify({ data: 'https://evil.example/upload' }), { status: 200 }),
    }),
    /outside the approved upload origin/i,
  );
});

test('metadata JSON completion pins a Metaplex document from an already uploaded image CID', async () => {
  const cids = ['bafybeigdyrzt' + 'c'.repeat(35)];
  const result = await pinLaunchpadMetadataJson(input, 'bafybeigdyrzt' + 'a'.repeat(35), 'image/png', {
    jwt: 'test-token',
    fetch: async (_url, init) => {
      const form = init?.body;
      assert.ok(form instanceof FormData);
      const blob = form.get('file');
      assert.ok(blob instanceof Blob);
      const json = JSON.parse(await blob.text());
      assert.equal(json.image, 'ipfs://bafybeigdyrzt' + 'a'.repeat(35));
      assert.equal(json.properties.files[0].type, 'image/png');
      return new Response(JSON.stringify({ data: { cid: cids[0] } }), { status: 200 });
    },
  });
  assert.equal(result.imageUri, 'ipfs://bafybeigdyrzt' + 'a'.repeat(35));
  assert.equal(result.metadataUri, 'ipfs://' + cids[0]);
});

test('pinned ipfs metadata URIs resolve to an approved public HTTPS gateway', () => {
  const cid = 'bafkreihdfhze6fbpapekzi43bggevzteimpk7acw65qseeh5feh4d2o4ya';
  assert.equal(
    resolvePublicIpfsMetadataUri('ipfs://' + cid),
    'https://gateway.pinata.cloud/ipfs/' + cid,
  );
  assert.equal(
    resolvePublicIpfsMetadataUri('https://ipfs.io/ipfs/' + cid),
    'https://ipfs.io/ipfs/' + cid,
  );
  assert.equal(
    resolvePublicIpfsMetadataUri('https://gateway.pinata.cloud/ipfs/' + cid),
    'https://gateway.pinata.cloud/ipfs/' + cid,
  );
});

test('metadata gateway resolution rejects non-public, malformed and non-IPFS URLs', () => {
  for (const value of [
    'ipfs://',
    'ipfs://not-a-cid',
    'http://gateway.pinata.cloud/ipfs/bafybeigdyrzt',
    'https://example.com/ipfs/bafybeigdyrzt',
    'https://gateway.pinata.cloud/not-ipfs/bafybeigdyrzt',
    'https://user:pass@gateway.pinata.cloud/ipfs/bafybeigdyrzt',
  ]) {
    assert.throws(() => resolvePublicIpfsMetadataUri(value), undefined, value);
  }
});
