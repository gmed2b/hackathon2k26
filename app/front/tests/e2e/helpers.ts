import { expect, type FrameLocator, type Page } from '@playwright/test';

export const deckTab = (page: Page, n: number) =>
  page.getByRole('group', { name: 'Choisir un pont' }).getByRole('button', { name: new RegExp(`^Pont ${n}(,|$)`) });

export const planCabins = (page: Page) => page.locator('.fp-plan g.fp-cabin');
export const planCabin = (page: Page, numero: string) => page.locator(`.fp-plan g.fp-cabin[data-numero="${numero}"]`);

export const BOOKING_TITLE = /^(Choisissons vo(tre cabine|s cabines)|Choisir mon emplacement cabine)$/;

/** Ouvre le choix de cabine : l'accueil rappelle ce que la réservation dit déjà. */
export async function openWelcome(page: Page, query = '') {
  await page.goto(`/module/booking${query}`);
  await expect(page.getByRole('heading', { level: 1, name: BOOKING_TITLE })).toBeVisible();
  // Page autonome : bandeau « Votre réservation » en haut ; mode intégré : carte « Ce que nous savons déjà ».
  await expect(page.getByRole('heading', { level: 2, name: /^(Ce que nous savons déjà|Votre réservation)/ })).toBeVisible();
}

/** Ouvre le choix de cabine avec le conseiller (« Trouver ma cabine ») : il pose d'abord ses questions. */
export async function openAdvisor(page: Page, query = '') {
  await openWelcome(page, query);
  await page.getByRole('button', { name: /^Trouver ma cabine/ }).click();
  await expect(page.getByRole('region', { name: 'Votre conseiller cabine' })).toBeVisible();
}

/** Passe au choix libre sur le plan (« Ouvrir le plan » à l'accueil, « Je préfère choisir moi-même » chez le conseiller). */
export async function openManual(page: Page | FrameLocator) {
  await page.getByRole('button', { name: /^(Ouvrir le plan|Je préfère choisir moi-même sur le plan)/ }).click();
  await expect(page.locator('.fp-plan g.fp-cabin').first()).toBeAttached();
}

/** Ouvre le choix de cabine directement en mode plan. */
export async function openBooking(page: Page, query = '') {
  await openAdvisor(page, query);
  await openManual(page);
}

/** Déplie « Rechercher un numéro, filtrer ou voir la liste des cabines » (si besoin). */
export async function openList(page: Page | FrameLocator) {
  const more = page.locator('details.fp-more');
  if (!(await more.evaluate(d => (d as HTMLDetailsElement).open))) await more.locator('summary').click();
}

/** Ajoute une cabine par la liste (bouton « Ajouter la cabine … »). */
export async function addFromList(page: Page | FrameLocator, numero: string) {
  await openList(page);
  await page.getByRole('button', { name: `Ajouter la cabine ${numero} à la sélection` }).click();
}

/** Mode plan → écran de validation. */
export async function goToRecap(page: Page) {
  await page.getByRole('button', { name: /^Continuer/ }).click();
  await expect(page.getByRole('heading', { level: 2, name: /^(Vérifiez votre choix|C’est noté)/ })).toBeVisible();
}
