import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

// Only documentation, tests and CI changes can skip a production web build.
// Unknown paths always trigger a build so new application files cannot be ignored.
const NON_WEB_PATHS = [
  /^\.github\//,
  /^docs\//,
  /^tests\//,
  /^README\.md$/,
  /^ROADMAP\.md$/,
  /^LIMITS\.md$/,
  /^PRIVACY\.md$/,
  /^TERMS\.md$/,
  /^WHITEPAPER\.md$/,
  /^WELPUP_BUILD_BLUEPRINT\.md$/,
];

export function isNonWebPath(path) {
  return NON_WEB_PATHS.some((pattern) => pattern.test(path));
}

export function shouldIgnoreBuild(changedFiles) {
  if (!Array.isArray(changedFiles) || changedFiles.length === 0) return false;
  return changedFiles.every(isNonWebPath);
}

export function readChangedFiles(previousSha, commitSha) {
  if (
    typeof previousSha !== 'string' ||
    typeof commitSha !== 'string' ||
    !/^[0-9a-f]{40}$/i.test(previousSha) ||
    !/^[0-9a-f]{40}$/i.test(commitSha)
  ) return null;

  try {
    const output = execFileSync(
      'git',
      ['diff', '--name-only', '-z', '--no-renames', previousSha, commitSha],
      { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] },
    );
    return output.split('\0').filter(Boolean);
  } catch {
    return null;
  }
}

function run() {
  const changedFiles = readChangedFiles(
    process.env.VERCEL_GIT_PREVIOUS_SHA,
    process.env.VERCEL_GIT_COMMIT_SHA,
  );
  if (changedFiles === null) {
    console.log('Vercel Git SHAs unavailable or diff failed; continue with build.');
    process.exitCode = 1;
    return;
  }
  if (shouldIgnoreBuild(changedFiles)) {
    console.log('Only documentation, tests or CI changed; skip web build.');
    process.exitCode = 0;
    return;
  }
  console.log('Launchpad application or deployment configuration changed; continue with build.');
  process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) run();
