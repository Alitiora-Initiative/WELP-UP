#!/usr/bin/env node
import { access, stat } from 'node:fs/promises';
import { resolve } from 'node:path';
import { spawnSync } from 'node:child_process';

const SOL_MINT = 'So11111111111111111111111111111111111111112';
// Never inherit SOLANA_RPC_URL: staging may set it to Devnet.
const MAINNET_RPC = process.env.WELP_MAINNET_RPC_URL || 'https://api.mainnet-beta.solana.com';
const PROGRAM_BUDGET_USD = 80;
const ALLOCATIONS = [
  { label: 'Programs and provider configurations', usd: 80 },
  { label: 'Official WELPUP token launch', usd: 10 },
  { label: 'Jupiter referral accounts and operations', usd: 10 },
];
const REQUIRED_ARTIFACTS = [
  'target/deploy/welp_launchpad_registry.so',
  'target/deploy/welp_fee_splitter.so',
];

async function rpc(method, params) {
  const response = await fetch(MAINNET_RPC, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: method, method, params }),
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw new Error('Mainnet RPC HTTP ' + response.status);
  const payload = await response.json();
  if (payload.error) throw new Error(payload.error.message || method + ' failed');
  return payload.result;
}

async function currentSolPrice() {
  const url = new URL('https://api.jup.ag/price/v3');
  url.searchParams.set('ids', SOL_MINT);
  const headers = {};
  if (process.env.JUPITER_API_KEY) headers['x-api-key'] = process.env.JUPITER_API_KEY;
  const response = await fetch(url, { headers, signal: AbortSignal.timeout(15000) });
  if (!response.ok) throw new Error('Jupiter Price API returned HTTP ' + response.status);
  const payload = await response.json();
  const price = Number(payload?.[SOL_MINT]?.usdPrice);
  if (!Number.isFinite(price) || price <= 0) {
    throw new Error('Jupiter did not return a current positive SOL/USD price.');
  }
  return price;
}

function getDeployerAddress() {
  const publicAddress = process.env.WELP_MAINNET_DEPLOYER_ADDRESS;
  if (publicAddress) {
    if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(publicAddress)) {
      throw new Error('WELP_MAINNET_DEPLOYER_ADDRESS is not a valid public address.');
    }
    return publicAddress;
  }
  const keypairPath = process.env.DEPLOYER_KEYPAIR_PATH;
  if (!keypairPath) {
    throw new Error('Set WELP_MAINNET_DEPLOYER_ADDRESS or a local DEPLOYER_KEYPAIR_PATH. No key material is uploaded or logged.');
  }
  const result = spawnSync('solana', ['address', '-k', resolve(keypairPath)], { encoding: 'utf8' });
  if (result.error || result.status !== 0) {
    throw new Error('Solana CLI could not derive the address from the local keypair path.');
  }
  const value = result.stdout.trim();
  if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(value)) {
    throw new Error('Solana CLI returned an invalid public address.');
  }
  return value;
}

async function main() {
  const blockers = [];
  const price = await currentSolPrice().catch((error) => {
    blockers.push('Live SOL/USD: ' + error.message);
    return null;
  });

  const allocations = price
    ? ALLOCATIONS.map((item) => ({ ...item, sol: item.usd / price }))
    : [];

  let deployer = null;
  let balanceLamports = null;
  try {
    deployer = getDeployerAddress();
    const result = await rpc('getBalance', [deployer, { commitment: 'confirmed' }]);
    balanceLamports = Number(result?.value);
    if (!Number.isFinite(balanceLamports)) throw new Error('RPC returned an invalid lamport balance.');
  } catch (error) {
    blockers.push('Mainnet deployer balance: ' + error.message);
  }

  let measuredProgramRentLamports = 0;
  const artifacts = [];
  for (const file of REQUIRED_ARTIFACTS) {
    try {
      await access(resolve(file));
      const info = await stat(resolve(file));
      const rent = Number(await rpc('getMinimumBalanceForRentExemption', [
        info.size,
        { commitment: 'confirmed' },
      ]));
      if (!Number.isFinite(rent) || rent < 0) throw new Error('RPC returned invalid rent data.');
      measuredProgramRentLamports += rent;
      artifacts.push({ file, bytes: info.size, rentLamports: rent });
    } catch {
      blockers.push('Missing or unmeasurable required artifact: ' + file);
    }
  }

  for (const source of ['programs/welp_launchpad_registry', 'programs/welp_fee_splitter']) {
    try { await access(resolve(source)); }
    catch { blockers.push('Required program source is missing: ' + source); }
  }

  if (price && artifacts.length) {
    const measuredUsd = measuredProgramRentLamports / 1e9 * price;
    console.log('Measured registry/splitter program rent floor: $' + measuredUsd.toFixed(2));
    if (measuredUsd > PROGRAM_BUDGET_USD) {
      blockers.push('Measured program rent alone exceeds the $80 program/configuration allocation.');
    }
  } else {
    blockers.push('Program rent cannot be measured until both reviewed program artifacts exist.');
  }

  blockers.push('Provider configuration, referral token-account, mint, priority-fee and transaction costs still need provider/on-chain measurements.');
  if (process.env.WELP_MAINNET_SECURITY_REVIEWED !== 'true') {
    blockers.push('Independent mainnet security review is not explicitly recorded.');
  }
  if (process.env.WELP_MAINNET_ACTIVATION_APPROVED !== 'true') {
    blockers.push('Operator has not explicitly approved mainnet activation.');
  }
  if (new Date() < new Date('2027-11-20T00:00:00Z')) {
    blockers.push('The planned late-November 2027 activation window has not started.');
  }

  console.log('\nWELP UP — READ-ONLY MAINNET BUDGET PREFLIGHT');
  console.log('Future target: $100.00 (not funded; not a cost guarantee)');
  if (price) {
    console.log('Live Jupiter SOL/USD reference: $' + price.toFixed(4));
    for (const item of allocations) {
      console.log('$' + item.usd.toFixed(2) + ' — ' + item.label + ': ' + item.sol.toFixed(8) + ' SOL');
    }
  } else {
    console.log('Live SOL/USD reference: UNAVAILABLE');
  }
  console.log('Mainnet RPC: ' + MAINNET_RPC);
  console.log('Deployer public address: ' + (deployer || 'UNAVAILABLE'));
  console.log('Mainnet balance: ' + (balanceLamports === null
    ? 'UNAVAILABLE'
    : (balanceLamports / 1e9).toFixed(9) + ' SOL'));
  console.log('Required program artifacts:');
  for (const item of artifacts) {
    console.log(item.file + ': ' + item.bytes + ' bytes; rent floor ' + item.rentLamports + ' lamports');
  }
  if (!artifacts.length) console.log('No reviewed registry/splitter artifacts are available.');

  console.log('\nBlockers:');
  for (const blocker of [...new Set(blockers)]) console.log('- ' + blocker);
  console.log('\nNOT READY — this command is read-only. No key was used to sign, and no transaction was submitted.');
  process.exitCode = 2;
}

main().catch((error) => {
  console.error('Preflight failed safely:', error instanceof Error ? error.message : 'Unknown error');
  process.exitCode = 2;
});
