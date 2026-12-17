import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('../components/launchpad-studio.css', import.meta.url), 'utf8');
const theme = css.slice(css.indexOf('/* Isolated dark-orange Token Launch theme.'));

test('Token Launch has a page-scoped dark-orange visual palette', () => {
  assert.ok(theme.length > 0, 'The isolated Token Launch theme must exist.');
  assert.match(theme, /--wl-launch-bg:\s*#1f0d04/);
  assert.match(theme, /--wl-launch-surface:\s*#2b1207/);
  assert.match(theme, /--wl-launch-accent:\s*#e8782d/);
  assert.match(theme, /\.wl-studio-page\s*\{[\s\S]*?background:\s*var\(--wl-launch-bg\)/);
  assert.match(theme, /\.wl-studio-page \.wl-studio-panel[\s\S]*?background:\s*var\(--wl-launch-surface\)/);
  assert.match(theme, /\.wl-studio-page \.wl-studio-fields input[\s\S]*?background:\s*var\(--wl-launch-surface-raised\)/);
});

test('Token Launch uses regular-weight text rather than bold typography', () => {
  assert.match(theme, /\.wl-studio-page \*,[\s\S]*?font-weight:\s*400 !important/);
  assert.match(theme, /\.wl-studio-page \.wl-pin-button,[\s\S]*?font-weight:\s*400 !important/);
  assert.match(theme, /\.wl-studio-page \.wl-studio-fields input,[\s\S]*?font-weight:\s*400 !important/);
});

test('the visual override stays scoped to the Token Launch page', () => {
  assert.doesNotMatch(theme, /(^|\n)body\s*\{/);
  assert.doesNotMatch(theme, /(^|\n):root\s*\{/);
  assert.match(theme, /\.wl-studio-page/);
});


test('the application shell inherits the dark-orange theme only on Token Launch', () => {
  const css = readFileSync(new URL('../components/launchpad-studio.css', import.meta.url), 'utf8');
  const shell = css.slice(css.indexOf('/* Match the shared application shell to Token Launch'));
  assert.ok(shell.length > 0, 'The Token Launch shell theme must exist.');
  assert.match(shell, /html:has\(\.wl-studio-page\)/);
  assert.match(shell, /body:has\(\.wl-studio-page\) \.command-site\s*\{[\s\S]*?--command-accent:\s*#e8782d/);
  assert.match(shell, /body:has\(\.wl-studio-page\) \.command-site \.command-sidebar,[\s\S]*?background:\s*#2b1207 !important/);
  assert.match(shell, /body:has\(\.wl-studio-page\) \.command-site \.command-header,[\s\S]*?background:\s*#2b1207 !important/);
  assert.match(shell, /body:has\(\.wl-studio-page\) \.command-site \.command-footer/);
  assert.match(shell, /body:has\(\.wl-studio-page\) \.command-site \*,[\s\S]*?font-weight:\s*400 !important/);
});
