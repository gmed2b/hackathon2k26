import { expect, test } from '@playwright/test';
import { addFromList, openBooking } from './helpers';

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
    await frame.getByRole('button', { name: 'Ajouter la cabine 7141 à la sélection' }).click();
    await expect(state).toContainText('Sélection en cours : 7141 / 2');
    await page.locator('[data-command="host:set-reservation"]').click();
    await expect(frame.getByText('Réservation EXEMPLE-001')).toBeVisible();
  });

  test('hors connexion : application disponible, aucune confirmation', async ({ page, context }) => {
    await openBooking(page);
    await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
    await page.reload();
    await expect(page.locator('.fp-plan g.fp-cabin').first()).toBeAttached();
    await context.setOffline(true);
    await page.reload();
    await expect(page.getByRole('heading', { level: 1, name: 'Choisissez vos cabines' })).toBeVisible();
    await expect(page.locator('.fp-plan g.fp-cabin').first()).toBeAttached();
    await expect(page.locator('.fp-header').getByText('Hors connexion')).toBeVisible();
    await addFromList(page, '7140');
    await addFromList(page, '7141');
    // Hors connexion, la validation est désactivée et l'explication affichée.
    await expect(page.getByRole('button', { name: 'Valider mes cabines' })).toBeDisabled();
    await expect(page.getByText('La confirmation est impossible hors connexion.').first()).toBeVisible();
    await expect(page.getByText('Choix enregistré — simulation')).toHaveCount(0);
    await context.setOffline(false);
  });
});
