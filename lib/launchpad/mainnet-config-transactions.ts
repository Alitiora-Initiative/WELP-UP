import {
  ComputeBudgetProgram,
  Connection,
  Keypair,
  PublicKey,
  Transaction,
} from '@solana/web3.js';
import { NATIVE_MINT } from '@solana/spl-token';
import { DynamicBondingCurveClient } from '@meteora-ag/dynamic-bonding-curve-sdk';
import {
  assertConfigMatchesSelection,
  type CreateWelpConfigInput,
  type WelpWalletSession,
  type WelpTransactionReceipt,
} from '@/lib/launchpad/browser-transactions';
import { buildWelpCurveConfig, type WelpAntiSniperDecayMode, type WelpAntiSniperDurationSeconds, type WelpTokenDecimals } from '@/lib/launchpad/meteora-config';
import {
  getMeteoraWalletSignCapability,
  signAndSendMeteoraTransaction,
  signMeteoraLegacyTransaction,
} from '@/lib/meteora-wallet';
import {
  METEORA_DBC_PROGRAM_ID,
  PARTNER_FEE_CLAIMER,
} from '@/src/config/launchpad';

export type MainnetConfigTier = 'blitz' | 'titan';

export type MainnetConfigProfile = {
  totalTokenSupply: number;
  tokenDecimals: WelpTokenDecimals;
  antiSniper: {
    durationSeconds: WelpAntiSniperDurationSeconds;
    decayMode: WelpAntiSniperDecayMode;
    endingFeeBps: number;
    actualEndingFeeBps: number;
  };
};

export type MainnetConfigCostQuote = {
  network: 'mainnet-beta';
  profile: MainnetConfigProfile;
  tier: MainnetConfigTier;
  payer: string;
  configAddress: string;
  requiredTransactionSignatures: number;
  rentLamports: number;
  rentSol: string;
  transactionFeeLamports: number;
  transactionFeeSol: string;
  optionalPriorityFeeLamports: 0;
  totalDebitLamports: number;
  totalDebitSol: string;
  payerBalanceLamports: number;
  payerBalanceSol: string;
  fundingGapLamports: number;
  fundingGapSol: string;
};

export type MainnetConfigDraft = MainnetConfigCostQuote & {
  expiresAtBlockHeight: number;
};

export type MainnetConfigPreparation =
  | {
      status: 'already_initialized';
      tier: MainnetConfigTier;
      payer: string;
      configAddress: string;
      profile: MainnetConfigProfile;
    }
  | {
      status: 'insufficient_funds';
      quote: MainnetConfigCostQuote;
    }
  | {
      status: 'ready';
      draft: MainnetConfigDraft;
    };

export type MainnetConfigReceipt = WelpTransactionReceipt & {
  configAddress: string;
  tier: MainnetConfigTier;
  payer: string;
  rentLamports: number;
  transactionFeeLamports: number;
  totalDebitLamports: number;
};

type InternalDraft = {
  connection: Connection;
  client: DynamicBondingCurveClient;
  transaction: Transaction;
  configKeypair: Keypair;
  input: CreateWelpConfigInput;
  payer: PublicKey;
  blockhash: string;
  lastValidBlockHeight: number;
};

const MAINNET_GENESIS_HASH = '5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d';

async function assertMainnetConnection(connection: Connection): Promise<void> {
  const genesisHash = await connection.getGenesisHash();
  if (genesisHash !== MAINNET_GENESIS_HASH) {
    throw new Error(
      'Refusing to prepare a Mainnet transaction on an unexpected Solana cluster. '
      + 'Expected Mainnet genesis hash ' + MAINNET_GENESIS_HASH
      + ' but received ' + genesisHash + '. Nothing was signed or sent.',
    );
  }
}

const pendingDrafts = new WeakMap<MainnetConfigDraft, InternalDraft>();
const POOL_CONFIG_FEE_CLAIMER_OFFSET = 40;

function formatSol(lamports: number): string {
  return (lamports / 1_000_000_000).toFixed(9);
}

