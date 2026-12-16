import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

/**
 * WELP-UP release policy:
 * Git-connected Vercel deployments (Preview and Production) remain disabled
 * by default. A single deliberately approved Production deployment may pass
 * only when a maintainer temporarily sets WELP_MANUAL_RELEASE_COMMIT to the
 * exact SHA being deployed from main.
 *
 * Vercel's Ignored Build Step skips a deployment when this process exits 0.
 */
export function shouldIgnoreBuild(environment = process.env) {
  const requestedSha = environment.WELP_MANUAL_RELEASE_COMMIT?.trim().toLowerCase() ?? '';
  const commitSha = environment.VERCEL_GIT_COMMIT_SHA?.trim().toLowerCase() ?? '';
  const commitRef = environment.VERCEL_GIT_COMMIT_REF?.trim() ?? '';
  const isProduction = environment.VERCEL_ENV === 'production';
  const isFullCommitSha = /^[0-9a-f]{40}$/.test(commitSha);

  const explicitlyApprovedRelease =
    isProduction
    && commitRef === 'main'
    && isFullCommitSha
    && requestedSha === commitSha;

  return !explicitlyApprovedRelease;
}

function run() {
  if (shouldIgnoreBuild()) {
    console.log('WELP-UP policy: skip Git deployments. A manual release must match the exact approved Production/main commit SHA.');
    process.exitCode = 0;
    return;
  }

  console.log('WELP-UP policy: exact approved Production/main commit matched; allow this one manual release build.');
  process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) run();
