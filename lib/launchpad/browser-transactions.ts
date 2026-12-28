import BN from 'bn.js';
import {
  ActivationType,
  CollectFeeMode,
  DynamicBondingCurveClient,
  deriveDbcPoolAddress,
  deriveDbcTokenVaultAddress,
  getCurrentPoint,
  MigrationFeeOption,
  MigrationOption,
  SwapMode,
} from '@meteora-ag/dynamic-bonding-curve-sdk';
import { ACCOUNT_SIZE, getAssociatedTokenAddressSync, getMint, NATIVE_MINT, TOKEN_PROGRAM_ID } from '@solana/spl-token';
import {
  ComputeBudgetProgram,
  Connection,
  Keypair,
  PublicKey,
  Transaction,
} from '@solana/web3.js';
import { buildWelpCurveConfig, type WelpAntiSniperSettings, type WelpLaunchTier, type WelpTokenDecimals } from '@/lib/launchpad/meteora-config';
import {
  METAPLEX_TOKEN_METADATA_CREATE_FEE_LAMPORTS,
  METAPLEX_TOKEN_METADATA_PROGRAM_ID,
} from '@/lib/launchpad/protocol-fees';
import { formatRawUnits } from '@/lib/launchpad-economics';
import { calculateFeeClaimReceivedLamports } from '@/lib/launchpad/fee-claim-receipt';
import { resolvePublicIpfsMetadataUri } from '@/lib/launchpad/metadata-gateway-uri';
import { decodeBase58, encodeBase58 } from '@/lib/meteora-dbc';
import {
  getMeteoraWalletCapability,
  getMeteoraWalletSignCapability,
  getMeteoraWalletSignOnlyCapability,
  signAndSendMeteoraTransaction,
  signMeteoraLegacyTransaction,
  type MeteoraWallet,
  type MeteoraWalletAccount,
} from '@/lib/meteora-wallet';
import {
  ACTIVE_CLUSTER,
  getPublicRpcUrl,
  METEORA_DBC_PROGRAM_ID,
  PARTNER_FEE_CLAIMER,
  MAINNET_CREATOR_LAUNCHES_ENABLED,
  MAINNET_DBC_BUYS_ENABLED,
  MAINNET_DBC_SELLS_ENABLED,
  MAINNET_DBC_FEE_CLAIMS_ENABLED,
  MAINNET_DBC_CREATOR_FEE_CLAIMS_ENABLED,
  isMainnetDbcFeeClaimAllowed,
  type MainnetDbcFeeClaimType,
} from '@/src/config/launchpad';
import {
  quoteSolanaTransactionCosts,
  type SolanaCostAccountHint,
  type SolanaTransactionCostQuote,
} from '@/lib/launchpad/transaction-cost-quote';

const METAPLEX_METADATA_PROGRAM = new PublicKey(METAPLEX_TOKEN_METADATA_PROGRAM_ID);

function deriveMetaplexMetadataAddress(mint: PublicKey): PublicKey {
  const [metadataAddress] = PublicKey.findProgramAddressSync([
    new TextEncoder().encode('metadata'),
    METAPLEX_METADATA_PROGRAM.toBytes(),
    mint.toBytes(),
  ], METAPLEX_METADATA_PROGRAM);
  return metadataAddress;
}

export type WelpWalletSession = {
  wallet: MeteoraWallet;
  account: MeteoraWalletAccount;
  chain: string;
};

export type CreateWelpConfigInput = {
  tier: WelpLaunchTier;
  totalTokenSupply: number;
  tokenDecimals: WelpTokenDecimals;
  antiSniper?: WelpAntiSniperSettings;
};

export type CreateWelpPoolInput = CreateWelpConfigInput & {
  configAddress: string;
  name: string;
  symbol: string;
  metadataUri: string;
  firstBuySol: string;
};

export type WelpTransactionReceipt = {
  signature: string;
  explorerUrl: string;
  confirmed: true;
};

export type WelpConfigReceipt = {
  signature: string | null;
  explorerUrl: string | null;
  confirmed: true;
  configAddress: string;
  tier: WelpLaunchTier;
  totalTokenSupply: number;
  tokenDecimals: number;
  costQuote: SolanaTransactionCostQuote | null;
  reusedExisting: boolean;
};

export type WelpFirstBuyPreview = {
  configAddress: string;
  firstBuySol: string;
  firstBuyLamports: string;
  minimumAmountOutRaw: string;
  minimumTokenAmount: string;
  tokenDecimals: WelpTokenDecimals;
  actualEndingFeeBps: number;
  slippageBps: 500;
  feeTreatment: 'meteora-minimum-fee-first-swap';
};

export type WelpPoolReceipt = WelpTransactionReceipt & {
  mint: string;
  pool: string;
  tier: WelpLaunchTier;
  totalTokenSupply: number;
  tokenDecimals: number;
  configAddress: string;
  mintAuthorityRevoked: boolean;
  freezeAuthorityRevoked: boolean;
  firstBuySol: string;
  firstBuyMinimumTokenAmountRaw: string;
  costQuote: SolanaTransactionCostQuote;
};

export type WelpConfigDraft = {
  configAddress: string;
  tier: WelpLaunchTier;
  totalTokenSupply: number;
  tokenDecimals: number;
  costQuote: SolanaTransactionCostQuote | null;
  expiresAtBlockHeight: number | null;
  reusedExisting: boolean;
};

export type WelpPoolDraft = {
  mint: string;
  pool: string;
  configAddress: string;
  firstBuyPreview: WelpFirstBuyPreview;
  costQuote: SolanaTransactionCostQuote;
  expiresAtBlockHeight: number;
};

type InternalPreparedTransaction = {
  connection: Connection;
  transaction: Transaction;
  payer: PublicKey;
  blockhash: string;
  lastValidBlockHeight: number;
  extraSigners: Keypair[];
  operation?: 'creator_launch' | 'fee_claim' | 'fee_claim_pilot';
  feeClaimType?: MainnetDbcFeeClaimType;
  feeClaimPoolAddress?: string;
  feeClaimMintAddress?: string;
};

type InternalConfigDraft = InternalPreparedTransaction & {
  configKeypair: Keypair;
  client: DynamicBondingCurveClient;
  input: CreateWelpConfigInput;
};

type InternalPoolDraft = InternalPreparedTransaction & {
  mintKeypair: Keypair;
  poolAddress: PublicKey;
  client: DynamicBondingCurveClient;
  input: CreateWelpPoolInput;
  firstBuyQuote: ReturnType<DynamicBondingCurveClient['pool']['getQuoteFromInputAmount']>;
};
type InternalMainnetBuyDraft = InternalPreparedTransaction & {
  input: WelpMainnetBuyInput;
  minimumAmountOut: BN;
};

const pendingConfigDrafts = new WeakMap<WelpConfigDraft, InternalConfigDraft>();
const pendingPoolDrafts = new WeakMap<WelpPoolDraft, InternalPoolDraft>();
const pendingMainnetBuyDrafts = new WeakMap<WelpMainnetBuyDraft, InternalMainnetBuyDraft>();

export type WelpTradeInput = {
  poolAddress: string;
  configAddress: string;
  side: 'buy' | 'sell';
  amount: string;
  tokenDecimals: number;
};

export type WelpClaimInput = {
  poolAddress: string;
  claimType: 'creator' | 'partner' | 'partner_creation';
};

export type WelpMainnetFeeClaimDraft = {
  poolAddress: string;
  claimType: WelpClaimInput['claimType'];
  payerAddress: string;
  claimableAmountSol: string;
  costQuote: SolanaTransactionCostQuote;
  expiresAtBlockHeight: number;
};

export type WelpMainnetFeeClaimReceipt = WelpTransactionReceipt & {
  poolAddress: string;
  claimType: WelpClaimInput['claimType'];
  claimableAmountSol: string;
  receivedSolAmount: string;
};

type InternalMainnetFeeClaimDraft = InternalPreparedTransaction & {
  poolAddress: string;
  baseMintAddress: string;
  claimType: WelpClaimInput['claimType'];
  expectedAmountRaw: bigint;
};

export type WelpMainnetBuyInput = {
  poolAddress: string;
  configAddress: string;
  baseMint: string;
  tokenDecimals: number;
  amountSol: string;
};

export type WelpMainnetBuyDraft = {
  poolAddress: string;
  configAddress: string;
  baseMint: string;
  payerAddress: string;
  amountSol: string;
  minimumAmountOutRaw: string;
  minimumTokenAmount: string;
  tokenDecimals: number;
  slippageBps: 100;
  costQuote: SolanaTransactionCostQuote;
  expiresAtBlockHeight: number;
};

export type WelpMainnetBuyReceipt = WelpTransactionReceipt & {
  baseMint: string;
  amountSol: string;
  receivedTokenAmount: string;
};

export type WelpMainnetSellInput = {
  poolAddress: string;
  configAddress: string;
  baseMint: string;
  tokenDecimals: number;
  amountTokens: string;
};

export type WelpMainnetSellDraft = {
  poolAddress: string;
  configAddress: string;
  baseMint: string;
  payerAddress: string;
  amountTokens: string;
  minimumAmountOutRaw: string;
  minimumSolAmount: string;
  tokenDecimals: number;
  slippageBps: 100;
  costQuote: SolanaTransactionCostQuote;
  expiresAtBlockHeight: number;
};

export type WelpMainnetSellReceipt = WelpTransactionReceipt & {
  baseMint: string;
  amountTokens: string;
  minimumSolAmount: string;
  receivedSolAmount: string;
};

type InternalMainnetSellDraft = InternalPreparedTransaction & {
  input: WelpMainnetSellInput;
  amountIn: BN;
  minimumAmountOut: BN;
};

const pendingMainnetSellDrafts = new WeakMap<WelpMainnetSellDraft, InternalMainnetSellDraft>();
const pendingMainnetFeeClaimDrafts = new WeakMap<WelpMainnetFeeClaimDraft, InternalMainnetFeeClaimDraft>();

function assertDevnetWallet(session: WelpWalletSession): PublicKey {
  if (ACTIVE_CLUSTER !== 'devnet') {
    throw new Error('This helper is Devnet-only. Mainnet buys and sells use the separate quote-first prepareWelpMainnetBuy/prepareWelpMainnetSell flow; Mainnet creator and restricted partner fee claims use the separate quote-first prepareWelpMainnetFeeClaim flow. Nothing was signed or sent by this Devnet-only function.');
  }
  if (session.chain !== 'solana:devnet') {
    throw new Error('This token or pool transaction is not enabled on Solana Mainnet. Use the separate Mainnet PoolConfig initializer only.');
  }
  const capability = getMeteoraWalletCapability(session.wallet, session.account, session.chain);
  if (!capability.supported) throw new Error(capability.reason);
  try {
    return new PublicKey(session.account.address);
  } catch {
    throw new Error('The connected wallet did not provide a valid Solana public address.');
  }
}

function connectionForDevnet(): Connection {
  return new Connection(getPublicRpcUrl(ACTIVE_CLUSTER), 'confirmed');
}

function activeChain(): string {
  return ACTIVE_CLUSTER === 'devnet' ? 'solana:devnet' : 'solana:mainnet';
}

