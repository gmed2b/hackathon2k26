import { expect, type FrameLocator, type Page } from '@playwright/test';

export const deckTab = (page: Page, n: number) =>
  page.getByRole('group', { name: 'Choisir un pont' }).getByRole('button', { name: new RegExp(`^Pont ${n}(,|$)`) });

export const planCabins = (page: Page) => page.locator('.fp-plan g.fp-cabin');
export const planCabin = (page: Page, numero: string) => page.locator(`.fp-plan g.fp-cabin[data-numero="${numero}"]`);

export const BOOKING_TITLE = /^(Choisissez vo(tre cabine|s cabines)|Choisir mon emplacement cabine)$/;

export const advisorRegion = (page: Page | FrameLocator) => page.getByRole('region', { name: 'Votre conseiller cabine' });

/**
 * Ouvre le choix de cabine. Page autonome : étape 1 « Choisissez votre cabine », le plan en grand,
 * le conseiller ouvert d'emblée dans sa colonne à droite (voir openAdvisor). Intégré : plan et conseiller côte à côte.
 */
export async function openBooking(page: Page, query = '') {
  await page.goto(`/module/booking${query}`);
  await expect(page.getByRole('heading', { level: 1, name: BOOKING_TITLE })).toBeVisible();
  await expect(page.locator('.fp-plan g.fp-cabin').first()).toBeAttached();
}

/** Page autonome : le bouton rond du conseiller (en bas à droite) le replie et le rouvre. */
export const advisorFab = (page: Page) => page.getByRole('button', { name: /^(Ouvrir|Replier) votre conseiller cabine$/ });

/** Page autonome : s'assure que la colonne du conseiller est dépliée (elle l'est d'emblée). */
export async function openAdvisor(page: Page) {
  if ((await advisorFab(page).getAttribute('aria-expanded')) !== 'true') await advisorFab(page).click();
  await expect(advisorRegion(page)).toBeVisible();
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

/** Choix → écran de validation (bouton « Continuer » de la barre de sélection). */
export async function goToRecap(page: Page) {
  await page.getByRole('button', { name: /^Continuer/ }).click();
  await expect(page.getByRole('heading', { level: 2, name: /^(Vérifiez votre choix|C’est noté)/ })).toBeVisible();
}
