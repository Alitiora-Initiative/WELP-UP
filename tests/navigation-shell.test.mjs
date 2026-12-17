import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');

test('sidebar hover highlights only the navigation label, not the icon tile', () => {
  const css = read('app/terminal.css');
  const hover = css.match(/\.command-site \.command-nav-link:hover\s*\{([^}]*)\}/);
  const icon = css.match(/\.command-site \.command-nav-link:hover svg\s*\{([^}]*)\}/);
  const label = css.match(/\.command-site \.command-nav-link:hover span\s*\{([^}]*)\}/);

  assert.ok(hover, 'navigation hover rule exists');
  assert.ok(icon, 'navigation icon hover rule exists');
  assert.ok(label, 'navigation label hover rule exists');
  assert.match(hover[1], /background:\s*transparent/);
  assert.match(hover[1], /border-color:\s*transparent/);
  assert.match(icon[1], /color:\s*#87927f/i);
  assert.match(label[1], /color:\s*#c7f36b/i);
  assert.match(label[1], /text-shadow:/);
});

test('responsive navigation uses the same breakpoint in CSS and interaction logic', () => {
  const shell = read('components/TerminalShell.tsx');
  const styles = read('app/terminal.css');

  assert.match(shell, /matchMedia\('\(max-width: 980px\)'\)/);
  assert.match(styles, /@media \(max-width: 980px\)/);
  assert.doesNotMatch(shell, /max-width: 900px/);
  assert.match(shell, /inert=\{isMobile && !mobileOpen\}/);
  assert.match(shell, /aria-hidden=\{isMobile && !mobileOpen\}/);
});

test('mobile navigation locks background scroll and keeps keyboard focus in the drawer', () => {
  const shell = read('components/TerminalShell.tsx');

  assert.match(shell, /document\.body\.style\.overflow = 'hidden'/);
  assert.match(shell, /event\.key !== 'Tab'/);
  assert.match(shell, /last\.focus\(\)/);
  assert.match(shell, /first\.focus\(\)/);
  assert.match(shell, /previousFocus\.focus\(\)/);
  assert.match(shell, /event\.key === 'Escape'/);
});
