import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const transactions = read('lib/launchpad/browser-transactions.ts');
const wallet = read('lib/meteora-wallet.ts');
const connection = read('components/WalletConnectionControl.tsx');
const creator = read('components/LaunchpadCreateCoin.tsx');

test('creator sign-and-send opens the wallet before awaiting another RPC call', () => {
  const submit = transactions.slice(transactions.indexOf('async function submitPreparedTransaction'));
  const signBranch = submit.slice(
    submit.indexOf("if (capability.method === 'sign')"),
    submit.indexOf("} else {", submit.indexOf("if (capability.method === 'sign')")),
  );
  const sendBranch = submit.slice(submit.indexOf("} else {", submit.indexOf("if (capability.method === 'sign')")));
  assert.match(signBranch, /await signMeteoraLegacyTransaction/);
  assert.match(signBranch, /await internal\.connection\.getBlockHeight\('confirmed'\)/);
  const walletRequest = sendBranch.indexOf('await signAndSendMeteoraTransaction');
  assert.ok(walletRequest >= 0, 'sign-and-send wallets must receive the approval request');
  assert.doesNotMatch(
    sendBranch.slice(0, walletRequest),
    /await\s+internal\.connection\./,
    'do not put an RPC await before a click-activated mobile wallet request',
  );
});

test('the wallet picker lists every discovered Mainnet wallet and checks signing separately', () => {
  assert.match(connection, /wallet\.chains\.includes\(ACTIVE_CHAIN\)/);
  assert.doesNotMatch(connection, /wallet\.features\.includes\('solana:signTransaction'\)/);
  assert.doesNotMatch(connection, /wallet\.features\.includes\('solana:signAndSendTransaction'\)/);
  assert.doesNotMatch(connection, /walletIdFromName\(wallet\.name\)\s*!==\s*null/);
  assert.match(connection, /signing support is checked before each transaction/);
  assert.match(creator, /getMeteoraWalletSignCapability/);
});

test('creator launch preflights the connected account signing capability', () => {
  assert.match(creator, /getMeteoraWalletSignCapability/);
  assert.match(creator, /Launch signing:/);
  assert.match(creator, /!signingCapability\?\.supported/);
  assert.match(creator, /this wallet cannot approve a WELP launch transaction/i);
});

test('changing the connected account discards quotes prepared by the previous payer', () => {
  assert.match(creator, /lastConnectedAddress\.current === connectedAddress/);
  assert.match(creator, /discardWelpLaunchConfigDraft\(configDraft\)/);
  assert.match(creator, /discardWelpLaunchPoolDraft\(poolDraft\)/);
  assert.match(creator, /setPoolDraft\(null\)/);
  assert.match(creator, /setConfigDraft\(null\)/);
});

test('a sign-and-send error without a signature warns that the submission outcome is uncertain', () => {
  assert.match(wallet, /did not return a transaction signature/);
  assert.match(wallet, /may have been rejected or submitted/);
  assert.match(wallet, /do not retry blindly/);
});

test('creator PoolConfig quote preparation is not blocked by wallet signing capability', () => {
  assert.match(creator, /function walletSession\(\)[\s\S]*?if \(!connectedSession \|\| !connected\)/);
  const session = creator.slice(creator.indexOf('function walletSession()'), creator.indexOf('function requireWalletApproval()'));
  assert.doesNotMatch(session, /signingCapability/);
  assert.match(creator, /disabled=\{launching\} onClick=\{\(\) => void initializeLaunchConfig\(\)\}/);
  assert.match(creator, /function requireWalletApproval\(\)[\s\S]*?if \(!signingCapability\?\.supported\)/);
  assert.match(creator, /requireWalletApproval\(\);[\s\S]*?submitWelpLaunchConfig/);
  assert.match(creator, /requireWalletApproval\(\);[\s\S]*?submitWelpLaunchPool/);
});

test('launch action button text retains high contrast and remains readable when disabled', () => {
  const styles = read('components/launchpad-studio.css');
  assert.match(styles, /\.wl-studio-page \.wl-pin-button:disabled[\s\S]*?color: #26352b !important/);
  assert.match(styles, /-webkit-text-fill-color: #172019 !important/);
  assert.match(styles, /overflow-wrap: anywhere/);
});
