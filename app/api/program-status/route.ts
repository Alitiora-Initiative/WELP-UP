import { NextResponse } from 'next/server';
import { WELP_LAUNCHPAD_PROGRAM_ID } from '@/lib/launch-program';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const BASE58 = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const ACCEPTED_PROGRAM_LOADERS = new Set([
  'BPFLoaderUpgradeab1e11111111111111111111111',
  'BPFLoader2111111111111111111111111111111111',
]);

/**
 * Live mainnet deployment check for the WELP launchpad program. The custom
 * supply/decimals rail requires an executable program, an explicit deployment
 * gate, and an independent security-review release gate before it can launch.
 */
export async function GET() {
  const cluster = process.env.SOLANA_CLUSTER === 'devnet' ? 'devnet' : 'mainnet-beta';
  const defaultEndpoint = cluster === 'devnet'
    ? 'https://api.devnet.solana.com'
    : 'https://api.mainnet-beta.solana.com';
  const endpoint = process.env.SOLANA_RPC_URL ?? defaultEndpoint;
  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method: 'getAccountInfo',
        params: [WELP_LAUNCHPAD_PROGRAM_ID, { encoding: 'base64' }],
      }),
      cache: 'no-store',
      signal: AbortSignal.timeout(15_000),
    });
    if (!response.ok) throw new Error('Solana RPC returned an error.');
    const payload = (await response.json()) as { result?: { value?: { owner?: string; executable?: boolean } | null }; error?: { message?: string } };
    if (payload.error) throw new Error(payload.error.message ?? 'Solana RPC returned an error.');
    const value = payload.result?.value ?? null;
    const owner = value?.owner ?? null;
    const executable = value?.executable === true;
    // Presence is insufficient: require an executable account owned by a known
    // Solana BPF loader and an explicit operator enable flag before unlocking.
    const programPresent = executable && BASE58.test(owner ?? '') && ACCEPTED_PROGRAM_LOADERS.has(owner ?? '');
    const operatorGatesEnabled = cluster === 'devnet'
      ? process.env.WELP_LAUNCHPAD_DEVNET_ENABLED === 'true' &&
        process.env.WELP_LAUNCHPAD_DEVNET_SECURITY_REVIEWED === 'true'
      : process.env.WELP_LAUNCHPAD_ENABLED === 'true' &&
        process.env.WELP_LAUNCHPAD_SECURITY_REVIEWED === 'true';
    const launchEnabled = programPresent && operatorGatesEnabled;
    return NextResponse.json(
      {
        cluster,
        programId: WELP_LAUNCHPAD_PROGRAM_ID,
        deployed: programPresent,
        executable,
        launchEnabled,
        detail: launchEnabled
          ? 'Executable program detected and both operator release gates enabled; this does not independently verify the binary or audit.'
          : programPresent
            ? 'Executable program detected, but custom launch remains disabled until deployment and independent security-review gates are explicitly enabled.'
            : 'No executable program is verified at the configured ID; custom launch is disabled.',
        owner,
        checkedAt: new Date().toISOString(),
      },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch {
    return NextResponse.json(
      {
        cluster,
        programId: WELP_LAUNCHPAD_PROGRAM_ID,
        deployed: false,
        executable: false,
        launchEnabled: false,
        owner: null,
        checkedAt: new Date().toISOString(),
        error: 'Solana RPC was unreachable for the deployment check.',
      },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  }
}