function connectionForActiveCluster(): Connection {
  if (ACTIVE_CLUSTER !== 'mainnet-beta') {
    return new Connection(getPublicRpcUrl(ACTIVE_CLUSTER), 'confirmed');
  }
  if (typeof window === 'undefined') {
    throw new Error('Creator Mainnet RPC access requires the same-origin WELP launch service.');
  }
  const endpoint = new URL('/api/creator-launch/rpc', window.location.origin).toString();
  return new Connection(endpoint, 'confirmed');
}

/** Mainnet DBC trades use the server-side Helius proxy. The browser never
 * receives the Helius key; the proxy accepts bounded reads, WELP-verified
 * pool simulations and only the exact wallet-signed WELP DBC swap. */
function connectionForMainnetTrade(): Connection {
  if (ACTIVE_CLUSTER !== 'mainnet-beta') {
    throw new Error('Mainnet DBC trading requires the active Mainnet cluster.');
  }
  if (typeof window === 'undefined') {
    throw new Error('Mainnet DBC trade RPC access requires the WELP same-origin trade service.');
  }
  const endpoint = new URL('/api/mainnet-trade/rpc', window.location.origin).toString();
  return new Connection(endpoint, 'confirmed');
}

function connectionForMainnetFeeClaims(): Connection {
  if (ACTIVE_CLUSTER !== 'mainnet-beta') {
    throw new Error('Mainnet DBC fee claims require the active Mainnet cluster.');
  }
  if (typeof window === 'undefined') {
    throw new Error('Mainnet fee-claim RPC access requires the WELP same-origin fee-claim service.');
  }
  const endpoint = new URL('/api/mainnet-fee-claims/rpc', window.location.origin).toString();
  return new Connection(endpoint, 'confirmed');
}

function assertCreatorWallet(session: WelpWalletSession): PublicKey {
  if (session.chain !== activeChain()) {
    throw new Error('Connect a wallet on ' + (ACTIVE_CLUSTER === 'devnet' ? 'Solana Devnet' : 'Solana Mainnet') + ' before preparing this launch.');
  }
  // Quoting and read-only config discovery do not require wallet signing
  // support. Signing capability is checked immediately before the actual
  // wallet request in submitPreparedTransaction().
  try {
    return new PublicKey(session.account.address);
  } catch {
    throw new Error('The connected wallet did not provide a valid Solana public address.');
  }
}

async function preparePricedTransaction(params: {
  connection: Connection;
  payer: PublicKey;
  transaction: Transaction;
  extraSigners?: Keypair[];
  computeUnits: number;
  accountHints?: Parameters<typeof quoteSolanaTransactionCosts>[0]['accountHints'];
  additionalCharges?: Parameters<typeof quoteSolanaTransactionCosts>[0]['additionalCharges'];
  expectedCredits?: Parameters<typeof quoteSolanaTransactionCosts>[0]['expectedCredits'];
  operation?: InternalPreparedTransaction['operation'];
  feeClaimPoolAddress?: string;
  feeClaimMintAddress?: string;
  feeClaimType?: MainnetDbcFeeClaimType;
}): Promise<InternalPreparedTransaction & { costQuote: SolanaTransactionCostQuote }> {
  const latest = await params.connection.getLatestBlockhash('confirmed');
  params.transaction.instructions.unshift(
    ComputeBudgetProgram.setComputeUnitLimit({ units: params.computeUnits }),
  );
  params.transaction.feePayer = params.payer;
  params.transaction.recentBlockhash = latest.blockhash;
  const extraSigners = params.extraSigners ?? [];
  if (extraSigners.length) params.transaction.partialSign(...extraSigners);

  const costQuote = await quoteSolanaTransactionCosts({
    network: ACTIVE_CLUSTER,
    connection: params.connection,
    payer: params.payer,
    transaction: params.transaction,
    commitment: 'confirmed',
    accountHints: params.accountHints,
    additionalCharges: params.additionalCharges,
    expectedCredits: params.expectedCredits,
  });
  return {
    connection: params.connection,
    transaction: params.transaction,
    payer: params.payer,
    blockhash: latest.blockhash,
    lastValidBlockHeight: latest.lastValidBlockHeight,
    extraSigners,
    operation: params.operation,
    feeClaimPoolAddress: params.feeClaimPoolAddress,
    feeClaimMintAddress: params.feeClaimMintAddress,
    feeClaimType: params.feeClaimType,
    costQuote,
  };
}

function assertSameMessage(expected: Uint8Array, actual: Uint8Array): void {
  if (
    expected.length !== actual.length
    || expected.some((byte, index) => byte !== actual[index])
  ) {
    throw new Error('The wallet changed the reviewed transaction message. Nothing was broadcast.');
  }
}

async function waitForConfirmedSignature(params: {
  connection: Connection;
  signature: string;
  lastValidBlockHeight: number;
}): Promise<void> {
  const maxAttempts = 45;
  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    let statuses: Awaited<ReturnType<Connection['getSignatureStatuses']>>;
    try {
      statuses = await params.connection.getSignatureStatuses(
        [params.signature],
        { searchTransactionHistory: true },
      );
    } catch (error) {
      const detail = error instanceof Error ? error.message : 'The RPC could not read the signature status.';
      throw new Error(
        'Transaction was submitted with signature ' + params.signature
        + ', but confirmation could not be established. Do not retry; inspect this signature first. '
        + detail,
      );
    }

    const status = statuses.value[0];
    if (status?.err) {
      throw new Error(
        'Solana confirmed an on-chain failure: ' + JSON.stringify(status.err)
        + '. Transaction signature: ' + params.signature,
      );
    }
    if (
      status
      && (
        status.confirmationStatus === 'confirmed'
        || status.confirmationStatus === 'finalized'
        || status.confirmations === null
      )
    ) {
      return;
    }

    // Check blockhash expiry less frequently than signature status. Once the
    // blockhash expires and the signature is still absent from history, never
    // replay the transaction; report the signature for inspection instead.
    if (!status && attempt % 5 === 4) {
      let blockHeight: number;
      try {
        blockHeight = await params.connection.getBlockHeight('confirmed');
      } catch (error) {
        const detail = error instanceof Error ? error.message : 'The RPC could not read the current block height.';
        throw new Error(
          'Transaction was submitted with signature ' + params.signature
          + ', but confirmation could not be established. Do not retry; inspect this signature first. '
          + detail,
        );
      }
      if (blockHeight > params.lastValidBlockHeight) {
        throw new Error(
          'Transaction was submitted with signature ' + params.signature
          + ', but it was not found before its blockhash expired. Do not retry; inspect this signature first.',
        );
      }
    }

    await new Promise((resolve) => setTimeout(resolve, 1_000));
  }

  throw new Error(
    'Transaction was submitted with signature ' + params.signature
    + ', but confirmation was still not established after 45 seconds. Do not retry; inspect this signature first.',
  );
}

async function submitPreparedTransaction(
  session: WelpWalletSession,
  internal: InternalPreparedTransaction,
  onStage?: (stage: string) => void,
): Promise<WelpTransactionReceipt> {
  const feeClaimOperation = internal.operation === 'fee_claim' || internal.operation === 'fee_claim_pilot';
  const feeClaimAllowed = internal.operation === 'fee_claim'
    ? internal.feeClaimType === 'creator'
      ? MAINNET_DBC_CREATOR_FEE_CLAIMS_ENABLED
      : MAINNET_DBC_FEE_CLAIMS_ENABLED
    : internal.operation === 'fee_claim_pilot'
      && isMainnetDbcFeeClaimAllowed(
        internal.feeClaimPoolAddress ?? '',
        internal.payer.toBase58(),
        internal.feeClaimMintAddress,
        internal.feeClaimType ?? 'partner',
      );
  if (
    ACTIVE_CLUSTER === 'mainnet-beta'
    && (
      (feeClaimOperation && !feeClaimAllowed)
      || (!feeClaimOperation && !MAINNET_CREATOR_LAUNCHES_ENABLED)
    )
  ) {
    throw new Error(feeClaimOperation
      ? 'This Mainnet fee-claim quote is outside the currently approved WELP claim scope. No wallet request was opened.'
      : 'Mainnet creator launch signing remains locked until the Trust Wallet real-device signing and confirmation test is recorded. The transaction was prepared and priced, but no wallet request was opened.');
  }
  if (session.chain !== activeChain() || !session.account.address) {
    throw new Error('The connected wallet or Solana network changed after the cost quote. Refresh the quote before approving.');
  }
  if (!new PublicKey(session.account.address).equals(internal.payer)) {
    throw new Error('The connected creator wallet changed after the cost quote. Refresh the quote before approving.');
  }
  const capability = feeClaimOperation
    ? getMeteoraWalletSignOnlyCapability(session.wallet, session.account, session.chain)
    : getMeteoraWalletSignCapability(session.wallet, session.account, session.chain);
  if (!capability.supported || !capability.method) throw new Error(capability.reason);
  const expectedMessage = internal.transaction.serializeMessage();
  const serialized = internal.transaction.serialize({
    requireAllSignatures: false,
    verifySignatures: false,
  });

  let signature: string;
  if (capability.method === 'sign') {
    onStage?.('Waiting for wallet approval…');
    const signedBytes = await signMeteoraLegacyTransaction({
      wallet: session.wallet,
      account: session.account,
      chain: session.chain,
      transaction: new Uint8Array(serialized),
    });
    const signedTransaction = Transaction.from(signedBytes);
    assertSameMessage(expectedMessage, signedTransaction.serializeMessage());
    if (!signedTransaction.verifySignatures(true)) {
      throw new Error('The wallet returned a transaction with a missing or invalid signature. Nothing was broadcast.');
    }
    // The creator RPC accepts only this fully signed, exact SDK transaction
    // shape. Mainnet bytes are forwarded to Helius by the same-origin server;
    // the wallet still owns the signing step and WELP never receives a secret.
    const expectedSignature = signedTransaction.signature
      ? encodeBase58(new Uint8Array(signedTransaction.signature))
      : null;
    if (!expectedSignature) {
      throw new Error('The signed transaction did not contain a fee-payer signature. Nothing was submitted.');
    }

    // Check expiry after the wallet has returned a signature. The wallet
    // approval request must be the first awaited operation after the user's
    // click; some injected and in-app mobile wallets require that activation.
    // This sign-only path has not broadcast anything yet, so an expired
    // signature can be safely discarded and the user can prepare a fresh quote.
    onStage?.('Wallet signed the transaction; submitting through WELP Mainnet RPC…');
    const currentHeight = await internal.connection.getBlockHeight('confirmed');
    if (currentHeight > internal.lastValidBlockHeight) {
      throw new Error(
        'The wallet signed the transaction, but its blockhash expired before WELP broadcast it. '
        + 'No transaction was submitted by WELP. Prepare a fresh live quote and approve again.',
      );
    }

    try {
      signature = await internal.connection.sendRawTransaction(signedTransaction.serialize(), {
        preflightCommitment: 'confirmed',
        skipPreflight: false,
        maxRetries: 3,
      });
    } catch (error) {
      // A response can be lost after RPC acceptance. Check this exact signed
      // signature once; never automatically replay the transaction.
      const status = await internal.connection.getSignatureStatuses(
        [expectedSignature],
        { searchTransactionHistory: true },
      ).catch(() => null);
      if (status?.value[0]) {
        signature = expectedSignature;
      } else {
        const detail = error instanceof Error ? error.message : 'The RPC did not return a submission response.';
        throw new Error(
          'The signed transaction may have reached the Solana RPC, but its submission result is unknown. '
          + 'Do not retry before inspecting this signature: ' + expectedSignature + '. ' + detail,
        );
      }
    }
    if (signature !== expectedSignature) {
      throw new Error(
        'The RPC returned a signature that does not match the signed transaction. '
        + 'Inspect both signatures before taking any further action. Expected: ' + expectedSignature
        + '; returned: ' + signature,
      );
    }
  } else {
    onStage?.(session.wallet.name?.toLowerCase().includes('trust')
      ? 'Waiting for Trust Wallet approval…'
      : 'Waiting for wallet approval…');
    const submitted = await signAndSendMeteoraTransaction({
      wallet: session.wallet,
      account: session.account,
      chain: session.chain,
      transaction: new Uint8Array(serialized),
    });
    signature = submitted.signature;
    onStage?.('Wallet returned a signature; checking Solana Mainnet confirmation…');
  }

  if (capability.method === 'sign') {
    onStage?.('Transaction submitted; waiting for Solana Mainnet confirmation…');
  }
  await waitForConfirmedSignature({
    connection: internal.connection,
    signature,
    lastValidBlockHeight: internal.lastValidBlockHeight,
  });

  if (capability.method === 'sign-and-send') {
    const landed = await internal.connection.getTransaction(signature, {
      commitment: 'confirmed',
      maxSupportedTransactionVersion: 0,
    });
    if (!landed) {
      throw new Error('The wallet submitted the transaction, but WELP cannot yet read back its confirmed message. Do not retry until the signature is inspected: ' + signature);
    }
    assertSameMessage(expectedMessage, landed.transaction.message.serialize());
  }

  onStage?.('Transaction confirmed; verifying on-chain accounts…');
  return {
    signature,
    explorerUrl: 'https://explorer.solana.com/tx/' + encodeURIComponent(signature)
      + (ACTIVE_CLUSTER === 'devnet' ? '?cluster=devnet' : ''),
    confirmed: true,
  };
}

