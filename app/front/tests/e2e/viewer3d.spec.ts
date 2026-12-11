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
  test('choix de cabine : maquette 3D sur la mer, préréglages de caméra, et passage 3D ↔ 2D par la tranche du pont', async ({ page }) => {
    // Rendu logiciel (SwiftShader) et trois navigateurs en parallèle : la maquette et ses passages sont lents ici.
    test.slow();
    await openBooking(page);
    const button3d = page.getByRole('button', { name: /Vue 3D/ });
    test.skip(await button3d.isDisabled(), 'WebGL indisponible dans ce Chromium sans écran');
    const stage = page.locator('.fp-stage');
    await button3d.click();
    await expect(model(page).locator('canvas')).toBeVisible();
    // Le plan monte dans le navire puis la maquette est seule à l'écran (le plan 2D reste monté, caché).
    await expect(stage).toHaveAttribute('data-visual', 'navire', { timeout: 30_000 });
    await expect(model(page).locator('.a3d-chargement')).toHaveCount(0);
    await expect(page.locator('.fp-maquette__plan')).toHaveAttribute('data-visible', 'false');
    await expect(model(page).getByRole('button', { name: /^Dolce Vita, pont 9/ })).toBeAttached();
    await expect(page.getByText(/emplacements des cabines et des lieux approximatifs/)).toBeVisible();

    // Préréglages de caméra et ponts écartés, posés sur la scène.
    const reglages = page.getByRole('toolbar', { name: 'Réglages de la vue 3D' });
    for (const nom of ['Profil', 'Dessus', 'Trois quarts']) {
      await reglages.getByRole('button', { name: nom, exact: true }).click();
      await expect(reglages.getByRole('button', { name: nom, exact: true })).toHaveAttribute('aria-pressed', 'true');
    }
    const ecartes = reglages.getByRole('button', { name: 'Ponts écartés', exact: true });
    await ecartes.click();
    await expect(ecartes).toHaveAttribute('aria-pressed', 'true');
    await ecartes.click();
    await expect(ecartes).toHaveAttribute('aria-pressed', 'false');

    // Choisir un pont depuis la 3D : sa tranche sort du navire et se pose comme le plan 2D, qui prend le relais.
    await deckTab(page, 8).click();
    await expect(deckTab(page, 8)).toHaveAttribute('aria-pressed', 'true');
    await expect(stage).toHaveAttribute('data-visual', 'plan', { timeout: 15_000 });
    await expect(page.getByRole('button', { name: /Plan 2D/ })).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('.fp-maquette__plan')).toHaveAttribute('data-visible', 'true');
    await expect(page.locator('.fp-maquette__navire')).toHaveAttribute('data-visible', 'false');
    await expect(page.locator('.fp-plan__svg')).toHaveAttribute('data-pont', /.+/);

    // Et le chemin inverse, interrompu en route puis repris : on finit bien sur la maquette.
    await button3d.click();
    await expect(stage).toHaveAttribute('data-visual', 'vers-navire');
    await page.getByRole('button', { name: /Plan 2D/ }).click();
    await button3d.click();
    await expect(stage).toHaveAttribute('data-visual', 'navire', { timeout: 15_000 });
    await expect(page.locator('details.fp-textalt')).toBeAttached();
  });

  test('choix de cabine : mouvements réduits, le passage 3D ↔ 2D est immédiat', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openBooking(page);
    const button3d = page.getByRole('button', { name: /Vue 3D/ });
    test.skip(await button3d.isDisabled(), 'WebGL indisponible dans ce Chromium sans écran');
    const stage = page.locator('.fp-stage');
    await button3d.click();
    await expect(stage).toHaveAttribute('data-visual', 'navire', { timeout: 30_000 });
    await page.getByRole('button', { name: /Plan 2D/ }).click();
    await expect(stage).toHaveAttribute('data-visual', 'plan', { timeout: 1_500 });
    await button3d.click();
    await expect(stage).toHaveAttribute('data-visual', 'navire', { timeout: 1_500 });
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
