import { PublicKey, Transaction } from '@solana/web3.js';
import { getWalletAccountFeature } from '@wallet-standard/ui-features';
import { getWalletAccountForUiWalletAccount } from '@wallet-standard/ui-registry';

export type MeteoraWalletAccount = {
  address: string;
  chains?: readonly string[];
  features?: readonly string[];
};

export type MeteoraSignAndSendRequest = {
  transaction: Uint8Array;
  account: MeteoraWalletAccount;
  chain: string;
  options?: {
    preflightCommitment?: 'processed' | 'confirmed' | 'finalized';
    skipPreflight?: boolean;
    maxRetries?: number;
  };
};

export type MeteoraSignAndSendResult = {
  signature: Uint8Array;
};

export type MeteoraSignAndSendFeature = {
  version: string;
  supportedTransactionVersions?: readonly ('legacy' | 0)[];
  signAndSendTransaction: (
    ...requests: MeteoraSignAndSendRequest[]
  ) => Promise<MeteoraSignAndSendResult[]>;
};

export type MeteoraSignTransactionRequest = {
  transaction: Uint8Array;
  account: MeteoraWalletAccount;
  chain: string;
};

export type MeteoraSignTransactionResult = {
  signedTransaction: Uint8Array;
};

export type MeteoraSignTransactionFeature = {
  version: string;
  supportedTransactionVersions?: readonly ('legacy' | 0)[];
  signTransaction: (
    ...requests: MeteoraSignTransactionRequest[]
  ) => Promise<MeteoraSignTransactionResult[]>;
};

export type MeteoraWallet = {
  name?: string;
  chains: readonly string[];
  features: Record<string, unknown>;
  /** Original Wallet Standard account, resolved from Kit's UI account wrapper. */
  standardAccount?: MeteoraWalletAccount;
  /** Account features WELP could not resolve through Wallet Standard. */
  featureResolutionErrors?: readonly string[];
};

export type MeteoraWalletSession = {
  wallet: MeteoraWallet;
  account: MeteoraWalletAccount;
  chain: string;
};

type WalletAccountFeatureResolver = (
  account: MeteoraWalletAccount,
  featureName: string,
) => unknown;

export type MeteoraWalletCapability = {
  supported: boolean;
  chain: string;
  transactionVersion: 'legacy';
  reason: string;
};

export type MeteoraWalletSignCapability = MeteoraWalletCapability & {
  method: 'sign' | 'sign-and-send' | null;
};

const SIGN_AND_SEND_FEATURE = 'solana:signAndSendTransaction';
const SIGN_TRANSACTION_FEATURE = 'solana:signTransaction';

const WALLET_APPROVAL_TIMEOUT_MS = 60_000;

class WalletApprovalTimeoutError extends Error {
  constructor(method: 'sign' | 'sign-and-send', timeoutMs: number) {
    const timeoutSeconds = Math.max(1, Math.ceil(timeoutMs / 1_000));
    super(method === 'sign-and-send'
      ? 'The wallet did not return a transaction signature within ' + timeoutSeconds + ' second(s). It may still be processing or may have submitted the transaction. Check wallet activity and Solana signature history before retrying; do not approve a second launch until the first request is resolved.'
      : 'The wallet did not return a signed transaction within ' + timeoutSeconds + ' second(s). WELP did not broadcast it. Check for a pending wallet request before retrying.');
    this.name = 'WalletApprovalTimeoutError';
  }
}

export async function waitForWalletApproval<T>(
  request: Promise<T>,
  method: 'sign' | 'sign-and-send',
  timeoutMs = WALLET_APPROVAL_TIMEOUT_MS,
): Promise<T> {
  let timeout: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      request,
      new Promise<T>((_, reject) => {
        timeout = setTimeout(() => reject(new WalletApprovalTimeoutError(method, timeoutMs)), timeoutMs);
      }),
    ]);
  } finally {
    if (timeout !== undefined) clearTimeout(timeout);
  }
}

/**
 * Wallet Standard lets a wallet omit supportedTransactionVersions. Older
 * wallets omit it and mean legacy-only support, so an omitted list counts as
 * legacy-capable. An explicit list without 'legacy' (for example v0-only)
 * is still rejected because WELP builds legacy Meteora transactions.
 */
function supportsLegacyTransactions(
  versions: readonly ('legacy' | 0)[] | undefined,
): boolean {
  return !versions || versions.includes('legacy');
}