function safeExplorerUrl(signature: string): string {
  return 'https://explorer.solana.com/tx/' + encodeURIComponent(signature) + (ACTIVE_CLUSTER === 'devnet' ? '?cluster=devnet' : '');
}

function simulationError(simulation: Awaited<ReturnType<Connection['simulateTransaction']>>): string | null {
  if (!simulation.value.err) return null;
  const logs = simulation.value.logs?.filter(Boolean).slice(-8).join('\n');
  return 'Transaction simulation failed: ' + JSON.stringify(simulation.value.err) + (logs ? '\n' + logs : '');
}

async function submitReviewedTransaction(params: {
  connection: Connection;
  session: WelpWalletSession;
  payer: PublicKey;
  transaction: Transaction;
  extraSigners?: Keypair[];
  computeUnits?: number;
}): Promise<WelpTransactionReceipt> {
  const {
    connection,
    session,
    payer,
    transaction,
    extraSigners = [],
    computeUnits = 1_000_000,
  } = params;

  transaction.instructions.unshift(
    ComputeBudgetProgram.setComputeUnitLimit({ units: computeUnits }),
  );
  const latest = await connection.getLatestBlockhash('confirmed');
  transaction.feePayer = payer;
  transaction.recentBlockhash = latest.blockhash;
  if (extraSigners.length) transaction.partialSign(...extraSigners);

  // Simulate the exact instruction set before the wallet sees the transaction.
  // Wallet signatures are intentionally not verified by this simulation; the
  // connected wallet signs and submits the transaction immediately afterwards.
  const simulation = await connection.simulateTransaction(transaction);
  const error = simulationError(simulation);
  if (error) throw new Error(error);

  const serialized = transaction.serialize({
    requireAllSignatures: false,
    verifySignatures: false,
  });
  const sent = await signAndSendMeteoraTransaction({
    wallet: session.wallet,
    account: session.account,
    chain: session.chain,
    transaction: new Uint8Array(serialized),
  });
  const confirmation = await connection.confirmTransaction({
    signature: sent.signature,
    blockhash: latest.blockhash,
    lastValidBlockHeight: latest.lastValidBlockHeight,
  }, 'confirmed');
  if (confirmation.value.err) {
    throw new Error('The wallet submitted the transaction, but Solana confirmed an on-chain failure: ' + JSON.stringify(confirmation.value.err));
  }
  return {
    signature: sent.signature,
    explorerUrl: safeExplorerUrl(sent.signature),
    confirmed: true,
  };
}

export function assertConfigMatchesSelection(
  config: Awaited<ReturnType<DynamicBondingCurveClient['state']['getPoolConfig']>>,
  input: CreateWelpConfigInput,
  creator: PublicKey,
): asserts config is NonNullable<typeof config> {
  if (!config) throw new Error('Meteora could not read the selected PoolConfig from the selected Solana RPC.');
  const actualPoolCreationFeeLamports = BigInt(config.poolCreationFee.toString());
  if (actualPoolCreationFeeLamports !== 10_000_000n) {
    throw new Error('The selected PoolConfig does not use WELP\'s fixed 0.01 SOL pool-creation fee.');
  }
  const expected = buildWelpCurveConfig(input).config;
  const expectedSupply = expected.tokenSupply;
  if (!expectedSupply) throw new Error('The SDK did not provide fixed-supply parameters.');
  if (!config.feeClaimer.equals(new PublicKey(PARTNER_FEE_CLAIMER))) {
    throw new Error('This PoolConfig does not pay partner fees to the published WELP fee-claimer wallet.');
  }
  if (!config.leftoverReceiver.equals(creator)) {
    throw new Error('This PoolConfig was created for a different creator wallet. Create a new per-launch config rather than reusing it.');
  }
  if (config.enableFirstSwapWithMinFee !== 1) throw new Error('The selected PoolConfig must enable the minimum-fee first swap for the creator’s bundled launch buy.');
  if (!config.quoteMint.equals(NATIVE_MINT)) throw new Error('The selected PoolConfig does not collect SOL/WSOL quote fees.');
  if (config.migrationOption !== MigrationOption.MET_DAMM_V2) throw new Error('The selected PoolConfig does not graduate to Meteora DAMM v2.');
  if (config.migrationFeeOption !== MigrationFeeOption.FixedBps100) throw new Error('The selected PoolConfig does not use the 1.00% DAMM v2 fee tier.');
  if (config.migrationFeePercentage !== 0 || config.creatorMigrationFeePercentage !== 0) {
    throw new Error('The selected PoolConfig has an additional migration charge and cannot be used by WELP.');
  }
  if (config.collectFeeMode !== CollectFeeMode.QuoteToken) throw new Error('The selected PoolConfig does not collect all DBC fees in SOL/quote tokens.');
  if (config.activationType !== ActivationType.Timestamp) throw new Error('The selected PoolConfig does not use timestamp-based anti-sniper timing.');
  if (config.tokenType !== 0 || config.tokenDecimal !== input.tokenDecimals) {
    throw new Error('The selected PoolConfig token type or decimal count does not match this launch.');
  }
  if (
    config.preMigrationTokenSupply.toString() !== expectedSupply.preMigrationTokenSupply.toString()
    || config.postMigrationTokenSupply.toString() !== expectedSupply.postMigrationTokenSupply.toString()
    || config.tokenDecimal !== expected.tokenDecimal
  ) {
    throw new Error('The selected PoolConfig supply or decimals do not match the creator’s selected token supply.');
  }
  if (config.migrationQuoteThreshold.toString() !== expected.migrationQuoteThreshold.toString()) {
    throw new Error('The selected PoolConfig quote-reserve graduation threshold does not match the selected tier.');
  }
  const expectedBaseFee = expected.poolFees.baseFee;
  if (
    config.poolCreationFee.toString() !== actualPoolCreationFeeLamports.toString()
    || config.creatorTradingFeePercentage !== 50
    || config.poolFees.baseFee.baseFeeMode !== expectedBaseFee.baseFeeMode
    || config.poolFees.baseFee.firstFactor !== expectedBaseFee.firstFactor
    || config.poolFees.baseFee.secondFactor.toString() !== expectedBaseFee.secondFactor.toString()
    || config.poolFees.baseFee.thirdFactor.toString() !== expectedBaseFee.thirdFactor.toString()
    || config.poolFees.baseFee.cliffFeeNumerator.toString() !== expectedBaseFee.cliffFeeNumerator.toString()
  ) {
    throw new Error('The selected PoolConfig must exactly match the creator-approved anti-sniper fee and 0.01 SOL pool-creation fee.');
  }
  const dynamicFee = config.poolFees.dynamicFee;
  if (!dynamicFee || dynamicFee.initialized !== 0) {
    throw new Error('The selected PoolConfig has an additional volatility fee enabled.');
  }
  if (
    config.partnerPermanentLockedLiquidityPercentage !== 50
    || config.creatorPermanentLockedLiquidityPercentage !== 50
    || config.partnerLiquidityPercentage !== 0
    || config.creatorLiquidityPercentage !== 0
  ) {
    throw new Error('The selected PoolConfig does not encode the WELP 50/50 permanent LP allocation.');
  }
  if (config.tokenUpdateAuthority !== 1) {
    throw new Error('The selected PoolConfig does not set immutable token metadata authority.');
  }
}

