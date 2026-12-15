import { Connection, ComputeBudgetProgram, Keypair, PublicKey } from '@solana/web3.js';
import { NATIVE_MINT } from '@solana/spl-token';
import { DynamicBondingCurveClient } from '@meteora-ag/dynamic-bonding-curve-sdk';
import { buildWelpCurveConfig, type WelpLaunchTier } from '../lib/launchpad/meteora-config.ts';
import {
  getPublicRpcUrl,
  MAINNET_DBC_CONFIG,
  MAINNET_TITAN_DBC_CONFIG,
  PARTNER_FEE_CLAIMER,
} from '../src/config/launchpad.ts';

type TierConfig = {
  tier: WelpLaunchTier;
  address: string;
  supply: number;
  decimals: 6;
};

const TIER_CONFIGS: Record<WelpLaunchTier, TierConfig> = {
  blitz: {
    tier: 'blitz',
    address: MAINNET_DBC_CONFIG,
    supply: 1_000_000_000,
    decimals: 6,
  },
  titan: {
    tier: 'titan',
    address: MAINNET_TITAN_DBC_CONFIG,
    supply: 1_000_000_000,
    decimals: 6,
  },
};

function getArgument(name: string): string | undefined {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] : undefined;
}

function parseTier(): WelpLaunchTier {
  const tier = getArgument('--tier');
  if (tier !== 'blitz' && tier !== 'titan') {
    throw new Error('Choose exactly one tier: --tier blitz or --tier titan.');
  }
  return tier;
}

function getMainnetRpcUrl(): string {
  const configured = process.env.MAINNET_RPC_URL;
  if (configured) {
    const url = new URL(configured);
    if (url.protocol !== 'https:') {
      throw new Error('MAINNET_RPC_URL must use HTTPS.');
    }
    return configured;
  }

  const heliusKey = process.env.HELIUS_API_KEY;
  if (heliusKey) {
    return 'https://mainnet.helius-rpc.com/?api-key=' + encodeURIComponent(heliusKey);
  }

  return getPublicRpcUrl('mainnet-beta');
}

const MAINNET_GENESIS_HASH = '5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d';

async function assertMainnetRpc(connection: Connection): Promise<void> {
  const genesisHash = await connection.getGenesisHash();
  if (genesisHash !== MAINNET_GENESIS_HASH) {
    throw new Error(
      'Refusing to continue: this RPC is not Solana Mainnet. Expected Mainnet genesis hash '
      + MAINNET_GENESIS_HASH + ' but received ' + genesisHash + '. '
      + 'Check MAINNET_RPC_URL and do not approve any transaction on this endpoint.',
    );
  }
}

function getPayerAddress(): PublicKey {
  try {
    return new PublicKey(PARTNER_FEE_CLAIMER);
  } catch {
    throw new Error('The configured Trust Wallet partner fee-claimer address is not a valid Solana public key.');
  }
}

function formatSol(lamports: number): string {
  return (lamports / 1_000_000_000).toFixed(9);
}

async function readStatus(): Promise<void> {
  const connection = new Connection(getMainnetRpcUrl(), 'confirmed');
  await assertMainnetRpc(connection);
  const client = new DynamicBondingCurveClient(connection, 'confirmed');

  const rows = await Promise.all(
    (Object.values(TIER_CONFIGS) as TierConfig[]).map(async (item) => {
      if (!item.address) {
        return { tier: item.tier, state: 'not_initialized', address: null };
      }

      const address = new PublicKey(item.address);
      const config = await client.state.getPoolConfig(address);
      if (!config) {
        return { tier: item.tier, state: 'address_configured_but_account_not_found', address: item.address };
      }

      return {
        tier: item.tier,
        state: 'account_found_not_yet_fully_verified',
        address: item.address,
        feeClaimer: config.feeClaimer.toBase58(),
        quoteMint: config.quoteMint.toBase58(),
        tokenDecimals: config.tokenDecimal,
        migrationQuoteThresholdLamports: config.migrationQuoteThreshold.toString(),
      };
    }),
  );

  process.stdout.write(JSON.stringify({
    network: 'mainnet-beta',
    rpc: 'connected (URL hidden)',
    partnerFeeClaimer: PARTNER_FEE_CLAIMER,
    configurations: rows,
    note: 'Read-only status check. No transaction is signed or submitted.',
  }, null, 2) + '\n');
}

