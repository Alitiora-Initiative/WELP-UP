#!/usr/bin/env node
import { access, mkdir, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import { spawnSync } from 'node:child_process';

const RPC = 'https://api.devnet.solana.com';
const PROGRAM_NAME = 'welp_launchpad';
const PROGRAM_SOURCE = resolve('programs/launchpad/src/lib.rs');
const CLIENT_SOURCE = resolve('lib/launch-program.ts');
const ANCHOR_CONFIG = resolve('Anchor.toml');
const PROGRAM_KEYPAIR = resolve('target/deploy/welp_launchpad-keypair.json');
const PROGRAM_ARTIFACT = resolve('target/deploy/welp_launchpad.so');
const STATE_DIR = resolve('.local');
const STATE_FILE = resolve(STATE_DIR, 'deployment-state.devnet.json');

function run(command, args, inherit = false) {
  const result = spawnSync(command, args, {
    encoding: 'utf8',
    stdio: inherit ? 'inherit' : 'pipe',
  });
  if (result.error || result.status !== 0) {
    throw new Error(result.error?.message || result.stderr?.trim() || command + ' exited with ' + result.status);
  }
  return result.stdout?.trim() || '';
}

async function accountInfo(programId) {
  const response = await fetch(RPC, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: 'welp-devnet-program-check',
      method: 'getAccountInfo',
      params: [programId, { encoding: 'base64', commitment: 'confirmed' }],
    }),
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw new Error('Devnet RPC could not verify the program account.');
  const payload = await response.json();
  if (payload.error) throw new Error(payload.error.message || 'Devnet program account check failed.');
  return payload.result?.value ?? null;
}

function syncProgramId(programId) {
  const rust = readFileSyncSync(PROGRAM_SOURCE);
  const currentRust = rust.match(/declare_id!\("([1-9A-HJ-NP-Za-km-z]{32,44})"\)/);
  if (!currentRust) throw new Error('Could not find the Anchor declare_id! in the launchpad source.');
  const client = readFileSyncSync(CLIENT_SOURCE);
  const currentClient = client.match(/WELP_LAUNCHPAD_PROGRAM_ID\s*=\s*address\('([1-9A-HJ-NP-Za-km-z]{32,44})'\)/);
  if (!currentClient) throw new Error('Could not find WELP_LAUNCHPAD_PROGRAM_ID in the client source.');
  let config = readFileSyncSync(ANCHOR_CONFIG);
  if (!config.includes('[programs.devnet]')) {
    config = config.replace(
      '[programs.localnet]',
      '[programs.devnet]\n' + PROGRAM_NAME + ' = "' + currentRust[1] + '"\n\n[programs.localnet]',
    );
  }
  const matches = [...config.matchAll(/^welp_launchpad\s*=\s*"([1-9A-HJ-NP-Za-km-z]{32,44})"\s*$/gm)];
  if (matches.length < 2) {
    throw new Error('Anchor.toml must have localnet and devnet program IDs before Devnet deploy.');
  }
  const nextRust = rust.replace(currentRust[0], 'declare_id!("' + programId + '")');
  const nextClient = client.replace(currentClient[0], "WELP_LAUNCHPAD_PROGRAM_ID = address('" + programId + "')");
  config = config.replace(/^welp_launchpad\s*=\s*"[1-9A-HJ-NP-Za-km-z]{32,44}"\s*$/gm, 'welp_launchpad = "' + programId + '"');
  return Promise.all([
    writeFile(PROGRAM_SOURCE, nextRust),
    writeFile(CLIENT_SOURCE, nextClient),
    writeFile(ANCHOR_CONFIG, config),
  ]);
}

import { readFileSync as readFileSyncSync } from 'node:fs';

