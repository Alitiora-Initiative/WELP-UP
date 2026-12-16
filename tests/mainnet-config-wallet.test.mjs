import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const transactions = read('lib/launchpad/mainnet-config-transactions.ts');
const wallet = read('lib/meteora-wallet.ts');
const providers = read('components/Providers.tsx');
const component = read('components/MainnetConfigApproval.tsx');
const rewards = read('components/LaunchpadRewards.tsx');
const adminPage = read('app/admin/page.tsx');
const config = read('src/config/launchpad.ts');
const cli = read('scripts/mainnet-config.ts');
const packageJson = JSON.parse(read('package.json'));
const workflow = read('.github/workflows/ci.yml');

test('Mainnet wallet approval shares the active WELP wallet session', () => {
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
  assert.match(adminPage, /MainnetConfigApproval/);
  assert.match(adminPage, /index: false/);
  assert.doesNotMatch(rewards, /<MainnetConfigApproval/);
  assert.match(rewards, /walletAddress === PARTNER_FEE_CLAIMER/);
});

test('Mainnet transaction preparation requires the exact Trust Wallet address and matching chain', () => {
  assert.match(transactions, /session\.chain !== 'solana:mainnet'/);
  assert.match(transactions, /session\.account\.address !== PARTNER_FEE_CLAIMER/);
  assert.match(transactions, /expectedWalletAddress: PARTNER_FEE_CLAIMER/);
  assert.match(wallet, /expectedWalletAddress\?: string/);
  assert.match(wallet, /params\.account\.address !== params\.expectedWalletAddress/);
  assert.match(wallet, /getWalletAccountForUiWalletAccount/);
  assert.match(wallet, /account: standardAccount/);
  assert.match(wallet, /standardAccount\?: MeteoraWalletAccount/);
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
  const submission = transactions.slice(transactions.indexOf('export async function submitWelpMainnetConfig'));
  const signAndSendBranch = submission.slice(submission.indexOf("} else {", submission.indexOf("if (signingCapability.method === 'sign')")));
  const walletCall = signAndSendBranch.indexOf('await signAndSendMeteoraTransaction');
  assert.ok(walletCall >= 0, 'the sign-and-send branch must invoke the Wallet Standard feature');
  assert.doesNotMatch(signAndSendBranch.slice(0, walletCall), /await\\s+internal\\.connection\\./, 'the wallet request must be invoked before any awaited RPC request can consume the click activation');
  assert.match(transactions, /confirmSubmittedMainnetConfigTransaction/);
  assert.match(transactions, /historicalStatusConfirmed/);
  assert.match(transactions, /expectedMessage/);
  assert.match(component, /solana:signAndSendTransaction/);
  assert.match(transactions, /verifySignatures\(true\)/);
  assert.match(transactions, /sendRawTransaction/);
  assert.match(transactions, /confirmTransaction/);
  assert.match(transactions, /getPoolConfig\(configAddress\)/);
  assert.match(component, /Review & confirm in wallet/);
  assert.match(component, /isWelpMainnetConfigDraftPending/);
  assert.match(component, /Keep the reviewed quote available only when the wallet explicitly/);
  assert.match(component, /solana:signTransaction/);
  assert.match(component, /link\.trustwallet\.com\/open_url/);
  assert.match(component, /openInMobileWallet/);
  assert.match(component, /PoolConfig rent/);
  assert.match(component, /Network transaction fee/);
  assert.match(component, /Total debit now/);
  assert.match(component, /separate 0\.01 SOL token-pool creation fee is not charged/);
});

test('Mainnet config initialization is not a token launch or a Mainnet cluster activation', () => {
  assert.match(component, /does not mint or launch a token itself/);
  assert.match(component, /Creator token launches are handled separately through Launch a token/);
  assert.match(component, /Mainnet swaps and creator\/partner fee claims remain disabled/);
  assert.doesNotMatch(component, /Mainnet creator launches remain disabled/);
  assert.match(transactions, /Transaction was submitted with signature/);
  assert.match(transactions, /Do not retry yet/);
  assert.match(cli, /sendTransaction: false/);
  assert.doesNotMatch(cli, /MAINNET_PAYER_PUBLIC_KEY|--payer/);
  assert.equal(packageJson.scripts['test:mainnet-config-wallet'], 'node --experimental-strip-types --test tests/mainnet-config-wallet.test.mjs');
  assert.match(workflow, /npm run test:mainnet-config-wallet/);
});