/** Build, simulate and quote a creator-owned immutable PoolConfig without opening the wallet. */
export async function prepareWelpLaunchConfig(
  session: WelpWalletSession,
  input: CreateWelpConfigInput,
): Promise<WelpConfigDraft> {
  const payer = assertCreatorWallet(session);
  const creator = payer;
  const connection = connectionForActiveCluster();
  const client = new DynamicBondingCurveClient(connection, 'confirmed');
  const built = buildWelpCurveConfig(input);

  // Discover only WELP-verified configs whose leftover receiver is this
  // creator. Re-read and compare every immutable field locally before reuse.
  const lookup = await fetch('/api/launchpad/configs/' + encodeURIComponent(creator.toBase58()), {
    cache: 'no-store',
    headers: { Accept: 'application/json' },
  });
  if (!lookup.ok) {
    throw new Error('WELP could not verify your existing creator-owned PoolConfigs (HTTP ' + lookup.status + '). No duplicate config will be created until discovery succeeds.');
  }
  const discovered = await lookup.json() as {
    state?: string;
    creator?: string;
    configs?: Array<{ address?: string; tier?: WelpLaunchTier }>;
    error?: string;
  };
  if (discovered.state !== 'verified' || discovered.creator !== creator.toBase58() || !Array.isArray(discovered.configs)) {
    throw new Error(discovered.error ?? 'Creator PoolConfig discovery did not return a verified response. No duplicate config will be created.');
  }

  for (const candidate of discovered.configs) {
    if (candidate.tier !== input.tier || typeof candidate.address !== 'string') continue;
    let address: PublicKey;
    try {
      address = new PublicKey(candidate.address);
    } catch {
      continue;
    }
    const existingConfig = await client.state.getPoolConfig(address);
    if (!existingConfig) {
      throw new Error('A WELP directory candidate could not be read back from Meteora. Refresh discovery before preparing another config.');
    }
    try {
      assertConfigMatchesSelection(existingConfig, input, creator);
      return {
        configAddress: address.toBase58(),
        tier: input.tier,
        totalTokenSupply: input.totalTokenSupply,
        tokenDecimals: input.tokenDecimals,
        costQuote: null,
        expiresAtBlockHeight: null,
        reusedExisting: true,
      };
    } catch {
      // A creator can own several profiles. Continue until every immutable
      // field matches the exact tier, supply, decimal and anti-sniper choices.
    }
  }

  const configKeypair = Keypair.generate();
  let kept = false;
  try {
    const transaction = await client.partner.createConfig2({
      config: configKeypair.publicKey,
      feeClaimer: new PublicKey(PARTNER_FEE_CLAIMER),
      leftoverReceiver: creator,
      quoteMint: NATIVE_MINT,
      payer,
      ...built.config,
    });
    const prepared = await preparePricedTransaction({
      connection,
      payer,
      transaction,
      extraSigners: [configKeypair],
      computeUnits: 1_000_000,
      accountHints: [{ address: configKeypair.publicKey, label: 'Creator-owned Meteora PoolConfig' }],
    });
    const draft: WelpConfigDraft = {
      configAddress: configKeypair.publicKey.toBase58(),
      tier: input.tier,
      totalTokenSupply: input.totalTokenSupply,
      tokenDecimals: input.tokenDecimals,
      costQuote: prepared.costQuote,
      expiresAtBlockHeight: prepared.lastValidBlockHeight,
      reusedExisting: false,
    };
    pendingConfigDrafts.set(draft, { ...prepared, configKeypair, client, input });
    kept = true;
    return draft;
  } finally {
    if (!kept) configKeypair.secretKey.fill(0);
  }
}
export function discardWelpLaunchConfigDraft(draft: WelpConfigDraft): void {
  const internal = pendingConfigDrafts.get(draft);
  if (!internal) return;
  pendingConfigDrafts.delete(draft);
  internal.configKeypair.secretKey.fill(0);
}

export async function submitWelpLaunchConfig(
  session: WelpWalletSession,
  draft: WelpConfigDraft,
): Promise<WelpConfigReceipt> {
  if (draft.reusedExisting) {
    return {
      signature: null,
      explorerUrl: null,
      confirmed: true,
      configAddress: draft.configAddress,
      tier: draft.tier,
      totalTokenSupply: draft.totalTokenSupply,
      tokenDecimals: draft.tokenDecimals,
      costQuote: null,
      reusedExisting: true,
    };
  }

  const internal = pendingConfigDrafts.get(draft);
  if (!internal) throw new Error('The prepared creator PoolConfig quote expired or was discarded. Prepare a fresh quote.');
  pendingConfigDrafts.delete(draft);
  try {
    const receipt = await submitPreparedTransaction(session, internal);
    try {
      const onChain = await internal.client.state.getPoolConfig(internal.configKeypair.publicKey);
      assertConfigMatchesSelection(onChain, internal.input, internal.payer);
    } catch (error) {
      const detail = error instanceof Error ? error.message : 'PoolConfig read-back failed.';
      throw new Error(
        'Creator PoolConfig transaction was confirmed with signature ' + receipt.signature
        + ', but its on-chain read-back could not be verified. Do not retry config creation until this signature and address are inspected. '
        + detail,
      );
    }
    return {
      ...receipt,
      configAddress: draft.configAddress,
      tier: draft.tier,
      totalTokenSupply: draft.totalTokenSupply,
      tokenDecimals: draft.tokenDecimals,
      costQuote: draft.costQuote,
      reusedExisting: false,
    };
  } finally {
    internal.configKeypair.secretKey.fill(0);
  }
}

/** Build and simulate the atomic DBC pool + first-buy transaction and quote every newly funded account. */
export async function prepareWelpLaunchPool(
  session: WelpWalletSession,
  input: CreateWelpPoolInput,
): Promise<WelpPoolDraft> {
  const creator = assertCreatorWallet(session);
  if (!input.name.trim() || input.name.trim().length > 32) throw new Error('Token name must contain 1–32 characters.');
  if (!/^[A-Z0-9]{1,10}$/.test(input.symbol)) throw new Error('Token symbol must contain 1–10 uppercase letters or numbers.');
  const publicMetadataUri = resolvePublicIpfsMetadataUri(input.metadataUri);

  const connection = connectionForActiveCluster();
  const client = new DynamicBondingCurveClient(connection, 'confirmed');
  const configAddress = new PublicKey(input.configAddress);
  const onChainConfig = await client.state.getPoolConfig(configAddress);
  assertConfigMatchesSelection(onChainConfig, input, creator);

  const firstBuyAmount = toRawAmount(input.firstBuySol, 9);
  const currentPoint = await getCurrentPoint(connection, onChainConfig.activationType);
  const firstBuyQuote = client.pool.getQuoteFromInputAmount({
    config: onChainConfig,
    swapBaseForQuote: false,
    amountIn: firstBuyAmount,
    swapMode: SwapMode.ExactIn,
    slippageBps: 500,
    currentPoint,
    eligibleForFirstSwapWithMinFee: onChainConfig.enableFirstSwapWithMinFee === 1,
  });
  if (!firstBuyQuote.minimumAmountOut || firstBuyQuote.minimumAmountOut.isZero()) {
    throw new Error('Meteora returned no positive minimum token output for the initial buy. No wallet request was opened.');
  }

  const mintKeypair = Keypair.generate();
  const poolAddress = deriveDbcPoolAddress(NATIVE_MINT, mintKeypair.publicKey, configAddress);
  let kept = false;
  try {
    const transaction = await client.creator.createPoolWithFirstBuy({
      createPoolParam: {
        name: input.name.trim(),
        symbol: input.symbol,
        uri: publicMetadataUri,
        payer: creator,
        poolCreator: creator,
        config: configAddress,
        baseMint: mintKeypair.publicKey,
      },
      firstBuyParam: {
        buyer: creator,
        buyAmount: firstBuyAmount,
        minimumAmountOut: firstBuyQuote.minimumAmountOut,
        referralTokenAccount: null,
      },
    });
    const firstBuyLamports = Number(firstBuyAmount.toString());
    if (!Number.isSafeInteger(firstBuyLamports)) {
      throw new Error('The initial buy amount is too large to be represented safely in a wallet cost breakdown.');
    }
    const wrappedSolAta = getAssociatedTokenAddressSync(NATIVE_MINT, creator, true, TOKEN_PROGRAM_ID);
    const prepared = await preparePricedTransaction({
      connection,
      payer: creator,
      transaction,
      extraSigners: [mintKeypair],
      computeUnits: 1_000_000,
      accountHints: [
        { address: mintKeypair.publicKey, label: 'New SPL token mint' },
        { address: deriveMetaplexMetadataAddress(mintKeypair.publicKey), label: 'New Metaplex token metadata account' },
        { address: poolAddress, label: 'Meteora DBC virtual pool' },
        { address: deriveDbcTokenVaultAddress(poolAddress, mintKeypair.publicKey), label: 'New base-token vault' },
        { address: deriveDbcTokenVaultAddress(poolAddress, NATIVE_MINT), label: 'New SOL quote vault' },
        { address: getAssociatedTokenAddressSync(mintKeypair.publicKey, creator, false, TOKEN_PROGRAM_ID), label: 'Creator token account' },
        { address: wrappedSolAta, label: 'Temporary wrapped-SOL account', temporaryRentSpaceBytes: ACCOUNT_SIZE, expectClosed: true },
      ],
      additionalCharges: [
        { label: 'WELP pool-creation fee (0.009 SOL partner share / 0.001 SOL Meteora share)', lamports: 10_000_000 },
        { label: 'Metaplex Token Metadata creation fee', lamports: METAPLEX_TOKEN_METADATA_CREATE_FEE_LAMPORTS },
        { label: 'Creator initial buy', lamports: firstBuyLamports },
      ],
    });

    const firstBuyPreview: WelpFirstBuyPreview = {
      configAddress: configAddress.toBase58(),
      firstBuySol: input.firstBuySol,
      firstBuyLamports: firstBuyAmount.toString(),
      minimumAmountOutRaw: firstBuyQuote.minimumAmountOut.toString(),
      minimumTokenAmount: formatRawUnits(BigInt(firstBuyQuote.minimumAmountOut.toString()), input.tokenDecimals, input.tokenDecimals),
      tokenDecimals: input.tokenDecimals,
      actualEndingFeeBps: buildWelpCurveConfig(input).antiSniper.actualEndingFeeBps,
      slippageBps: 500,
      feeTreatment: 'meteora-minimum-fee-first-swap',
    };
    const draft: WelpPoolDraft = {
      mint: mintKeypair.publicKey.toBase58(),
      pool: poolAddress.toBase58(),
      configAddress: configAddress.toBase58(),
      firstBuyPreview,
      costQuote: prepared.costQuote,
      expiresAtBlockHeight: prepared.lastValidBlockHeight,
    };
    pendingPoolDrafts.set(draft, { ...prepared, mintKeypair, poolAddress, client, input, firstBuyQuote });
    kept = true;
    return draft;
  } finally {
    if (!kept) mintKeypair.secretKey.fill(0);
  }
}

export function discardWelpLaunchPoolDraft(draft: WelpPoolDraft): void {
  const internal = pendingPoolDrafts.get(draft);
  if (!internal) return;
  pendingPoolDrafts.delete(draft);
  internal.mintKeypair.secretKey.fill(0);
}

