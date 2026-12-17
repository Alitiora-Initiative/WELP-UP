import { Buffer } from 'node:buffer';
import { PublicKey, Transaction } from '@solana/web3.js';
import { validateCreatorLaunchSimulationTransaction } from './creator-launch-simulation-policy.ts';

const MAX_TRANSACTION_BYTES = 1_232;
const MAX_ENCODED_TRANSACTION_LENGTH = 1_644;
const MAX_ACCOUNT_KEYS = 100;
const MAX_RENT_SPACE_BYTES = 1_048_576;
const BASE58_SIGNATURE = /^[1-9A-HJ-NP-Za-km-z]{64,90}$/;
const COMMITMENTS = new Set(['processed', 'confirmed', 'finalized']);
const READ_ONLY_METHODS = new Set([
  'getGenesisHash',
  'getVersion',
  'getAccountInfo',
  'getMultipleAccounts',
  'getLatestBlockhash',
  'getSlot',
  'getEpochInfo',
  'getBlockTime',
  'getMinimumBalanceForRentExemption',
  'getFeeForMessage',
  'getBalance',
  'getBlockHeight',
  'getSignatureStatuses',
  'getTransaction',
  'simulateTransaction',
]);

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function hasOnlyKeys(value: Record<string, unknown>, allowed: readonly string[]): boolean {
  return Object.keys(value).every((key) => allowed.includes(key));
}

function isNonNegativeSafeInteger(value: unknown): value is number {
  return Number.isSafeInteger(value) && Number(value) >= 0;
}

function validPublicKey(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  try {
    const key = new PublicKey(value);
    return key.toBase58() === value;
  } catch {
    return false;
  }
}

function validBase64(value: unknown, maxBytes: number): value is string {
  if (
    typeof value !== 'string'
    || value.length === 0
    || value.length > Math.ceil(maxBytes / 3) * 4
    || !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(value)
  ) return false;
  const decoded = Buffer.from(value, 'base64');
  return decoded.length > 0 && decoded.length <= maxBytes && decoded.toString('base64') === value;
}

function validateCommitment(value: unknown): string | null {
  return value === undefined || (typeof value === 'string' && COMMITMENTS.has(value))
    ? null
    : 'RPC commitment must be processed, confirmed or finalized.';
}

function validateConfig(
  value: unknown,
  allowedKeys: readonly string[],
  allowStringCommitment = false,
): string | null {
  if (value === undefined) return null;
  if (allowStringCommitment && typeof value === 'string') return validateCommitment(value);
  if (!isObject(value) || !hasOnlyKeys(value, allowedKeys)) {
    return 'RPC options contain an unsupported field or are not a JSON object.';
  }
  const commitmentError = validateCommitment(value.commitment);
  if (commitmentError) return commitmentError;
  if (value.minContextSlot !== undefined && !isNonNegativeSafeInteger(value.minContextSlot)) {
    return 'RPC minContextSlot must be a non-negative safe integer.';
  }
  if (value.encoding !== undefined && value.encoding !== 'base64') {
    return 'Creator RPC reads support base64 encoding only.';
  }
  return null;
}

function validateAccountRead(params: unknown[], multiple: boolean): string | null {
  if (params.length < 1 || params.length > 2) {
    return 'Account reads require a public key or public-key array and optional read options.';
  }
  const addresses = multiple ? params[0] : [params[0]];
  if (
    !Array.isArray(addresses)
    || addresses.length < 1
    || addresses.length > MAX_ACCOUNT_KEYS
    || addresses.some((address) => !validPublicKey(address))
  ) {
    return 'Account reads are limited to 1–100 valid Solana public keys.';
  }
  if (multiple && new Set(addresses).size !== addresses.length) {
    return 'Multiple-account reads must not contain duplicate public keys.';
  }
  return validateConfig(params[1], ['commitment', 'encoding', 'minContextSlot']);
}

function validateBalance(params: unknown[]): string | null {
  if (params.length < 1 || params.length > 2 || !validPublicKey(params[0])) {
    return 'Balance reads require one valid Solana public key and optional read options.';
  }
  return validateConfig(params[1], ['commitment', 'minContextSlot']);
}

function validateReadOptions(params: unknown[], allowedKeys: readonly string[]): string | null {
  if (params.length > 1) return 'This RPC method accepts only one optional configuration object.';
  return validateConfig(params[0], allowedKeys, true);
}

function validateSignatureStatuses(params: unknown[]): string | null {
  if (params.length < 1 || params.length > 2) {
    return 'Signature-status reads require a bounded signature array and optional history setting.';
  }
  const signatures = params[0];
  if (
    !Array.isArray(signatures)
    || signatures.length < 1
    || signatures.length > 10
    || signatures.some((signature) => typeof signature !== 'string' || !BASE58_SIGNATURE.test(signature))
  ) {
    return 'Signature-status reads are limited to 1–10 base58 transaction signatures.';
  }
  if (new Set(signatures).size !== signatures.length) {
    return 'Signature-status reads must not contain duplicate signatures.';
  }
  const options = params[1];
  if (options === undefined) return null;
  if (!isObject(options) || !hasOnlyKeys(options, ['searchTransactionHistory'])) {
    return 'Signature-status options support only searchTransactionHistory.';
  }
  return options.searchTransactionHistory === undefined || typeof options.searchTransactionHistory === 'boolean'
    ? null
    : 'searchTransactionHistory must be a boolean.';
}

