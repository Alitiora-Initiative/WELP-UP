import { Connection, PublicKey, Transaction, VersionedTransaction, type Signer } from '@solana/web3.js';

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

export type MeteoraWallet = {
  chains: readonly string[];
  features: Record<string, unknown>;
};

export type MeteoraWalletCapability = {
  supported: boolean;
  chain: string;
  transactionVersion: 'legacy';
  reason: string;
};

const SIGN_AND_SEND_FEATURE = 'solana:signAndSendTransaction';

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
    return { ...base, supported: false, reason: 'This wallet does not expose the Solana sign-and-send transaction feature.' };
  }
  if (!feature.supportedTransactionVersions?.includes('legacy')) {
    return { ...base, supported: false, reason: 'This wallet does not advertise legacy transaction support required by the Meteora DBC SDK.' };
  }
  if (account.features && !account.features.includes(SIGN_AND_SEND_FEATURE)) {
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
}): Promise<{ signature: string }> {
  if (!(params.transaction instanceof Uint8Array) || params.transaction.length === 0) {
    throw new TypeError('A serialized legacy transaction is required.');
  }

  const capability = getMeteoraWalletCapability(params.wallet, params.account, params.chain);
  if (!capability.supported) throw new Error(capability.reason);

  const feature = params.wallet.features[SIGN_AND_SEND_FEATURE] as MeteoraSignAndSendFeature;
  const outputs = await feature.signAndSendTransaction({
    transaction: params.transaction,
    account: params.account,
    chain: params.chain,
    options: { preflightCommitment: 'confirmed', skipPreflight: false, maxRetries: 3 },
  });

  const signature = outputs[0]?.signature;
  if (!(signature instanceof Uint8Array) || signature.length !== 64) {
    throw new Error('The connected wallet returned an invalid Solana transaction signature.');
  }
  return { signature: encodeSignatureBase58(signature) };
}



function asVersionedForSimulation(transaction: Transaction): VersionedTransaction {
  const message = transaction.compileMessage();
  const versioned = new VersionedTransaction(message);
  const requiredSigners = message.accountKeys.slice(0, message.header.numRequiredSignatures);
  for (const partial of transaction.signatures) {
    if (!partial.signature) continue;
    const signerIndex = requiredSigners.findIndex((key) => key.equals(partial.publicKey));
    if (signerIndex >= 0) {
      versioned.signatures[signerIndex] = new Uint8Array(partial.signature);
    }
  }
  return versioned;
}

export async function simulateMeteoraLegacyTransaction(
  connection: Connection,
  transaction: Transaction,
): Promise<{ unitsConsumed: number | null; logs: string[] }> {
  if (!transaction.feePayer || !transaction.recentBlockhash) {
    throw new Error('The transaction must have a fee payer and fresh blockhash before simulation.');
  }
  const simulation = await connection.simulateTransaction(asVersionedForSimulation(transaction), {
    commitment: 'confirmed',
    sigVerify: false,
    replaceRecentBlockhash: false,
  });
  const logs = simulation.value.logs ?? [];
  if (simulation.value.err) {
    throw new MeteoraSimulationError(
      'Meteora transaction simulation failed: ' + JSON.stringify(simulation.value.err),
      logs,
    );
  }
  return { unitsConsumed: simulation.value.unitsConsumed ?? null, logs };
}

export class MeteoraSimulationError extends Error {
  readonly logs: readonly string[];

  constructor(message: string, logs: readonly string[] = []) {
    super(message);
    this.name = 'MeteoraSimulationError';
    this.logs = logs;
  }
}

/**
 * Simulate the exact partially-signed SDK transaction before wallet approval,
 * then ask the connected Wallet Standard account to sign and submit it.
 * Extra keypairs are used only for SDK-required ephemeral mint/position signers.
 */
