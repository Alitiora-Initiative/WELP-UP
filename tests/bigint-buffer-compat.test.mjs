import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import bigintBuffer from 'bigint-buffer';

const { toBigIntBE, toBigIntLE, toBufferBE, toBufferLE } = bigintBuffer;

test('big-endian and little-endian byte arrays decode to the expected unsigned BigInt', () => {
  const be = Buffer.from('deadbeef', 'hex');
  const le = Buffer.from('efbeadde', 'hex');
  assert.equal(toBigIntBE(be), 0xdeadbeefn);
  assert.equal(toBigIntLE(le), 0xdeadbeefn);
  assert.equal(toBigIntBE(Buffer.alloc(0)), 0n);
  assert.equal(toBigIntLE(Buffer.alloc(0)), 0n);
});

test('BigInt values encode to fixed-width big-endian and little-endian Buffers', () => {
  assert.deepEqual(toBufferBE(0xdeadbeefn, 8), Buffer.from('00000000deadbeef', 'hex'));
  assert.deepEqual(toBufferLE(0xdeadbeefn, 8), Buffer.from('efbeadde00000000', 'hex'));
  assert.deepEqual(toBufferBE(0x1234567890n, 3), Buffer.from('567890', 'hex'));
  assert.deepEqual(toBufferLE(0x1234567890n, 3), Buffer.from('907856', 'hex'));
  assert.deepEqual(toBufferBE(0n, 4), Buffer.alloc(4));
  assert.deepEqual(toBufferLE(0n, 4), Buffer.alloc(4));
});

test('non-aligned 33-byte conversion is safe and preserves byte order', () => {
  const be = toBufferBE(0xdeadbeefn, 33);
  const le = toBufferLE(0xdeadbeefn, 33);
  assert.equal(be.length, 33);
  assert.equal(le.length, 33);
  assert.deepEqual(be.subarray(0, 29), Buffer.alloc(29));
  assert.deepEqual(be.subarray(29), Buffer.from('deadbeef', 'hex'));
  assert.deepEqual(le.subarray(0, 4), Buffer.from('efbeadde', 'hex'));
  assert.deepEqual(le.subarray(4), Buffer.alloc(29));
});

test('large 257-byte non-aligned conversion is safe and round-trips', () => {
  const value = 0xbadc0ffee0ddf00ddeadbeefbadc0ffeen;
  const be = toBufferBE(value, 257);
  const le = toBufferLE(value, 257);
  assert.equal(be.length, 257);
  assert.equal(le.length, 257);
  assert.equal(toBigIntBE(be), value);
  assert.equal(toBigIntLE(le), value);
  const valueBytes = Math.ceil(value.toString(16).length / 2);
  const paddingBytes = 257 - valueBytes;
  assert.deepEqual(be.subarray(0, paddingBytes), Buffer.alloc(paddingBytes));
  assert.deepEqual(le.subarray(valueBytes), Buffer.alloc(paddingBytes));
});

test('conversion helpers reject malformed inputs before allocation or native calls', () => {
  assert.throws(() => toBigIntBE('deadbeef'), /Expected a Buffer/);
  assert.throws(() => toBigIntLE(new Uint8Array([1, 2, 3])), /Expected a Buffer/);
  assert.throws(() => toBufferBE(-1n, 8), /non-negative BigInt/);
  assert.throws(() => toBufferLE(1n, -1), /non-negative safe integer/);
  assert.throws(() => toBufferLE(1n, 1.5), /non-negative safe integer/);
  assert.throws(() => toBufferLE(1n, Number.MAX_SAFE_INTEGER), RangeError);
});

test('the vendored compatibility package has no native N-API build or loader', () => {
  const pkg = JSON.parse(readFileSync(new URL('../vendor/bigint-buffer/package.json', import.meta.url), 'utf8'));
  assert.equal(pkg.version, '1.1.6');
  assert.equal(pkg.scripts, undefined);
  assert.equal(existsSync(new URL('../vendor/bigint-buffer/build/Release/bigint_buffer.node', import.meta.url)), false);
  const source = readFileSync(new URL('../vendor/bigint-buffer/index.js', import.meta.url), 'utf8');
  assert.doesNotMatch(source, /node-gyp|bindings\(|bigint_buffer\.node/);
});
