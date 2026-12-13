'use strict';

const { Buffer } = require('buffer');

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
  const hex = num.toString(16);
  return Buffer.from(hex.padStart(width * 2, '0').slice(0, width * 2), 'hex');
}

function toBufferLE(num, width) {
  const buffer = toBufferBE(num, width);
  buffer.reverse();
  return buffer;
}

module.exports = {
  toBigIntBE,
  toBigIntLE,
  toBufferBE,
  toBufferLE,
};
