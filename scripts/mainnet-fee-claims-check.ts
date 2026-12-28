import BN from 'bn.js';
import {
  ComputeBudgetProgram,
  Connection,
  PublicKey,
} from '@solana/web3.js';
import {
  getMint,
  NATIVE_MINT,
  TOKEN_PROGRAM_ID,
} from '@solana/spl-token';
import { DynamicBondingCurveClient } from '@meteora-ag/dynamic-bonding-curve-sdk';
import {
  MAINNET_DBC_FEE_CLAIMS_ENABLED,
  PARTNER_FEE_CLAIMER,
  getRpcUrl,
} from '../src/config/launchpad.ts';
import {
  METEORA_DBC_PROGRAM_ID,
} from '../lib/meteora-dbc.ts';
import {
  quoteSolanaTransactionCosts,
} from '../lib/launchpad/transaction-cost-quote.ts';

const MAINNET_GENESIS_HASH = '5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d';
const CONFIRMATION = 'confirmed' as const;
const COMPUTE_UNITS = 800_000;
const CLAIM_WSOL_SEED = 'dbc-claim-wsol';
const CLAIM_WSOL_ACCOUNT_SIZE = 165;
const PARTNER_CLAIMER = new PublicKey(PARTNER_FEE_CLAIMER);
const DBC_PROGRAM = new PublicKey(METEORA_DBC_PROGRAM_ID);

type PoolRow = {
  poolAddress: string;
  configAddress: string;
  launchTier: 'blitz' | 'titan';
  partnerFeeClaimer: string;
  creator: string;
  baseMint: string;
  tokenDecimals: number;
  poolType: 'spl' | 'token-2022' | 'unknown';
  poolKind: 'virtual' | 'transfer-hook';
  migrated: boolean;
};
type ConfigRow = {
  tier: 'blitz' | 'titan';
  address: string;
  state: string;
  isPartnerOwned?: boolean;
  partnerFeeClaimer?: string;
};
type PoolFeed = {
  state?: string;
  error?: string;
  pagination?: { complete?: boolean; configDiscoveryComplete?: boolean; provider?: string };
  launchpadConfigs?: ConfigRow[];
  new?: PoolRow[];
  graduating?: PoolRow[];
  graduated?: PoolRow[];
  updatedAt?: string;
};
type ClaimCheck = {
  type: 'partner_creation' | 'partner_trading' | 'creator_trading';
  authority: string;
  status: 'not_claimable' | 'simulated' | 'simulation_blocked' | 'skipped_migrated';
  amountSol?: string;
  note?: string;
  simulation?: {
    transactionFeeSol: string;
    permanentAccountRentSol: string;
    temporaryRentSol: string;
    expectedCreditSol: string;
    netWalletDebitSol: string;
    fundingGapSol: string;
    simulationSlot: number;
  };
};
type PoolReport = {
  tier: string;
  mint: string;
  pool: string;
  migrated: boolean;
  checks: ClaimCheck[];
};

function hasMainnetHeliusCredential(): boolean {
  if (process.env.HELIUS_API_KEY?.trim()) return true;
  const configured = process.env.HELIUS_RPC_URL?.trim();
  if (!configured) return false;
  try {
    const url = new URL(configured);
    return url.protocol === 'https:' && url.hostname.toLowerCase() === 'mainnet.helius-rpc.com';
  } catch {
    return false;
  }
}

function safeError(error: unknown): string {
  const message = error instanceof Error ? error.message : 'Unknown readiness-check error.';
  return message
    .replace(/(api-key=)[^&\s]+/gi, '$1[redacted]')
    .replace(/(Authorization:\s*Bearer\s+)[^\s]+/gi, '$1[redacted]')
    .slice(0, 900);
}

function sol(raw: bigint | string): string {
  const value = BigInt(raw);
  const whole = value / 1_000_000_000n;
  const fraction = (value % 1_000_000_000n).toString().padStart(9, '0').replace(/0+$/, '');
  return fraction ? whole.toString() + '.' + fraction : whole.toString();
}

function requirePublicKey(value: string, label: string): PublicKey {
  try {
    const key = new PublicKey(value);
    if (key.toBase58() !== value) throw new Error('non-canonical');
    return key;
  } catch {
    throw new Error('The verified WELP feed returned an invalid ' + label + ' address.');
  }
}

