import 'server-only';

import {
  DAMM_V2_MIGRATION_FEE_ADDRESS,
  DynamicBondingCurveClient,
  deriveDammV2PoolAddress,
} from '@meteora-ag/dynamic-bonding-curve-sdk';
import {
  CpAmm,
  derivePositionNftAccount,
} from '@meteora-ag/cp-amm-sdk';
import { getAccount, TOKEN_PROGRAM_ID } from '@solana/spl-token';
import { Connection, PublicKey } from '@solana/web3.js';

export type DammV2LockVerification = {
  state: 'not_applicable' | 'verified_locked' | 'unverified';
  dammPoolAddress: string | null;
  positionCount: number;
  verifiedPositionCount: number;
  positions: Array<{
    positionAddress: string;
    positionNftMint: string;
    custodyAccount: string;
    custodyTokenAmount: string;
    permanentLockedLiquidity: string;
    unlockedLiquidity: string;
    vestedLiquidity: string;
    permanentLockConfirmed: boolean;
    custodyConfirmed: boolean;
  }>;
  reason: string;
};

function unverified(reason: string, dammPoolAddress: string | null = null): DammV2LockVerification {
  return {
    state: 'unverified',
    dammPoolAddress,
    positionCount: 0,
    verifiedPositionCount: 0,
    positions: [],
    reason,
  };
}

/**
 * Read the migrated DBC pool's official DAMM v2 PDA, decode every DAMM v2
 * Position account for that pool, and verify the canonical position NFT
 * custody PDA. A DBC isMigrated flag alone never authorizes "locked" status.
 */
export async function verifyDammV2PermanentLock(
  connection: Connection,
  dbcPoolAddress: string,
): Promise<DammV2LockVerification> {
  try {
    const dbc = new DynamicBondingCurveClient(connection, 'confirmed');
    const dbcPool = await dbc.state.getPool(new PublicKey(dbcPoolAddress));
    if (!dbcPool || dbcPool.poolState.isMigrated !== 1) {
      return {
        state: 'not_applicable',
        dammPoolAddress: null,
        positionCount: 0,
        verifiedPositionCount: 0,
        positions: [],
        reason: 'The DBC pool is not confirmed as migrated to DAMM v2.',
      };
    }
    const config = await dbc.state.getPoolConfig(dbcPool.poolState.config);
    if (!config || config.migrationOption !== 1) {
      return unverified('The DBC PoolConfig does not confirm DAMM v2 migration.');
    }
    const dammConfig = DAMM_V2_MIGRATION_FEE_ADDRESS[config.migrationFeeOption];
    if (!dammConfig) {
      return unverified('The PoolConfig migration fee option has no official DAMM v2 config mapping.');
    }
    const dammPoolAddress = deriveDammV2PoolAddress(
      dammConfig,
      dbcPool.poolState.baseMint,
      config.quoteMint,
    );
    const cpAmm = new CpAmm(connection);
    const dammPool = await cpAmm.fetchPoolState(dammPoolAddress);
    const expectedMintsPresent =
      (dammPool.tokenAMint.equals(dbcPool.poolState.baseMint) || dammPool.tokenBMint.equals(dbcPool.poolState.baseMint)) &&
      (dammPool.tokenAMint.equals(config.quoteMint) || dammPool.tokenBMint.equals(config.quoteMint));
    if (!expectedMintsPresent) {
      return unverified('The derived DAMM v2 pool does not contain the configured base and quote mints.', dammPoolAddress.toBase58());
    }

    // Position is an Anchor account whose first field is pool immediately
    // after the 8-byte discriminator (32-byte memcmp). CP AMM decodes it.
    const positionAccounts = await cpAmm._program.account.position.all([
      { memcmp: { offset: 8, bytes: dammPoolAddress.toBase58() } },
    ]);
    if (positionAccounts.length < 2) {
      return {
        ...unverified('Fewer than two DAMM v2 position accounts were found for the migrated pool.', dammPoolAddress.toBase58()),
        positionCount: positionAccounts.length,
      };
    }

    const positions = await Promise.all(positionAccounts.map(async (item) => {
      const state = await cpAmm.fetchPositionState(item.publicKey);
      if (!state.pool.equals(dammPoolAddress)) {
        throw new Error('A decoded DAMM v2 position has an unexpected pool address.');
      }
      const custodyAccount = derivePositionNftAccount(state.nftMint);
      let custodyTokenAmount = 0n;
      let custodyConfirmed = false;
      try {
        const tokenAccount = await getAccount(
          connection,
          custodyAccount,
          'confirmed',
          TOKEN_PROGRAM_ID,
        );
        custodyTokenAmount = tokenAccount.amount;
        custodyConfirmed = tokenAccount.mint.equals(state.nftMint) && tokenAccount.amount === 1n;
      } catch {
        custodyConfirmed = false;
      }
      const permanentLockConfirmed =
        cpAmm.isPermanentLockedPosition(state) &&
        state.permanentLockedLiquidity.gtn(0) &&
        state.unlockedLiquidity.isZero() &&
        state.vestedLiquidity.isZero();
      return {
        positionAddress: item.publicKey.toBase58(),
        positionNftMint: state.nftMint.toBase58(),
        custodyAccount: custodyAccount.toBase58(),
        custodyTokenAmount: custodyTokenAmount.toString(),
        permanentLockedLiquidity: state.permanentLockedLiquidity.toString(10),
        unlockedLiquidity: state.unlockedLiquidity.toString(10),
        vestedLiquidity: state.vestedLiquidity.toString(10),
        permanentLockConfirmed,
        custodyConfirmed,
      };
    }));

    const verifiedPositionCount = positions.filter((item) =>
      item.permanentLockConfirmed && item.custodyConfirmed
    ).length;
    const everyPositionLocked = positions.length >= 2 && verifiedPositionCount === positions.length;
    return {
      state: everyPositionLocked ? 'verified_locked' : 'unverified',
      dammPoolAddress: dammPoolAddress.toBase58(),
      positionCount: positions.length,
      verifiedPositionCount,
      positions,
      reason: everyPositionLocked
        ? 'Every decoded DAMM v2 position has positive permanent-locked liquidity, zero unlocked/vested liquidity, and its canonical position-NFT custody PDA holds exactly one matching NFT.'
        : 'One or more DAMM v2 positions did not pass both permanent-liquidity and position-NFT custody checks. LP lock remains unverified.',
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'DAMM v2 lock account verification failed.';
    return unverified(message);
  }
}