function validateTransactionRead(params: unknown[]): string | null {
  if (params.length < 1 || params.length > 2 || typeof params[0] !== 'string' || !BASE58_SIGNATURE.test(params[0])) {
    return 'Transaction reads require one base58 transaction signature and optional read options.';
  }
  const options = params[1];
  if (options === undefined) return null;
  if (!isObject(options) || !hasOnlyKeys(options, ['commitment', 'maxSupportedTransactionVersion', 'encoding'])) {
    return 'Transaction read options contain an unsupported field.';
  }
  const commitmentError = validateCommitment(options.commitment);
  if (commitmentError) return commitmentError;
  if (
    options.maxSupportedTransactionVersion !== undefined
    && options.maxSupportedTransactionVersion !== 0
  ) {
    return 'Transaction reads support legacy and version-0 transactions only.';
  }
  if (options.encoding !== undefined && !['json', 'base64'].includes(String(options.encoding))) {
    return 'Transaction reads support json or base64 encoding only.';
  }
  return null;
}

function validateSimulation(params: unknown[]): string | null {
  if (
    params.length < 1
    || params.length > 2
    || !validBase64(params[0], MAX_TRANSACTION_BYTES)
    || (params[0] as string).length > MAX_ENCODED_TRANSACTION_LENGTH
  ) {
    return 'Simulation accepts one bounded, canonical base64 transaction and optional simulation settings.';
  }
  const options = params[1];
  if (options === undefined) return null;
  const allowed = [
    'commitment',
    'encoding',
    'sigVerify',
    'replaceRecentBlockhash',
    'accounts',
    'innerInstructions',
    'minContextSlot',
  ] as const;
  if (!isObject(options) || !hasOnlyKeys(options, allowed)) {
    return 'Simulation options contain an unsupported field.';
  }
  const commitmentError = validateCommitment(options.commitment);
  if (commitmentError) return commitmentError;
  if (options.encoding !== undefined && options.encoding !== 'base64') {
    return 'Simulation supports base64 encoding only.';
  }
  if (options.sigVerify === true) {
    return 'Creator launch simulation must not verify signatures before the wallet approval step.';
  }
  if (options.sigVerify !== undefined && typeof options.sigVerify !== 'boolean') {
    return 'Simulation sigVerify must be a boolean.';
  }
  if (options.replaceRecentBlockhash !== undefined && typeof options.replaceRecentBlockhash !== 'boolean') {
    return 'Simulation replaceRecentBlockhash must be a boolean.';
  }
  if (options.innerInstructions !== undefined && typeof options.innerInstructions !== 'boolean') {
    return 'Simulation innerInstructions must be a boolean.';
  }
  if (options.minContextSlot !== undefined && !isNonNegativeSafeInteger(options.minContextSlot)) {
    return 'Simulation minContextSlot must be a non-negative safe integer.';
  }
  if (options.accounts !== undefined) {
    const accounts = options.accounts;
    if (
      !isObject(accounts)
      || !hasOnlyKeys(accounts, ['encoding', 'addresses'])
      || accounts.encoding !== 'base64'
      || !Array.isArray(accounts.addresses)
      || accounts.addresses.length < 1
      || accounts.addresses.length > MAX_ACCOUNT_KEYS
      || accounts.addresses.some((address) => !validPublicKey(address))
      || new Set(accounts.addresses).size !== accounts.addresses.length
    ) {
      return 'Simulation post-state reads are limited to 1–100 unique public keys with base64 encoding.';
    }
  }
  return null;
}

/**
 * A creator wallet may submit only a fully signed, exact SDK creator transaction.
 * This is the sole write method exposed by the Helius proxy. It does not accept
 * arbitrary signed Solana transactions, versioned transactions, raw write RPCs,
 * priority fees or automatic retry options.
 */
