import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';

const launchpadConfig = await readFile(new URL('../../src/config/launchpad.ts', import.meta.url), 'utf8');
const partnerAddress = launchpadConfig.match(/PARTNER_FEE_CLAIMER\s*=\s*'([^']+)'/)?.[1];
if (!partnerAddress) throw new Error('PARTNER_FEE_CLAIMER is not configured for the responsive test.');

const viewports = [
  { name: 'iPhone 8 CSS viewport', width: 375, height: 667 },
  { name: 'small laptop', width: 1024, height: 768 },
  { name: 'HD laptop', width: 1280, height: 720 },
  { name: 'small desktop', width: 1366, height: 768 },
  { name: 'desktop', width: 1440, height: 900 },
];

test('partner DBC admin card remains usable without wallet signing at target viewports', async ({ page }) => {
  await page.addInitScript((address) => {
    const state = { signCalls: 0, submitCalls: 0 };
    Object.defineProperty(window, '__welpResponsiveWalletTest', { configurable: false, value: state });
    Object.defineProperty(window, 'trustwallet', {
      configurable: true,
      value: {
        solana: {
          isTrustWallet: true,
          publicKey: address,
          connect: async () => ({ publicKey: address }),
          signTransaction: async (transaction) => {
            state.signCalls += 1;
            return transaction;
          },
          signAndSendTransaction: async () => {
            state.submitCalls += 1;
            throw new Error('Responsive layout tests must never submit transactions.');
          },
        },
      },
    });
  }, partnerAddress);

  await page.setViewportSize({ width: 375, height: 667 });
  await page.goto('/rewards', { waitUntil: 'domcontentloaded' });

  const card = page.locator('.wl-admin-config-card');
  await expect(page.getByRole('heading', { name: 'Admin: Initialize Mainnet DBC Config' })).toBeVisible();
  const createButton = page.getByRole('button', { name: /Create Mainnet DBC Config/ });

  for (const viewport of viewports) {
    await page.setViewportSize({ width: viewport.width, height: viewport.height });
    await expect(card, viewport.name).toBeVisible();
    await expect(createButton, viewport.name).toBeVisible();

    const metrics = await page.evaluate(() => {
      const adminCard = document.querySelector('.wl-admin-config-card');
      const action = adminCard?.querySelector('.wl-admin-create-button');
      if (!adminCard || !action) throw new Error('The partner admin card or create action is missing.');
      const cardRect = adminCard.getBoundingClientRect();
      const actionRect = action.getBoundingClientRect();
      const ancestors = [];
      for (let node = adminCard; node && ancestors.length < 7; node = node.parentElement) {
        const rect = node.getBoundingClientRect();
        const style = getComputedStyle(node);
        ancestors.push({
          tag: node.tagName,
          className: typeof node.className === 'string' ? node.className : '',
          left: Math.round(rect.left * 100) / 100,
          right: Math.round(rect.right * 100) / 100,
          width: Math.round(rect.width * 100) / 100,
          computedWidth: style.width,
          maxWidth: style.maxWidth,
          display: style.display,
          flex: style.flex,
          gridColumns: style.gridTemplateColumns,
          marginLeft: style.marginLeft,
          boxSizing: style.boxSizing,
        });
      }
      return {
        documentWidth: document.documentElement.scrollWidth,
        bodyWidth: document.body.scrollWidth,
        cardWidth: adminCard.clientWidth,
        cardScrollWidth: adminCard.scrollWidth,
        cardLeft: cardRect.left,
        cardRight: cardRect.right,
        actionLeft: actionRect.left,
        actionRight: actionRect.right,
        ancestors,
      };
    });

    console.log(viewport.name + ' responsive metrics: ' + JSON.stringify(metrics));
    expect(metrics.documentWidth, viewport.name + ' document overflow').toBeLessThanOrEqual(viewport.width + 1);
    expect(metrics.bodyWidth, viewport.name + ' body overflow').toBeLessThanOrEqual(viewport.width + 1);
    expect(metrics.cardScrollWidth, viewport.name + ' card content overflow').toBeLessThanOrEqual(metrics.cardWidth + 1);
    expect(metrics.cardLeft, viewport.name + ' card left edge').toBeGreaterThanOrEqual(-1);
    expect(metrics.cardRight, viewport.name + ' card right edge').toBeLessThanOrEqual(viewport.width + 1);
    expect(metrics.actionLeft, viewport.name + ' action left edge').toBeGreaterThanOrEqual(-1);
    expect(metrics.actionRight, viewport.name + ' action right edge').toBeLessThanOrEqual(viewport.width + 1);
  }

  const walletCalls = await page.evaluate(() => window.__welpResponsiveWalletTest);
  expect(walletCalls).toEqual({ signCalls: 0, submitCalls: 0 });
});