function explorerUrl(signature: string): string {
  return 'https://explorer.solana.com/tx/' + encodeURIComponent(signature);
}

function assertMainnetPartnerWallet(session: WelpWalletSession): PublicKey {
  if (session.chain !== 'solana:mainnet') {
    throw new Error('Connect a Solana Mainnet wallet before preparing this transaction.');
  }
  if (session.account.address !== PARTNER_FEE_CLAIMER) {
    throw new Error('The connected wallet must exactly match the WELP partner fee-claimer address: ' + PARTNER_FEE_CLAIMER);
  }
  const capability = getMeteoraWalletSignCapability(session.wallet, session.account, session.chain);
  if (!capability.supported) throw new Error(capability.reason);
  try {
    return new PublicKey(session.account.address);
  } catch {
    throw new Error('The connected wallet returned an invalid Solana public address.');
  }
}

function getPoolConfigAccountSize(client: DynamicBondingCurveClient): number {
  const account = (client.program.account as unknown as Record<string, { size?: number }>).poolConfig;
  const size = account?.size;
  if (!Number.isSafeInteger(size) || !size || size <= 0) {
    throw new Error('The pinned Meteora SDK did not expose the exact PoolConfig account size. No transaction was prepared.');
  }
  return size;
}

async function findExistingMatchingConfig(
  connection: Connection,
  client: DynamicBondingCurveClient,
  accountSize: number,
  input: CreateWelpConfigInput,
  expectedThreshold: string,
  expectedSupply: string,
  payer: PublicKey,
): Promise<string | null> {
  // Only inspect PoolConfig accounts whose fee-claimer bytes equal this wallet.
  // This prevents a retry from creating a second copy after a delayed page refresh.
  const matches = await connection.getProgramAccounts(new PublicKey(METEORA_DBC_PROGRAM_ID), {
    commitment: 'confirmed',
    filters: [
      { dataSize: accountSize },
      { memcmp: { offset: POOL_CONFIG_FEE_CLAIMER_OFFSET, bytes: PARTNER_FEE_CLAIMER } },
    ],
  });

  for (const match of matches) {
    const config = await client.state.getPoolConfig(match.pubkey);
    if (!config) continue;
    if (config.feeClaimer.toBase58() !== PARTNER_FEE_CLAIMER) continue;
    if (config.tokenDecimal !== input.tokenDecimals) continue;
    if (config.preMigrationTokenSupply.toString() !== expectedSupply) continue;
    if (config.postMigrationTokenSupply.toString() !== expectedSupply) continue;
    if (config.migrationQuoteThreshold.toString() !== expectedThreshold) continue;

    // Same tier, supply and decimals: validate every encoded field before treating it as reusable.
    try {
      assertConfigMatchesSelection(config, input, payer);
      return match.pubkey.toBase58();
    } catch {
      // The same supply/decimal pair can have a different immutable anti-sniper
      // schedule. Skip this account and keep searching for the exact selection.
      continue;
    }
  }

  return null;
}

function getSimulationError(simulation: Awaited<ReturnType<Connection['simulateTransaction']>>): string | null {
  if (!simulation.value.err) return null;
  const logs = simulation.value.logs?.filter(Boolean).slice(-8).join('\n');
  return 'Mainnet transaction simulation failed: ' + JSON.stringify(simulation.value.err) + (logs ? '\n' + logs : '');
}

/**
 * Build and simulate a single Mainnet PoolConfig transaction.
 * The generated config keypair remains in memory only and is held in a WeakMap
 * until the user approves in the connected wallet or discards the draft.
 */
