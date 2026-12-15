'use client';

import { createClient } from '@solana/kit';
import { solanaRpc } from '@solana/kit-plugin-rpc';
import { walletSigner } from '@solana/kit-plugin-wallet';
import { ClientProvider } from '@solana/react';
import type { ReactNode } from 'react';
import { getPublicRpcUrl } from '@/src/config/launchpad';

const activeChain = 'solana:mainnet' as const;
const rpcUrl = getPublicRpcUrl('mainnet-beta');

export const client = createClient()
  .use(walletSigner({ chain: activeChain }))
  .use(solanaRpc({ rpcUrl }));

// The config initializer and site header share one Mainnet wallet session.
export const mainnetClient = client;

export type AppClient = Awaited<typeof client>;

export function Providers({ children }: { children: ReactNode }) {
  return (
    <ClientProvider client={client}>
      {children}
    </ClientProvider>
  );
}
