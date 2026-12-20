import assert from 'node:assert/strict';
import test from 'node:test';
import { Keypair } from '@solana/web3.js';
import { buildManifest, hashLeaf, verifyProof } from '../solana-rewards/scripts/build-merkle.mjs';

function inputWithRecipients() {
  return {
    programId: Keypair.generate().publicKey.toBase58(),
    creator: Keypair.generate().publicKey.toBase58(),
    rewardMint: Keypair.generate().publicKey.toBase58(),
    campaignId: '1',
    snapshotSlot: 123456789,
    claimDeadline: Math.floor(Date.now() / 1000) + 86400,
    policy: {
      version: 1,
      method: 'single-finalized-slot-balance-snapshot',
      excludes: ['pool-accounts', 'burn-addresses', 'program-vaults'],
      minimumBalance: '1',
    },
    allocations: [
      { owner: Keypair.generate().publicKey.toBase58(), amount: '1000' },
      { owner: Keypair.generate().publicKey.toBase58(), amount: '2500' },
      { owner: Keypair.generate().publicKey.toBase58(), amount: '750' },
    ],
  };
}

test('Merkle manifest is deterministic and produces verifiable proof material', () => {
  const input = inputWithRecipients();
  const first = buildManifest(input);
  const second = buildManifest(input);

  assert.equal(first.manifest.merkleRoot, second.manifest.merkleRoot);
  assert.equal(first.manifestSha256, second.manifestSha256);
  assert.equal(first.manifest.allocationCount, 3);
  assert.equal(first.manifest.allocationTotal, '4250');

  const allocations = first.manifest.allocations;
  assert.deepEqual(
    allocations.map((entry) => entry.index),
    [0, 1, 2],
  );
  assert.ok(allocations.every((entry) => Array.isArray(entry.proof)));
  assert.ok(allocations.every((entry) => entry.proof.every((node) => /^[0-9a-f]{64}$/.test(node))));

  for (const entry of allocations) {
    const leaf = hashLeaf(
      first.manifest.campaignPda,
      entry.index,
      entry.recipient,
      entry.amount,
    );
    assert.equal(
      verifyProof(leaf, entry.proof, first.manifest.merkleRoot),
      true,
      `proof for allocation index ${entry.index} should match the campaign root`,
    );
    assert.equal(
      verifyProof(hashLeaf(first.manifest.campaignPda, entry.index, entry.recipient, (BigInt(entry.amount) + 1n).toString()), entry.proof, first.manifest.merkleRoot),
      false,
      `modified amount for allocation index ${entry.index} must fail verification`,
    );
  }
});

test('allocation order does not change the root because recipients are sorted by public-key bytes', () => {
  const input = inputWithRecipients();
  const reordered = { ...input, allocations: [...input.allocations].reverse() };

  assert.equal(
    buildManifest(input).manifest.merkleRoot,
    buildManifest(reordered).manifest.merkleRoot,
  );
});

test('duplicate recipients are rejected rather than silently combined', () => {
  const input = inputWithRecipients();
  input.allocations = [
    { owner: input.allocations[0].owner, amount: '1000' },
    { owner: input.allocations[0].owner, amount: '2000' },
  ];

  assert.throws(() => buildManifest(input), /Duplicate recipient wallet/);
});

test('amounts must be exact positive integer strings within u64', () => {
  for (const amount of ['1.2', '0', '-1', '1e6', '18446744073709551616', 100]) {
    const input = inputWithRecipients();
    input.allocations[0].amount = amount;
    assert.throws(() => buildManifest(input));
  }
});

test('snapshot metadata and policy are required', () => {
  const missingPolicy = inputWithRecipients();
  delete missingPolicy.policy;
  assert.throws(() => buildManifest(missingPolicy), /policy/);

  const badSlot = inputWithRecipients();
  badSlot.snapshotSlot = 0;
  assert.throws(() => buildManifest(badSlot), /snapshotSlot/);
});