export async function submitWelpLaunchPool(
  session: WelpWalletSession,
  draft: WelpPoolDraft,
  onStage?: (stage: string) => void,
): Promise<WelpPoolReceipt> {
  const internal = pendingPoolDrafts.get(draft);
  if (!internal) throw new Error('The prepared launch transaction expired or was discarded. Refresh the live cost quote before signing.');
  pendingPoolDrafts.delete(draft);
  try {
    const receipt = await submitPreparedTransaction(session, internal, onStage);
    onStage?.('Checking the newly created pool and token mint on Solana Mainnet…');
    let pool: Awaited<ReturnType<typeof internal.client.state.getPool>>;
    let mint: Awaited<ReturnType<typeof getMint>>;
    try {
      [pool, mint] = await Promise.all([
        internal.client.state.getPool(internal.poolAddress),
        getMint(internal.connection, internal.mintKeypair.publicKey, 'confirmed', TOKEN_PROGRAM_ID),
      ]);
    } catch (error) {
      const detail = error instanceof Error ? error.message : 'Pool or mint read-back failed.';
      throw new Error(
        'Creator pool transaction was confirmed with signature ' + receipt.signature
        + ', but the pool/mint read-back is incomplete. Do not retry pool creation until this signature is inspected. '
        + detail,
      );
    }
    if (!pool || !pool.poolState.config.equals(new PublicKey(draft.configAddress)) || !pool.poolState.creator.equals(internal.payer)) {
      throw new Error('Pool creation was confirmed but the resulting DBC pool could not yet be verified. Confirmed signature: ' + receipt.signature);
    }
    const expectedSupply = BigInt(internal.input.totalTokenSupply) * (10n ** BigInt(internal.input.tokenDecimals));
    if (mint.supply !== expectedSupply || mint.decimals !== internal.input.tokenDecimals) {
      throw new Error('Pool creation was confirmed, but the mint supply or decimal count did not match the requested profile. Confirmed signature: ' + receipt.signature);
    }
    if (mint.mintAuthority !== null || mint.freezeAuthority !== null) {
      throw new Error('The newly created token still has an active mint or freeze authority. Confirmed signature: ' + receipt.signature);
    }
    const confirmedMinimumAmountOut = internal.firstBuyQuote.minimumAmountOut;
    if (!confirmedMinimumAmountOut || confirmedMinimumAmountOut.isZero()) {
      throw new Error('The prepared first-buy quote is no longer valid. Refresh it before launching.');
    }
    return {
      ...receipt,
      mint: draft.mint,
      pool: draft.pool,
      tier: internal.input.tier,
      totalTokenSupply: internal.input.totalTokenSupply,
      tokenDecimals: internal.input.tokenDecimals,
      configAddress: draft.configAddress,
      mintAuthorityRevoked: true,
      freezeAuthorityRevoked: true,
      firstBuySol: internal.input.firstBuySol,
      firstBuyMinimumTokenAmountRaw: confirmedMinimumAmountOut.toString(),
      costQuote: draft.costQuote,
    };
  } finally {
    internal.mintKeypair.secretKey.fill(0);
  }
}

export async function createWelpLaunchConfig(
  session: WelpWalletSession,
  input: CreateWelpConfigInput,
): Promise<WelpConfigReceipt> {
  const draft = await prepareWelpLaunchConfig(session, input);
  try {
    return await submitWelpLaunchConfig(session, draft);
  } catch (error) {
    discardWelpLaunchConfigDraft(draft);
    throw error;
  }
}

export async function previewWelpFirstBuy(
  session: WelpWalletSession,
  input: CreateWelpPoolInput,
): Promise<WelpFirstBuyPreview> {
  const payer = assertDevnetWallet(session);
  const connection = connectionForDevnet();
  const client = new DynamicBondingCurveClient(connection, 'confirmed');
  const configAddress = new PublicKey(input.configAddress);
  const config = await client.state.getPoolConfig(configAddress);
  assertConfigMatchesSelection(config, input, payer);

  const firstBuyAmount = toRawAmount(input.firstBuySol, 9);
  const currentPoint = await getCurrentPoint(connection, config.activationType);
  const quote = client.pool.getQuoteFromInputAmount({
    config,
    swapBaseForQuote: false,
    amountIn: firstBuyAmount,
    swapMode: SwapMode.ExactIn,
    slippageBps: 500,
    currentPoint,
    eligibleForFirstSwapWithMinFee: config.enableFirstSwapWithMinFee === 1,
  });
  if (!quote.minimumAmountOut || quote.minimumAmountOut.isZero()) {
    throw new Error('Meteora returned no positive minimum token output for the initial buy.');
  }

  const expectedSchedule = buildWelpCurveConfig(input).antiSniper;

  return {
    configAddress: configAddress.toBase58(),
    firstBuySol: input.firstBuySol,
    firstBuyLamports: firstBuyAmount.toString(),
    minimumAmountOutRaw: quote.minimumAmountOut.toString(),
    minimumTokenAmount: formatRawUnits(BigInt(quote.minimumAmountOut.toString()), input.tokenDecimals, input.tokenDecimals),
    tokenDecimals: input.tokenDecimals,
    actualEndingFeeBps: expectedSchedule.actualEndingFeeBps,
    slippageBps: 500,
    feeTreatment: 'meteora-minimum-fee-first-swap',
  };
}

export async function createWelpLaunchPool(
  session: WelpWalletSession,
  input: CreateWelpPoolInput,
): Promise<WelpPoolReceipt> {
  const draft = await prepareWelpLaunchPool(session, input);
  try {
    return await submitWelpLaunchPool(session, draft);
  } catch (error) {
    discardWelpLaunchPoolDraft(draft);
    throw error;
  }
}

function toRawAmount(amount: string, decimals: number): BN {
  const value = amount.trim();
  if (!/^(?:0|[1-9]\d*)(?:\.\d+)?$/.test(value)) throw new Error('Enter a positive amount using digits and an optional decimal point.');
  const [whole, fraction = ''] = value.split('.');
  if (fraction.length > decimals) throw new Error('This token supports at most ' + decimals + ' decimal places.');
  const raw = BigInt(whole) * (10n ** BigInt(decimals)) + BigInt((fraction + '0'.repeat(decimals)).slice(0, decimals) || '0');
  if (raw <= 0n || raw > BigInt('18446744073709551615')) throw new Error('The trade amount is outside the supported on-chain range.');
  return new BN(raw.toString());
}

function mainnetTradeAccountHints(payer: PublicKey, baseMint: PublicKey): SolanaCostAccountHint[] {
  const wrappedSolAta = getAssociatedTokenAddressSync(
    NATIVE_MINT,
    payer,
    false,
    TOKEN_PROGRAM_ID,
  );
  const baseTokenAta = getAssociatedTokenAddressSync(
    baseMint,
    payer,
    false,
    TOKEN_PROGRAM_ID,
  );
  return [
    {
      address: wrappedSolAta,
      label: 'Temporary wrapped-SOL account',
      temporaryRentSpaceBytes: ACCOUNT_SIZE,
      expectClosed: true,
    },
    { address: baseTokenAta, label: 'WELP token account' },
  ];
}

/**
 * Prepare a quote-first Mainnet DBC buy. This builds and simulates the exact
 * transaction, but does not request a wallet signature or submit anything.
 * Only verified, active WELP DBC pools are accepted; graduated pools need a
 * separate DAMM v2 route.
 */
export async function prepareWelpMainnetBuy(
  session: WelpWalletSession,
  input: WelpMainnetBuyInput,
): Promise<WelpMainnetBuyDraft> {
  if (ACTIVE_CLUSTER !== 'mainnet-beta') {
    throw new Error('The Mainnet buy preview is available only while WELP is pinned to Solana Mainnet.');
  }
  if (!MAINNET_CREATOR_LAUNCHES_ENABLED) {
    throw new Error('Mainnet creator transaction infrastructure is not enabled.');
  }
  const payer = assertCreatorWallet(session);
  if (!Number.isInteger(input.tokenDecimals) || input.tokenDecimals < 6 || input.tokenDecimals > 9) {
    throw new Error('The WELP pool has an unsupported SPL token decimal count.');
  }

  const connection = connectionForMainnetTrade();
  const client = new DynamicBondingCurveClient(connection, 'confirmed');
  const poolAddress = new PublicKey(input.poolAddress);
  const configAddress = new PublicKey(input.configAddress);
  const baseMint = new PublicKey(input.baseMint);
  const pool = await client.state.getPool(poolAddress);
  if (!pool) throw new Error('The Meteora DBC pool could not be read from Mainnet.');
  if (!pool.poolState.config.equals(configAddress)) {
    throw new Error('The supplied PoolConfig does not match this DBC pool. Refresh the WELP directory before requesting a quote.');
  }
  if (!pool.poolState.baseMint.equals(baseMint)) {
    throw new Error('The supplied mint does not match the DBC pool base mint. Refresh the WELP directory before requesting a quote.');
  }
  if (pool.poolState.isMigrated === 1) {
    throw new Error('This coin has graduated to DAMM v2. A DBC buy is not valid after graduation; the DAMM v2 swap route is a separate release.');
  }

  const config = await client.state.getPoolConfig(configAddress);
  if (!config) throw new Error('The Meteora DBC PoolConfig could not be read from Mainnet.');
  if (!config.feeClaimer.equals(new PublicKey(PARTNER_FEE_CLAIMER))) {
    throw new Error('This pool does not use the published WELP partner fee-claimer. It is not eligible for WELP trading.');
  }
  if (!config.quoteMint.equals(NATIVE_MINT) || config.tokenType !== 0 || config.tokenDecimal !== input.tokenDecimals) {
    throw new Error('The Mainnet pool quote mint, token standard or decimals do not match the WELP trade requirements.');
  }
  if (config.collectFeeMode !== CollectFeeMode.QuoteToken || config.poolCreationFee.toString() !== '10000000') {
    throw new Error('The on-chain PoolConfig does not match the verified WELP quote-token and launch-fee settings.');
  }
  const mint = await getMint(connection, baseMint, 'confirmed', TOKEN_PROGRAM_ID);
  if (mint.decimals !== input.tokenDecimals) {
    throw new Error('The Mainnet mint decimals differ from the verified WELP pool directory. No transaction was prepared.');
  }
  if (mint.mintAuthority !== null || mint.freezeAuthority !== null) {
    throw new Error('The Mainnet mint still has an active mint or freeze authority. This pool is not eligible for WELP trading.');
  }

  const amountIn = toRawAmount(input.amountSol, 9);
  const currentPoint = await getCurrentPoint(connection, config.activationType);
  const quote = client.pool.swapQuote2({
    virtualPool: pool,
    config,
    swapBaseForQuote: false,
    amountIn,
    swapMode: SwapMode.ExactIn,
    slippageBps: 100,
    currentPoint,
  });
  if (!quote.minimumAmountOut || quote.minimumAmountOut.isZero()) {
    throw new Error('Meteora returned no positive minimum token output. No transaction was prepared.');
  }

  const transaction = await client.pool.swap2({
    owner: payer,
    payer,
    pool: poolAddress,
    swapBaseForQuote: false,
    amountIn,
    minimumAmountOut: quote.minimumAmountOut,
    swapMode: SwapMode.ExactIn,
    referralTokenAccount: null,
  });
  const prepared = await preparePricedTransaction({
    connection,
    payer,
    transaction,
    computeUnits: 800_000,
    accountHints: mainnetTradeAccountHints(payer, baseMint),
  });

  const draft: WelpMainnetBuyDraft = {
    poolAddress: poolAddress.toBase58(),
    configAddress: configAddress.toBase58(),
    baseMint: baseMint.toBase58(),
    payerAddress: payer.toBase58(),
    amountSol: input.amountSol,
    minimumAmountOutRaw: quote.minimumAmountOut.toString(),
    minimumTokenAmount: formatRawUnits(BigInt(quote.minimumAmountOut.toString()), input.tokenDecimals, input.tokenDecimals),
    tokenDecimals: input.tokenDecimals,
    slippageBps: 100,
    costQuote: prepared.costQuote,
    expiresAtBlockHeight: prepared.lastValidBlockHeight,
  };
  pendingMainnetBuyDrafts.set(draft, {
    ...prepared,
    input,
    minimumAmountOut: quote.minimumAmountOut,
  });
  return draft;
}

/**
 * Submit only a previously prepared quote after explicit wallet approval.
 * Execution remains hard-gated until a real-device Mainnet launch-and-buy
 * receipt has passed the release checklist.
 */