async function main() {
  const deployerPath = process.env.DEPLOYER_KEYPAIR_PATH;
  if (!deployerPath) {
    throw new Error('Set DEPLOYER_KEYPAIR_PATH to a local Devnet-only deployer keypair. Never use a Mainnet wallet here.');
  }
  const walletPath = resolve(deployerPath);
  await access(walletPath);
  const deployer = run('solana', ['address', '-k', walletPath]);

  await mkdir(resolve('target/deploy'), { recursive: true });
  try {
    await access(PROGRAM_KEYPAIR);
  } catch {
    run('solana-keygen', [
      'new',
      '--outfile', PROGRAM_KEYPAIR,
      '--no-bip39-passphrase',
      '--silent',
    ]);
  }

  const programId = run('solana', ['address', '-k', PROGRAM_KEYPAIR]);
  await syncProgramId(programId);
  console.log('Devnet program ID synchronized in Anchor.toml, the Anchor source, and the browser launch builder: ' + programId);
  console.log('The program keypair remains local in target/deploy and is ignored by Git. Review and commit the public ID changes before a website Preview uses them.');

  const balanceOutput = run('solana', ['balance', deployer, '--url', RPC]);
  let balance = Number.parseFloat(balanceOutput);
  if (!Number.isFinite(balance)) throw new Error('Could not parse the Devnet deployer balance.');
  if (balance < 2) {
    console.log('Requesting 2 Devnet SOL for ' + deployer + '. Faucet limits may apply.');
    run('solana', ['airdrop', '2', deployer, '--url', RPC], true);
    balance = Number.parseFloat(run('solana', ['balance', deployer, '--url', RPC]));
  }
  if (!Number.isFinite(balance) || balance < 1) throw new Error('Devnet deployer has insufficient SOL for a program deployment.');

  console.log('Building the Anchor workspace. The existing vault scaffold is built but will not be deployed.');
  run('anchor', ['build'], true);
  await access(PROGRAM_ARTIFACT);
  await access(PROGRAM_KEYPAIR);

  const rust = await readFile(PROGRAM_SOURCE, 'utf8');
  const declaredId = rust.match(/declare_id!\("([1-9A-HJ-NP-Za-km-z]{32,44})"\)/)?.[1];
  if (declaredId !== programId) throw new Error('The Anchor source ID changed during build; deployment stopped.');

  const bytes = await readFile(PROGRAM_ARTIFACT);
  const artifactHash = createHash('sha256').update(bytes).digest('hex');
  const existing = await accountInfo(programId);
  let previous = null;
  try {
    previous = JSON.parse(await readFile(STATE_FILE, 'utf8'));
  } catch {}
  const checkpoint = previous?.cluster === 'devnet' && previous?.deployer === deployer
    ? previous.programs?.[PROGRAM_NAME]
    : null;

  if (existing?.executable) {
    if (checkpoint?.programId === programId && checkpoint?.artifactHash === artifactHash) {
      console.log('Skipping deploy: this exact binary is already verified as executable on Devnet.');
    } else {
      throw new Error('This program ID is already executable but does not match the local deployment checkpoint. Automatic upgrade is blocked; verify the existing binary and upgrade authority manually.');
    }
  } else {
    console.log('Deploying the WELP launchpad test program to Devnet. No Mainnet endpoint is used.');
    run('solana', [
      'program', 'deploy', PROGRAM_ARTIFACT,
      '--url', RPC,
      '--keypair', walletPath,
      '--program-id', PROGRAM_KEYPAIR,
    ], true);
  }

  const verified = await accountInfo(programId);
  if (!verified?.executable) throw new Error('The program was not executable after deploy; the checkpoint was not advanced.');

  const state = {
    cluster: 'devnet',
    rpc: RPC,
    deployer,
    programs: {
      [PROGRAM_NAME]: {
        programId,
        artifactHash,
        verifiedAt: new Date().toISOString(),
      },
    },
    updatedAt: new Date().toISOString(),
  };
  await mkdir(STATE_DIR, { recursive: true });
  await writeFile(STATE_FILE, JSON.stringify(state, null, 2) + '\n', { mode: 0o600 });
  console.log('Devnet executable program confirmed. Public deployment metadata saved in ' + STATE_FILE);
  console.log('Only welp_launchpad was deployed. The welp_vault scaffold, planned registry/splitter, Meteora DBC, Raydium LaunchLab and Jupiter referral configurations were not deployed.');
}

main().catch((error) => {
  console.error('Devnet deployment stopped safely:', error instanceof Error ? error.message : 'Unknown error');
  process.exitCode = 1;
});