/**
 * Adapt the account returned by @solana/kit-plugin-wallet to WELP's
 * transaction helpers. Kit exposes wallet/account feature names as arrays;
 * the feature implementations themselves must be resolved from the account
 * handle using Wallet Standard's getWalletAccountFeature().
 *
 * Resolve and keep the original wallet-standard account separately: the UI
 * account wrapper is suitable for feature lookup, but must not be passed to
 * the wallet's signing method.
 */
export function createMeteoraWalletSession(
  wallet: { name?: string; chains: readonly string[] },
  account: MeteoraWalletAccount,
  chain: string,
  resolveFeature: WalletAccountFeatureResolver = (uiAccount, featureName) =>
    getWalletAccountFeature(
      uiAccount as Parameters<typeof getWalletAccountFeature>[0],
      featureName as Parameters<typeof getWalletAccountFeature>[1],
    ),
  resolveStandardAccount: (uiAccount: MeteoraWalletAccount) => MeteoraWalletAccount =
    (uiAccount) => getWalletAccountForUiWalletAccount(
      uiAccount as Parameters<typeof getWalletAccountForUiWalletAccount>[0],
    ) as MeteoraWalletAccount,
): MeteoraWalletSession {
  const features: Record<string, unknown> = {};
  const featureResolutionErrors: string[] = [];
  let standardAccount: MeteoraWalletAccount | undefined;

  try {
    // Kit's useConnectedWallet exposes a UI account wrapper. Wallet Standard
    // signing methods require the original WalletAccount object registered by
    // the wallet. Resolve it through the official UI-registry bridge.
    standardAccount = resolveStandardAccount(account);
    if (!standardAccount || standardAccount.address !== account.address) {
      throw new Error('The resolved Wallet Standard account does not match the connected address.');
    }
  } catch {
    standardAccount = undefined;
    // Some wallets surface the genuine WalletAccount through the Kit UI
    // account but are not present in the UI registry, so the official
    // bridge above fails. Only fall back to the UI account itself when its
    // publicKey bytes provably encode to the connected address; otherwise
    // signing stays fail-closed.
    const candidate = account as MeteoraWalletAccount & { publicKey?: unknown };
    if (
      candidate.publicKey instanceof Uint8Array
      && candidate.publicKey.length === 32
      && encodeSignatureBase58(candidate.publicKey) === account.address
    ) {
      standardAccount = account;
    } else {
      featureResolutionErrors.push('wallet-account-identity');
    }
  }

  for (const featureName of [SIGN_TRANSACTION_FEATURE, SIGN_AND_SEND_FEATURE]) {
    if (!account.features?.includes(featureName)) continue;
    try {
      features[featureName] = resolveFeature(account, featureName);
    } catch {
      // A few wallets resolve features from the original WalletAccount but
      // not from the Kit UI wrapper. Retry once with the resolved standard
      // account before reporting the feature as unresolvable.
      let resolved = false;
      if (standardAccount && standardAccount !== account) {
        try {
          features[featureName] = resolveFeature(standardAccount, featureName);
          resolved = true;
        } catch { /* fall through to the recorded resolution error */ }
      }
      if (!resolved) featureResolutionErrors.push(featureName);
    }
  }

  return {
    wallet: {
      name: wallet.name,
      chains: wallet.chains,
      features,
      standardAccount,
      featureResolutionErrors,
    },
    account,
    chain,
  };
}
export function getMeteoraWalletSignCapability(
  wallet: MeteoraWallet | null | undefined,
  account: MeteoraWalletAccount | null | undefined,
  chain: string,
): MeteoraWalletSignCapability {
  const base = { chain, transactionVersion: 'legacy' as const };
  const unsupported = (reason: string): MeteoraWalletSignCapability => ({
    ...base, supported: false, method: null, reason,
  });
  if (!wallet || !account) {
    return unsupported('Connect a Solana wallet to check its signing features.');
  }
  if (!wallet.chains.includes(chain) || (account.chains && !account.chains.includes(chain))) {
    return unsupported(`The connected wallet account does not support ${chain}.`);
  }

  const standardAccount = wallet.standardAccount;
  if (!standardAccount || standardAccount.address !== account.address) {
    return unsupported('WELP could not map the connected UI account to the original Wallet Standard account. Reconnect the wallet before signing.');
  }

  const accountFeatures = account.features ?? standardAccount.features;
  const sendFeature = wallet.features[SIGN_AND_SEND_FEATURE] as MeteoraSignAndSendFeature | undefined;
  const supportsSignAndSend = Boolean(
    sendFeature
    && typeof sendFeature.signAndSendTransaction === 'function'
    && supportsLegacyTransactions(sendFeature.supportedTransactionVersions)
    && (!accountFeatures || accountFeatures.includes(SIGN_AND_SEND_FEATURE))
  );

  // Trust's own Wallet Standard adapter exposes both methods. Prefer its
  // native sign-and-send entry point so the extension owns the approval and
  // broadcast handoff instead of splitting signing in the extension from
  // submission through WELP's RPC proxy.
  if (wallet.name?.toLowerCase().includes('trust') && supportsSignAndSend) {
    return {
      ...base,
      supported: true,
      method: 'sign-and-send',
      reason: 'Trust Wallet can approve and submit the legacy Solana launch directly.',
    };
  }

  const signFeature = wallet.features[SIGN_TRANSACTION_FEATURE] as MeteoraSignTransactionFeature | undefined;
  if (
    signFeature
    && typeof signFeature.signTransaction === 'function'
    && supportsLegacyTransactions(signFeature.supportedTransactionVersions)
    && (!accountFeatures || accountFeatures.includes(SIGN_TRANSACTION_FEATURE))
  ) {
    return {
      ...base,
      supported: true,
      method: 'sign',
      reason: 'Wallet Standard can sign legacy Solana transactions for this connected account.',
    };
  }

  // Some wallets expose signAndSendTransaction without exposing signTransaction.
  // It broadcasts only after explicit wallet approval.
  if (supportsSignAndSend) {
    return {
      ...base,
      supported: true,
      method: 'sign-and-send',
      reason: 'Wallet Standard can sign and submit legacy Solana transactions after explicit wallet approval.',
    };
  }

  if (wallet.featureResolutionErrors?.includes(SIGN_TRANSACTION_FEATURE)) {
    return unsupported('The connected account advertises Solana signing, but WELP could not resolve its Wallet Standard sign-transaction implementation.');
  }
  if (wallet.featureResolutionErrors?.includes(SIGN_AND_SEND_FEATURE)) {
    return unsupported('The connected account advertises Solana sign-and-send, but WELP could not resolve its Wallet Standard transaction implementation.');
  }
  if (signFeature && typeof signFeature.signTransaction === 'function') {
    return unsupported('This wallet does not advertise legacy transaction signing for the selected account.');
  }
  if (sendFeature && typeof sendFeature.signAndSendTransaction === 'function') {
    return unsupported('This wallet does not advertise legacy sign-and-send support for the selected account.');
  }
  return unsupported('This connected account exposes neither Solana sign-transaction nor sign-and-send transaction support.');
}

