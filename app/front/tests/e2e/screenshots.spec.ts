import { expect, test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';

/**
 * Captures des pages principales aux 5 tailles imposées, dans artifacts/screenshots/.
 * Lancement : npm run screenshots
 */
const VIEWPORTS = [
  { width: 375, height: 812 },
  { width: 390, height: 844 },
  { width: 768, height: 1024 },
  { width: 1440, height: 900 },
  { width: 1920, height: 1080 },
];

const PAGES: { name: string; url: string; ready: (page: Page) => Promise<void> }[] = [
  { name: 'accueil', url: '/module/', ready: async page => { await expect(page.getByRole('heading', { level: 1 })).toBeVisible(); } },
  { name: 'reservation-accueil', url: '/module/booking', ready: async page => { await expect(page.getByRole('heading', { level: 2, name: 'Ce que nous savons déjà' })).toBeVisible(); } },
  { name: 'reservation', url: '/module/booking', ready: advisorReady },
  { name: 'reservation-conseils', url: '/module/booking', ready: adviceReady },
  { name: 'reservation-plan', url: '/module/booking', ready: manualReady },
  { name: 'reservation-integree', url: '/module/booking?embedded=true', ready: advisorReady },
  { name: 'exploration', url: '/module/explore', ready: planReady },
  { name: 'navigation', url: '/module/navigation?at=cabin:7141&to=cabin:7348', ready: planReady },
];

async function planReady(page: Page) {
  await expect(page.locator('.fp-plan g.fp-cabin').first()).toBeAttached();
}

async function advisorReady(page: Page) {
  await page.getByRole('button', { name: /^Trouver ma cabine/ }).click();
  await expect(page.getByRole('region', { name: 'Votre conseiller cabine' }).getByRole('button', { name: /^Avec hublot/ })).toBeVisible();
}

/** Répond aux questions (réponses suggérées, sinon la première) jusqu'à l'écran des conseils. */
async function adviceReady(page: Page) {
  await advisorReady(page);
  const advisor = page.getByRole('region', { name: 'Votre conseiller cabine' });
  await advisor.getByRole('button', { name: /^Avec hublot/ }).click();
  for (let i = 0; i < 6 && await advisor.count(); i++) {
    const answers = advisor.locator('.fp-answer');
    await answers.first().waitFor({ timeout: 3_000 }).catch(() => undefined);
    if (!await answers.count()) break;
    const suggested = advisor.locator('.fp-answer[data-suggested="true"]');
    await (await suggested.count() ? suggested.first() : answers.first()).click();
  }
  await expect(page.locator('.fp-offer')).toBeVisible();
  await planReady(page);
}

async function manualReady(page: Page) {
  await advisorReady(page);
  await page.getByRole('button', { name: 'Je préfère choisir moi-même sur le plan' }).click();
  await planReady(page);
}

async function settle(page: Page) {
  // La vue 3D est chargée à la demande : on attend son canevas s'il doit apparaître.
  await page.locator('canvas').first().waitFor({ state: 'attached', timeout: 8_000 }).catch(() => undefined);
  const canvas = page.locator('canvas');
  if (await canvas.count()) await expect(canvas.first()).toHaveAttribute('data-camera-moving', 'false', { timeout: 20_000 }).catch(() => undefined);
  await page.waitForTimeout(400);
}

mkdirSync('artifacts/screenshots', { recursive: true });

for (const vp of VIEWPORTS) {
  test.describe(`${vp.width}x${vp.height}`, () => {
    test.use({ viewport: vp, hasTouch: vp.width < 768, isMobile: vp.width < 768, deviceScaleFactor: 1 });

    for (const p of PAGES) {
      test(p.name, async ({ page }) => {
        await page.goto(p.url);
        await p.ready(page);
        await settle(page);
        const base = `artifacts/screenshots/${p.name}-${vp.width}x${vp.height}`;
        await page.screenshot({ path: `${base}.png`, animations: 'disabled' });
        if (vp.width === 390 || vp.width === 1440) await page.screenshot({ path: `${base}-page-entiere.png`, fullPage: true, animations: 'disabled' });
      });
    }

    test('reservation-3d', async ({ page }) => {
      await page.goto('/module/booking');
      await manualReady(page);
      const button3d = page.getByRole('button', { name: /Vue 3D/ });
      if (await button3d.isDisabled()) test.skip(true, 'WebGL indisponible');
      await button3d.click();
      await expect(page.locator('.fp-3d canvas')).toBeVisible();
      // Barre d'outils 3D et scène dans le cadre.
      await page.getByRole('toolbar', { name: 'Réglages de la vue 3D' }).evaluate(el => el.scrollIntoView({ block: 'start' }));
      await settle(page);
      await page.screenshot({ path: `artifacts/screenshots/reservation-3d-${vp.width}x${vp.height}.png`, animations: 'disabled' });
    });
  });
}

test('page hôte GWT simulée (1440x900)', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/module/host-demo.html');
  await expect(page.locator('#state')).toContainText('Module prêt');
  await page.waitForTimeout(600);
  await page.screenshot({ path: 'artifacts/screenshots/hote-simule-1440x900.png', fullPage: true });
});