export async function prepareWelpMainnetConfig(
  session: WelpWalletSession,
  input: CreateWelpConfigInput,
): Promise<MainnetConfigPreparation> {
  const tier = input.tier;
  const payer = assertMainnetPartnerWallet(session);
  if (typeof window === 'undefined') {
    throw new Error('Mainnet PoolConfig preparation requires the WELP same-origin RPC proxy.');
  }
  const rpcEndpoint = new URL('/api/mainnet-config/rpc', window.location.origin).toString();
  const connection = new Connection(rpcEndpoint, 'confirmed');
  await assertMainnetConnection(connection);
  const client = new DynamicBondingCurveClient(connection, 'confirmed');
  const built = buildWelpCurveConfig(input);
  const profile: MainnetConfigProfile = {
    totalTokenSupply: input.totalTokenSupply,
    tokenDecimals: input.tokenDecimals,
    antiSniper: {
      durationSeconds: built.antiSniper.durationSeconds,
      decayMode: built.antiSniper.decayMode,
      endingFeeBps: built.antiSniper.endingFeeBps,
      actualEndingFeeBps: built.antiSniper.actualEndingFeeBps,
    },
  };
  const accountSize = getPoolConfigAccountSize(client);
  const expectedSupply = built.config.tokenSupply;
  if (!expectedSupply) throw new Error('Meteora SDK did not return the selected fixed token-supply parameters.');

  const existing = await findExistingMatchingConfig(
    connection,
    client,
    accountSize,
    input,
    built.config.migrationQuoteThreshold.toString(),
    expectedSupply.preMigrationTokenSupply.toString(),
    payer,
  );
  if (existing) {
    return {
      status: 'already_initialized',
      tier,
      payer: payer.toBase58(),
      configAddress: existing,
      profile,
    };
  }

  const configKeypair = Keypair.generate();
  let retained = false;
  try {
    const transaction = await client.partner.createConfig2({
      config: configKeypair.publicKey,
      feeClaimer: new PublicKey(PARTNER_FEE_CLAIMER),
      leftoverReceiver: payer,
      quoteMint: NATIVE_MINT,
      payer,
      ...built.config,
      transferFeeParameters: null,
    });

    transaction.instructions.unshift(
      ComputeBudgetProgram.setComputeUnitLimit({ units: 1_000_000 }),
    );
    const latest = await connection.getLatestBlockhash('confirmed');
    transaction.feePayer = payer;
    transaction.recentBlockhash = latest.blockhash;
    transaction.partialSign(configKeypair);

    // Legacy Transaction simulation uses Solana RPC's default sigVerify=false.
    // The relay checks only the exact partner create_config2 shape here; it
    // verifies the temporary config and partner signatures before sendTransaction.
    const simulation = await connection.simulateTransaction(transaction);
    const simulationFailure = getSimulationError(simulation);
    if (simulationFailure) throw new Error(simulationFailure);

    const message = transaction.compileMessage();
    const [rentLamports, feeResponse, payerBalanceLamports] = await Promise.all([
      connection.getMinimumBalanceForRentExemption(accountSize, 'confirmed'),
      connection.getFeeForMessage(message, 'confirmed'),
      connection.getBalance(payer, 'confirmed'),
    ]);
    if (feeResponse.value === null) {
      throw new Error('Mainnet RPC did not return an exact fee quote for the prepared transaction message.');
    }

    const transactionFeeLamports = feeResponse.value;
    const totalDebitLamports = rentLamports + transactionFeeLamports;
    const fundingGapLamports = Math.max(0, totalDebitLamports - payerBalanceLamports);
    const quote: MainnetConfigCostQuote = {
      network: 'mainnet-beta',
      tier,
      profile,
      payer: payer.toBase58(),
      configAddress: configKeypair.publicKey.toBase58(),
      requiredTransactionSignatures: message.header.numRequiredSignatures,
      rentLamports,
      rentSol: formatSol(rentLamports),
      transactionFeeLamports,
      transactionFeeSol: formatSol(transactionFeeLamports),
      optionalPriorityFeeLamports: 0,
      totalDebitLamports,
      totalDebitSol: formatSol(totalDebitLamports),
      payerBalanceLamports,
      payerBalanceSol: formatSol(payerBalanceLamports),
      fundingGapLamports,
      fundingGapSol: formatSol(fundingGapLamports),
    };

    if (fundingGapLamports > 0) {
      return { status: 'insufficient_funds', quote };
    }

    const draft: MainnetConfigDraft = {
      ...quote,
      expiresAtBlockHeight: latest.lastValidBlockHeight,
    };
    pendingDrafts.set(draft, {
      connection,
      client,
      transaction,
      configKeypair,
      input,
      payer,
      blockhash: latest.blockhash,
      lastValidBlockHeight: latest.lastValidBlockHeight,
    });
    retained = true;
    return { status: 'ready', draft };
  } finally {
    if (!retained) configKeypair.secretKey.fill(0);
  }
}