/**
 * Require the Wallet Standard signTransaction method without preferring
 * signAndSendTransaction. Fee-claim callers must inspect the returned signed
 * bytes and relay the exact message through WELP's allowlisted RPC.
 */
export function getMeteoraWalletSignOnlyCapability(
  wallet: MeteoraWallet | null | undefined,
  account: MeteoraWalletAccount | null | undefined,
  chain: string,
): MeteoraWalletSignCapability {
  const base = { chain, transactionVersion: 'legacy' as const };
  const unsupported = (reason: string): MeteoraWalletSignCapability => ({
    ...base, supported: false, method: null, reason,
  });
  if (!wallet || !account) return unsupported('Connect a Solana wallet to check its sign-transaction feature.');
  if (!wallet.chains.includes(chain) || (account.chains && !account.chains.includes(chain))) {
    return unsupported(`The connected wallet account does not support ${chain}.`);
  }
  const standardAccount = wallet.standardAccount;
  if (!standardAccount || standardAccount.address !== account.address) {
    return unsupported('WELP could not map the connected UI account to the original Wallet Standard account. Reconnect before signing.');
  }
  const accountFeatures = account.features ?? standardAccount.features;
  const signFeature = wallet.features[SIGN_TRANSACTION_FEATURE] as MeteoraSignTransactionFeature | undefined;
  if (
    signFeature
    && typeof signFeature.signTransaction === 'function'
    && supportsLegacyTransactions(signFeature.supportedTransactionVersions)
    && (!accountFeatures || accountFeatures.includes(SIGN_TRANSACTION_FEATURE))
  ) {
    return {
      ...base,
      supported: true,
      method: 'sign',
      reason: 'Wallet Standard can sign a legacy Solana transaction without broadcasting it.',
    };
  }
  if (wallet.featureResolutionErrors?.includes(SIGN_TRANSACTION_FEATURE)) {
    return unsupported('The connected account advertises Solana signing, but WELP could not resolve its sign-transaction implementation.');
  }
  return unsupported('This connected wallet account does not expose legacy signTransaction. WELP requires a non-broadcast signature so it can inspect the exact claim before relay.');
}

