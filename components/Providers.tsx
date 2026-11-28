'use client';

import { createClient } from '@solana/kit';
import { solanaRpc } from '@solana/kit-plugin-rpc';
import { walletSigner } from '@solana/kit-plugin-wallet';
import { ClientProvider } from '@solana/react';
import type { ReactNode } from 'react';

const cluster = process.env.NEXT_PUBLIC_SOLANA_CLUSTER === 'devnet' ? 'devnet' : 'mainnet';
const defaultRpcUrl = cluster === 'devnet'
  ? 'https://api.devnet.solana.com'
  : 'https://api.mainnet-beta.solana.com';
const rpcUrl = process.env.NEXT_PUBLIC_SOLANA_RPC_URL ?? defaultRpcUrl;
const walletChain = cluster === 'devnet' ? 'solana:devnet' : 'solana:mainnet';

export const client = createClient()
  .use(walletSigner({ chain: walletChain }))
  .use(solanaRpc({ rpcUrl }));

export type AppClient = Awaited<typeof client>;

export function Providers({ children }: { children: ReactNode }) {
  return (
    <ClientProvider client={client}>
      {children}
    </ClientProvider>
  );
}