async function fetchVerifiedPoolFeed(): Promise<PoolFeed> {
  const configuredBase = process.env.WELP_PUBLIC_URL?.trim() || 'https://welpup.fun';
  const base = new URL(configuredBase);
  if (base.protocol !== 'https:') throw new Error('WELP_PUBLIC_URL must use HTTPS.');
  const endpoint = new URL('/api/pools', base);
  const response = await fetch(endpoint, {
    headers: { accept: 'application/json' },
    signal: AbortSignal.timeout(25_000),
    cache: 'no-store',
  });
  const body = await response.text();
  if (!response.ok) throw new Error('The production WELP pool directory returned HTTP ' + response.status + '.');
  let parsed: PoolFeed;
  try {
    parsed = JSON.parse(body) as PoolFeed;
  } catch {
    throw new Error('The production WELP pool directory returned invalid JSON.');
  }
  if (parsed.state !== 'operational' || parsed.pagination?.complete !== true || parsed.pagination?.configDiscoveryComplete !== true) {
    throw new Error('The WELP Mainnet pool directory is not fully operational and completely paginated. No claims were prepared.');
  }
  const configs = parsed.launchpadConfigs ?? [];
  const verifiedPartnerTiers = new Set(
    configs.filter((item) => item.state === 'ready'
      && item.partnerFeeClaimer === PARTNER_FEE_CLAIMER
      && item.isPartnerOwned === true
      && (item.tier === 'blitz' || item.tier === 'titan'))
      .map((item) => item.tier),
  );
  if (!verifiedPartnerTiers.has('blitz') || !verifiedPartnerTiers.has('titan')) {
    throw new Error('Both shared WELP Mainnet partner PoolConfigs must be present and verified before fee readiness can be checked.');
  }
  return parsed;
}

async function simulateClaim(params: {
  connection: Connection;
  payer: PublicKey;
  transaction: import('@solana/web3.js').Transaction;
  expectedCreditLamports: number;
  feeClaimer?: PublicKey;
}) {
  const latest = await params.connection.getLatestBlockhash(CONFIRMATION);
  params.transaction.instructions.unshift(
    ComputeBudgetProgram.setComputeUnitLimit({ units: COMPUTE_UNITS }),
  );
  params.transaction.feePayer = params.payer;
  params.transaction.recentBlockhash = latest.blockhash;
  // quoteSolanaTransactionCosts performs exact-message simulation, fee lookup,
  // rent checks and payer-balance reconciliation. It never signs or submits.
  return quoteSolanaTransactionCosts({
    network: 'mainnet-beta',
    connection: params.connection,
    payer: params.payer,
    transaction: params.transaction,
    commitment: CONFIRMATION,
    expectedCredits: [{ label: 'Verified SOL fee-claim proceeds', lamports: params.expectedCreditLamports }],
    ...(params.feeClaimer ? {
      accountHints: [{
        address: await PublicKey.createWithSeed(params.feeClaimer, CLAIM_WSOL_SEED, TOKEN_PROGRAM_ID),
        label: 'Meteora temporary wrapped-SOL claim account',
        temporaryRentSpaceBytes: CLAIM_WSOL_ACCOUNT_SIZE,
        expectClosed: true,
      }],
    } : {}),
  });
}