const BASE58_ALPHABET = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';

function encodeSignatureBase58(value: Uint8Array): string {
  if (value.length === 0) return '';
  let number = 0n;
  for (const byte of value) number = (number << 8n) | BigInt(byte);

  let encoded = '';
  while (number > 0n) {
    const remainder = Number(number % 58n);
    encoded = BASE58_ALPHABET[remainder] + encoded;
    number /= 58n;
  }

  let leadingZeroes = 0;
  while (leadingZeroes < value.length && value[leadingZeroes] === 0) leadingZeroes += 1;
  return '1'.repeat(leadingZeroes) + encoded;
}


export function getMeteoraWalletCapability(
  wallet: MeteoraWallet | null | undefined,
  account: MeteoraWalletAccount | null | undefined,
  chain: string,
): MeteoraWalletCapability {
  const base = { chain, transactionVersion: 'legacy' as const };
  if (!wallet || !account) {
    return { ...base, supported: false, reason: 'Connect a Solana wallet to check its signing features.' };
  }
  if (!wallet.chains.includes(chain) || (account.chains && !account.chains.includes(chain))) {
    return { ...base, supported: false, reason: `The connected wallet account does not support ${chain}.` };
  }
  const feature = wallet.features[SIGN_AND_SEND_FEATURE] as MeteoraSignAndSendFeature | undefined;
  if (!feature || typeof feature.signAndSendTransaction !== 'function') {
    const reason = wallet.featureResolutionErrors?.includes(SIGN_AND_SEND_FEATURE)
      ? 'The connected account advertises Solana sign-and-send, but WELP could not resolve its Wallet Standard transaction implementation.'
      : 'This connected account does not expose the Solana sign-and-send transaction feature.';
    return { ...base, supported: false, reason };
  }
  if (!supportsLegacyTransactions(feature.supportedTransactionVersions)) {
    return { ...base, supported: false, reason: 'This wallet does not advertise legacy transaction support required by the Meteora DBC SDK.' };
  }
  const standardAccount = wallet.standardAccount;
  if (!standardAccount || standardAccount.address !== account.address) {
    return { ...base, supported: false, reason: 'WELP could not map the connected UI account to the original Wallet Standard account. Reconnect the wallet before signing.' };
  }
  const accountFeatures = account.features ?? standardAccount.features;
  if (accountFeatures && !accountFeatures.includes(SIGN_AND_SEND_FEATURE)) {
    return { ...base, supported: false, reason: 'The selected wallet account does not permit sign-and-send transactions.' };
  }

  return { ...base, supported: true, reason: 'Wallet Standard can sign and submit legacy Solana transactions for this connected account.' };
}

/**
 * Pass an SDK-built legacy transaction to the connected Wallet Standard
 * provider without changing its message or adding instructions.
 *
 * The caller must build the transaction from the reviewed user intent,
 * apply any required non-wallet partial signatures first, and simulate it
 * before calling this function.
 */
