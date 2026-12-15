import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const transactions = read('lib/launchpad/mainnet-config-transactions.ts');
const wallet = read('lib/meteora-wallet.ts');
const providers = read('components/Providers.tsx');
const component = read('components/MainnetConfigApproval.tsx');
const rewards = read('components/LaunchpadRewards.tsx');
const config = read('src/config/launchpad.ts');
const cli = read('scripts/mainnet-config.ts');
const packageJson = JSON.parse(read('package.json'));
const workflow = read('.github/workflows/ci.yml');

test('Mainnet wallet approval shares the live application wallet session', () => {
  assert.match(providers, /mainnetClient = client/);
  assert.match(providers, /activeChain = 'solana:mainnet'/);
  assert.match(providers, /walletSigner\(\{ chain: activeChain \}\)/);
  assert.match(providers, /getPublicRpcUrl\('mainnet-beta'\)/);
  assert.match(component, /useConnectedWallet\(mainnetClient\)/);
  assert.match(component, /useConnect\(mainnetClient\)/);
  assert.match(component, /connectWalletWithTimeout/);
  assert.match(component, /dispatchConnectAsync/);
  assert.match(component, /30_000/);
  assert.match(component, /resetConnect/);
  assert.match(component, /PARTNER_FEE_CLAIMER/);
  assert.match(config, /ACTIVE_CLUSTER: SolanaCluster = 'mainnet-beta'/);
  assert.match(config, /MAINNET_DBC_CONFIG = ''/);
  assert.match(config, /MAINNET_TITAN_DBC_CONFIG = ''/);
  assert.match(rewards, /MainnetConfigApproval/);
  assert.match(rewards, /responseText/);
  assert.match(rewards, /invalid response/);
});

test('Mainnet transaction preparation requires the exact partner wallet address and matching chain', () => {
  assert.match(transactions, /session\.chain !== 'solana:mainnet'/);
  assert.match(transactions, /session\.account\.address !== PARTNER_FEE_CLAIMER/);
  assert.match(transactions, /expectedWalletAddress: PARTNER_FEE_CLAIMER/);
  assert.match(wallet, /expectedWalletAddress\?: string/);
  assert.match(wallet, /params\.account\.address !== params\.expectedWalletAddress/);
  assert.match(component, /walletAddress === PARTNER_FEE_CLAIMER/);
});

test('each tier checks for an existing config and validates the exact SDK profile before submission', () => {
  assert.match(transactions, /getProgramAccounts/);
  assert.match(transactions, /POOL_CONFIG_FEE_CLAIMER_OFFSET = 40/);
  assert.match(transactions, /assertConfigMatchesSelection\(verifiedConfig, internal\.input, internal\.payer\)/);
  assert.match(transactions, /assertConfigMatchesSelection\(config, input, payer\)/);
  assert.match(transactions, /client\.partner\.createConfig2\(/);
  assert.match(transactions, /config: configKeypair\.publicKey/);
  assert.match(transactions, /transferFeeParameters: null/);
});

test('wallet prompt happens only after live cost quote and successful transaction simulation', () => {
  assert.match(transactions, /getMinimumBalanceForRentExemption/);
  assert.match(transactions, /getFeeForMessage/);
  assert.match(transactions, /simulateTransaction/);
  assert.match(transactions, /MAINNET_GENESIS_HASH/);
  assert.match(transactions, /getGenesisHash\(\)/);
  assert.match(transactions, /signMeteoraLegacyTransaction/);
  assert.match(transactions, /signAndSendMeteoraTransaction/);
  assert.match(transactions, /method === 'sign-and-send'/);
  assert.match(transactions, /onChainTransaction\.transaction\.message\.serialize/);
  assert.match(component, /solana:signAndSendTransaction/);
  assert.match(transactions, /verifySignatures\(true\)/);
  assert.match(transactions, /sendRawTransaction/);
  assert.match(transactions, /confirmTransaction/);
  assert.match(transactions, /getPoolConfig\(configAddress\)/);
  assert.match(component, /Review & confirm in wallet/);
  assert.match(component, /solana:signTransaction/);
  assert.match(component, /link\.trustwallet\.com\/open_url/);
  assert.match(component, /openInMobileWallet/);
  assert.ok(component.includes('https://link.metamask.io/dapp/'));
  assert.ok(component.includes('https://backpack.app/ul/v1/browse/'));
  assert.match(component, /PoolConfig rent/);
  assert.match(component, /Network transaction fee/);
  assert.match(component, /Total debit now/);
  assert.match(component, /separate 0\.01 SOL token-pool creation fee is not charged/);
});

test('Mainnet config initialization is not a launch or a Mainnet cluster activation', () => {
  assert.match(component, /does not launch a token/);
  assert.match(component, /does not launch a token or create a trading pool/);
  assert.match(transactions, /Transaction was submitted with signature/);
  assert.match(transactions, /Do not retry yet/);
  assert.match(cli, /sendTransaction: false/);
  assert.doesNotMatch(cli, /MAINNET_PAYER_PUBLIC_KEY|--payer/);
  assert.equal(packageJson.scripts['test:mainnet-config-wallet'], 'node --experimental-strip-types --test tests/mainnet-config-wallet.test.mjs');
  assert.match(workflow, /npm run test:mainnet-config-wallet/);
});

test('mobile wallet deep links return to Rewards and request in-app connection approval', () => {
  assert.match(component, /welp_wallet_connect/);
  assert.match(component, /requestedWallet/);
  assert.match(component, /mobileAutoConnectAttempted\.current = true/);
  assert.match(component, /Approve the connection request in your wallet, then return here/);
  assert.match(component, /Your wallet is connected/);
  assert.match(component, /openInMobileWallet\('phantom'\)/);
  assert.match(component, /openInMobileWallet\('solflare'\)/);
  assert.match(component, /openInMobileWallet\('trust'\)/);
  assert.match(component, /openInMobileWallet\('metamask'\)/);
  assert.match(component, /openInMobileWallet\('backpack'\)/);
});
