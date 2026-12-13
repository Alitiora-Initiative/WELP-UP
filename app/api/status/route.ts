import { NextResponse } from 'next/server';
import { getLaunchpadConfigSnapshot } from '@/lib/server/launchpad-config';
import { isLaunchpadRpcConfigured } from '@/lib/server/launchpad-rpc';
import { getSolUsd } from '@/lib/server/sol-usd';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

async function checkSolUsd() {
  const price = await getSolUsd();
  return price !== null
    ? { name: 'SOL / USD price', state: 'Operational', detail: 'Public DEX Screener SOL pair price is available.' }
    : { name: 'SOL / USD price', state: 'Unavailable', detail: 'No valid liquid SOL/USD pair price is currently available.' };
}

export async function GET() {
  const [config, price] = await Promise.all([
    getLaunchpadConfigSnapshot(),
    checkSolUsd(),
  ]);
  const checks = [
    {
      name: 'Helius RPC',
      state: isLaunchpadRpcConfigured() ? 'Configured' : 'Not configured',
      detail: isLaunchpadRpcConfigured()
        ? 'Existing Helius RPC credential name detected; account reads are verified per request.'
        : 'Configure the existing HELIUS_RPC_URL or HELIUS_API_KEY secret in Vercel.',
    },
    {
      name: 'Meteora DBC PoolConfig',
      state: config.ok ? 'Verified read profile' : config.state === 'not_configured' ? 'Not configured' : 'Unavailable',
      detail: config.ok
        ? 'PoolConfig owner, discriminator and supported read-profile fields passed validation. Transaction signing remains disabled.'
        : config.error,
    },
    {
      name: 'Pinata IPFS',
      state: process.env.PINATA_JWT?.trim() ? 'Configured' : 'Not configured',
      detail: process.env.PINATA_JWT?.trim()
        ? 'Existing PINATA_JWT secret name detected; upload endpoint validates each file and metadata payload.'
        : 'Configure the existing PINATA_JWT secret in Vercel to enable metadata pinning.',
    },
    price,
    {
      name: 'Solana transaction actions',
      state: 'Disabled pending SDK and Devnet gates',
      detail: 'Pool creation, initial buy, swaps, fee claims and DAMM v2 migration are not enabled in this release.',
    },
    {
      name: 'DAMM v2 LP lock',
      state: 'Unverified',
      detail: 'A DBC migration flag alone is not proof of the resulting DAMM v2 position or permanent lock.',
    },
  ];
  const unavailable = checks.some((item) => item.state === 'Unavailable');
  const missing = checks.some((item) => item.state === 'Not configured');
  const overall = unavailable
    ? 'Some launchpad services unavailable'
    : missing ? 'Launchpad awaiting operator configuration' : 'Launchpad read services operational';
  return NextResponse.json({
    provider: 'Meteora Dynamic Bonding Curve',
    updatedAt: new Date().toISOString(),
    overall,
    checks,
    launchTransactionsEnabled: false,
  }, { headers: { 'Cache-Control': 'public, s-maxage=15, stale-while-revalidate=45' } });
}
