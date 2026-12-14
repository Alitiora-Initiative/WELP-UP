'use client';

import { createClient } from '@solana/kit';
import { solanaRpc } from '@solana/kit-plugin-rpc';
import { walletSigner } from '@solana/kit-plugin-wallet';
import { ClientProvider } from '@solana/react';
import type { ReactNode } from 'react';
import { ACTIVE_CLUSTER, getPublicRpcUrl } from '@/src/config/launchpad';

const activeChain = ACTIVE_CLUSTER === 'devnet' ? 'solana:devnet' : 'solana:mainnet';
const rpcUrl = getPublicRpcUrl(ACTIVE_CLUSTER);

export const client = createClient()
  .use(walletSigner({ chain: activeChain }))
  .use(solanaRpc({ rpcUrl }));

// Dedicated Mainnet signer for admin PoolConfig setup; the main app stays on ACTIVE_CLUSTER.
export const mainnetClient = createClient()
  .use(walletSigner({ chain: 'solana:mainnet' }))
  .use(solanaRpc({ rpcUrl: getPublicRpcUrl('mainnet-beta') }));

export type AppClient = Awaited<typeof client>;

export function Providers({ children }: { children: ReactNode }) {
  return (
    <ClientProvider client={client}>
      {children}
    </ClientProvider>
  );
}