export function validateCreatorLaunchBroadcastRequest(
  params: unknown[],
  partnerFeeClaimer = 'Dj3VK38zpxx1uhbt8DjuWGuSvt14aSfJGR9yQfNxRscr',
  dbcProgramId = 'dbcij3LWUppWqq96dh6gJWwBifmcGfLSB5D4DuSMaqN',
): string | null {
  if (
    params.length !== 2
    || !validBase64(params[0], MAX_TRANSACTION_BYTES)
    || (params[0] as string).length > MAX_ENCODED_TRANSACTION_LENGTH
  ) {
    return 'Creator broadcast accepts exactly one bounded, canonical base64 signed legacy transaction and RPC options.';
  }

  const options = params[1];
  if (!isObject(options) || !hasOnlyKeys(options, [
    'encoding',
    'skipPreflight',
    'preflightCommitment',
    'maxRetries',
    'minContextSlot',
  ])) {
    return 'Creator broadcast options contain an unsupported field.';
  }
  if (options.encoding !== 'base64') {
    return 'Creator broadcast accepts base64 transaction encoding only.';
  }
  if (options.skipPreflight !== undefined && options.skipPreflight !== false) {
    return 'Creator broadcast must keep Solana preflight simulation enabled.';
  }
  if (options.preflightCommitment !== 'confirmed') {
    return 'Creator broadcast must use confirmed preflight commitment.';
  }
  if (options.maxRetries !== 3) {
    return 'Creator broadcast must use the reviewed maximum of three RPC retries.';
  }
  if (options.minContextSlot !== undefined && !isNonNegativeSafeInteger(options.minContextSlot)) {
    return 'Creator broadcast minContextSlot must be a non-negative safe integer.';
  }

  let transaction: Transaction;
  try {
    transaction = Transaction.from(Buffer.from(params[0] as string, 'base64'));
  } catch {
    return 'Creator broadcast accepts only a serialized legacy Solana transaction.';
  }

  if (!transaction.feePayer || !transaction.recentBlockhash
    || transaction.recentBlockhash === PublicKey.default.toBase58()) {
    return 'Creator broadcast transaction must contain a creator fee payer and a recent blockhash.';
  }

  const requiredSignatureCount = transaction.compileMessage().header.numRequiredSignatures;
  if (
    transaction.signatures.length !== requiredSignatureCount
    || transaction.signatures.some((item) => !item.signature)
    || !transaction.verifySignatures(true)
  ) {
    return 'Creator broadcast transaction must contain valid signatures for every required signer.';
  }

  const simulationShapeError = validateCreatorLaunchSimulationTransaction(
    params[0],
    partnerFeeClaimer,
    dbcProgramId,
  );
  if (simulationShapeError) {
    return 'Creator broadcast transaction failed the exact WELP SDK instruction policy: ' + simulationShapeError;
  }

  return null;
}

/**
 * Strict policy for the creator-launch RPC boundary. It permits bounded
 * account reads, fee/blockhash/status lookups and transaction simulation only.
 * It deliberately rejects every transaction-broadcast or account-write RPC.
 */
export function validateCreatorLaunchRpcRequest(
  method: string,
  params: unknown[],
  partnerFeeClaimer = 'Dj3VK38zpxx1uhbt8DjuWGuSvt14aSfJGR9yQfNxRscr',
  dbcProgramId = 'dbcij3LWUppWqq96dh6gJWwBifmcGfLSB5D4DuSMaqN',
): string | null {
  if (!READ_ONLY_METHODS.has(method)) {
    return 'RPC method "' + method + '" is not enabled by the WELP creator-launch read/simulation proxy. No transaction was submitted.';
  }
  switch (method) {
    case 'getGenesisHash':
      return params.length === 0 ? null : 'getGenesisHash does not accept parameters.';
    case 'getVersion':
      return validateReadOptions(params, ['commitment']);
    case 'getAccountInfo':
      return validateAccountRead(params, false);
    case 'getMultipleAccounts':
      return validateAccountRead(params, true);
    case 'getBalance':
      return validateBalance(params);
    case 'getLatestBlockhash':
    case 'getSlot':
    case 'getBlockHeight':
      return validateReadOptions(params, ['commitment', 'minContextSlot']);
    case 'getEpochInfo':
      return validateReadOptions(params, ['commitment']);
    case 'getMinimumBalanceForRentExemption':
      if (
        params.length < 1
        || params.length > 2
        || !isNonNegativeSafeInteger(params[0])
        || Number(params[0]) > MAX_RENT_SPACE_BYTES
      ) return 'Rent quotes require a bounded account size from 0 to 1 MiB.';
      return validateReadOptions(params.slice(1), ['commitment']);
    case 'getBlockTime':
      return params.length === 1 && isNonNegativeSafeInteger(params[0])
        ? null
        : 'Block-time reads require one non-negative slot number.';
    case 'getFeeForMessage':
      if (params.length < 1 || params.length > 2 || !validBase64(params[0], MAX_TRANSACTION_BYTES)) {
        return 'Fee quotes require one bounded, canonical base64 message and optional commitment.';
      }
      return validateReadOptions(params.slice(1), ['commitment', 'encoding']);
    case 'getSignatureStatuses':
      return validateSignatureStatuses(params);
    case 'getTransaction':
      return validateTransactionRead(params);
    case 'simulateTransaction': {
      const optionsError = validateSimulation(params);
      if (optionsError) return optionsError;
      return validateCreatorLaunchSimulationTransaction(params[0], partnerFeeClaimer, dbcProgramId);
    }
    default:
      return 'This RPC method is not enabled by the WELP creator-launch proxy.';
  }
}
