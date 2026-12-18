import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('../components/launchpad-studio.css', import.meta.url), 'utf8');
const accent = css.slice(css.indexOf('/* Restrained WELP orange accents on an otherwise neutral creator page.'));

test('Token Launch uses orange selectively instead of recoloring the full page', () => {
  assert.ok(accent.length > 0, 'The restrained accent layer must exist.');
  assert.match(accent, /--wl-launch-accent:\s*#e97835/);
  assert.match(accent, /\.wl-studio-head h1 span[\s\S]*?color:\s*var\(--wl-launch-accent\)/);
  assert.match(accent, /\.wl-pin-button,[\s\S]*?background:\s*#e97835/);
  assert.match(accent, /\.wl-tier-option\.is-selected[\s\S]*?border-color:\s*var\(--wl-launch-accent\)/);
  assert.match(accent, /\.wl-tier-option\.is-selected[\s\S]*?background:\s*#f5faf4/);
  assert.match(accent, /\.wl-preview-buy-button[\s\S]*?background:\s*#a8d66d/);
});

test('creator page retains neutral panels and form controls', () => {
  assert.match(css, /\.wl-studio-panel\s*\{[\s\S]*?background:\s*#fff/);
  assert.match(css, /\.wl-studio-fields input,\s*\.wl-studio-fields textarea,\s*\.wl-studio-fields select\s*\{[\s\S]*?background:\s*#fbfcf9/);
  assert.match(css, /\.wl-live-coin-specs div[\s\S]*?background:\s*#fff/);
  assert.match(css, /\.wl-studio-fields select option[\s\S]*?background:\s*#fbfcf9/);
});

test('orange treatment does not recolor the global page or application shell', () => {
  assert.doesNotMatch(accent, /(^|\n)html:has\(/);
  assert.doesNotMatch(accent, /(^|\n)body:has\(/);
  assert.doesNotMatch(accent, /(^|\n)body\s*\{/);
  assert.doesNotMatch(accent, /background:\s*#1f0d04/);
  assert.doesNotMatch(accent, /background:\s*var\(--wl-launch-bg\)/);
});

test('launch page keeps its typography hierarchy', () => {
  assert.doesNotMatch(accent, /font-weight:\s*400\s*!important/);
  assert.doesNotMatch(accent, /\.wl-studio-page\s+\*,\s*\.wl-studio-page \*::before/);
});