export async function submitWelpMainnetBuy(
  session: WelpWalletSession,
  draft: WelpMainnetBuyDraft,
): Promise<WelpMainnetBuyReceipt> {
  if (!MAINNET_DBC_BUYS_ENABLED) {
    throw new Error('Mainnet DBC buy signing is still gated pending a newly launched Mainnet coin and real-device wallet verification. No wallet request was opened and nothing was signed or sent.');
  }
  if (ACTIVE_CLUSTER !== 'mainnet-beta' || session.chain !== 'solana:mainnet') {
    throw new Error('Connect a Solana Mainnet wallet before approving this quote.');
  }
  const internal = pendingMainnetBuyDrafts.get(draft);
  if (!internal) throw new Error('This buy quote is no longer available. Request a fresh on-chain quote.');
  if (session.account.address !== draft.payerAddress) {
    throw new Error('The connected Mainnet wallet changed after the quote. Request a fresh quote for the current wallet.');
  }

  try {
    const receipt = await submitPreparedTransaction(session, internal);
    const landed = await internal.connection.getParsedTransaction(receipt.signature, {
      commitment: 'confirmed',
      maxSupportedTransactionVersion: 0,
    });
    if (!landed || !landed.meta || landed.meta.err) {
      throw new Error('The buy signature was confirmed but WELP could not verify its parsed token-balance receipt. Do not retry before inspecting this signature: ' + receipt.signature);
    }

    const associatedToken = getAssociatedTokenAddressSync(
      new PublicKey(draft.baseMint),
      new PublicKey(draft.payerAddress),
      false,
      TOKEN_PROGRAM_ID,
    );
    const accountIndex = landed.transaction.message.accountKeys.findIndex((key) => key.pubkey.equals(associatedToken));
    if (accountIndex < 0) {
      throw new Error('The buy signature was confirmed, but the expected wallet token account was absent from the transaction read-back. Do not retry; inspect signature: ' + receipt.signature);
    }
    const readAmount = (balances: typeof landed.meta.preTokenBalances) => BigInt(
      balances?.find((balance) => balance.accountIndex === accountIndex && balance.mint === draft.baseMint)?.uiTokenAmount.amount ?? '0',
    );
    const receivedRaw = readAmount(landed.meta.postTokenBalances) - readAmount(landed.meta.preTokenBalances);
    if (receivedRaw < BigInt(internal.minimumAmountOut.toString())) {
      throw new Error('The buy was confirmed, but the wallet token-balance delta did not meet the quoted minimum. Do not retry; inspect signature: ' + receipt.signature);
    }

    return {
      ...receipt,
      baseMint: draft.baseMint,
      amountSol: draft.amountSol,
      receivedTokenAmount: formatRawUnits(receivedRaw, draft.tokenDecimals, draft.tokenDecimals),
    };
  } finally {
    pendingMainnetBuyDrafts.delete(draft);
  }
}

/**
 * Prepare a quote-first Mainnet DBC sell (resell into the bonding curve).
 * Mirrors the buy path: verified pool/config/mint checks, ExactIn quote with
 * 1% slippage, wallet token-balance check, and exact-transaction simulation.
 * Does not request a signature.
 */
export async function prepareWelpMainnetSell(
  session: WelpWalletSession,
  input: WelpMainnetSellInput,
): Promise<WelpMainnetSellDraft> {
  if (ACTIVE_CLUSTER !== 'mainnet-beta') {
    throw new Error('The Mainnet sell preview is available only while WELP is pinned to Solana Mainnet.');
  }
  if (!MAINNET_CREATOR_LAUNCHES_ENABLED) {
    throw new Error('Mainnet creator transaction infrastructure is not enabled.');
  }
  const payer = assertCreatorWallet(session);
  if (!Number.isInteger(input.tokenDecimals) || input.tokenDecimals < 6 || input.tokenDecimals > 9) {
    throw new Error('The WELP pool has an unsupported SPL token decimal count.');
  }

  const connection = connectionForMainnetTrade();
  const client = new DynamicBondingCurveClient(connection, 'confirmed');
  const poolAddress = new PublicKey(input.poolAddress);
  const configAddress = new PublicKey(input.configAddress);
  const baseMint = new PublicKey(input.baseMint);
  const pool = await client.state.getPool(poolAddress);
  if (!pool) throw new Error('The Meteora DBC pool could not be read from Mainnet.');
  if (!pool.poolState.config.equals(configAddress)) {
    throw new Error('The supplied PoolConfig does not match this DBC pool. Refresh the WELP directory before requesting a quote.');
  }
  if (!pool.poolState.baseMint.equals(baseMint)) {
    throw new Error('The supplied mint does not match the DBC pool base mint. Refresh the WELP directory before requesting a quote.');
  }
  if (pool.poolState.isMigrated === 1) {
    throw new Error('This coin has graduated to DAMM v2. A DBC sell is not valid after graduation; the DAMM v2 swap route is a separate release.');
  }

  const config = await client.state.getPoolConfig(configAddress);
  if (!config) throw new Error('The Meteora DBC PoolConfig could not be read from Mainnet.');
  if (!config.feeClaimer.equals(new PublicKey(PARTNER_FEE_CLAIMER))) {
    throw new Error('This pool does not use the published WELP partner fee-claimer. It is not eligible for WELP trading.');
  }
  if (!config.quoteMint.equals(NATIVE_MINT) || config.tokenType !== 0 || config.tokenDecimal !== input.tokenDecimals) {
    throw new Error('The Mainnet pool quote mint, token standard or decimals do not match the WELP trade requirements.');
  }
  if (config.collectFeeMode !== CollectFeeMode.QuoteToken || config.poolCreationFee.toString() !== '10000000') {
    throw new Error('The on-chain PoolConfig does not match the verified WELP quote-token and launch-fee settings.');
  }
  const mint = await getMint(connection, baseMint, 'confirmed', TOKEN_PROGRAM_ID);
  if (mint.decimals !== input.tokenDecimals) {
    throw new Error('The Mainnet mint decimals differ from the verified WELP pool directory. No transaction was prepared.');
  }
  if (mint.mintAuthority !== null || mint.freezeAuthority !== null) {
    throw new Error('The Mainnet mint still has an active mint or freeze authority. This pool is not eligible for WELP trading.');
  }

  const amountIn = toRawAmount(input.amountTokens, input.tokenDecimals);
  const associatedToken = getAssociatedTokenAddressSync(baseMint, payer, false, TOKEN_PROGRAM_ID);
  let heldRaw = 0n;
  try {
    const balance = await connection.getTokenAccountBalance(associatedToken, 'confirmed');
    heldRaw = BigInt(balance.value.amount);
  } catch {
    heldRaw = 0n;
  }
  if (heldRaw < BigInt(amountIn.toString())) {
    throw new Error('This wallet holds ' + formatRawUnits(heldRaw, input.tokenDecimals, input.tokenDecimals)
      + ' of this token, less than the ' + input.amountTokens + ' you asked to sell. No transaction was prepared.');
  }

  const currentPoint = await getCurrentPoint(connection, config.activationType);
  const quote = client.pool.swapQuote2({
    virtualPool: pool,
    config,
    swapBaseForQuote: true,
    amountIn,
    swapMode: SwapMode.ExactIn,
    slippageBps: 100,
    currentPoint,
  });
  if (!quote.minimumAmountOut || quote.minimumAmountOut.isZero()) {
    throw new Error('Meteora returned no positive minimum SOL output. No transaction was prepared.');
  }

  const transaction = await client.pool.swap2({
    owner: payer,
    payer,
    pool: poolAddress,
    swapBaseForQuote: true,
    amountIn,
    minimumAmountOut: quote.minimumAmountOut,
    swapMode: SwapMode.ExactIn,
    referralTokenAccount: null,
  });
  const prepared = await preparePricedTransaction({
    connection,
    payer,
    transaction,
    computeUnits: 800_000,
    accountHints: mainnetTradeAccountHints(payer, baseMint),
  });

  const draft: WelpMainnetSellDraft = {
    poolAddress: poolAddress.toBase58(),
    configAddress: configAddress.toBase58(),
    baseMint: baseMint.toBase58(),
    payerAddress: payer.toBase58(),
    amountTokens: input.amountTokens,
    minimumAmountOutRaw: quote.minimumAmountOut.toString(),
    minimumSolAmount: formatRawUnits(BigInt(quote.minimumAmountOut.toString()), 9, 9),
    tokenDecimals: input.tokenDecimals,
    slippageBps: 100,
    costQuote: prepared.costQuote,
    expiresAtBlockHeight: prepared.lastValidBlockHeight,
  };
  pendingMainnetSellDrafts.set(draft, {
    ...prepared,
    input,
    amountIn,
    minimumAmountOut: quote.minimumAmountOut,
  });
  return draft;
}

/**
 * Submit only a previously prepared sell quote after explicit wallet
 * approval, then verify the confirmed token-balance decrease on-chain.
 */
export async function submitWelpMainnetSell(
  session: WelpWalletSession,
  draft: WelpMainnetSellDraft,
): Promise<WelpMainnetSellReceipt> {
  if (!MAINNET_DBC_SELLS_ENABLED) {
    throw new Error('Mainnet DBC sell signing is gated. No wallet request was opened and nothing was signed or sent.');
  }
  if (ACTIVE_CLUSTER !== 'mainnet-beta' || session.chain !== 'solana:mainnet') {
    throw new Error('Connect a Solana Mainnet wallet before approving this quote.');
  }
  const internal = pendingMainnetSellDrafts.get(draft);
  if (!internal) throw new Error('This sell quote is no longer available. Request a fresh on-chain quote.');
  if (session.account.address !== draft.payerAddress) {
    throw new Error('The connected Mainnet wallet changed after the quote. Request a fresh quote for the current wallet.');
  }

  try {
    const receipt = await submitPreparedTransaction(session, internal);
    const landed = await internal.connection.getParsedTransaction(receipt.signature, {
      commitment: 'confirmed',
      maxSupportedTransactionVersion: 0,
    });
    if (!landed || !landed.meta || landed.meta.err) {
      throw new Error('The sell signature was confirmed but WELP could not verify its parsed token-balance receipt. Do not retry before inspecting this signature: ' + receipt.signature);
    }

    const associatedToken = getAssociatedTokenAddressSync(
      new PublicKey(draft.baseMint),
      new PublicKey(draft.payerAddress),
      false,
      TOKEN_PROGRAM_ID,
    );
    const accountIndex = landed.transaction.message.accountKeys.findIndex((key) => key.pubkey.equals(associatedToken));
    if (accountIndex < 0) {
      throw new Error('The sell signature was confirmed, but the expected wallet token account was absent from the transaction read-back. Do not retry; inspect signature: ' + receipt.signature);
    }
    const readAmount = (balances: typeof landed.meta.preTokenBalances) => BigInt(
      balances?.find((balance) => balance.accountIndex === accountIndex && balance.mint === draft.baseMint)?.uiTokenAmount.amount ?? '0',
    );
    const spentRaw = readAmount(landed.meta.preTokenBalances) - readAmount(landed.meta.postTokenBalances);
    if (spentRaw < BigInt(internal.amountIn.toString())) {
      throw new Error('The sell was confirmed, but the wallet token-balance decrease did not match the quoted input. Do not retry; inspect signature: ' + receipt.signature);
    }

    const payerIndex = landed.transaction.message.accountKeys.findIndex((key) => key.pubkey.equals(new PublicKey(draft.payerAddress)));
    const meta = landed.meta as { preBalances?: number[]; postBalances?: number[]; fee?: number };
    let receivedSolRaw: bigint | null = null;
    if (payerIndex >= 0 && meta.preBalances && meta.postBalances
      && meta.preBalances[payerIndex] !== undefined && meta.postBalances[payerIndex] !== undefined) {
      // Gross SOL received before the network fee the payer also paid.
      receivedSolRaw = BigInt(meta.postBalances[payerIndex]) - BigInt(meta.preBalances[payerIndex]) + BigInt(meta.fee ?? 0);
    }
    if (receivedSolRaw !== null && receivedSolRaw < BigInt(internal.minimumAmountOut.toString())) {
      throw new Error('The sell was confirmed, but the SOL received did not meet the quoted minimum. Do not retry; inspect signature: ' + receipt.signature);
    }

    return {
      ...receipt,
      baseMint: draft.baseMint,
      amountTokens: draft.amountTokens,
      minimumSolAmount: draft.minimumSolAmount,
      receivedSolAmount: receivedSolRaw !== null
        ? formatRawUnits(receivedSolRaw, 9, 9)
        : draft.minimumSolAmount,
    };
  } finally {
    pendingMainnetSellDrafts.delete(draft);
  }
}

