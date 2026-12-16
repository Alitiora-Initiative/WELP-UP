/**
 * Operator-verified Mainnet partner PoolConfig initialization receipts.
 *
 * This is an audit/display record only. Solana remains authoritative for
 * account existence and profile verification; the Admin UI cross-checks both
 * exact config addresses against live on-chain discovery before showing their
 * verified status. Never use this record as a substitute for a live RPC check.
 */
export const MAINNET_PARTNER_INITIALIZATION_HISTORY = {
  blitz: {
    tier: 'blitz',
    configAddress: 'HNbn71h1dSbhC4Xuv9cvUDezb9BxDeFY2wo6D2euJvFs',
    signature: 'CtZ7wTs4j1YBSMejihyrsATyvbchjxGXQ45RSRQjXWJYE8SrRZcr1CVb6eUNuc6GBcNSpRckL5Vbd6WJCHyhSsm',
    initializedAtUtc: '2026-12-16T19:46:56Z',
    initializedAtNairobi: '16 December 2026 · 22:46:56 EAT (UTC+3)',
    explorerSolUsdAtConfirmation: '53.59',
    approximateUsdAtConfirmation: '$0.16',
    expenses: {
      poolConfigRentLamports: 3_028_200,
      poolConfigRentSol: '0.0030282',
      networkFeeLamports: 10_000,
      networkFeeSol: '0.0000100',
      totalLamports: 3_038_200,
      totalSol: '0.0030382',
    },
    profile: {
      totalTokenSupply: 1_000_000_000,
      tokenDecimals: 6,
      antiSniperStartingFeePercent: 99,
      antiSniperDurationSeconds: 180,
      antiSniperDecayMode: 'exponential',
      initialFdvSol: '18',
      graduationFdvSol: '35',
      migrationQuoteThresholdSol: '14.617236932',
    },
  },
  titan: {
    tier: 'titan',
    configAddress: '4FHAXx1HECeH8faXqPtnnbiv7mxnyUrBELyhF8ZaFsdn',
    signature: '3VyQdTW4H7gfue3v9SzdiwuZDLi4iTcnfhXyNvB7GrBv2gGPobrLtc1mjwsbvJsYyw7g6JbkySe2Ww856QVEEs7E',
    initializedAtUtc: '2026-12-16T21:12:35Z',
    initializedAtNairobi: '17 December 2026 · 00:12:35 EAT (UTC+3)',
    approximateUsdAtConfirmation: '≈ $0.16 (wallet estimate)',
    expenses: {
      poolConfigRentLamports: 3_028_200,
      poolConfigRentSol: '0.0030282',
      networkFeeLamports: 10_000,
      networkFeeSol: '0.0000100',
      totalLamports: 3_038_200,
      totalSol: '0.0030382',
    },
    profile: {
      totalTokenSupply: 1_000_000_000,
      tokenDecimals: 6,
      antiSniperStartingFeePercent: 99,
      antiSniperDurationSeconds: 180,
      antiSniperDecayMode: 'exponential',
      endingFeeCapPercent: '1.00',
      initialFdvSol: '28',
      graduationFdvSol: '85',
      migrationQuoteThresholdSol: '30.995538807',
    },
  },
  },
} as const;
