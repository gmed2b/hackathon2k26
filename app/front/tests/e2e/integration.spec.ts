import { expect, test } from '@playwright/test';
import { addFromList, goToRecap, openBooking, openManual, BOOKING_TITLE } from './helpers';

test.describe('Intégration et hors connexion', () => {
  test('mode intégré : ni en-tête ni pied de page du module', async ({ page }) => {
    await openBooking(page, '?embedded=true&reservationId=DEMO-PLAN-001');
    await expect(page.locator('.fp-root')).toHaveAttribute('data-embedded', 'true');
    await expect(page.getByRole('heading', { level: 1, name: 'Choisir mon emplacement cabine' })).toBeVisible();
    await expect(page.locator('.fp-header')).toHaveCount(0);
    await expect(page.locator('footer')).toHaveCount(0);
    await expect(page.getByRole('button', { name: /Annuler/ })).toBeVisible();
  });

  test('page hôte simulée : messages postMessage validés dans les deux sens', async ({ page }) => {
    await page.goto('/module/host-demo.html');
    const state = page.locator('#state');
    await expect(state).toContainText('Module prêt (booking)');
    const frame = page.frameLocator('#module');
    await openManual(frame);
    await addFromList(frame, '7141');
    await expect(state).toContainText('Sélection en cours : 7141 / 2');
    await page.locator('[data-command="host:set-reservation"]').click();
    await expect(frame.getByText('Réservation EXEMPLE-001')).toBeVisible();
  });

  test('hors connexion : application disponible, aucune confirmation', async ({ page, context }) => {
    await openBooking(page);
    await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
    await page.reload();
    await openManual(page);
    await context.setOffline(true);
    await page.reload();
    await expect(page.getByRole('heading', { level: 1, name: BOOKING_TITLE })).toBeVisible();
    // L'accueil et le conseiller marchent sans connexion ; le plan aussi.
    await page.getByRole('button', { name: /^Trouver ma cabine/ }).click();
    await expect(page.getByRole('region', { name: 'Votre conseiller cabine' })).toBeVisible();
    await openManual(page);
    await expect(page.locator('.fp-topbar').getByText('Hors connexion')).toBeVisible();
    await addFromList(page, '7140');
    await addFromList(page, '7141');
    // Hors connexion, la validation est désactivée et l'explication affichée.
    await goToRecap(page);
    await expect(page.getByRole('button', { name: 'Valider mes cabines' })).toBeDisabled();
    await expect(page.getByText('La confirmation est impossible hors connexion.').first()).toBeVisible();
    await expect(page.getByText('Choix enregistré — simulation')).toHaveCount(0);
    await context.setOffline(false);
  });
});