async function planTier(tier: WelpLaunchTier): Promise<void> {
  const connection = new Connection(getMainnetRpcUrl(), 'confirmed');
  await assertMainnetRpc(connection);
  const client = new DynamicBondingCurveClient(connection, 'confirmed');
  const payer = getPayerAddress();
  const input = {
    tier,
    totalTokenSupply: TIER_CONFIGS[tier].supply,
    tokenDecimals: TIER_CONFIGS[tier].decimals,
  } as const;

  // The SDK builder is the source of truth for all curve and fee parameters.
  const built = buildWelpCurveConfig(input);
  const temporaryConfigSigner = Keypair.generate();

  try {
    const transaction = await client.partner.createConfig2({
      config: temporaryConfigSigner.publicKey,
      feeClaimer: new PublicKey(PARTNER_FEE_CLAIMER),
      leftoverReceiver: payer,
      quoteMint: NATIVE_MINT,
      payer,
      ...built.config,
      transferFeeParameters: null,
    });

    const accountClient = (client.program.account as unknown as Record<string, { size?: number }>).poolConfig;
    const accountSize = accountClient?.size;
    if (!Number.isSafeInteger(accountSize) || !accountSize || accountSize <= 0) {
      throw new Error('Could not read the exact PoolConfig account size from the pinned Meteora SDK; refusing to estimate rent.');
    }

    const latest = await connection.getLatestBlockhash('confirmed');
    transaction.feePayer = payer;
    transaction.recentBlockhash = latest.blockhash;
    transaction.instructions.unshift(
      ComputeBudgetProgram.setComputeUnitLimit({ units: 1_000_000 }),
    );

    const message = transaction.compileMessage();
    const [rentLamports, feeResponse, payerBalanceLamports] = await Promise.all([
      connection.getMinimumBalanceForRentExemption(accountSize, 'confirmed'),
      connection.getFeeForMessage(message, 'confirmed'),
      connection.getBalance(payer, 'confirmed'),
    ]);

    if (feeResponse.value === null) {
      throw new Error('Mainnet RPC did not return a fee quote for the prepared transaction message.');
    }

    const transactionFeeLamports = feeResponse.value;
    const totalLamports = rentLamports + transactionFeeLamports;
    const priorityFeeLamports = 0;
    const output = {
      network: 'mainnet-beta',
      mode: 'read-only-plan',
      tier,
      payer: payer.toBase58(),
      partnerFeeClaimer: PARTNER_FEE_CLAIMER,
      tokenSupply: input.totalTokenSupply,
      tokenDecimals: input.tokenDecimals,
      initialFdvSol: built.initialMarketCapSol.toString(),
      graduationFdvSol: built.migrationMarketCapSol.toString(),
      migrationQuoteThresholdLamports: built.migrationQuoteThresholdLamports,
      poolConfigAccountSizeBytes: accountSize,
      requiredTransactionSignatures: message.header.numRequiredSignatures,
      rentLamports,
      rentSol: formatSol(rentLamports),
      transactionFeeLamports,
      transactionFeeSol: formatSol(transactionFeeLamports),
      optionalPriorityFeeLamports: priorityFeeLamports,
      totalEstimatedDebitLamports: totalLamports,
      totalEstimatedDebitSol: formatSol(totalLamports),
      payerBalanceLamports,
      payerBalanceSol: formatSol(payerBalanceLamports),
      estimatedFundingGapLamports: Math.max(0, totalLamports - payerBalanceLamports),
      estimatedFundingGapSol: formatSol(Math.max(0, totalLamports - payerBalanceLamports)),
      feeCurrency: 'SOL',
      poolCreationFeeLamports: built.config.poolCreationFee.toString(),
      poolCreationFeePartnerLamports: built.poolCreationFeeSplit.partnerLamports,
      poolCreationFeeMeteoraLamports: built.poolCreationFeeSplit.meteoraLamports,
      dbcTradingFeeSplitOfGrossBps: {
        meteoraProtocol: 2_000,
        partnerFeeClaimer: 4_000,
        tokenCreator: 4_000,
      },
      poolCreationFeeNote: 'Separate from PoolConfig initialization; applies only when creating a token pool.',
      sendTransaction: false,
      note: 'No signing, account creation, SOL transfer or transaction submission occurs in plan mode.',
    };

    process.stdout.write(JSON.stringify(output, null, 2) + '\n');
  } finally {
    temporaryConfigSigner.secretKey.fill(0);
  }
}

async function main(): Promise<void> {
  const command = process.argv[2];
  if (command === 'status') {
    await readStatus();
    return;
  }
  if (command === 'plan') {
    await planTier(parseTier());
    return;
  }

  throw new Error(
    'Supported commands: status | plan --tier blitz | plan --tier titan. Mainnet transaction execution is not implemented in this step.',
  );
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : 'Unknown Mainnet planning error.';
  process.stderr.write('Mainnet configuration tool stopped safely: ' + message + '\n');
  process.exitCode = 1;
});