export async function executeWelpSwap(
  session: WelpWalletSession,
  input: WelpTradeInput,
): Promise<WelpTransactionReceipt> {
  const payer = assertDevnetWallet(session);
  if (!Number.isInteger(input.tokenDecimals) || input.tokenDecimals < 6 || input.tokenDecimals > 9) {
    throw new Error('The pool has an unsupported SPL token decimal count.');
  }
  const connection = connectionForDevnet();
  const client = new DynamicBondingCurveClient(connection, 'confirmed');
  const poolAddress = new PublicKey(input.poolAddress);
  const pool = await client.state.getPool(poolAddress);
  if (!pool) throw new Error('The Meteora DBC pool could not be read.');
  if (!pool.poolState.config.equals(new PublicKey(input.configAddress))) {
    throw new Error('The supplied PoolConfig does not match this DBC pool. Refresh the token page before trading.');
  }
  if (pool.poolState.isMigrated === 1) {
    throw new Error('This coin has graduated to DAMM v2. DBC swaps are not used after graduation; DAMM v2 trading is a separate integration.');
  }
  const config = await client.state.getPoolConfig(pool.poolState.config);
  if (!config) throw new Error('The Meteora DBC PoolConfig could not be read.');
  if (pool.poolState.baseMint.equals(PublicKey.default)) throw new Error('The DBC pool returned an invalid token mint.');
  if (config.tokenDecimal !== input.tokenDecimals) throw new Error('The token decimal count changed; refresh the pool page before trading.');

  const amountIn = toRawAmount(input.amount, input.side === 'buy' ? 9 : config.tokenDecimal);
  const currentPoint = await getCurrentPoint(connection, config.activationType);
  const quote = client.pool.swapQuote2({
    virtualPool: pool,
    config,
    swapBaseForQuote: input.side === 'sell',
    amountIn,
    swapMode: SwapMode.ExactIn,
    slippageBps: 100,
    currentPoint,
  });
  if (!quote.minimumAmountOut || quote.minimumAmountOut.isZero()) {
    throw new Error('Meteora returned no positive minimum output for this trade.');
  }

  const transaction = await client.pool.swap2({
    owner: payer,
    payer,
    pool: poolAddress,
    swapBaseForQuote: input.side === 'sell',
    amountIn,
    minimumAmountOut: quote.minimumAmountOut,
    swapMode: SwapMode.ExactIn,
    referralTokenAccount: null,
  });
  return submitReviewedTransaction({
    connection,
    session,
    payer,
    transaction,
    computeUnits: 800_000,
  });
}

export async function claimWelpPoolFee(
  session: WelpWalletSession,
  input: WelpClaimInput,
): Promise<WelpTransactionReceipt> {
  if (ACTIVE_CLUSTER === 'mainnet-beta') {
    throw new Error('This legacy helper is Devnet-only. Mainnet creator and partner claims use the separate quote-first Mainnet fee-claim flow. No wallet request was opened and nothing was signed or sent.');
  }
  const payer = assertDevnetWallet(session);
  const connection = connectionForDevnet();
  const client = new DynamicBondingCurveClient(connection, 'confirmed');
  const poolAddress = new PublicKey(input.poolAddress);
  const pool = await client.state.getPool(poolAddress);
  if (!pool) throw new Error('The Meteora DBC pool could not be read.');
  const config = await client.state.getPoolConfig(pool.poolState.config);
  if (!config) throw new Error('The Meteora DBC PoolConfig could not be read.');

  if (input.claimType === 'partner_creation') {
    if (!config.feeClaimer.equals(payer)) {
      throw new Error('Only the partner fee-claimer wallet configured in this PoolConfig can claim the pool-creation fee.');
    }
    if (config.poolCreationFee.isZero()) {
      throw new Error('This PoolConfig does not charge a pool-creation fee.');
    }
    // Meteora ties this claim to pool creation, not curve completion, so it remains claimable after graduation.
    const transaction = await client.partner.claimPartnerPoolCreationFee({
      pool: poolAddress,
      feeReceiver: payer,
    });
    return submitReviewedTransaction({
      connection,
      session,
      payer,
      transaction,
      computeUnits: 800_000,
    });
  }

  if (pool.poolState.isMigrated === 1) {
    throw new Error('DBC trading-fee claims are unavailable after graduation. DAMM v2 LP fees use a separate position/escrow verification flow.');
  }
  if (input.claimType === 'partner' && !config.feeClaimer.equals(payer)) {
    throw new Error('Only the partner fee-claimer wallet configured in this PoolConfig can claim partner trading fees.');
  }
  if (input.claimType === 'creator' && !pool.poolState.creator.equals(payer)) {
    throw new Error('Only the creator wallet recorded in this DBC pool can claim creator trading fees.');
  }

  const metrics = await client.state.getPoolFeeMetrics(poolAddress);
  const amount = input.claimType === 'partner'
    ? metrics.current.partnerQuoteFee
    : metrics.current.creatorQuoteFee;
  if (!amount || amount.isZero()) throw new Error('No claimable ' + input.claimType + ' SOL trading-fee balance is currently accrued.');

  const transaction = input.claimType === 'partner'
    ? await client.partner.claimPartnerTradingFee({
        feeClaimer: payer,
        payer,
        pool: poolAddress,
        maxBaseAmount: new BN(0),
        maxQuoteAmount: amount,
        receiver: payer,
      })
    : await client.creator.claimCreatorTradingFee({
        creator: payer,
        payer,
        pool: poolAddress,
        maxBaseAmount: new BN(0),
        maxQuoteAmount: amount,
        receiver: payer,
      });
  return submitReviewedTransaction({
    connection,
    session,
    payer,
    transaction,
    computeUnits: 800_000,
  });
}

/**
 * Prepare a Mainnet fee claim as a separate quote-first action. The Mainnet
 * RPC proxy independently rebuilds the exact Meteora SDK instruction from
 * live pool/config state before it simulates or relays the wallet-signed bytes.
 */
export async function prepareWelpMainnetFeeClaim(
  session: WelpWalletSession,
  input: WelpClaimInput,
): Promise<WelpMainnetFeeClaimDraft> {
  if (ACTIVE_CLUSTER !== 'mainnet-beta') {
    throw new Error('The Mainnet fee-claim preview is available only while WELP is pinned to Solana Mainnet.');
  }
  const payer = assertCreatorWallet(session);
  if (!isMainnetDbcFeeClaimAllowed(input.poolAddress, payer.toBase58(), undefined, input.claimType)) {
    throw new Error(input.claimType === 'creator'
      ? 'Creator claims are available only for verified WELP pools you created. No wallet request was opened.'
      : 'This partner-fee claim is outside the approved WELP partner claim scope. No wallet request was opened.');
  }
  const capability = getMeteoraWalletSignOnlyCapability(session.wallet, session.account, session.chain);
  if (!capability.supported || capability.method !== 'sign') {
    throw new Error(capability.reason || 'Mainnet fee claims require non-broadcast signTransaction support.');
  }
  const poolAddress = new PublicKey(input.poolAddress);
  const connection = connectionForMainnetFeeClaims();
  const client = new DynamicBondingCurveClient(connection, 'confirmed');
  const [pool, poolInfo] = await Promise.all([
    client.state.getPool(poolAddress),
    connection.getAccountInfo(poolAddress, 'confirmed'),
  ]);
  if (!pool || !poolInfo || !poolInfo.owner.equals(new PublicKey(METEORA_DBC_PROGRAM_ID)) || poolInfo.executable) {
    throw new Error('The selected pool is not a live Meteora DBC pool on Mainnet.');
  }
  if (!isMainnetDbcFeeClaimAllowed(input.poolAddress, payer.toBase58(), pool.poolState.baseMint.toBase58(), input.claimType)) {
    throw new Error(input.claimType === 'creator'
      ? 'This mint is not eligible for creator claims through the WELP verified launch directory.'
      : 'This mint is outside the approved WELP partner fee-claim scope. No wallet request was opened.');
  }
  const configAddress = pool.poolState.config;
  const config = await client.state.getPoolConfig(configAddress);
  if (!config) throw new Error('The selected Meteora PoolConfig could not be read from Mainnet.');
  if (
    !config.feeClaimer.equals(new PublicKey(PARTNER_FEE_CLAIMER))
    || !config.leftoverReceiver.equals(pool.poolState.creator)
    || !config.quoteMint.equals(NATIVE_MINT)
    || config.collectFeeMode !== CollectFeeMode.QuoteToken
    || config.tokenType !== 0
    || config.tokenDecimal < 6
    || config.tokenDecimal > 9
    || config.poolCreationFee.toString() !== '10000000'
  ) {
    throw new Error('This pool does not match the verified WELP Mainnet partner, SOL quote-token and standard SPL configuration.');
  }
  const mint = await getMint(connection, pool.poolState.baseMint, 'confirmed', TOKEN_PROGRAM_ID);
  if (mint.decimals !== config.tokenDecimal) {
    throw new Error('The on-chain token decimals do not match the immutable WELP PoolConfig.');
  }

  let transaction: Transaction;
  let expectedAmountRaw: bigint;
  if (input.claimType === 'partner_creation') {
    if (!config.feeClaimer.equals(payer)) {
      throw new Error('Connect the exact WELP partner fee-claimer wallet to claim pool-creation fees.');
    }
    if (config.poolCreationFee.isZero()) {
      throw new Error('This PoolConfig has no configured pool-creation fee to claim.');
    }
    expectedAmountRaw = (BigInt(config.poolCreationFee.toString()) * 9_000n) / 10_000n;
    transaction = await client.partner.claimPartnerPoolCreationFee({
      pool: poolAddress,
      feeReceiver: payer,
    });
  } else {
    if (pool.poolState.isMigrated === 1) {
      throw new Error('DBC trading fees cannot be claimed through the DBC path after graduation. DAMM v2 LP fees need a separate claim integration.');
    }
    const metrics = await client.state.getPoolFeeMetrics(poolAddress);
    if (input.claimType === 'partner') {
      if (!config.feeClaimer.equals(payer)) {
        throw new Error('Connect the exact partner fee-claimer wallet recorded in this PoolConfig.');
      }
      expectedAmountRaw = BigInt(metrics.current.partnerQuoteFee.toString());
      if (expectedAmountRaw <= 0n) throw new Error('No partner SOL trading fees are currently accrued for this pool.');
      transaction = await client.partner.claimPartnerTradingFee({
        feeClaimer: payer,
        payer,
        pool: poolAddress,
        maxBaseAmount: new BN(0),
        maxQuoteAmount: new BN(expectedAmountRaw.toString()),
        receiver: payer,
      });
    } else {
      if (!pool.poolState.creator.equals(payer)) {
        throw new Error('Connect the original creator wallet recorded on this DBC pool.');
      }
      expectedAmountRaw = BigInt(metrics.current.creatorQuoteFee.toString());
      if (expectedAmountRaw <= 0n) throw new Error('No creator SOL trading fees are currently accrued for this pool.');
      transaction = await client.creator.claimCreatorTradingFee({
        creator: payer,
        payer,
        pool: poolAddress,
        maxBaseAmount: new BN(0),
        maxQuoteAmount: new BN(expectedAmountRaw.toString()),
        receiver: payer,
      });
    }
  }
  if (expectedAmountRaw <= 0n || expectedAmountRaw > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new Error('The current claimable amount is outside WELP’s safe quote range.');
  }

  const accountHints = input.claimType === 'partner_creation'
    ? undefined
    : [
        {
          address: getAssociatedTokenAddressSync(
            pool.poolState.baseMint,
            payer,
            false,
            TOKEN_PROGRAM_ID,
          ),
          label: 'Fee receiver SPL token account (rent remains in this account)',
        },
        {
          address: await PublicKey.createWithSeed(payer, 'dbc-claim-wsol', TOKEN_PROGRAM_ID),
          label: 'Meteora temporary wrapped-SOL account',
          temporaryRentSpaceBytes: ACCOUNT_SIZE,
          expectClosed: true,
        },
      ];
  const prepared = await preparePricedTransaction({
    connection,
    payer,
    transaction,
    computeUnits: 800_000,
    accountHints,
    expectedCredits: [{
      label: 'Verified WELP DBC fee-claim proceeds',
      lamports: Number(expectedAmountRaw),
    }],
    operation: input.claimType === 'creator' ? 'fee_claim' : 'fee_claim_pilot',
    feeClaimType: input.claimType,
    feeClaimPoolAddress: poolAddress.toBase58(),
    feeClaimMintAddress: pool.poolState.baseMint.toBase58(),
  });
  const draft: WelpMainnetFeeClaimDraft = {
    poolAddress: poolAddress.toBase58(),
    claimType: input.claimType,
    payerAddress: payer.toBase58(),
    claimableAmountSol: formatRawUnits(expectedAmountRaw, 9, 9),
    costQuote: prepared.costQuote,
    expiresAtBlockHeight: prepared.lastValidBlockHeight,
  };
  pendingMainnetFeeClaimDrafts.set(draft, {
    ...prepared,
    poolAddress: poolAddress.toBase58(),
    baseMintAddress: pool.poolState.baseMint.toBase58(),
    claimType: input.claimType,
    expectedAmountRaw,
  });
  return draft;
}

