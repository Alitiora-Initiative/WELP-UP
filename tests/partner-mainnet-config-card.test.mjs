import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const component = await readFile(new URL('../components/PartnerMainnetConfigCard.tsx', import.meta.url), 'utf8');
const rewards = await readFile(new URL('../components/LaunchpadRewards.tsx', import.meta.url), 'utf8');
const styles = await readFile(new URL('../components/launchpad-rewards.css', import.meta.url), 'utf8');
const config = await readFile(new URL('../src/config/launchpad.ts', import.meta.url), 'utf8');

test('rewards page mounts the partner Mainnet configuration card', () => {
  assert.match(rewards, /PartnerMainnetConfigCard/);
  assert.match(component, /Admin: Initialize Mainnet DBC Config/);
});

test('Mainnet config admin is tied to the exact configured partner key and hidden after config is set', () => {
  assert.match(config, /PARTNER_FEE_CLAIMER = 'Dj3VK38zpxx1uhbt8DjuWGuSvt14aSfJGR9yQfNxRscr'/);
  assert.match(component, /MAINNET_DBC_CONFIG\.trim\(\)/);
  assert.match(component, /standardAddress === PARTNER_FEE_CLAIMER/);
  assert.match(component, /trustAddress === PARTNER_FEE_CLAIMER/);
  assert.match(component, /const activeAddress = standardAddress === PARTNER_FEE_CLAIMER/);
  assert.match(component, /if \(activeAddress !== PARTNER_FEE_CLAIMER\) return null/);
  assert.match(component, /if \(MAINNET_DBC_CONFIG\.trim\(\)\) return null/);
  assert.match(component, /getTrustSolanaProvider/);
  assert.match(component, /window\.solana/);
  assert.match(component, /isTrust === true/);
  assert.match(component, /feeClaimer: partner/);
});

test('config creation uses the mainnet RPC and the reviewed WELP Meteora SDK profile', () => {
  assert.match(component, /getRpcUrl\('mainnet-beta'\)/);
  assert.match(component, /clientForMainnet\.partner\.createConfig2/);
  assert.match(component, /buildWelpCurveConfig\(\)/);
  assert.match(component, /quoteMint: NATIVE_MINT/);
  assert.match(component, /leftoverReceiver: partner/);
  assert.match(component, /WELP_CURVE_TARGETS/);
});

test('exact transaction is simulated before either Wallet Standard or Trust Wallet signing', () => {
  const simulation = component.indexOf('simulateMeteoraLegacyTransaction(rpc, transaction)');
  const standardSign = component.indexOf('signAndSendMeteoraTransaction({');
  const trustSign = component.indexOf('trustProvider.signTransaction(transaction)');
  assert.ok(simulation >= 0);
  assert.ok(standardSign > simulation);
  assert.ok(trustSign > simulation);
  assert.match(component, /await simulateMeteoraLegacyTransaction\(rpc, transaction\)/);
  assert.match(component, /preflightCommitment: 'confirmed'/);
  assert.match(component, /signed\.verifySignatures\(\)/);
});

test('only the verified on-chain config address is displayed and can be copied', () => {
  assert.match(component, /clientForMainnet\.state\.getPoolConfig/);
  assert.match(component, /configMatchesTargets\(confirmed, partner/);
  assert.match(component, /Copy Address/);
  assert.match(component, /navigator\.clipboard\?\.writeText/);
  assert.match(component, /window\.localStorage\.setItem\(STORAGE_KEY, address\)/);
});

test('admin card and primary actions remain usable on a 375px iPhone viewport', () => {
  assert.match(styles, /\.wl-admin-config-card\s*\{[^}]*width:\s*100%/s);
  assert.match(styles, /@media\s*\(max-width:\s*420px\)/);
  assert.match(styles, /\.wl-admin-copy-button\s*\{[^}]*min-height:\s*58px/s);
  assert.match(styles, /\.wl-admin-config-economics\s*\{[^}]*grid-template-columns:\s*minmax\(0,1fr\)/s);
});

test('no WalletConnect project ID or WalletConnect adapter is introduced', async () => {
  const packageJson = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));
  assert.equal(packageJson.dependencies?.['@solana/wallet-adapter-walletconnect'], undefined);
  assert.equal(packageJson.devDependencies?.['@solana/wallet-adapter-walletconnect'], undefined);
});

test('admin cost panel never labels a hard-coded rent amount as a live estimate', () => {
  assert.match(component, /rentLamports === null \? 'Calculated before approval'/);
  assert.match(component, /Live rent and network fee are calculated from the exact transaction before wallet approval\./);
  assert.doesNotMatch(component, /0\.00819 SOL/);
});