async function verifyPool(params: {
  connection: Connection;
  client: DynamicBondingCurveClient;
  row: PoolRow;
  configs: Map<string, ConfigRow>;
}) {
  const poolAddress = requirePublicKey(params.row.poolAddress, 'pool');
  const configAddress = requirePublicKey(params.row.configAddress, 'PoolConfig');
  const mintAddress = requirePublicKey(params.row.baseMint, 'mint');
  const configRow = params.configs.get(params.row.configAddress);
  if (!configRow || configRow.state !== 'ready' || configRow.partnerFeeClaimer !== PARTNER_FEE_CLAIMER || configRow.tier !== params.row.launchTier) {
    throw new Error('Pool ' + params.row.poolAddress + ' does not reference a verified WELP fee-claimer PoolConfig.');
  }
  if (params.row.partnerFeeClaimer !== PARTNER_FEE_CLAIMER) {
    throw new Error('Pool ' + params.row.poolAddress + ' has a different partner fee-claimer in the public directory.');
  }
  if (params.row.poolKind !== 'virtual' || params.row.poolType !== 'spl') {
    throw new Error('Pool ' + params.row.poolAddress + ' is not a standard-SPL virtual DBC pool supported by this readiness checker.');
  }

  const [poolInfo, configInfo, mintInfo] = await Promise.all([
    params.connection.getAccountInfo(poolAddress, CONFIRMATION),
    params.connection.getAccountInfo(configAddress, CONFIRMATION),
    params.connection.getAccountInfo(mintAddress, CONFIRMATION),
  ]);
  if (!poolInfo || !poolInfo.owner.equals(DBC_PROGRAM) || poolInfo.executable) {
    throw new Error('Pool ' + poolAddress.toBase58() + ' is missing or is not owned by the Meteora DBC program.');
  }
  if (!configInfo || !configInfo.owner.equals(DBC_PROGRAM) || configInfo.executable) {
    throw new Error('PoolConfig ' + configAddress.toBase58() + ' is missing or is not owned by the Meteora DBC program.');
  }
  if (!mintInfo || !mintInfo.owner.equals(TOKEN_PROGRAM_ID) || mintInfo.executable) {
    throw new Error('Mint ' + mintAddress.toBase58() + ' is not a standard SPL Token Program mint.');
  }

  const [pool, config, mint] = await Promise.all([
    params.client.state.getPool(poolAddress),
    params.client.state.getPoolConfig(configAddress),
    getMint(params.connection, mintAddress, CONFIRMATION, TOKEN_PROGRAM_ID),
  ]);
  if (!pool || !config) throw new Error('The Meteora SDK could not decode pool and PoolConfig ' + poolAddress.toBase58() + '.');
  if (!pool.poolState.config.equals(configAddress)
    || !pool.poolState.baseMint.equals(mintAddress)
    || pool.poolState.creator.toBase58() !== params.row.creator) {
    throw new Error('The public pool directory does not match the live on-chain pool creator, mint or PoolConfig.');
  }
  if (!config.feeClaimer.equals(PARTNER_CLAIMER)
    || config.leftoverReceiver.toBase58() !== pool.poolState.creator.toBase58()
    || !config.quoteMint.equals(NATIVE_MINT)
    || config.poolCreationFee.toString() !== '10000000'
    || config.tokenType !== 0
    || config.tokenDecimal !== params.row.tokenDecimals) {
    throw new Error('The live PoolConfig fee claimer, leftover receiver or WSOL quote mint failed WELP verification.');
  }
  if (mint.decimals !== params.row.tokenDecimals) {
    throw new Error('The SPL mint decimal count differs from the verified WELP pool directory.');
  }
  if ((pool.poolState.isMigrated === 1) !== params.row.migrated) {
    throw new Error('The public directory migration state differs from the live on-chain DBC pool state.');
  }
  return { pool, config };
}

async function checkOneClaim(params: {
  connection: Connection;
  payer: PublicKey;
  transaction: import('@solana/web3.js').Transaction;
  type: ClaimCheck['type'];
  authority: string;
  amountRaw: string;
  feeClaimer?: PublicKey;
  note?: string;
}): Promise<ClaimCheck> {
  try {
    const quote = await simulateClaim({
      connection: params.connection,
      payer: params.payer,
      transaction: params.transaction,
      expectedCreditLamports: Number(BigInt(params.amountRaw)),
      feeClaimer: params.feeClaimer,
    });
    return {
      type: params.type,
      authority: params.authority,
      status: 'simulated',
      ...(params.amountRaw !== undefined ? { amountSol: sol(params.amountRaw) } : {}),
      ...(params.note ? { note: params.note } : {}),
      simulation: {
        transactionFeeSol: quote.transactionFeeSol,
        permanentAccountRentSol: quote.permanentAccountRentSol,
        temporaryRentSol: quote.temporaryRentSol,
        expectedCreditSol: quote.expectedCredits[0]?.sol ?? '0',
        netWalletDebitSol: quote.netWalletDebitSol,
        fundingGapSol: quote.fundingGapSol,
        simulationSlot: quote.simulationSlot,
      },
    };
  } catch (error) {
    return {
      type: params.type,
      authority: params.authority,
      status: 'simulation_blocked',
      ...(params.amountRaw !== undefined ? { amountSol: sol(params.amountRaw) } : {}),
      note: safeError(error),
    };
  }
}

