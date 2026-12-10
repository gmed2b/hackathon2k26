import { expect, test, type Page } from '@playwright/test';
import { deckTab, openBooking } from './helpers';

// Choix de cabine : maquette 3D de l'appli 3D de Mehdi (Accueil3D, src/three/maquette).
const model = (page: Page) => page.locator('.fp-ship-model');

const canvas = (page: Page) => page.locator('.fp-3d canvas');
const settled = async (page: Page) => {
  await expect(canvas(page)).toHaveAttribute('data-camera-moving', 'false', { timeout: 20_000 });
};
const num = async (page: Page, attr: string) => Number(await canvas(page).getAttribute(attr));

test.describe('Vue 3D', () => {
  test('choix de cabine : maquette 3D du navire, lieux épinglés, disposition et changement de pont', async ({ page }) => {
    await openBooking(page);
    const button3d = page.getByRole('button', { name: /Vue 3D/ });
    test.skip(await button3d.isDisabled(), 'WebGL indisponible dans ce Chromium sans écran');
    await button3d.click();
    await expect(model(page).locator('canvas')).toBeVisible();
    // Le message de chargement disparaît quand le modèle est affiché (il reste, en erreur, si WebGL échoue).
    await expect(model(page).locator('.a3d-chargement')).toHaveCount(0, { timeout: 20_000 });
    await expect(model(page).getByRole('button', { name: /^Dolce Vita, pont 9/ })).toBeAttached();
    await expect(page.getByText(/emplacements des cabines et des lieux approximatifs/)).toBeVisible();

    await page.getByRole('button', { name: 'Navire assemblé' }).click();
    await expect(page.getByRole('button', { name: 'Navire assemblé' })).toHaveAttribute('aria-pressed', 'true');
    await page.getByRole('button', { name: 'Ponts écartés' }).click();
    await deckTab(page, 8).click();
    await expect(deckTab(page, 8)).toHaveAttribute('aria-pressed', 'true');
    await page.getByRole('button', { name: 'Vue d’ensemble' }).click();
    await expect(page.locator('details.fp-textalt')).toBeAttached();
  });

  test('exploration : vue 3D des plans, rotation, zoom, disposition des ponts et changement de pont', async ({ page }) => {
    await page.goto('/module/explore');
    await expect(page.locator('.fp-plan g.fp-cabin').first()).toBeAttached();
    const button3d = page.getByRole('button', { name: /Vue 3D/ });
    test.skip(await button3d.isDisabled(), 'WebGL indisponible dans ce Chromium sans écran');
    await button3d.click();
    await expect(canvas(page)).toBeVisible();
    await settled(page);

    const azimuth = await num(page, 'data-camera-azimuth');
    await page.getByRole('button', { name: 'Pivoter vers la droite' }).click();
    await expect.poll(() => num(page, 'data-camera-azimuth')).not.toBeCloseTo(azimuth, 2);
    const turned = await num(page, 'data-camera-azimuth');
    expect(Math.abs(Math.atan2(Math.sin(turned - azimuth), Math.cos(turned - azimuth)))).toBeCloseTo(Math.PI / 8, 1);

    const distance = await num(page, 'data-camera-distance');
    await page.locator('.fp-3d').getByRole('button', { name: 'Zoom avant' }).click();
    await expect.poll(() => num(page, 'data-camera-distance')).toBeLessThan(distance * 0.9);

    await page.getByRole('button', { name: 'Éclatés' }).click();
    await expect(page.getByRole('button', { name: 'Éclatés' })).toHaveAttribute('aria-pressed', 'true');
    await settled(page);
    await page.getByRole('button', { name: 'Pont seul' }).click();
    await settled(page);
    await deckTab(page, 8).click();
    await expect(deckTab(page, 8)).toHaveAttribute('aria-pressed', 'true');
    await settled(page);
    await page.getByRole('button', { name: 'Recentrer' }).click();
    await settled(page);
    // Alternative textuelle toujours disponible.
    await expect(page.locator('details.fp-textalt')).toBeAttached();
  });

  test('repli 2D forcé (?webgl=off) : toutes les fonctions restent disponibles', async ({ page }) => {
    await openBooking(page, '?webgl=off');
    await expect(page.getByRole('button', { name: /Vue 3D/ })).toBeDisabled();
    await expect(page.getByText('Vue 3D indisponible sur cet appareil : le plan 2D offre toutes les fonctions.')).toBeVisible();
    await expect(page.locator('.fp-plan g.fp-cabin').first()).toBeAttached();
  });
});
