import test from 'node:test';
import assert from 'node:assert/strict';
import { decodeMeteoraDbcClaimEventInstructionData } from '../lib/launchpad/meteora-dbc-claim-events.ts';
import { decodeBase58, encodeBase58 } from '../lib/meteora-dbc.ts';

const eventCpiTag = Uint8Array.from([0xe4, 0x45, 0xa5, 0x2e, 0x51, 0xcb, 0x9a, 0x1d]);
const pool = 'Hd1Svypn4tzvU5QFhKiGmjWNWn9VUEsMZjZ5P9mxKpaQ';
const partner = 'Dj3VK38zpxx1uhbt8DjuWGuSvt14aSfJGR9yQfNxRscr';
const receiver = 'Dj3VK38zpxx1uhbt8DjuWGuSvt14aSfJGR9yQfNxRscr';

function writeKey(data, offset, address) {
  const bytes = decodeBase58(address);
  assert.ok(bytes);
  assert.equal(bytes.length, 32);
  data.set(bytes, offset);
}

function writeU64(data, offset, value) {
  new DataView(data.buffer).setBigUint64(offset, BigInt(value), true);
}

function tradingClaimEvent(discriminator, quoteAmount) {
  const data = new Uint8Array(64);
  data.set(eventCpiTag, 0);
  data.set(discriminator, 8);
  writeKey(data, 16, pool);
  writeU64(data, 48, 0);
  writeU64(data, 56, quoteAmount);
  return encodeBase58(data);
}

test('decodes the creator trading-fee claim event and exact raw quote amount', () => {
  const result = decodeMeteoraDbcClaimEventInstructionData(
    tradingClaimEvent([0x9a, 0xe4, 0xd7, 0xca, 0x85, 0x9b, 0xd6, 0x8a], 24_202),
  );
  assert.deepEqual(result, {
    type: 'creator',
    poolAddress: pool,
    tokenBaseAmountRaw: 0n,
    tokenQuoteAmountRaw: 24_202n,
  });
});

test('decodes the partner trading-fee claim event', () => {
  const result = decodeMeteoraDbcClaimEventInstructionData(
    tradingClaimEvent([0x1a, 0x53, 0x75, 0xf0, 0x5c, 0xca, 0x70, 0xfe], 9_876),
  );
  assert.deepEqual(result, {
    type: 'partner',
    poolAddress: pool,
    tokenBaseAmountRaw: 0n,
    tokenQuoteAmountRaw: 9_876n,
  });
});

test('decodes the partner pool-creation claim event and destination', () => {
  const data = new Uint8Array(120);
  data.set(eventCpiTag, 0);
  data.set([0xae, 0xdf, 0x2c, 0x96, 0x91, 0x62, 0x59, 0xc3], 8);
  writeKey(data, 16, pool);
  writeKey(data, 48, partner);
  writeU64(data, 80, 9_000_000);
  writeKey(data, 88, receiver);
  assert.deepEqual(decodeMeteoraDbcClaimEventInstructionData(encodeBase58(data)), {
    type: 'partner_creation',
    poolAddress: pool,
    partner,
    creationFeeRaw: 9_000_000n,
    feeReceiver: receiver,
  });
});

test('rejects invalid, wrong-program-format and truncated claim event data', () => {
  assert.equal(decodeMeteoraDbcClaimEventInstructionData('not-base58!'), null);
  const truncated = new Uint8Array(24);
  truncated.set(eventCpiTag, 0);
  truncated.set([0x9a, 0xe4, 0xd7, 0xca, 0x85, 0x9b, 0xd6, 0x8a], 8);
  assert.equal(decodeMeteoraDbcClaimEventInstructionData(encodeBase58(truncated)), null);
  const unknown = new Uint8Array(64);
  unknown.set(eventCpiTag, 0);
  unknown.set([1, 2, 3, 4, 5, 6, 7, 8], 8);
  assert.equal(decodeMeteoraDbcClaimEventInstructionData(encodeBase58(unknown)), null);
});