export async function signAndSendMeteoraTransaction(params: {
  wallet: MeteoraWallet;
  account: MeteoraWalletAccount;
  chain: string;
  transaction: Uint8Array;
  expectedWalletAddress?: string;
}): Promise<{ signature: string }> {
  if (!(params.transaction instanceof Uint8Array) || params.transaction.length === 0) {
    throw new TypeError('A serialized legacy transaction is required.');
  }

  if (params.expectedWalletAddress && params.account.address !== params.expectedWalletAddress) {
    throw new Error('The connected wallet address does not match the required WELP partner fee-claimer wallet.');
  }

  const capability = getMeteoraWalletCapability(params.wallet, params.account, params.chain);
  if (!capability.supported) throw new Error(capability.reason);

  const standardAccount = params.wallet.standardAccount;
  if (!standardAccount || standardAccount.address !== params.account.address) {
    throw new Error('WELP could not resolve the original Wallet Standard account for signing. Reconnect the wallet; no transaction was submitted.');
  }
  // Decode and scope-check the transaction before opening the wallet approval UI.
  // The fee payer must be the connected Wallet Standard account.
  let reviewedTransaction: Transaction;
  try {
    reviewedTransaction = Transaction.from(params.transaction);
  } catch {
    throw new Error('WELP could not decode the exact reviewed legacy transaction before requesting wallet approval.');
  }
  const walletPublicKey = new PublicKey(params.account.address);
  if (!reviewedTransaction.feePayer?.equals(walletPublicKey)) {
    throw new Error('The connected wallet is not the fee payer of the reviewed transaction. No wallet request was opened.');
  }

  const feature = params.wallet.features[SIGN_AND_SEND_FEATURE] as MeteoraSignAndSendFeature;
  let outputs: MeteoraSignAndSendResult[];
  try {
    outputs = await waitForWalletApproval(feature.signAndSendTransaction({
      transaction: params.transaction,
      account: standardAccount,
      chain: params.chain,
      options: { preflightCommitment: 'confirmed', skipPreflight: false, maxRetries: 3 },
    }), 'sign-and-send');
  } catch (error) {
    if (error instanceof WalletApprovalTimeoutError) throw error;
    const message = error instanceof Error ? error.message : 'Unknown wallet error.';
    throw new Error(
      'The wallet did not return a transaction signature. The request may have been rejected or submitted without returning its result. '
      + 'Check wallet activity and the Solana signature history before trying again; do not retry blindly. '
      + 'WELP cannot safely determine the submission outcome from this response. Wallet message: '
      + message,
    );
  }

  const signature = outputs[0]?.signature;
  if (!(signature instanceof Uint8Array) || signature.length !== 64) {
    throw new Error('The connected wallet returned an invalid Solana transaction signature.');
  }

  // Wallet Standard signAndSend providers may return an RPC signature without
  // giving the dapp the signed transaction bytes. Verify that signature against
  // the exact reviewed legacy message and connected fee-payer key.
  try {
    reviewedTransaction.addSignature(walletPublicKey, Buffer.from(signature));
  } catch {
    throw new Error('The wallet returned a signature that could not be attached to the reviewed transaction. Check wallet activity before retrying.');
  }
  if (!reviewedTransaction.verifySignatures(true)) {
    throw new Error(
      'The wallet returned a signature that does not verify against the exact transaction and connected wallet. '
      + 'WELP has not accepted this as a successful transaction. Check wallet activity and Solana signature history before retrying; do not approve it again until the outcome is clear.',
    );
  }

  return { signature: encodeSignatureBase58(signature) };
}


/**
 * Request a signature without broadcasting. Mainnet callers must verify the
 * returned message and every required signature locally before submitting.
 */
export async function signMeteoraLegacyTransaction(params: {
  wallet: MeteoraWallet;
  account: MeteoraWalletAccount;
  chain: string;
  transaction: Uint8Array;
  expectedWalletAddress?: string;
}): Promise<Uint8Array> {
  if (!(params.transaction instanceof Uint8Array) || params.transaction.length === 0) {
    throw new TypeError('A serialized legacy transaction is required.');
  }
  if (params.expectedWalletAddress && params.account.address !== params.expectedWalletAddress) {
    throw new Error('The connected wallet address does not match the required WELP partner fee-claimer wallet.');
  }

  const capability = getMeteoraWalletSignOnlyCapability(params.wallet, params.account, params.chain);
  if (!capability.supported) throw new Error(capability.reason);

  const standardAccount = params.wallet.standardAccount;
  if (!standardAccount || standardAccount.address !== params.account.address) {
    throw new Error('WELP could not resolve the original Wallet Standard account for signing. Reconnect the wallet; no transaction was submitted.');
  }
  const feature = params.wallet.features[SIGN_TRANSACTION_FEATURE] as MeteoraSignTransactionFeature;
  let outputs: MeteoraSignTransactionResult[];
  try {
    outputs = await waitForWalletApproval(feature.signTransaction({
      transaction: params.transaction,
      account: standardAccount,
      chain: params.chain,
    }), 'sign');
  } catch (error) {
    if (error instanceof WalletApprovalTimeoutError) throw error;
    const message = error instanceof Error ? error.message : 'Unknown wallet error.';
    throw new Error('The wallet rejected the transaction-signing request before returning a signed transaction: ' + message);
  }
  const signedTransaction = outputs[0]?.signedTransaction;
  if (!(signedTransaction instanceof Uint8Array) || signedTransaction.length === 0) {
    throw new Error('The connected wallet did not return a signed Solana transaction.');
  }
  return new Uint8Array(signedTransaction);
}
