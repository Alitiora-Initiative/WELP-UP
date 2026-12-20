import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PublicKey } from '@solana/web3.js';

const U64_MAX = (1n << 64n) - 1n;
const MAX_ALLOCATIONS = 100_000;

function sha256(bytes) {
  return createHash('sha256').update(bytes).digest();
}

function canonicalize(value) {
  if (Array.isArray(value)) return value.map(canonicalize);
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.keys(value).sort().map((key) => [key, canonicalize(value[key])]),
    );
  }
  if (typeof value === 'number' && !Number.isFinite(value)) {
    throw new Error('Policy JSON cannot contain NaN or Infinity.');
  }
  if (value === undefined) throw new Error('Policy JSON cannot contain undefined.');
  return value;
}

function canonicalJson(value) {
  return JSON.stringify(canonicalize(value));
}

function u32le(value) {
  if (!Number.isInteger(value) || value < 0 || value > 0xffffffff) {
    throw new Error('Expected an unsigned 32-bit integer.');
  }
  const bytes = Buffer.alloc(4);
  bytes.writeUInt32LE(value);
  return bytes;
}

function u64le(value, fieldName) {
  if (typeof value !== 'string' || !/^(0|[1-9][0-9]*)$/.test(value)) {
    throw new Error(`${fieldName} must be a base-10 integer string; do not use decimals or floating-point numbers.`);
  }
  const parsed = BigInt(value);
  if (parsed < 0n || parsed > U64_MAX) throw new Error(`${fieldName} is outside the u64 range.`);
  const bytes = Buffer.alloc(8);
  bytes.writeBigUInt64LE(parsed);
  return bytes;
}

function parsePublicKey(value, fieldName) {
  if (typeof value !== 'string' || value.length === 0) {
    throw new Error(`${fieldName} must be a Solana public key string.`);
  }
  try {
    return new PublicKey(value);
  } catch {
    throw new Error(`${fieldName} is not a valid Solana public key.`);
  }
}

export function hashLeaf(campaign, index, recipient, amount) {
  const campaignKey = campaign instanceof PublicKey ? campaign : parsePublicKey(campaign, 'campaign');
  const recipientKey = recipient instanceof PublicKey ? recipient : parsePublicKey(recipient, 'recipient');
  const amountBytes = u64le(amount, 'amount');
  return sha256(Buffer.concat([
    Buffer.from([0]),
    campaignKey.toBuffer(),
    u32le(index),
    recipientKey.toBuffer(),
    amountBytes,
  ]));
}

function hashParent(left, right) {
  const [first, second] = Buffer.compare(left, right) <= 0 ? [left, right] : [right, left];
  return sha256(Buffer.concat([Buffer.from([1]), first, second]));
}

export function verifyProof(leaf, proof, expectedRoot) {
  const leafBytes = Buffer.from(leaf);
  if (leafBytes.length !== 32) throw new Error('Merkle leaf must be exactly 32 bytes.');
  if (!Array.isArray(proof) || proof.length > 32) {
    throw new Error('Merkle proof must be an array of at most 32 nodes.');
  }
  if (typeof expectedRoot !== 'string' || !/^[0-9a-f]{64}$/.test(expectedRoot)) {
    throw new Error('Expected Merkle root must be 32-byte lowercase hex.');
  }

  let node = leafBytes;
  for (const siblingHex of proof) {
    if (typeof siblingHex !== 'string' || !/^[0-9a-f]{64}$/.test(siblingHex)) {
      throw new Error('Each Merkle proof node must be 32-byte lowercase hex.');
    }
    const sibling = Buffer.from(siblingHex, 'hex');
    const [first, second] = Buffer.compare(node, sibling) <= 0 ? [node, sibling] : [sibling, node];
    node = sha256(Buffer.concat([Buffer.from([1]), first, second]));
  }
  return node.equals(Buffer.from(expectedRoot, 'hex'));
}

function buildTree(leaves) {
  if (!Array.isArray(leaves) || leaves.length === 0) throw new Error('At least one allocation is required.');

  const levels = [leaves];
  while (levels.at(-1).length > 1) {
    const current = levels.at(-1);
    const next = [];
    for (let index = 0; index < current.length; index += 2) {
      const left = current[index];
      const right = current[index + 1] ?? left;
      next.push(hashParent(left, right));
    }
    levels.push(next);
  }

  const proofs = leaves.map((_, leafIndex) => {
    const proof = [];
    let index = leafIndex;
    for (const level of levels.slice(0, -1)) {
      const siblingIndex = index ^ 1;
      proof.push(Buffer.from(level[siblingIndex] ?? level[index]).toString('hex'));
      index = Math.floor(index / 2);
    }
    return proof;
  });

  return { root: Buffer.from(levels.at(-1)[0]).toString('hex'), proofs };
}

