#!/usr/bin/env node
/**
 * One-time local bootstrap for the persistent Devnet-only test signer.
 *
 * This script must run on a trusted operator machine with GitHub CLI already
 * authenticated and repository secret write access. The private key travels
 * only through stdin to gh and is never written to a local file or printed.
 */
import { spawnSync } from 'node:child_process';
import { Keypair } from '@solana/web3.js';

const REPOSITORY = 'Alitiora-Initiative/WELP-UP';
const SECRET_NAME = 'DEVNET_TEST_KEYPAIR';

function runGh(args: string[], input?: string) {
  const result = spawnSync('gh', args, {
    input,
    encoding: 'utf8',
    stdio: ['pipe', 'pipe', 'pipe'],
    maxBuffer: 1024 * 1024,
  });
  if (result.error || result.status !== 0) {
    throw new Error('GitHub CLI command failed. Confirm gh is installed, authenticated, and has repository secret-write access.');
  }
  return result.stdout;
}

function main() {
  const secretList = runGh(['secret', 'list', '--repo', REPOSITORY]);
  const alreadyExists = secretList
    .split(/\r?\n/)
    .some((line) => line.trim().split(/\s+/)[0] === SECRET_NAME);
  if (alreadyExists) {
    throw new Error('DEVNET_TEST_KEYPAIR already exists. Refusing to replace it so funded Devnet SOL is not stranded.');
  }

  const payer = Keypair.generate();
  try {
    const secretValue = JSON.stringify(Array.from(payer.secretKey));
    runGh(['secret', 'set', SECRET_NAME, '--repo', REPOSITORY], secretValue);
    process.stdout.write(payer.publicKey.toBase58() + '\n');
  } finally {
    payer.secretKey.fill(0);
  }
}

try {
  main();
} catch (error) {
  const message = error instanceof Error ? error.message : 'Devnet signer bootstrap failed.';
  process.stderr.write(message + '\n');
  process.exitCode = 1;
}