/** Drop an unsubmitted draft and erase its temporary config-account secret. */
export function discardWelpMainnetConfigDraft(draft: MainnetConfigDraft): void {
  const internal = pendingDrafts.get(draft);
  if (!internal) return;
  pendingDrafts.delete(draft);
  internal.configKeypair.secretKey.fill(0);
}

/**
 * A wallet may broadcast successfully even when the local blockhash-based
 * confirmation waiter reaches its expiry boundary before seeing the landed
 * signature. After a confirmation error, consult historical signature status
 * and the finalized transaction before reporting an unknown outcome. Never
 * tell the operator to retry while the transaction outcome is ambiguous.
 */
async function confirmSubmittedMainnetConfigTransaction(params: {
  connection: Connection;
  signature: string;
  blockhash: string;
  lastValidBlockHeight: number;
  expectedMessage: Uint8Array;
}): Promise<void> {
  const { connection, signature, blockhash, lastValidBlockHeight, expectedMessage } = params;
  let confirmedByBlockhash = false;
  let historicalStatus: Awaited<ReturnType<Connection['getSignatureStatuses']>>['value'][number] | null = null;
  let historicalTransaction: Awaited<ReturnType<Connection['getTransaction']>> | null = null;

  try {
    const confirmation = await connection.confirmTransaction({
      signature,
      blockhash,
      lastValidBlockHeight,
    }, 'confirmed');
    if (confirmation.value.err) {
      throw new Error('Solana confirmed an on-chain failure: ' + JSON.stringify(confirmation.value.err));
    }
    confirmedByBlockhash = true;
  } catch (error) {
    // Blockhash expiry does not prove that a wallet-broadcast transaction
    // failed. The signature can already be finalized in the ledger.
    const [statusResult, transactionResult] = await Promise.allSettled([
      connection.getSignatureStatuses([signature], { searchTransactionHistory: true }),
      connection.getTransaction(signature, {
        commitment: 'finalized',
        maxSupportedTransactionVersion: 0,
      }),
    ]);
    if (statusResult.status === 'fulfilled') {
      historicalStatus = statusResult.value.value[0] ?? null;
    }
    if (transactionResult.status === 'fulfilled') {
      historicalTransaction = transactionResult.value;
    }

    if (historicalStatus?.err) {
      throw new Error('Solana confirmed an on-chain failure: ' + JSON.stringify(historicalStatus.err));
    }
    if (historicalTransaction?.meta?.err) {
      throw new Error('Solana confirmed an on-chain failure: ' + JSON.stringify(historicalTransaction.meta.err));
    }

    const historicalStatusConfirmed = historicalStatus?.err === null
      && (historicalStatus.confirmationStatus === 'confirmed'
        || historicalStatus.confirmationStatus === 'finalized');
    if (!historicalStatusConfirmed && !historicalTransaction) {
      const detail = error instanceof Error ? error.message : 'The blockhash-based confirmation wait did not complete.';
      throw new Error(
        'The wallet returned signature ' + signature
        + ', but RPC history has not yet verified its outcome. Do not retry or approve another request; '
        + 'inspect this signature first. ' + detail,
      );
    }
  }

  if (!historicalTransaction) {
    try {
      historicalTransaction = await connection.getTransaction(signature, {
        commitment: 'confirmed',
        maxSupportedTransactionVersion: 0,
      });
    } catch {
      // A confirmed historical signature status plus the exact account read-back
      // below is still enough to recover when the RPC transaction index lags.
    }
  }

  if (historicalTransaction) {
    if (historicalTransaction.meta?.err) {
      throw new Error('Solana confirmed an on-chain failure: ' + JSON.stringify(historicalTransaction.meta.err));
    }
    const confirmedMessage = historicalTransaction.transaction.message.serialize();
    if (
      confirmedMessage.length !== expectedMessage.length
      || confirmedMessage.some((byte, index) => byte !== expectedMessage[index])
    ) {
      throw new Error('The wallet-submitted transaction message differs from the reviewed PoolConfig transaction. Do not retry; inspect the confirmed transaction.');
    }
    return;
  }

  const historicalStatusConfirmed = historicalStatus?.err === null
    && (historicalStatus.confirmationStatus === 'confirmed'
      || historicalStatus.confirmationStatus === 'finalized');
  if (confirmedByBlockhash || historicalStatusConfirmed) return;

  throw new Error(
    'The wallet returned signature ' + signature
    + ', but Solana has not supplied a confirmed transaction or historical status. Do not retry yet.',
  );
}