export function buildManifest(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new Error('Input must be a JSON object.');
  }

  const programId = parsePublicKey(input.programId, 'programId');
  const creator = parsePublicKey(input.creator, 'creator');
  const rewardMint = parsePublicKey(input.rewardMint, 'rewardMint');
  const campaignIdBytes = u64le(input.campaignId, 'campaignId');

  if (!Number.isSafeInteger(input.snapshotSlot) || input.snapshotSlot <= 0) {
    throw new Error('snapshotSlot must be a positive safe integer.');
  }
  if (!Number.isSafeInteger(input.claimDeadline) || input.claimDeadline <= Math.floor(Date.now() / 1000)) {
    throw new Error('claimDeadline must be a future Unix timestamp in seconds.');
  }
  if (!input.policy || typeof input.policy !== 'object' || Array.isArray(input.policy)) {
    throw new Error('policy must be a JSON object describing eligibility and exclusions.');
  }
  if (!Array.isArray(input.allocations) || input.allocations.length === 0 || input.allocations.length > MAX_ALLOCATIONS) {
    throw new Error(`allocations must contain between 1 and ${MAX_ALLOCATIONS} recipients.`);
  }

  const [campaignPda] = PublicKey.findProgramAddressSync(
    [Buffer.from('campaign'), creator.toBuffer(), rewardMint.toBuffer(), campaignIdBytes],
    programId,
  );

  const seen = new Set();
  const allocations = input.allocations.map((entry) => {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
      throw new Error('Each allocation must be an object with owner and amount fields.');
    }
    const owner = parsePublicKey(entry.owner, 'allocation owner');
    const amountBytes = u64le(entry.amount, 'allocation amount');
    const amount = BigInt(entry.amount);
    if (amount === 0n) throw new Error('Every allocation amount must be greater than zero.');
    const ownerKey = owner.toBase58();
    if (seen.has(ownerKey)) throw new Error(`Duplicate recipient wallet: ${ownerKey}`);
    seen.add(ownerKey);
    return { owner, ownerKey, amount, amountBytes };
  });

  allocations.sort((a, b) => Buffer.compare(a.owner.toBuffer(), b.owner.toBuffer()));

  let allocationTotal = 0n;
  for (const allocation of allocations) {
    allocationTotal += allocation.amount;
    if (allocationTotal > U64_MAX) throw new Error('The allocation total exceeds the u64 range.');
  }

  const leaves = allocations.map((allocation, index) =>
    hashLeaf(campaignPda, index, allocation.owner, allocation.amount.toString()),
  );
  const { root, proofs } = buildTree(leaves);
  const policyJson = canonicalJson(input.policy);
  const policyHash = sha256(Buffer.from(policyJson, 'utf8')).toString('hex');

  const manifest = {
    schemaVersion: 1,
    programId: programId.toBase58(),
    campaignPda: campaignPda.toBase58(),
    creator: creator.toBase58(),
    rewardMint: rewardMint.toBase58(),
    campaignId: input.campaignId,
    snapshotSlot: input.snapshotSlot,
    claimDeadline: input.claimDeadline,
    policy: canonicalize(input.policy),
    policyHash,
    merkleRoot: root,
    allocationCount: allocations.length,
    allocationTotal: allocationTotal.toString(),
    amountUnit: 'smallest reward-token units',
    allocations: allocations.map((allocation, index) => ({
      index,
      recipient: allocation.ownerKey,
      amount: allocation.amount.toString(),
      proof: proofs[index],
    })),
  };

  const manifestSha256 = sha256(Buffer.from(canonicalJson(manifest), 'utf8')).toString('hex');
  return { manifest, manifestSha256 };
}

async function main() {
  const [, , inputPath, outputPath] = process.argv;
  if (!inputPath || !outputPath) {
    throw new Error('Usage: node solana-rewards/scripts/build-merkle.mjs <input.json> <output.json>');
  }

  const input = JSON.parse(await readFile(path.resolve(inputPath), 'utf8'));
  const result = buildManifest(input);
  const destination = path.resolve(outputPath);
  await mkdir(path.dirname(destination), { recursive: true });
  await writeFile(destination, `${JSON.stringify(result, null, 2)}\n`, 'utf8');

  process.stdout.write([
    `Campaign PDA: ${result.manifest.campaignPda}`,
    `Merkle root: ${result.manifest.merkleRoot}`,
    `Recipients: ${result.manifest.allocationCount}`,
    `Funded allocation (base units): ${result.manifest.allocationTotal}`,
    `Manifest SHA-256: ${result.manifestSha256}`,
    `Saved: ${destination}`,
  ].join('\n') + '\n');
}

const thisFile = fileURLToPath(import.meta.url);
if (process.argv[1] && path.resolve(process.argv[1]) === thisFile) {
  main().catch((error) => {
    process.stderr.write(`Error: ${error.message}\n`);
    process.exitCode = 1;
  });
}
