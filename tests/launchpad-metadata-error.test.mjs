import assert from 'node:assert/strict';
import test from 'node:test';
import { metadataErrorMessage } from '../lib/launchpad/metadata-error.ts';

test('metadata upload errors extract nested provider messages', () => {
  assert.equal(
    metadataErrorMessage({ error: { message: 'Pinata rejected the upload.' } }, 'Upload failed.'),
    'Pinata rejected the upload.',
  );
  assert.equal(
    metadataErrorMessage({ errors: [{ detail: 'Upload URL expired.' }] }, 'Upload failed.'),
    'Upload URL expired.',
  );
  assert.equal(
    metadataErrorMessage(new Error('Network request failed.'), 'Upload failed.'),
    'Network request failed.',
  );
});

test('metadata upload errors never display object stringification', () => {
  assert.equal(
    metadataErrorMessage({ error: { code: 'UPLOAD_DENIED' } }, 'Pinata upload failed.'),
    'Pinata upload failed.',
  );
  assert.equal(
    metadataErrorMessage(new Error('[object Object]'), 'Metadata upload failed.'),
    'Metadata upload failed.',
  );
  assert.equal(metadataErrorMessage(null, 'Upload failed.'), 'Upload failed.');
});

test('metadata upload error text is bounded', () => {
  assert.equal(metadataErrorMessage('x'.repeat(600), 'Upload failed.').length, 500);
});
