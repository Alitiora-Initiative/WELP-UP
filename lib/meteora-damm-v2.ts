import BN from 'bn.js';
import {
  DAMM_V2_MIGRATION_FEE_ADDRESS,
  DynamicBondingCurveClient,
  deriveDammV2PoolAddress,
} from '@meteora-ag/dynamic-bonding-curve-sdk';
import { CpAmm, SwapMode } from '@meteora-ag/cp-amm-sdk';
import { getMint } from '@solana/spl-token';
import { ComputeBudgetProgram, Connection, PublicKey, Transaction } from '@solana/web3.js';
import { simulateMeteoraLegacyTransaction } from './meteora-wallet';

export type PreparedDammV2Swap = {
  transaction: Transaction;
  blockhash: string;
  lastValidBlockHeight: number;
  poolAddress: string;
  minimumAmountOutRaw: string;
  inputTokenMint: string;
  outputTokenMint: string;
  inputDecimals: number;
  outputDecimals: number;
};

function validateAmount(value: string): BN {
  if (!/^[1-9]\d*$/.test(value)) throw new RangeError('Swap input must be a positive integer in raw token units.');
  const amount = BigInt(value);
  if (amount > (1n << 64n) - 1n) throw new RangeError('Swap input exceeds the Solana u64 amount range.');
  return new BN(value, 10);
}

/** Resolve the DAMM v2 pool from the migrated DBC pool and simulate an exact-in swap. */
export async function buildMeteoraDammV2SwapTransaction(params: {
  connection: Connection;
  dbcPoolAddress: string;
  payerAddress: string;
  amountInRaw: string;
  swapBaseForQuote: boolean;
  slippageBps: number;
}): Promise<PreparedDammV2Swap> {
  if (!Number.isInteger(params.slippageBps) || params.slippageBps < 50 || params.slippageBps > 2_500) {
    throw new RangeError('Slippage must be between 0.5% and 25%.');
  }
  const amountIn = validateAmount(params.amountInRaw);
  const payer = new PublicKey(params.payerAddress);
  const dbcClient = new DynamicBondingCurveClient(params.connection, 'confirmed');
  const dbcPool = await dbcClient.state.getPool(new PublicKey(params.dbcPoolAddress));
  if (!dbcPool || dbcPool.poolState.isMigrated !== 1) {
    throw new Error('The DBC pool has not confirmed DAMM v2 graduation.');
  }
  const config = await dbcClient.state.getPoolConfig(dbcPool.poolState.config);
  if (!config || config.migrationOption !== 1) {
    throw new Error('The DBC PoolConfig does not confirm DAMM v2 migration.');
  }
  const dammConfig = DAMM_V2_MIGRATION_FEE_ADDRESS[config.migrationFeeOption];
  if (!dammConfig) throw new Error('The PoolConfig migration fee option has no official DAMM v2 config mapping.');
  const derivedPool = deriveDammV2PoolAddress(dammConfig, dbcPool.poolState.baseMint, config.quoteMint);
  const cpAmm = new CpAmm(params.connection);
  const poolState = await cpAmm.fetchPoolState(derivedPool);
  const hasBase = poolState.tokenAMint.equals(dbcPool.poolState.baseMint) || poolState.tokenBMint.equals(dbcPool.poolState.baseMint);
  const hasQuote = poolState.tokenAMint.equals(config.quoteMint) || poolState.tokenBMint.equals(config.quoteMint);
  if (!hasBase || !hasQuote) throw new Error('The derived DAMM v2 pool does not contain the expected base and quote mints.');

  const inputTokenMint = params.swapBaseForQuote ? dbcPool.poolState.baseMint : config.quoteMint;
  const outputTokenMint = params.swapBaseForQuote ? config.quoteMint : dbcPool.poolState.baseMint;
  const [tokenAAccount, tokenBAccount] = await Promise.all([
    params.connection.getAccountInfo(poolState.tokenAMint, 'confirmed'),
    params.connection.getAccountInfo(poolState.tokenBMint, 'confirmed'),
  ]);
  if (!tokenAAccount || !tokenBAccount) {
    throw new Error('One or more DAMM v2 mint accounts are missing from the selected cluster.');
  }
  const tokenAProgram = tokenAAccount.owner;
  const tokenBProgram = tokenBAccount.owner;
  const inputTokenProgram = inputTokenMint.equals(poolState.tokenAMint) ? tokenAProgram : tokenBProgram;
  const outputTokenProgram = outputTokenMint.equals(poolState.tokenAMint) ? tokenAProgram : tokenBProgram;
  const [inputMint, outputMint] = await Promise.all([
    getMint(params.connection, inputTokenMint, 'confirmed', inputTokenProgram),
    getMint(params.connection, outputTokenMint, 'confirmed', outputTokenProgram),
  ]);
  const currentSlot = await params.connection.getSlot('confirmed');
  const currentTime = poolState.activationType === 0
    ? currentSlot
    : Math.max(0, await params.connection.getBlockTime(currentSlot) ?? 0);
  const currentPoint = new BN(currentTime);
  const tokenADecimal = poolState.tokenAMint.equals(inputTokenMint) ? inputMint.decimals : outputMint.decimals;
  const tokenBDecimal = poolState.tokenBMint.equals(inputTokenMint) ? inputMint.decimals : outputMint.decimals;
  const quote = cpAmm.getQuote2({
    poolState,
    inputTokenMint,
    amountIn,
    swapMode: SwapMode.ExactIn,
    slippage: params.slippageBps,
    currentPoint,
    tokenADecimal,
    tokenBDecimal,
    hasReferral: false,
  });
  if (!quote.minimumAmountOut || quote.minimumAmountOut.isZero()) {
    throw new Error('DAMM v2 did not return a positive minimum output for this swap.');
  }
  const transaction = await cpAmm.swap2({
    payer,
    pool: derivedPool,
    inputTokenMint,
    outputTokenMint,
    amountIn,
    minimumAmountOut: quote.minimumAmountOut,
    swapMode: SwapMode.ExactIn,
    tokenAMint: poolState.tokenAMint,
    tokenBMint: poolState.tokenBMint,
    tokenAVault: poolState.tokenAVault,
    tokenBVault: poolState.tokenBVault,
    tokenAProgram,
    tokenBProgram,
    referralTokenAccount: null,
    receiver: payer,
    poolState,
  });
  transaction.instructions.unshift(ComputeBudgetProgram.setComputeUnitLimit({ units: 500_000 }));
  const latest = await params.connection.getLatestBlockhash('confirmed');
  transaction.feePayer = payer;
  transaction.recentBlockhash = latest.blockhash;
  transaction.lastValidBlockHeight = latest.lastValidBlockHeight;
  await simulateMeteoraLegacyTransaction(params.connection, transaction);
  return {
    transaction,
    blockhash: latest.blockhash,
    lastValidBlockHeight: latest.lastValidBlockHeight,
    poolAddress: derivedPool.toBase58(),
    minimumAmountOutRaw: quote.minimumAmountOut.toString(10),
    inputTokenMint: inputTokenMint.toBase58(),
    outputTokenMint: outputTokenMint.toBase58(),
    inputDecimals: inputMint.decimals,
    outputDecimals: outputMint.decimals,
  };
}
