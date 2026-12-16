import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

/**
 * WELP-UP release policy:
 * Git-connected Vercel deployments (both Preview and Production) stay disabled.
 * Work is bundled through GitHub branches and pull requests. A maintainer may
 * run a deliberate manual deployment only after a complete release review.
 *
 * Vercel's Ignored Build Step skips the deployment when this process exits 0.
 */
export function shouldIgnoreBuild() {
  return true;
}

function run() {
  console.log('WELP-UP policy: skip all Git-triggered Vercel deployments; use a separately approved manual release.');
  process.exitCode = 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) run();
