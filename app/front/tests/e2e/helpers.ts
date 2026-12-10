import { expect, type Page } from '@playwright/test';

export const deckTab = (page: Page, n: number) =>
  page.getByRole('group', { name: 'Choisir un pont' }).getByRole('button', { name: new RegExp(`^Pont ${n}(,|$)`) });

export const planCabins = (page: Page) => page.locator('.fp-plan g.fp-cabin');
export const planCabin = (page: Page, numero: string) => page.locator(`.fp-plan g.fp-cabin[data-numero="${numero}"]`);

/** Ouvre le choix de cabine et attend que le plan soit composé. */
export async function openBooking(page: Page, query = '') {
  await page.goto(`/module/booking${query}`);
  await expect(page.getByRole('heading', { level: 1, name: /^(Choisissez vos cabines|Choisir mon emplacement cabine)$/ })).toBeVisible();
  await expect(planCabins(page).first()).toBeAttached();
}

/** Ajoute une cabine par la liste (bouton « Ajouter la cabine … »). */
export async function addFromList(page: Page, numero: string) {
  await page.getByRole('button', { name: `Ajouter la cabine ${numero} à la sélection` }).click();
}