export async function simulateAndSignAndSendMeteoraTransaction(params: {
  connection: Connection;
  wallet: MeteoraWallet;
  account: MeteoraWalletAccount;
  chain: string;
  transaction: Transaction;
  partialSigners?: readonly Signer[];
}): Promise<{ signature: string; simulationLogs: readonly string[] }> {
  const capability = getMeteoraWalletCapability(params.wallet, params.account, params.chain);
  if (!capability.supported) throw new Error(capability.reason);

  if (!(params.transaction instanceof Transaction)) {
    throw new TypeError('A Meteora web3.js legacy transaction is required.');
  }

  const feePayer = new PublicKey(params.account.address);
  const latestBlockhash = await params.connection.getLatestBlockhash('confirmed');
  params.transaction.feePayer = feePayer;
  params.transaction.recentBlockhash = latestBlockhash.blockhash;

  if (params.partialSigners?.length) {
    params.transaction.partialSign(...params.partialSigners);
  }

  const simulation = await simulateMeteoraLegacyTransaction(params.connection, params.transaction);
  const simulationLogs = simulation.logs;

  const transactionBytes = params.transaction.serialize({
    requireAllSignatures: false,
    verifySignatures: false,
  });
  const { signature } = await signAndSendMeteoraTransaction({
    wallet: params.wallet,
    account: params.account,
    chain: params.chain,
    transaction: transactionBytes,
  });

  const confirmation = await params.connection.confirmTransaction({
    signature,
    blockhash: latestBlockhash.blockhash,
    lastValidBlockHeight: latestBlockhash.lastValidBlockHeight,
  }, 'confirmed');
  if (confirmation.value.err) {
    throw new Error('Meteora transaction was submitted but confirmation failed: ' + JSON.stringify(confirmation.value.err));
  }

  return { signature, simulationLogs };
}


export type TrustWalletSolanaProvider = {
  isTrust?: boolean;
  isTrustWallet?: boolean;
  publicKey?: PublicKey | string | null;
  connect?: () => Promise<{ publicKey?: PublicKey | string }>;
  signTransaction?: (transaction: Transaction) => Promise<Transaction>;
};

type TrustWalletWindow = Window & {
  trustwallet?: { solana?: TrustWalletSolanaProvider };
  solana?: TrustWalletSolanaProvider;
};

export function getTrustWalletSolanaProvider(): TrustWalletSolanaProvider | null {
  if (typeof window === 'undefined') return null;
  const walletWindow = window as TrustWalletWindow;
  const embedded = walletWindow.trustwallet?.solana;
  if (embedded) return embedded;
  const injected = walletWindow.solana;
  return injected?.isTrust === true || injected?.isTrustWallet === true ? injected : null;
}

export function getTrustWalletAddress(provider: TrustWalletSolanaProvider | null | undefined): string {
  const value = provider?.publicKey;
  if (!value) return '';
  return typeof value === 'string' ? value : value.toBase58();
}

/** Broadcast a pre-simulated, partially signed legacy SDK transaction through the Trust Wallet DApp browser. */
export async function signAndSendWithTrustWallet(params: {
  connection: Connection;
  provider: TrustWalletSolanaProvider;
  expectedAddress: string;
  transaction: Transaction;
  lastValidBlockHeight: number;
}): Promise<string> {
  const expected = new PublicKey(params.expectedAddress);
  if (!params.transaction.feePayer?.equals(expected)) {
    throw new Error('The prepared transaction fee payer does not match the connected Trust Wallet address.');
  }
  if (!params.provider.signTransaction) {
    throw new Error('Trust Wallet must expose signTransaction so WELP can broadcast through the selected Devnet RPC.');
  }
  const signed = await params.provider.signTransaction(params.transaction);
  if (!signed.verifySignatures()) {
    throw new Error('Trust Wallet returned an invalid or incomplete signature; the transaction was not broadcast.');
  }
  const signature = await params.connection.sendRawTransaction(signed.serialize(), {
    skipPreflight: false,
    preflightCommitment: 'confirmed',
    maxRetries: 3,
  });
  const confirmation = await params.connection.confirmTransaction({
    signature,
    blockhash: params.transaction.recentBlockhash!,
    lastValidBlockHeight: params.lastValidBlockHeight,
  }, 'confirmed');
  if (confirmation.value.err) {
    throw new Error('Trust Wallet transaction failed after submission: ' + JSON.stringify(confirmation.value.err));
  }
  return signature;
}