test('mobile wallet deep links return to the admin approval route and request connection approval', () => {
  assert.match(component, /welp_wallet_connect/);
  assert.match(component, /requestedWallet/);
  assert.match(component, /mobileAutoConnectAttempted\.current = true/);
  assert.match(component, /Approve the connection request in your wallet, then return here/);
  assert.match(component, /openInMobileWallet\('trust'\)/);
  assert.match(component, /openInMobileWallet\('phantom'\)/);
  assert.match(component, /openInMobileWallet\('solflare'\)/);
});

test('Mainnet initializer respects creator-selected Blitz supply and anti-sniper settings', () => {
  assert.match(component, /Blitz supply is creator-selected from 1 to 1,000,000,000 whole tokens/);
  assert.match(component, /tier === 'titan' \? 1_000_000_000 : Number\(selection\.tokenSupply\)/);
  assert.match(component, /tokenDecimals: tokenDecimals as WelpTokenDecimals/);
  assert.match(component, /durationSeconds: durationSeconds as WelpAntiSniperDurationSeconds/);
  assert.match(component, /decayMode: selection\.decayMode/);
  assert.match(component, /endingFeeBps: Math\.round\(endingFeePercent \* 100\)/);
  assert.match(component, /prepareWelpMainnetConfig\(session, input\)/);
  assert.match(transactions, /prepareWelpMainnetConfig\([\s\S]*input: CreateWelpConfigInput/);
  assert.match(transactions, /profile: MainnetConfigProfile/);
  assert.match(transactions, /same supply\/decimal pair can have a different immutable anti-sniper/);
  assert.match(component, /Every selected profile is an immutable PoolConfig/);
  assert.match(component, /Titan supply remains fixed at 1,000,000,000/);
});

test('Mainnet PoolConfig preparation uses the same-origin RPC proxy, not the browser public RPC', () => {
  const proxy = read('app/api/mainnet-config/rpc/route.ts');
  const policy = read('lib/server/mainnet-config-rpc-policy.ts');
  assert.match(transactions, /new URL\('\/api\/mainnet-config\/rpc', window\.location\.origin\)/);
  assert.doesNotMatch(transactions, /getPublicRpcUrl\('mainnet-beta'\)/);
  assert.match(proxy, /launchpadRpc<unknown>\(body\.method, upstreamParams, 20_000\)/);
  assert.match(proxy, /ALLOWED_RPC_METHODS/);
  assert.match(proxy, /request\.headers\.get\('origin'\)/);
  assert.match(proxy, /MAX_REQUEST_BODY_BYTES/);
  assert.match(proxy, /PARTNER_FEE_CLAIMER/);
  assert.match(proxy, /METEORA_DBC_PROGRAM_ID/);
  assert.match(proxy, /validateMainnetConfigRpcRequest/);
  assert.ok(proxy.includes('normalizeValidatedMainnetConfigRpcParams(body.method, params)'));
  assert.match(policy, /normalizeValidatedMainnetConfigRpcParams/);
  assert.match(policy, /options.encoding !== undefined && options.encoding !== 'base64'/);
  assert.match(policy, /CREATE_CONFIG2_DISCRIMINATOR/);
  assert.match(policy, /transaction\.feePayer\?\.equals\(payer\)/);
  assert.match(policy, /transaction\.verifySignatures\(true\)/);
  assert.match(policy, /MAX_COMPUTE_UNITS = 1_000_000/);
  assert.match(policy, /keys\.length !== 8/);
  assert.match(policy, /preflight enabled/);
  assert.match(proxy, /Too many WELP Admin RPC requests/);
});

test('a submitted Mainnet PoolConfig is recovered from historical finalized signature status after blockhash expiry', () => {
  assert.match(transactions, /confirmSubmittedMainnetConfigTransaction/);
  assert.match(transactions, /getSignatureStatuses\(\[signature\], \{ searchTransactionHistory: true \}\)/);
  assert.match(transactions, /commitment: 'finalized'/);
  assert.match(transactions, /Do not retry or approve another request/);
  assert.match(transactions, /historicalStatusConfirmed/);
  assert.match(transactions, /expectedMessage/);
  assert.match(transactions, /getPoolConfig\(configAddress\)/);
});

test('Meteora status chooses a verified discovered tier config ahead of an empty env placeholder', () => {
  const statusRoute = read('app/api/meteora-dbc/status/route.ts');
  assert.match(statusRoute, /item\.tier === 'blitz' && item\.ok/);
  assert.match(statusRoute, /item\.tier === 'titan' && item\.ok/);
  assert.match(statusRoute, /primaryTitan/);
});
