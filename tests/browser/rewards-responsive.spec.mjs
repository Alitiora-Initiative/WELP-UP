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
      return {
        documentWidth: document.documentElement.scrollWidth,
        bodyWidth: document.body.scrollWidth,
        cardWidth: adminCard.clientWidth,
        cardScrollWidth: adminCard.scrollWidth,
        cardLeft: cardRect.left,
        cardRight: cardRect.right,
        actionLeft: actionRect.left,
        actionRight: actionRect.right,
        actionHeight: actionRect.height,
      };
    });

    expect(metrics.documentWidth, viewport.name + ' document overflow').toBeLessThanOrEqual(viewport.width);
    expect(metrics.bodyWidth, viewport.name + ' body overflow').toBeLessThanOrEqual(viewport.width);
    expect(metrics.cardScrollWidth, viewport.name + ' card content overflow').toBeLessThanOrEqual(metrics.cardWidth);
    expect(metrics.cardLeft, viewport.name + ' card left edge').toBeGreaterThanOrEqual(-0.01);
    expect(metrics.cardRight, viewport.name + ' card right edge').toBeLessThanOrEqual(viewport.width + 0.01);
    expect(metrics.actionLeft, viewport.name + ' action left edge').toBeGreaterThanOrEqual(-0.01);
    expect(metrics.actionRight, viewport.name + ' action right edge').toBeLessThanOrEqual(viewport.width + 0.01);
    expect(metrics.actionHeight, viewport.name + ' minimum touch target').toBeGreaterThanOrEqual(44);
  }

  const walletCalls = await page.evaluate(() => window.__welpResponsiveWalletTest);
  expect(walletCalls).toEqual({ signCalls: 0, submitCalls: 0 });
});


const appSurfaces = [
  { name: 'home', path: '/' },
  { name: 'coins directory', path: '/coins' },
  { name: 'token war room', path: '/token/So11111111111111111111111111111111111111112' },
  { name: 'launch studio', path: '/launch' },
  { name: 'rewards', path: '/rewards' },
  { name: 'portfolio', path: '/portfolio' },
];

test('all primary Stage 1 surfaces remain inside every target viewport', async ({ page }) => {
  test.setTimeout(120_000);

  for (const viewport of viewports) {
    await page.setViewportSize({ width: viewport.width, height: viewport.height });

    for (const surface of appSurfaces) {
      const response = await page.goto(surface.path, { waitUntil: 'domcontentloaded' });
      expect(response, surface.name + ' navigation response').not.toBeNull();
      expect(response?.status(), surface.name + ' response status').toBeLessThan(500);
      await page.locator('main').first().waitFor({ state: 'attached' });

      if (viewport.width <= 640) {
        await expect(page.locator('.command-mobile-bottom-nav'), viewport.name + ' mobile bottom nav').toBeVisible();
      } else {
        await expect(page.locator('.command-mobile-bottom-nav'), viewport.name + ' desktop navigation').toBeHidden();
      }
      if (surface.name === 'token war room' && viewport.width <= 640) {
        await expect(page.locator('.wl-war-mobile-tabs'), viewport.name + ' token view switcher').toBeVisible();
      }

      const metrics = await page.evaluate(() => ({
        innerWidth: window.innerWidth,
        documentWidth: document.documentElement.scrollWidth,
        bodyWidth: document.body.scrollWidth,
        mainRects: Array.from(document.querySelectorAll('main')).map((main) => {
          const rect = main.getBoundingClientRect();
          return { left: rect.left, right: rect.right, width: rect.width };
        }),
        rightEdgeOverflows: Array.from(document.querySelectorAll('body *')).flatMap((element) => {
          const style = window.getComputedStyle(element);
          if (style.display === 'none' || style.visibility === 'hidden' || style.position === 'fixed' && style.transform.includes('translateX(-')) return [];
          const rect = element.getBoundingClientRect();
          if (rect.width <= 0 || rect.right <= window.innerWidth + 0.01 || rect.left >= window.innerWidth) return [];
          return [{
            tag: element.tagName,
            id: element.id,
            className: typeof element.className === 'string' ? element.className : '',
            left: Math.round(rect.left * 100) / 100,
            right: Math.round(rect.right * 100) / 100,
          }];
        }).slice(0, 20),
      }));

      expect(metrics.documentWidth, viewport.name + ' ' + surface.name + ' document scrollWidth').toBeLessThanOrEqual(metrics.innerWidth);
      expect(metrics.bodyWidth, viewport.name + ' ' + surface.name + ' body scrollWidth').toBeLessThanOrEqual(metrics.innerWidth);
      expect(metrics.rightEdgeOverflows, viewport.name + ' ' + surface.name + ' visible element right-edge overflow').toEqual([]);
      for (const rect of metrics.mainRects) {
        expect(rect.left, viewport.name + ' ' + surface.name + ' main left edge').toBeGreaterThanOrEqual(-0.01);
        expect(rect.right, viewport.name + ' ' + surface.name + ' main right edge').toBeLessThanOrEqual(metrics.innerWidth + 0.01);
      }
    }
  }
});
