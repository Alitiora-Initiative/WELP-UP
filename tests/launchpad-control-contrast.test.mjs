import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');

test('creator launch controls keep black bold text in every state', () => {
  const css = read('components/launchpad-studio.css');
  assert.match(css, /\.wl-studio-page \.wl-studio-fields label > span\s*\{[^}]*color:\s*#000\s*!important;[^}]*font-weight:\s*850\s*!important;/s);
  assert.match(css, /\.wl-studio-page \.wl-studio-fields input,[\s\S]*?\.wl-studio-page \.wl-studio-fields select\s*\{[^}]*-webkit-text-fill-color:\s*#000\s*!important;[^}]*background-color:\s*#fff\s*!important;[^}]*font-weight:\s*850\s*!important;/);
  assert.match(css, /\.wl-studio-page \.wl-studio-fields select option\s*\{[^}]*color:\s*#000\s*!important;[^}]*background:\s*#fff\s*!important;/s);
  assert.match(css, /\.wl-studio-page \.wl-studio-fields input:disabled,[\s\S]*?\.wl-studio-page \.wl-studio-fields select:disabled\s*\{[^}]*color:\s*#000\s*!important;[^}]*opacity:\s*1\s*!important;/s);
  assert.match(css, /\.wl-studio-page \.wl-cost-summary div,[\s\S]*?\.wl-studio-page \.wl-cost-summary b\s*\{[^}]*color:\s*#000\s*!important;[^}]*font-weight:\s*850\s*!important;/s);
});
