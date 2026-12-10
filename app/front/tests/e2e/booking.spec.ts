import { expect, test } from '@playwright/test';
import { addFromList, deckTab, openBooking, planCabin, planCabins } from './helpers';

test.describe('Choix de cabine (desktop)', () => {
  test('chargement du plan et changement de pont', async ({ page }) => {
    await openBooking(page);
    await expect(deckTab(page, 7)).toHaveAttribute('aria-pressed', 'true');
    await expect(planCabins(page)).toHaveCount(218);
    await deckTab(page, 8).click();
    await expect(planCabins(page)).toHaveCount(172);
    await deckTab(page, 11).click();
    await expect(planCabins(page)).toHaveCount(42);
    await deckTab(page, 9).click();
    await expect(page.getByRole('heading', { name: 'Pont 9 · plan non fourni' })).toBeVisible();
    await expect(planCabins(page)).toHaveCount(0);
  });

  test('recherche, sélection sur le plan et détail', async ({ page }) => {
    await openBooking(page);
    await page.getByLabel('Rechercher une cabine').fill('7141');
    await page.getByRole('button', { name: 'Localiser la cabine' }).click();
    await expect(page.getByText('Cabine 7141 : pont 7, affichée sur le plan.')).toBeVisible();
    await expect(planCabin(page, '7141')).toHaveAttribute('data-focused', 'true');
    await expect(page.getByRole('heading', { name: 'Cabine 7141', level: 3 })).toBeVisible();
    await planCabin(page, '7141').click();
    await page.getByRole('button', { name: 'Choisir cette cabine' }).click();
    await expect(page.locator('.fp-summary__count')).toHaveText('1 / 2 cabines');
    await expect(planCabin(page, '7141')).toHaveAttribute('data-state', 'selected');
    await expect(planCabin(page, '7141')).toHaveAttribute('aria-pressed', 'true');
  });

  test('zoom du plan 2D', async ({ page }) => {
    await openBooking(page);
    const content = page.locator('.react-transform-component');
    const before = await content.evaluate(el => getComputedStyle(el).transform);
    await page.locator('.fp-plan').getByRole('button', { name: 'Zoom avant' }).click();
    await expect.poll(() => content.evaluate(el => getComputedStyle(el).transform)).not.toBe(before);
    await page.getByRole('button', { name: 'Voir tout le pont' }).click();
    await expect.poll(() => content.evaluate(el => new DOMMatrix(getComputedStyle(el).transform).a)).toBeCloseTo(1, 2);
  });

  test('limite de sélection', async ({ page }) => {
    await openBooking(page);
    await addFromList(page, '7140');
    await addFromList(page, '7141');
    await addFromList(page, '7127');
    await expect(page.getByText('Vous avez déjà choisi 2 cabines.')).toBeVisible();
    await expect(page.locator('.fp-summary__count')).toHaveText('2 / 2 cabines');
  });

  test('filtres et estompage des cabines non proposées', async ({ page }) => {
    await openBooking(page);
    const count = page.locator('#fp-list-title + span');
    const total = await count.textContent();
    await page.getByLabel(/Animaux acceptés/).check();
    await expect(count).not.toHaveText(total ?? '');
    const cards = page.locator('.fp-cabin-card');
    const n = await cards.count();
    expect(n).toBeGreaterThan(0);
    await page.getByLabel(/Estomper les cabines non proposées/).check();
    await expect(page.locator('.fp-plan g.fp-cabin[data-dim="true"]').first()).toBeAttached();
    await page.getByRole('button', { name: 'Réinitialiser les filtres' }).click();
    await expect(count).toHaveText(total ?? '');
  });

  test('confirmation simulée, jamais présentée comme réelle', async ({ page }) => {
    await openBooking(page);
    await addFromList(page, '7140');
    await addFromList(page, '7141');
    await page.getByRole('button', { name: 'Valider mes cabines' }).click();
    await expect(page.getByText('Choix enregistré — simulation')).toBeVisible();
    await expect(page.getByText(/Aucune réservation Corsica Ferries n’a été modifiée/)).toBeVisible();
  });

  test('conflit HTTP 409 : disponibilités actualisées', async ({ page }) => {
    await openBooking(page, '?mock=conflit');
    await addFromList(page, '7140');
    await addFromList(page, '7141');
    await page.getByRole('button', { name: 'Valider mes cabines' }).click();
    await expect(page.getByText(/7140 n’est plus disponible/).first()).toBeVisible();
    await expect(page.locator('.fp-summary__count')).toHaveText('1 / 2 cabines');
    await expect(planCabin(page, '7140')).toHaveAttribute('data-state', 'unavailable');
  });

  test('réservation dont les cabines ne figurent pas sur les plans (EXEMPLE-001)', async ({ page }) => {
    await page.goto('/module/booking?reservationId=EXEMPLE-001');
    await expect(page.getByText('5 cabines hors des plans fournis')).toBeVisible();
    await expect(page.getByText(/9003 \(pont 9\)/)).toBeVisible();
  });

  test('navigation au clavier : lien d’évitement et cabines du plan', async ({ page }) => {
    await openBooking(page);
    await page.keyboard.press('Tab');
    await expect(page.getByRole('link', { name: 'Aller au contenu' })).toBeFocused();
    const first = page.locator('.fp-plan g.fp-cabin[tabindex="0"]').first();
    const numero = await first.getAttribute('data-numero');
    await first.focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('heading', { name: `Cabine ${numero}`, level: 3 })).toBeVisible();
    await page.getByRole('button', { name: 'Choisir cette cabine' }).focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('.fp-summary__count')).toHaveText('1 / 2 cabines');
  });
});

test.describe('Choix de cabine (mobile 390×844)', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('fiche en panneau, barre de validation', async ({ page }) => {
    await openBooking(page);
    const bar = page.getByRole('region', { name: 'Sélection et validation' });
    await expect(bar).toContainText('0 / 2 cabines');
    await page.getByRole('button', { name: /^Cabine 7141, pont 7/ }).click();
    const sheet = page.getByRole('dialog', { name: 'Cabine 7141' });
    await expect(sheet).toBeVisible();
    await sheet.getByRole('button', { name: 'Choisir cette cabine' }).click();
    await page.keyboard.press('Escape');
    await expect(sheet).toBeHidden();
    await expect(bar).toContainText('1 / 2 cabines');
    await expect(bar.getByRole('button', { name: 'Valider' })).toBeDisabled();
  });
});
