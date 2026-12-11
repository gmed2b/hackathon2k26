import { expect, test } from '@playwright/test';
import { addFromList, advisorFab, advisorRegion, deckTab, goToRecap, openAdvisor, openBooking, openList, planCabin, planCabins } from './helpers';

test.describe('Choix de cabine (desktop)', () => {
  test('dès l’arrivée : « Choisissez votre cabine », le plan et le conseiller côte à côte, le conseiller se replie', async ({ page }) => {
    await openBooking(page);
    await expect(page.locator('.fp-plan')).toBeVisible();
    await expect(page.getByRole('button', { name: /^(Trouver ma cabine|Ouvrir le plan)/ })).toHaveCount(0);
    const steps = page.getByRole('navigation', { name: 'Étapes du choix de cabine' });
    await expect(steps.locator('[aria-current="step"]')).toContainText(/Vo(tre|s) cabines?/);
    // Le conseiller est ouvert d'emblée, sans prendre le focus ; plus de « Besoin d'aide ? » ni de « Me faire conseiller ».
    const advisor = advisorRegion(page);
    await expect(advisor).toBeVisible();
    await expect(advisorFab(page)).toHaveAttribute('aria-expanded', 'true');
    await expect(advisor).not.toContainText('mobilité réduite');
    await expect(page.getByRole('button', { name: /Besoin d’aide|Me faire conseiller/ })).toHaveCount(0);
    await expect(advisor.getByText('Pour commencer, quel type de cabine préférez-vous ?')).toBeVisible();
    // Avant la première réponse, le conseiller ne met encore aucune cabine en avant.
    await expect(page.locator('.fp-plan g.fp-cabin[data-state="recommended"]')).toHaveCount(0);
    // Deux colonnes : le plan à gauche (avec « Continuer »), le conseiller à droite, sous le bandeau ; rien ne se superpose.
    const box = async (selector: string) => (await page.locator(selector).first().boundingBox())!;
    const [stage, column, band, go] = [await box('.fp-stage'), await box('.fp-dock'), await box('.fp-stepband'), await box('.fp-selbar__go')];
    expect(stage.x + stage.width).toBeLessThanOrEqual(column.x);
    expect(go.x + go.width).toBeLessThanOrEqual(column.x);
    expect(band.y + band.height).toBeLessThanOrEqual(column.y);
    await advisor.getByRole('button', { name: /^Avec hublot/ }).click();
    await expect(advisor.getByText(/D’après votre réponse, je vous conseille/)).toBeVisible();
    // « Replier », dans l'en-tête : la colonne devient une poignée « Conseiller », le plan reprend la largeur.
    const collapse = advisor.getByRole('button', { name: 'Replier le conseiller' });
    await expect(collapse).toHaveAttribute('aria-expanded', 'true');
    await expect(collapse).toHaveAttribute('aria-controls', 'fp-advisor-dock');
    await collapse.click();
    await expect(advisor).toBeHidden();
    const handle = page.getByRole('button', { name: 'Ouvrir le conseiller' });
    await expect(handle).toBeFocused();
    await expect(handle).toHaveAttribute('aria-expanded', 'false');
    await expect(advisorFab(page)).toHaveAttribute('aria-expanded', 'false');
    await expect.poll(async () => (await box('.fp-stage')).width).toBeGreaterThan(stage.width + 250);
    // Changer de pont garde la colonne repliée.
    await deckTab(page, 11).click();
    await expect(advisor).toBeHidden();
    // La poignée la rouvre : la conversation est gardée, le focus va sur son titre.
    await handle.click();
    await expect(advisor).toBeVisible();
    await expect(advisor.getByRole('heading', { name: 'Votre conseiller cabine' })).toBeFocused();
    await expect(advisor.getByText(/D’après votre réponse, je vous conseille/)).toBeVisible();
    // Le bouton rond (en bas à droite) la replie et la rouvre aussi.
    await advisorFab(page).click();
    await expect(advisor).toBeHidden();
    await advisorFab(page).click();
    await expect(advisor).toBeVisible();
    await expect(advisor.getByRole('heading', { name: 'Votre conseiller cabine' })).toBeFocused();
    // Échap, le focus dans la colonne, la replie et rend le focus à la poignée.
    await page.keyboard.press('Escape');
    await expect(advisor).toBeHidden();
    await expect(handle).toBeFocused();
  });

  test('étapes : continuer vers le récapitulatif, revenir au plan', async ({ page }) => {
    await openBooking(page);
    const steps = page.getByRole('navigation', { name: 'Étapes du choix de cabine' });
    await addFromList(page, '7140');
    await addFromList(page, '7141');
    await goToRecap(page);
    await expect(page.getByRole('heading', { level: 1, name: 'Votre récapitulatif' })).toBeVisible();
    await expect(steps.locator('[aria-current="step"]')).toContainText('Récapitulatif');
    // Le récapitulatif de la réservation accompagne le choix.
    await expect(page.getByRole('heading', { name: /^Votre réservation/ })).toBeVisible();
    // Le conseiller sert au choix : il n'est plus affiché au récapitulatif.
    await expect(advisorFab(page)).toHaveCount(0);
    // Étape 1 dans la barre : retour au plan, la sélection est gardée.
    await steps.getByRole('button', { name: /Vos cabines/ }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Choisissez vos cabines' })).toBeVisible();
    await expect(page.locator('.fp-summary__count')).toHaveText('2 / 2 cabines');
    await page.getByRole('button', { name: /^Continuer/ }).click();
    await page.getByRole('button', { name: 'Valider mes cabines' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Bon voyage !' })).toBeVisible();
    await expect(steps.locator('[aria-current="step"]')).toContainText('Confirmation');
  });

  test('plan : seuls les ponts avec des cabines proposées, changement de pont', async ({ page }) => {
    await openBooking(page);
    await expect(page.getByRole('group', { name: 'Choisir un pont' }).getByRole('button')).toHaveCount(3);
    await expect(deckTab(page, 7)).toHaveAttribute('aria-pressed', 'true');
    await expect(planCabins(page)).toHaveCount(218);
    await deckTab(page, 8).click();
    await expect(planCabins(page)).toHaveCount(172);
    await deckTab(page, 11).click();
    await expect(planCabins(page)).toHaveCount(42);
    await expect(deckTab(page, 9)).toHaveCount(0);
  });

  test('recherche, sélection sur le plan et détail', async ({ page }) => {
    await openBooking(page);
    await openList(page);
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
    await openList(page);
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
    await goToRecap(page);
    await expect(page.locator('.fp-recap__cabin')).toHaveCount(2);
    await page.getByRole('button', { name: 'Valider mes cabines' }).click();
    await expect(page.getByText('Choix enregistré — simulation')).toBeVisible();
    await expect(page.getByText(/Aucune réservation Corsica Ferries n’a été modifiée/)).toBeVisible();
  });

  test('conflit HTTP 409 : disponibilités actualisées', async ({ page }) => {
    await openBooking(page, '?mock=conflit');
    await addFromList(page, '7140');
    await addFromList(page, '7141');
    await goToRecap(page);
    await page.getByRole('button', { name: 'Valider mes cabines' }).click();
    await expect(page.getByText(/7140 n’est plus disponible/).first()).toBeVisible();
    await expect(page.locator('.fp-summary__count')).toHaveText('1 / 2 cabines');
    // Retour au plan pour compléter : la cabine perdue y est marquée indisponible.
    await page.getByRole('button', { name: 'Compléter ma sélection' }).click();
    await expect(planCabin(page, '7140')).toHaveAttribute('data-state', 'unavailable');
  });

  test('réservation dont les cabines ne figurent pas sur les plans (EXEMPLE-001)', async ({ page }) => {
    await openBooking(page, '?reservationId=EXEMPLE-001');
    await expect(page.getByText('5 cabines hors des plans fournis')).toBeVisible();
    await expect(page.getByText(/9003 \(pont 9\)/)).toBeVisible();
  });

  test('conseiller : le plan suit chaque réponse, conseil expliqué, validation', async ({ page }) => {
    await openBooking(page);
    await openAdvisor(page);
    const advisor = advisorRegion(page);
    await expect(advisor.getByText('Question 1 sur 5')).toBeVisible();
    await advisor.getByRole('button', { name: /^Avec hublot/ }).click();

    // Dès la première réponse : le conseiller annonce sa proposition et le plan s'y déplace (★ + fiche).
    await expect(advisor.getByText(/D’après votre réponse, je vous conseille les cabines/).first()).toBeVisible();
    const pin = advisor.getByRole('region', { name: /^Cabines? / });
    await expect(pin).toContainText('Mon conseil pour l’instant');
    const advised = page.locator('.fp-plan g.fp-cabin[data-state="recommended"]');
    await expect(advised.first()).toBeAttached();
    const focused = page.locator('.fp-plan g.fp-cabin[data-focused="true"]');
    await expect(focused).toHaveAttribute('data-state', 'recommended');
    const numero = await focused.getAttribute('data-numero');
    const card = page.getByRole('region', { name: `Cabine ${numero}` });
    await expect(card.getByText('Conseillée', { exact: true })).toBeVisible();
    await expect(card.getByText(/^Conseillée avec la cabine/)).toBeVisible();
    await expect(card.getByText('Photo d’illustration du type de cabine')).toBeVisible();

    await advisor.getByRole('button', { name: /^Oui, côte à côte/ }).click();
    // Phrase libre : plusieurs réponses d'un coup, répétées par le conseiller.
    await advisor.getByLabel('Écrire au conseiller').fill('On voyage avec notre chien et j’ai le mal de mer');
    await advisor.getByRole('button', { name: 'Envoyer au conseiller' }).click();
    await expect(advisor.getByText('J’ai compris : sensible au mal de mer, animal en cabine.')).toBeVisible();
    // Avec le mal de mer, le conseil dit pourquoi cet emplacement, sans rien promettre.
    await expect(advisor.getByText(/tangage et le roulis|Côté mal de mer/).last()).toBeVisible();
    await advisor.getByRole('button', { name: /^Non, c’est tout/ }).click();

    // Toutes les réponses données : conseil final, raisons en clair, autres possibilités à un clic.
    await expect(pin).toContainText('Mon conseil');
    await expect(pin).not.toContainText('pour l’instant');
    await pin.getByText('Pourquoi ce choix').click();
    await expect(pin.getByText('Type de cabine')).toBeVisible();
    await expect(advised.first()).toBeAttached();
    await pin.getByRole('button', { name: 'Choisir ces cabines' }).click();

    await expect(page.getByRole('heading', { name: 'Vérifiez votre choix' })).toBeVisible();
    await expect(page.locator('.fp-summary__count')).toHaveText('2 / 2 cabines');
    await page.getByRole('button', { name: 'Valider mes cabines' }).click();
    await expect(page.getByText('Choix enregistré — simulation')).toBeVisible();
  });

  test('conseiller : recommencer les questions', async ({ page }) => {
    await openBooking(page);
    await openAdvisor(page);
    const advisor = advisorRegion(page);
    await advisor.getByLabel('Écrire au conseiller').fill('Sans hublot et pas de mal de mer');
    await advisor.getByRole('button', { name: 'Envoyer au conseiller' }).click();
    await expect(advisor.getByText('J’ai compris : sans hublot, pas de mal de mer.')).toBeVisible();
    // Les questions restantes sont posées une à une, le plan montre déjà le conseil.
    await expect(advisor.getByText('Question 3 sur 5')).toBeVisible();
    await expect(page.locator('.fp-plan g.fp-cabin[data-state="recommended"]').first()).toBeAttached();
    await advisor.getByRole('button', { name: 'Recommencer les questions' }).click();
    await expect(advisor.getByText('Question 1 sur 5')).toBeVisible();
    await expect(page.locator('.fp-plan g.fp-cabin[data-state="recommended"]')).toHaveCount(0);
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
    // Au changement d'écran, le focus va sur le titre du nouvel écran.
    await addFromList(page, '7140');
    await page.getByRole('button', { name: /^Continuer/ }).focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('heading', { level: 2, name: 'Vérifiez votre choix' })).toBeFocused();
  });
});

test.describe('Choix de cabine : le navire vient de la réservation', () => {
  test('réservation sur la fac de la démonstration (DEMO-FAC-001) : étages, plan 2D seul, validation', async ({ page }) => {
    await openBooking(page, '?reservationId=DEMO-FAC-001');
    const tabs = page.getByRole('group', { name: 'Choisir un pont' }).getByRole('button');
    await expect(tabs).toHaveText([/^2e étage/, /^1er étage/]);
    await expect(page.locator('.fp-plan__svg')).toHaveAttribute('data-navire', 'FAC');
    // Pas de maquette 3D pour ce bâtiment : pas de bouton, une phrase le dit.
    await expect(page.getByRole('button', { name: /Vue 3D/ })).toHaveCount(0);
    await expect(page.getByText('Pas de maquette 3D pour ce bâtiment : le plan 2D offre toutes les fonctions.')).toBeVisible();
    await expect(page.locator('.fp-stage__dir')).toContainText('Est');
    // La cabine 8014 est attribuée par défaut ; on la retire pour prendre la 7213, au 1er étage.
    await expect(planCabin(page, '8014')).toHaveAttribute('data-state', 'selected');
    await page.getByRole('button', { name: 'Retirer la cabine 8014' }).click();
    await tabs.filter({ hasText: '1er étage' }).click();
    await expect(planCabins(page)).toHaveCount(1);
    await planCabin(page, '7213').click();
    await page.getByRole('button', { name: 'Choisir cette cabine' }).click();
    await expect(planCabin(page, '7213')).toHaveAttribute('data-state', 'selected');
    await goToRecap(page);
    await page.getByRole('button', { name: 'Valider mes cabines' }).click();
    await expect(page.getByRole('heading', { level: 2, name: /^C’est noté/ })).toBeVisible();
  });

  test('réservation enregistrée du back sur le Mega Serena (FAMILLE-001)', async ({ page }) => {
    await openBooking(page, '?reservationId=FAMILLE-001');
    await expect(page.locator('.fp-plan__svg')).toHaveAttribute('data-navire', 'MSE');
    await expect(planCabin(page, '8466')).toHaveAttribute('data-state', 'selected');
  });
});

test.describe('Choix de cabine (mobile 390×844)', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('fiche en panneau, barre de validation', async ({ page }) => {
    await openBooking(page);
    const bar = page.getByRole('region', { name: 'Votre sélection' });
    await expect(bar).toContainText('0 / 2 cabines');
    await openList(page);
    await page.getByRole('button', { name: /^Cabine 7141, pont 7/ }).click();
    const sheet = page.getByRole('dialog', { name: 'Cabine 7141' });
    await expect(sheet).toBeVisible();
    await sheet.getByRole('button', { name: 'Choisir cette cabine' }).click();
    await page.keyboard.press('Escape');
    await expect(sheet).toBeHidden();
    await expect(bar).toContainText('1 / 2 cabines');
    await expect(bar.getByRole('button', { name: /^Continuer/ })).toBeDisabled();
  });
});
