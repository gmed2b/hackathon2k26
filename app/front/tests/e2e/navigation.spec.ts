import { expect, test } from '@playwright/test';

test.describe('Exploration et navigation', () => {
  test('exploration : annuaire des services sans emplacement inventé', async ({ page }) => {
    await page.goto('/module/explore');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await page.getByRole('button', { name: /Wellness SPA/ }).first().click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toContainText('Emplacement précis sur le pont : non fourni');
    await expect(dialog).toContainText('Pont 9');
  });

  test('repérage : position et destination, aucun tracé fictif', async ({ page }) => {
    await page.goto('/module/navigation?at=cabin:7141&to=cabin:8209');
    await expect(page.getByText('Itinéraire pas à pas indisponible')).toBeVisible();
    const facts = page.locator('ol.fp-facts');
    await expect(facts).toContainText('Vous êtes près de la cabine 7141, pont 7');
    await expect(facts).toContainText('Montez de 1 pont');
    await expect(page.locator('.fp-plan .fp-mark')).toHaveCount(1);
  });

  test('mode PMR : accessibilité jamais affirmée sans données', async ({ page }) => {
    await page.goto('/module/navigation?at=cabin:7141&to=service:wellness-spa');
    await page.getByLabel(/Itinéraire sans marche \(PMR\)/).check();
    await expect(page.getByText('Accessibilité non garantie')).toBeVisible();
    await expect(page.getByText(/Toilettes accessibles signalées aux ponts 10, 9, 7/)).toBeVisible();
  });
});