function inputClaimDiscriminator(claimType: WelpClaimInput['claimType']): Uint8Array {
  const hex = claimType === 'creator'
    ? '52dcfabd03556b2d'
    : claimType === 'partner'
      ? '08ec5931987db151'
      : 'faee1a048b0a65f8';
  return Uint8Array.from(hex.match(/.{2}/g) ?? [], (byte) => Number.parseInt(byte, 16));
}

export type WelpMainnetFeeClaimSignatureStatus =
  | { state: 'confirmed'; slot: number | null }
  | { state: 'failed'; slot: number | null; message: string }
  | { state: 'pending' | 'not_found'; slot: number | null };

/**
 * Read-only status check for a previously submitted fee-claim signature.
 * This never broadcasts, rebuilds, signs or retries a transaction.
 */
export async function inspectWelpMainnetFeeClaimSignature(
  signature: string,
  expected: { payerAddress: string; poolAddress: string; claimType: WelpClaimInput['claimType'] },
): Promise<WelpMainnetFeeClaimSignatureStatus> {
  if (!/^[1-9A-HJ-NP-Za-km-z]{80,90}$/.test(signature)) {
    throw new Error('The saved transaction signature is malformed.');
  }
  const connection = connectionForMainnetFeeClaims();
  const response = await connection.getSignatureStatuses(
    [signature],
    { searchTransactionHistory: true },
  );
  const status = response.value[0];
  if (!status) return { state: 'not_found', slot: null };

  // Read back and bind the signature to this saved wallet, pool and exact
  // claim discriminator before unlocking retries. This also validates failed
  // signatures; an unrelated failed transaction must never clear the lock.
  const landed = await connection.getParsedTransaction(signature, {
    commitment: 'confirmed',
    maxSupportedTransactionVersion: 0,
  });
  if (!landed || !landed.meta) {
    return { state: 'pending', slot: status.slot ?? null };
  }
  const accountKeys = landed.transaction.message.accountKeys.map((key) => key.pubkey.toBase58());
  const expectedDiscriminator = inputClaimDiscriminator(expected.claimType);
  const hasExpectedClaimInstruction = landed.transaction.message.instructions.some((instruction) => {
    if (instruction.programId !== METEORA_DBC_PROGRAM_ID || !('data' in instruction)) return false;
    const data = decodeBase58(instruction.data);
    return Boolean(data && expectedDiscriminator.every((byte, index) => data[index] === byte));
  });
  if (
    !accountKeys.includes(expected.payerAddress)
    || !accountKeys.includes(expected.poolAddress)
    || !hasExpectedClaimInstruction
  ) {
    throw new Error('The saved signature does not match this wallet, pool and fee-claim type. The retry lock remains active.');
  }

  if (landed.meta.err || status.err) {
    return {
      state: 'failed',
      slot: landed.slot ?? status.slot ?? null,
      message: JSON.stringify(landed.meta.err ?? status.err),
    };
  }
  if (
    status.confirmationStatus !== 'confirmed'
    && status.confirmationStatus !== 'finalized'
    && status.confirmations !== null
  ) {
    return { state: 'pending', slot: status.slot ?? null };
  }
  return { state: 'confirmed', slot: landed.slot ?? status.slot ?? null };
}

/** Submit only the exact Mainnet fee-claim quote after explicit wallet approval. */
export async function submitWelpMainnetFeeClaim(
  session: WelpWalletSession,
  draft: WelpMainnetFeeClaimDraft,
  onStage?: (stage: string) => void,
): Promise<WelpMainnetFeeClaimReceipt> {
  if (ACTIVE_CLUSTER !== 'mainnet-beta' || session.chain !== 'solana:mainnet') {
    throw new Error('Connect a Solana Mainnet wallet before approving this fee claim.');
  }
  const internal = pendingMainnetFeeClaimDrafts.get(draft);
  if (!internal) throw new Error('This fee-claim quote has expired or was discarded. Prepare a fresh claim quote.');
  if (!isMainnetDbcFeeClaimAllowed(internal.poolAddress, session.account.address, internal.baseMintAddress, internal.claimType)) {
    throw new Error(internal.claimType === 'creator'
      ? 'This connected wallet is not eligible to claim this pool’s creator fees. Nothing was submitted.'
      : 'This wallet and pool are outside the approved WELP partner fee-claim scope. Nothing was submitted.');
  }
  if (session.account.address !== draft.payerAddress) {
    throw new Error('The connected wallet changed after the fee-claim quote. Prepare a new quote for the authorized wallet.');
  }
  const capability = getMeteoraWalletSignOnlyCapability(session.wallet, session.account, session.chain);
  if (!capability.supported || capability.method !== 'sign') {
    throw new Error(capability.reason || 'Mainnet fee claims require non-broadcast signTransaction support. No claim was submitted.');
  }

  try {
    const receipt = await submitPreparedTransaction(session, internal, onStage);
    const landed = await internal.connection.getParsedTransaction(receipt.signature, {
      commitment: 'confirmed',
      maxSupportedTransactionVersion: 0,
    });
    if (!landed || !landed.meta || landed.meta.err) {
      throw new Error('The claim was confirmed but WELP could not verify its final on-chain receipt. Do not retry before inspecting signature: ' + receipt.signature);
    }
    const payerIndex = landed.transaction.message.accountKeys.findIndex((key) =>
      key.pubkey.equals(internal.payer),
    );
    const meta = landed.meta as { preBalances?: number[]; postBalances?: number[]; fee?: number };
    if (
      payerIndex < 0
      || !meta.preBalances
      || !meta.postBalances
      || meta.preBalances[payerIndex] === undefined
      || meta.postBalances[payerIndex] === undefined
    ) {
      throw new Error('The claim signature was confirmed, but the SOL balance receipt was incomplete. Do not retry; inspect signature: ' + receipt.signature);
    }
    // The Meteora SDK may create the recipient's base-token ATA during a
    // trading-fee claim. Its rent remains in that account, reducing the
    // payer's balance without reducing the SOL fee proceeds. Add back only
    // the observed balance delta for that canonical ATA when measuring payout.
    const feeReceiverBaseAta = getAssociatedTokenAddressSync(
      new PublicKey(internal.baseMintAddress),
      internal.payer,
      false,
      TOKEN_PROGRAM_ID,
    );
    const receivedRaw = calculateFeeClaimReceivedLamports({
      accountKeys: landed.transaction.message.accountKeys.map((key) => key.pubkey.toBase58()),
      payerAddress: internal.payer.toBase58(),
      feeReceiverBaseTokenAta: feeReceiverBaseAta.toBase58(),
      preBalances: meta.preBalances,
      postBalances: meta.postBalances,
      transactionFeeLamports: meta.fee ?? 0,
    });
    if (receivedRaw < internal.expectedAmountRaw) {
      throw new Error(
        'The claim signature was confirmed, but the connected wallet received '
        + formatRawUnits(receivedRaw > 0n ? receivedRaw : 0n, 9, 9)
        + ' SOL instead of the quoted ' + draft.claimableAmountSol
        + ' SOL. Do not retry; inspect signature: ' + receipt.signature,
      );
    }
    return {
      ...receipt,
      poolAddress: internal.poolAddress,
      claimType: internal.claimType,
      claimableAmountSol: draft.claimableAmountSol,
      receivedSolAmount: formatRawUnits(receivedRaw, 9, 9),
    };
  } finally {
    pendingMainnetFeeClaimDrafts.delete(draft);
  }
}

/** Keep the DBC program identity available to client-side diagnostics. */
export const WELP_DBC_PROGRAM_ADDRESS = METEORA_DBC_PROGRAM_ID;
