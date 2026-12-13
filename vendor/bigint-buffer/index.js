'use strict';

// Node provides Buffer globally; avoid a runtime loader/native addon dependency.

function assertBuffer(value) {
  if (!Buffer.isBuffer(value)) {
    throw new TypeError('Expected a Buffer');
  }
}

function assertUnsignedBigInt(value) {
  if (typeof value !== 'bigint' || value < 0n) {
    throw new TypeError('Expected a non-negative BigInt');
  }
}

function assertWidth(width) {
  if (!Number.isSafeInteger(width) || width < 0) {
    throw new RangeError('Buffer width must be a non-negative safe integer');
  }
}

function toBigIntBE(buf) {
  assertBuffer(buf);
  const hex = buf.toString('hex');
  return hex.length === 0 ? 0n : BigInt('0x' + hex);
}

function toBigIntLE(buf) {
  assertBuffer(buf);
  const reversed = Buffer.from(buf);
  reversed.reverse();
  const hex = reversed.toString('hex');
  return hex.length === 0 ? 0n : BigInt('0x' + hex);
}

function toBufferBE(num, width) {
  assertUnsignedBigInt(num);
  assertWidth(width);
  const output = Buffer.alloc(width);
  let remaining = num;
  for (let index = width - 1; index >= 0 && remaining > 0n; index -= 1) {
    output[index] = Number(remaining & 0xffn);
    remaining >>= 8n;
  }
  return output;
}

function toBufferLE(num, width) {
  assertUnsignedBigInt(num);
  assertWidth(width);
  const output = Buffer.alloc(width);
  let remaining = num;
  for (let index = 0; index < width && remaining > 0n; index += 1) {
    output[index] = Number(remaining & 0xffn);
    remaining >>= 8n;
  }
  return output;
}

module.exports = {
  toBigIntBE,
  toBigIntLE,
  toBufferBE,
  toBufferLE,
};
