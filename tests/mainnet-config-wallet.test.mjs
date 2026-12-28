import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const transactions = read('lib/launchpad/mainnet-config-transactions.ts');
const wallet = read('lib/meteora-wallet.ts');
const providers = read('components/Providers.tsx');
const component = read('components/MainnetConfigApproval.tsx');
const creatorLaunch = read('components/LaunchpadCreateCoin.tsx');
const initializationHistory = read('src/config/mainnet-initialization-history.ts');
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
  assert.match(component, /These partner-owned configs do not launch tokens/);
  assert.match(component, /Creator-owned configs use a separate flow/);
  assert.match(component, /Mainnet DBC buys and sells are enabled on the trade desk for verified, non-graduated WELP pools/);
  assert.match(component, /Original creators can claim eligible DBC fees for verified, non-migrated WELP pools/);
  assert.match(component, /configured WELP partner fee-claimer can claim partner DBC trading fees across verified, non-migrated pools/);
  assert.match(component, /PoolConfigs select DAMM v2/);
  assert.match(component, /published Mainnet keeper lists an exact 10 SOL threshold for standard WSOL pools/);
  assert.match(component, /manual migration submission and integrated DAMM v2 position-fee claims remain disabled/);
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

test('creator launch keeps configurable Blitz supply and anti-sniper profile choices', () => {
  assert.match(creatorLaunch, /Blitz accepts a positive whole-token supply up to 1,000,000,000/);
  assert.match(creatorLaunch, /durationSeconds: Number\(antiSniperDurationSeconds\)/);
  assert.match(creatorLaunch, /decayMode: antiSniperDecayMode/);
  assert.match(creatorLaunch, /endingFeeBps/);
  assert.match(transactions, /prepareWelpMainnetConfig\([\s\S]*input: CreateWelpConfigInput/);
  assert.match(transactions, /profile: MainnetConfigProfile/);
  assert.match(transactions, /same supply\/decimal pair can have a different immutable anti-sniper/);
  assert.match(component, /Titan is fixed at 1,000,000,000/);
  assert.doesNotMatch(component, /Check existing config & prepare Titan/);
  assert.match(component, /TITAN INITIALIZED · SETUP CLOSED/);
});

test('finalized Blitz is permanently closed in Admin and its exact one-time costs are disclosed', () => {
  assert.match(initializationHistory, /HNbn71h1dSbhC4Xuv9cvUDezb9BxDeFY2wo6D2euJvFs/);
  assert.match(initializationHistory, /CtZ7wTs4j1YBSMejihyrsATyvbchjxGXQ45RSRQjXWJYE8SrRZcr1CVb6eUNuc6GBcNSpRckL5Vbd6WJCHyhSsm/);
  assert.match(initializationHistory, /2026-12-16T19:46:56Z/);
  assert.match(initializationHistory, /poolConfigRentSol: '0.0030282'/);
  assert.match(initializationHistory, /networkFeeSol: '0.0000100'/);
  assert.match(initializationHistory, /totalSol: '0.0030382'/);
  assert.match(component, /Blitz is already initialized/);
  assert.match(component, /isPartnerConfigImmutable\(tier\)/);
  assert.match(component, /disabled aria-disabled="true">Blitz initialized/);
  assert.match(component, /View itemized Blitz initialization expenses/);
  assert.match(component, /Total actually paid/);
  assert.match(component, /The separate 0\.01 SOL creator pool-creation fee was not charged/);
  assert.doesNotMatch(component, /Check existing config & prepare Blitz/);
});

test('finalized Titan receipt permanently locks partner setup and requires an exact live account match', () => {
  assert.match(component, /readVerifiedPartnerConfigs/);
  assert.match(component, /refreshVerifiedPartnerConfigs/);
  assert.match(component, /const onChain = await refreshVerifiedPartnerConfigs\(\)/);
  assert.match(component, /if \(onChain\.titanFound && onChain\.titan\)/);
  assert.match(component, /A different partner-owned Titan candidate was discovered/);
  assert.match(component, /The finalized Titan receipt is recorded, but live RPC has not verified its exact PoolConfig profile/);
  assert.match(component, /discoveryState !== 'ready'/);
  assert.match(component, /Titan is already initialized and permanently closed to repeat setup/);
  assert.match(component, /No second transaction will be submitted/);
  assert.match(transactions, /getSignatureStatuses\(\[signature\], \{ searchTransactionHistory: true \}\)/);
});


test('finalized Titan Mainnet receipt records exact time, account, profile and paid expenses', () => {
  assert.match(initializationHistory, /4FHAXx1HECeH8faXqPtnnbiv7mxnyUrBELyhF8ZaFsdn/);
  assert.match(initializationHistory, /3VyQdTW4H7gfue3v9SzdiwuZDLi4iTcnfhXyNvB7GrBv2gGPobrLtc1mjwsbvJsYyw7g6JbkySe2Ww856QVEEs7E/);
  assert.match(initializationHistory, /2026-12-16T21:12:35Z/);
  assert.match(initializationHistory, /17 December 2026 · 00:12:35 EAT/);
  assert.match(initializationHistory, /endingFeeCapPercent: '1.00'/);
  assert.match(initializationHistory, /migrationQuoteThresholdSol: '30.995538807'/);
  assert.match(component, /TITAN INITIALIZED · SETUP CLOSED/);
  assert.match(component, /View itemized Titan initialization expenses/);
  assert.match(component, /disabled aria-disabled="true">Titan initialized/);
  assert.match(component, /isPartnerConfigImmutable\(tier\)/);
  assert.doesNotMatch(component, /Check existing config & prepare Titan/);
  assert.doesNotMatch(component, /Titan is the only shared partner profile still available/);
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

test('Meteora status chooses verified partner-owned configs ahead of empty placeholders and creator-owned configs', () => {
  const statusRoute = read('app/api/meteora-dbc/status/route.ts');
  assert.match(statusRoute, /leftoverReceiver: snapshot\.config\.leftoverReceiver/);
  assert.match(statusRoute, /isPartnerOwned: snapshot\.config\.leftoverReceiver === PARTNER_FEE_CLAIMER/);
  assert.match(statusRoute, /const primaryForTier = \(tier: 'blitz' \| 'titan'\)/);
  assert.match(statusRoute, /item\.tier === tier && item\.isPartnerOwned && item\.ok/);
  assert.match(statusRoute, /item\.tier === tier && item\.isPartnerOwned/);
  assert.match(statusRoute, /primaryBlitz = primaryForTier\('blitz'\)/);
  assert.match(statusRoute, /primaryTitan = primaryForTier\('titan'\)/);
  assert.match(statusRoute, /additionalCreatorOwnedConfigCount/);
});

test('Blitz receipt is public, permanently read-only and appears before wallet connection', () => {
  const blitzPanel = component.indexOf('wl-mainnet-public-initialized');
  const walletGate = component.indexOf('{!session ? (');
  assert.ok(blitzPanel >= 0, 'the completed Blitz receipt must be rendered');
  assert.ok(walletGate >= 0, 'the Titan wallet gate must remain present');
  assert.ok(blitzPanel < walletGate, 'public visitors must see Blitz initialization before the Titan wallet gate');
  assert.match(component, /disabled aria-disabled="true">Blitz initialized/);
  assert.match(component, /View itemized Blitz initialization expenses/);
  assert.match(component, /PoolConfig rent-exempt deposit/);
  assert.match(component, /Solana network fee/);
  assert.match(component, /Total actually paid/);
  assert.match(component, /Blitz is already initialized/);
  assert.match(component, /isPartnerConfigImmutable\(tier\)/);
  assert.match(component, /TIERS\.filter\(\(item\) => item\.tier === 'titan'\)/);
  assert.doesNotMatch(component, /Check existing config & prepare Blitz/);
});

test('partner status API exposes one verified tier snapshot and correct time-based anti-sniper units', () => {
  const statusRoute = read('app/api/status/route.ts');
  const dbcStatusRoute = read('app/api/meteora-dbc/status/route.ts');
  assert.match(statusRoute, /const tierSnapshots = \(\['blitz', 'titan'\] as const\)/);
  assert.match(statusRoute, /sharedPartnerConfigCount: verifiedSharedTierCount/);
  assert.match(statusRoute, /sharedPartnerConfigs:/);
  assert.match(dbcStatusRoute, /durationSeconds: getDecodedAntiSniperSettings/);
  assert.match(dbcStatusRoute, /decayMode: getDecodedAntiSniperSettings/);
  assert.match(dbcStatusRoute, /periodFrequencySeconds:/);
  assert.match(dbcStatusRoute, /blitz: primaryBlitz/);
  assert.match(dbcStatusRoute, /titan: primaryTitan/);
  assert.doesNotMatch(dbcStatusRoute, /\.\.\.primaryBlitz/);
});

test('Titan setup blocks on existing partner-owned candidate even when its profile is unsupported', () => {
  const inventory = read('lib/server/launchpad-config.ts');
  const dbcStatus = read('app/api/meteora-dbc/status/route.ts');
  assert.match(inventory, /identifyPartnerTierCandidate/);
  assert.match(inventory, /migrationQuoteThresholdRaw === BigInt\(profile\.migrationQuoteThresholdLamports\)/);
  assert.match(inventory, /const snapshot = await getLaunchpadConfigSnapshotAtAddress\(tier, entry\.pubkey\);[\s\S]*dynamic\.push\(snapshot\);[\s\S]*known\.add\(entry\.pubkey\);/);
  assert.match(inventory, /RPC read failure must not make an existing account look absent to Admin/);
  assert.match(dbcStatus, /partnerFeeClaimer: snapshot\.partnerFeeClaimer/);
  assert.match(component, /item\.partnerFeeClaimer === PARTNER_FEE_CLAIMER/);
  assert.match(component, /A different partner-owned Titan candidate was discovered/);
  assert.match(component, /!titanSnapshot\.ok \|\| !titanCompleted/);
  assert.doesNotMatch(component, /item\.ok === true\s*&& item\.partnerFeeClaimer/);
});


test('partner Admin page is accurately presented as a read-only record after both configs are finalized', () => {
  assert.match(adminPage, /description: 'Read-only receipts and live verification for WELP’s finalized Mainnet Blitz and Titan partner PoolConfigs\.'/);
  assert.match(adminPage, /Both shared partner-owned Mainnet PoolConfigs, Blitz and Titan, are finalized and permanently closed to repeat setup/);
  assert.doesNotMatch(adminPage, /Wallet-gated setup for WELP Mainnet PoolConfig accounts/);
  assert.doesNotMatch(adminPage, /Mainnet PoolConfig setup is a separate, wallet-signed operation/);
});
