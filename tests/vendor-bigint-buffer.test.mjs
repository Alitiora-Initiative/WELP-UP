import assert from 'node:assert/strict';
import test from 'node:test';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const {
  toBigIntBE,
  toBigIntLE,
  toBufferBE,
  toBufferLE,
} = require('bigint-buffer');

test('vendored BigInt buffer conversions preserve endian round-trips at 33 and 257 bytes', () => {
  for (const width of [33, 257]) {
    const value = 0xdeadbeefn;
    const bigEndian = toBufferBE(value, width);
    const littleEndian = toBufferLE(value, width);

    assert.equal(bigEndian.length, width);
    assert.equal(littleEndian.length, width);
    assert.equal(toBigIntBE(bigEndian), value);
    assert.equal(toBigIntLE(littleEndian), value);
  }
});

test('vendored toBigIntLE safely reads non-word-aligned buffers', () => {
  for (const width of [33, 257]) {
    const input = Buffer.alloc(width, 0xff);
    const expected = (1n << BigInt(width * 8)) - 1n;

    assert.equal(toBigIntLE(input), expected);
    assert.equal(toBigIntBE(input), expected);
  }
});

test('vendored BigInt buffer conversions validate argument types and widths', () => {
  assert.throws(() => toBigIntLE('not a buffer'), TypeError);
  assert.throws(() => toBigIntBE('not a buffer'), TypeError);
  assert.throws(() => toBufferBE(-1n, 8), TypeError);
  assert.throws(() => toBufferLE(-1n, 8), TypeError);
  assert.throws(() => toBufferBE(1n, -1), RangeError);
  assert.throws(() => toBufferLE(1n, 1.5), RangeError);
});