/**
 * Invoke only from the explicit user click handler after the cost quote is shown.
 * The connected wallet signs as payer; the ephemeral config keypair is already
 * partially signed in memory. No user private key is loaded by WELP-UP.
 */
export async function submitWelpMainnetConfig(
  session: WelpWalletSession,
  draft: MainnetConfigDraft,
): Promise<MainnetConfigReceipt> {
  const internal = pendingDrafts.get(draft);
  if (!internal) throw new Error('This prepared transaction has expired or was already used. Prepare a new quote.');

  let signature = '';
  let walletRequestStarted = false;
  let consumeDraft = false;
  let preserveDraftForRetry = false;
  try {
    const payer = assertMainnetPartnerWallet(session);
    if (!payer.equals(internal.payer) || draft.payer !== PARTNER_FEE_CLAIMER) {
      throw new Error('The connected Trust Wallet changed after the transaction was prepared. Prepare it again with the approved address.');
    }
    // Do not await an RPC call before invoking the wallet feature. Trust Wallet
    // and other mobile/injected providers may require the user-activation window
    // from this button click to open their approval UI.
    const serialized = internal.transaction.serialize({
      requireAllSignatures: false,
      verifySignatures: false,
    });
    const expectedMessage = internal.transaction.serializeMessage();
    const compiledMessage = internal.transaction.compileMessage();
    if (!internal.transaction.feePayer?.equals(payer)) {
      throw new Error('The prepared transaction does not use the configured partner wallet as fee payer.');
    }
    const requiredSigners = compiledMessage.accountKeys
      .slice(0, compiledMessage.header.numRequiredSignatures);
    if (
      !requiredSigners.some((key) => key.equals(payer))
      || !requiredSigners.some((key) => key.equals(internal.configKeypair.publicKey))
    ) {
      throw new Error('The transaction does not contain the expected partner wallet and temporary config-account signers.');
    }

    const signingCapability = getMeteoraWalletSignCapability(
      session.wallet, session.account, session.chain,
    );
    if (!signingCapability.supported || !signingCapability.method) {
      throw new Error(signingCapability.reason);
    }

    if (signingCapability.method === 'sign') {
      walletRequestStarted = true;
      let signedBytes: Uint8Array;
      try {
        signedBytes = await signMeteoraLegacyTransaction({
        wallet: session.wallet,
        account: session.account,
        chain: session.chain,
        transaction: new Uint8Array(serialized),
          expectedWalletAddress: PARTNER_FEE_CLAIMER,
        });
      } catch (error) {
        const detail = error instanceof Error ? error.message : 'The wallet did not return a signed transaction.';
        preserveDraftForRetry = /invalid account|invalid feature|invalid chain|signature declined|user rejected|user cancelled|user canceled|request rejected|request declined/i.test(detail);
        if (!preserveDraftForRetry) consumeDraft = true;
        throw error;
      }
      // Once the wallet returns a signed transaction, do not reuse this quote.
      consumeDraft = true;
      const signedTransaction = Transaction.from(signedBytes);
      const signedMessage = signedTransaction.serializeMessage();
      if (
        expectedMessage.length !== signedMessage.length
        || expectedMessage.some((byte, index) => byte !== signedMessage[index])
      ) {
        throw new Error('The wallet changed the prepared transaction message. Nothing was broadcast.');
      }
      if (!signedTransaction.feePayer?.equals(payer) || !signedTransaction.verifySignatures(true)) {
        throw new Error('The wallet returned a changed transaction or invalid signature. Nothing was broadcast.');
      }
      const currentHeight = await internal.connection.getBlockHeight('confirmed');
      if (currentHeight > internal.lastValidBlockHeight) {
        throw new Error('The wallet signed the transaction, but its prepared blockhash expired before broadcast. No transaction was sent; prepare a fresh quote.');
      }
      const payerSignature = signedTransaction.signatures.find((entry) => entry.publicKey.equals(payer));
      if (!payerSignature?.signature) {
        throw new Error('The connected partner wallet signature is missing. Nothing was broadcast.');
      }
      signature = await internal.connection.sendRawTransaction(signedTransaction.serialize(), {
        preflightCommitment: 'confirmed',
        skipPreflight: false,
        maxRetries: 3,
      });
    } else {
      // Call the provider directly from the click path. The wallet itself signs
      // and broadcasts after the user approves; no RPC await may precede it.
      walletRequestStarted = true;
      let submitted: { signature: string };
      try {
        submitted = await signAndSendMeteoraTransaction({
          wallet: session.wallet,
          account: session.account,
          chain: session.chain,
          transaction: new Uint8Array(serialized),
          expectedWalletAddress: PARTNER_FEE_CLAIMER,
        });
      } catch (error) {
        const detail = error instanceof Error ? error.message : 'The wallet did not return a transaction signature.';
        preserveDraftForRetry = /invalid account|invalid feature|invalid chain|signature declined|user rejected|user cancelled|user canceled|request rejected|request declined/i.test(detail);
        if (!preserveDraftForRetry) consumeDraft = true;
        throw error;
      }
      consumeDraft = true;
      signature = submitted.signature;
    }

    await confirmSubmittedMainnetConfigTransaction({
      connection: internal.connection,
      signature,
      blockhash: internal.blockhash,
      lastValidBlockHeight: internal.lastValidBlockHeight,
      expectedMessage,
    });

    const configAddress = internal.configKeypair.publicKey;
    const verifiedConfig = await internal.client.state.getPoolConfig(configAddress);
    if (!verifiedConfig) {
      throw new Error('The confirmed transaction did not yet return a readable Meteora PoolConfig account.');
    }
    assertConfigMatchesSelection(verifiedConfig, internal.input, internal.payer);

    return {
      signature,
      explorerUrl: explorerUrl(signature),
      confirmed: true,
      configAddress: configAddress.toBase58(),
      tier: draft.tier,
      payer: draft.payer,
      rentLamports: draft.rentLamports,
      transactionFeeLamports: draft.transactionFeeLamports,
      totalDebitLamports: draft.totalDebitLamports,
    };
  } catch (error) {
    if (signature) {
      const detail = error instanceof Error ? error.message : 'Verification could not be completed.';
      throw new Error(
        'Transaction was submitted with signature ' + signature +
        ', but final confirmation/read-back verification is incomplete. Do not retry yet; inspect the transaction first. ' + detail,
      );
    }
    throw error;
  } finally {
    if (signature || consumeDraft || (walletRequestStarted && !preserveDraftForRetry)) {
      pendingDrafts.delete(draft);
      internal.configKeypair.secretKey.fill(0);
    }
  }
}

/** Whether a prepared quote remains safe to retry after an explicit wallet rejection. */
export function isWelpMainnetConfigDraftPending(draft: MainnetConfigDraft): boolean {
  return pendingDrafts.has(draft);
}