async function main() {
  if (MAINNET_DBC_FEE_CLAIMS_ENABLED !== true) {
    throw new Error('Global Mainnet partner DBC trading-fee claims are not enabled. This read-only checker will not simulate a disabled claim category.');
  }
  if (!hasMainnetHeliusCredential()) {
    throw new Error('A Mainnet Helius credential is required. The readiness check will not use the public RPC fallback.');
  }

  const connection = new Connection(getRpcUrl('mainnet-beta'), CONFIRMATION);
  const genesisHash = await connection.getGenesisHash();
  if (genesisHash !== MAINNET_GENESIS_HASH) throw new Error('The configured RPC endpoint did not identify Solana Mainnet. Refusing to continue.');

  const feed = await fetchVerifiedPoolFeed();
  const configRows = new Map((feed.launchpadConfigs ?? [])
    .filter((item) => item.state === 'ready' && item.partnerFeeClaimer === PARTNER_FEE_CLAIMER)
    .map((item): [string, ConfigRow] => [item.address, item]));
  const pools = [
    ...(feed.new ?? []),
    ...(feed.graduating ?? []),
    ...(feed.graduated ?? []),
  ];
  const maximumPools = Number(process.env.WELP_MAX_CLAIM_POOLS ?? '150');
  if (!Number.isSafeInteger(maximumPools) || maximumPools < 1 || maximumPools > 500) {
    throw new Error('WELP_MAX_CLAIM_POOLS must be an integer between 1 and 500.');
  }
  if (pools.length > maximumPools) {
    throw new Error('The verified directory returned ' + pools.length + ' pools, above the configured completeness limit of ' + maximumPools + '. Increase WELP_MAX_CLAIM_POOLS and rerun; no pools were skipped silently.');
  }

  const client = new DynamicBondingCurveClient(connection, CONFIRMATION);
  const reports: PoolReport[] = [];
  for (const row of pools) {
    const { pool, config } = await verifyPool({ connection, client, row, configs: configRows });
    if (!pool || !config) throw new Error('The SDK returned incomplete pool state.');
    const payerPartner = PARTNER_CLAIMER;
    const checkList: ClaimCheck[] = [];

    if (!config.poolCreationFee.isZero()) {
      const transaction = await client.partner.claimPartnerPoolCreationFee({
        pool: new PublicKey(row.poolAddress),
        feeReceiver: payerPartner,
      });
      checkList.push(await checkOneClaim({
        connection,
        payer: payerPartner,
        transaction,
        type: 'partner_creation',
        authority: payerPartner.toBase58(),
        amountRaw: ((BigInt(config.poolCreationFee.toString()) * 9_000n) / 10_000n).toString(),
        note: 'Configured WELP 90% partner share basis; simulation only, not a confirmed claimable balance.',
      }));
    } else {
      checkList.push({
        type: 'partner_creation',
        authority: payerPartner.toBase58(),
        status: 'not_claimable',
        amountSol: '0',
        note: 'The verified PoolConfig has no pool-creation fee configured.',
      });
    }

    if (pool.poolState.isMigrated === 1) {
      checkList.push(
        {
          type: 'partner_trading',
          authority: payerPartner.toBase58(),
          status: 'skipped_migrated',
          note: 'DBC trading-fee claim path is not used after graduation. DAMM v2 LP-position fees need a separate implementation and verification.',
        },
        {
          type: 'creator_trading',
          authority: pool.poolState.creator.toBase58(),
          status: 'skipped_migrated',
          note: 'DBC trading-fee claim path is not used after graduation. DAMM v2 LP-position fees need a separate implementation and verification.',
        },
      );
    } else {
      const metrics = await client.state.getPoolFeeMetrics(new PublicKey(row.poolAddress));
      const partnerAmount = BigInt(metrics.current.partnerQuoteFee.toString());
      const creatorAmount = BigInt(metrics.current.creatorQuoteFee.toString());

      if (partnerAmount > 0n) {
        const transaction = await client.partner.claimPartnerTradingFee({
          feeClaimer: payerPartner,
          payer: payerPartner,
          pool: new PublicKey(row.poolAddress),
          maxBaseAmount: new BN(0),
          maxQuoteAmount: new BN(partnerAmount.toString()),
          receiver: payerPartner,
        });
        checkList.push(await checkOneClaim({
          connection,
          payer: payerPartner,
          transaction,
          type: 'partner_trading',
          authority: payerPartner.toBase58(),
          amountRaw: partnerAmount.toString(),
          feeClaimer: payerPartner,
        }));
      } else {
        checkList.push({
          type: 'partner_trading',
          authority: payerPartner.toBase58(),
          status: 'not_claimable',
          amountSol: '0',
          note: 'No partner QuoteToken trading fees are currently accrued on-chain.',
        });
      }

      const creator = pool.poolState.creator;
      if (creatorAmount > 0n) {
        const transaction = await client.creator.claimCreatorTradingFee({
          creator,
          payer: creator,
          pool: new PublicKey(row.poolAddress),
          maxBaseAmount: new BN(0),
          maxQuoteAmount: new BN(creatorAmount.toString()),
          receiver: creator,
        });
        checkList.push(await checkOneClaim({
          connection,
          payer: creator,
          transaction,
          type: 'creator_trading',
          authority: creator.toBase58(),
          amountRaw: creatorAmount.toString(),
          feeClaimer: creator,
        }));
      } else {
        checkList.push({
          type: 'creator_trading',
          authority: creator.toBase58(),
          status: 'not_claimable',
          amountSol: '0',
          note: 'No creator QuoteToken trading fees are currently accrued on-chain.',
        });
      }
    }

    reports.push({
      tier: row.launchTier,
      mint: row.baseMint,
      pool: row.poolAddress,
      migrated: row.migrated,
      checks: checkList,
    });
  }

  const allChecks = reports.flatMap((item) => item.checks);
  const summary = {
    state: 'read_only_mainnet_claim_readiness',
    network: 'mainnet-beta',
    claimPermissionsEnabled: true,
    claimsSubmitted: false,
    signed: false,
    poolCount: reports.length,
    simulatedCount: allChecks.filter((item) => item.status === 'simulated').length,
    notClaimableCount: allChecks.filter((item) => item.status === 'not_claimable').length,
    simulationBlockedCount: allChecks.filter((item) => item.status === 'simulation_blocked').length,
    skippedMigratedCount: allChecks.filter((item) => item.status === 'skipped_migrated').length,
    updatedAt: new Date().toISOString(),
    pools: reports,
  };
  const json = JSON.stringify(summary, null, 2);
  process.stdout.write(json + '\n');

  const markdown = [
    '## WELP-UP Mainnet DBC fee-claim readiness (read-only)',
    '',
    '- **Network:** Solana Mainnet',
    '- **Mainnet DBC fee-claim permissions:** enabled for the original creator and configured WELP partner roles',
    '- **Claims submitted:** no',
    '- **Wallet signatures requested:** no',
    '- **Verified pools inspected:** ' + summary.poolCount,
    '- **Claim transactions simulated:** ' + summary.simulatedCount,
    '- **No accrued balance:** ' + summary.notClaimableCount,
    '- **Simulation blocked:** ' + summary.simulationBlockedCount,
    '- **Graduated DBC trading claims skipped:** ' + summary.skippedMigratedCount,
    '',
    'This run only verifies on-chain authorities, accrued DBC quote-fee values and exact SDK-built claim transaction simulations. It does not sign or broadcast transactions; claims still require the appropriate connected wallet to approve each exact transaction. DAMM v2 LP-position fees remain a separate feature.',
    '',
  ].join('\n');
  if (process.env.GITHUB_STEP_SUMMARY) {
    const { appendFile } = await import('node:fs/promises');
    await appendFile(process.env.GITHUB_STEP_SUMMARY, markdown);
  } else {
    process.stdout.write(markdown);
  }

  if (summary.simulationBlockedCount > 0) process.exitCode = 2;
}

main().catch((error) => {
  process.stderr.write('WELP-UP Mainnet fee-claim readiness check failed: ' + safeError(error) + '\n');
  process.exitCode = 1;
});
