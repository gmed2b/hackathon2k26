/**
 * Tests du guidage : `npx --yes tsx --test src/navigation/tests/*.test.ts` (depuis app/mobile).
 * Parcours de démo dans le bâtiment de la fac : garage (hall) → cabine (salle nord-ouest du R+1) → restaurant (amphi) → voiture.
 */
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import paquet from '../../donnees/paquet-demo.json';
import { validerParRepere, ecouterReperes } from '../bus';
import { arrondirDistance, genererConsignes, type Consignes } from '../consignes';
import { lePlusProche, resoudre } from '../destinations';
import { calculerItineraire, type Itineraire } from '../itineraire';
import type { Plan } from '../modele';
import { chargerPlanCf, type FichierCfPlan } from '../plan-cf';
import { adapterGrapheNavire, type GrapheNavire } from '../plan-navire';
import { etapePourRepere, suivre } from '../progression';
import { positionSimulee } from '../simulation';
import fac from '../plans/fac-demo.json';

const AFFICHER = process.env.CONSIGNES === '1';

const planFac = chargerPlanCf(fac as unknown as FichierCfPlan);
const navire = (paquet as unknown as { navire: { graphe: GrapheNavire; cabines: never[]; lieux: { id: string; nom: string; type: string | null }[] } }).navire;
const planNavire = adapterGrapheNavire(navire.graphe, { cabines: navire.cabines, lieux: navire.lieux });

function trajet(plan: Plan, depuis: string, vers: string, pmr = false): { it: Itineraire; c: Consignes; nom: string } {
  const d = resoudre(plan, depuis, { cabine: '7243', garageVoiture: '3A-3B', lieuxNavire: navire.lieux })[0];
  const candidats = resoudre(plan, vers, { cabine: '7243', garageVoiture: '3A-3B', lieuxNavire: navire.lieux });
  const a = candidats.length > 1 ? lePlusProche(plan, d.noeud, candidats, pmr)! : candidats[0];
  assert.ok(d, `départ introuvable : ${depuis}`);
  assert.ok(a, `destination introuvable : ${vers}`);
  const it = calculerItineraire(plan, d.noeud, a.noeud, { pmr });
  assert.ok(it, `pas d'itinéraire ${depuis} → ${vers}`);
  const c = genererConsignes(plan, it, { nomDestination: a.nom, nomDepart: d.nom });
  if (AFFICHER) {
    console.log(`\n### ${d.nom} → ${a.nom}${pmr ? ' (PMR)' : ''} : ${c.resume}`);
    for (const e of c.etapes) console.log(`${e.index + 1}. ${e.texte}${e.detail ? ` — ${e.detail}` : ''}`);
  }
  return { it, c, nom: a.nom };
}

const modes = (it: Itineraire) => it.troncons.map((t) => t.mode);
const textes = (c: Consignes) => c.etapes.map((e) => e.texte).join(' | ');

describe('plans', () => {
  test('la fac se charge au format cf-plan/2', () => {
    assert.equal(planFac.niveaux.map((n) => n.court).join(','), 'RDC,R+1,R+2');
    assert.ok(planFac.noeuds.has('rdc-entree'));
    assert.ok(planFac.portes.length > 30);
    assert.ok(planFac.murs.length > 100);
  });
  test('le graphe du navire est converti en mètres', () => {
    assert.ok(planNavire.noeuds.has('cabine:7243'));
    const n = planNavire.noeuds.get('cabine:7243')!;
    assert.equal(n.niveau, '7');
    assert.ok(n.x < 10, 'coordonnées divisées par unitesParMetre');
    assert.ok(planNavire.portes.some((p) => p.id === 'porte-cabine:7243'));
  });
});

describe('parcours de démo à la fac', () => {
  test('garage → cabine : escalier en colimaçon, porte comptée', () => {
    const { it, c } = trajet(planFac, 'voiture', 'cabine');
    assert.equal(it.cible.niveau, 'R1');
    assert.ok(modes(it).includes('escalier'), 'sans PMR, l’escalier proche l’emporte');
    assert.equal(it.porteCible?.porte.id, 'r1-p-salle-1');
    assert.match(textes(c), /Montez l’escalier en colimaçon jusqu’au R\+1/);
    assert.match(textes(c), /Cabine 7213 : 1re porte à droite/);
    assert.equal(c.etapes[c.etapes.length - 1].texte, 'Vous y êtes');
    assert.match(c.resume, /^Environ \d+ min · \d+ m$/);
  });

  test('garage → cabine en PMR : ascenseur seulement, aucune marche', () => {
    const { it, c } = trajet(planFac, 'voiture', 'cabine', true);
    assert.ok(!modes(it).includes('escalier'));
    assert.ok(modes(it).includes('ascenseur'));
    assert.match(textes(c), /Prenez l’ascenseur jusqu’au R\+1/);
  });

  test('cabine → restaurant (amphithéâtre du RDC)', () => {
    const { it, c } = trajet(planFac, 'cabine', 'lieu:dolce-vita');
    assert.equal(it.cible.niveau, 'RDC');
    assert.ok(it.noeuds.includes('rdc-amphi'));
    assert.match(textes(c), /Descendez/);
    assert.match(c.etapes[c.etapes.length - 1].detail ?? '', /Dolce Vita/);
  });

  test('restaurant → voiture : même niveau, pas de changement d’étage', () => {
    const { it, c } = trajet(planFac, 'lieu:lieu-rdc-amphi', 'voiture');
    assert.ok(modes(it).every((m) => m === 'marche'));
    assert.equal(it.porteCible, null, 'le hall est un espace ouvert : on arrive au point, pas à une porte');
    assert.equal(c.etapes[c.etapes.length - 1].detail, 'Votre voiture');
  });

  test('les étapes avancent et chaque texte reste court', () => {
    for (const [a, b, pmr] of [['voiture', 'cabine', false], ['cabine', 'lieu:dolce-vita', true]] as const) {
      const { c } = trajet(planFac, a, b, pmr);
      for (let i = 1; i < c.etapes.length; i++) assert.ok(c.etapes[i].debut >= c.etapes[i - 1].debut);
      for (const e of c.etapes) assert.ok(e.texte.length <= 60, `trop long : ${e.texte}`);
    }
  });
});

describe('navire', () => {
  test('garage 3A-3B → cabine 7243 : escalier bleu (hippocampe)', () => {
    const { it, c } = trajet(planNavire, 'voiture', 'cabine');
    assert.equal(it.cible.niveau, '7');
    assert.match(textes(c), /escalier bleu \(hippocampe\)/);
    assert.ok(c.etapes.some((e) => e.type === 'porte'));
  });
  test('en PMR : ascenseur, aucune arête avec marche', () => {
    const { it } = trajet(planNavire, 'voiture', 'cabine', true);
    assert.ok(!modes(it).includes('escalier'));
    assert.ok(it.troncons.every((t) => planNavire.voisins.get(t.de.id)!.some((v) => v.vers === t.a.id && v.arete.sansMarche)));
  });
  test('toilettes les plus proches de la cabine', () => {
    const { it } = trajet(planNavire, 'cabine', 'type:toilettes');
    assert.match(it.arrivee, /^lieu:toilettes/);
  });
});

describe('progression', () => {
  const { it, c, nom } = trajet(planFac, 'voiture', 'cabine');
  const pc = it.porteCible!;

  test('au départ : première étape', () => {
    const s = suivre(it, c, positionSimulee(it, 0));
    assert.equal(s.etat, 'en-route');
    assert.equal(s.etape, 0);
  });

  test('la simulation parcourt toutes les étapes dans l’ordre et arrive', () => {
    let etat = { abscisse: 0, etape: 0 };
    const vues: number[] = [];
    let fin = null;
    for (let s = 0; s <= it.longueur + 0.01; s += 0.5) {
      const r = suivre(it, c, positionSimulee(it, s), etat);
      assert.ok(r.etape >= etat.etape, `recul d'étape à s=${s}`);
      etat = { abscisse: r.abscisse, etape: r.etape };
      if (vues[vues.length - 1] !== r.etape) vues.push(r.etape);
      fin = r;
    }
    assert.equal(fin!.etat, 'arrive');
    assert.equal(fin!.etape, c.etapes.length - 1);
    assert.ok(vues.length >= c.etapes.length - 2, `étapes vues : ${vues.join(',')}`);
  });

  test('« Arrivé » à 1,5 m de la porte, pas si l’incertitude est trop grande', () => {
    const p = { x: pc.exterieur.x, y: pc.exterieur.y, niveau: 'R1' };
    assert.equal(suivre(it, c, { ...p, incertitude: 0.8 }).etat, 'arrive');
    const flou = suivre(it, c, { ...p, incertitude: 6 });
    assert.notEqual(flou.etat, 'arrive');
    assert.match(flou.message ?? '', /approchez|porte/);
  });

  test('côté de la porte selon le cap', () => {
    // 3 m avant la porte, dans le couloir, en marchant vers l'ouest (cap π) : la salle est au nord, donc à droite.
    const p = positionSimulee(it, it.longueur - 3);
    const ouest = suivre(it, c, { ...p, cap: Math.PI, incertitude: 0.5 }, { abscisse: it.longueur - 4, etape: c.etapes.length - 3 });
    assert.equal(ouest.cotePorte, 'droite');
    assert.match(ouest.message ?? '', /à votre droite/);
    const est = suivre(it, c, { ...p, cap: 0, incertitude: 0.5 }, { abscisse: it.longueur - 4, etape: c.etapes.length - 3 });
    assert.equal(est.cotePorte, 'gauche');
    const face = suivre(it, c, { ...p, cap: Math.atan2(pc.normale.y, pc.normale.x) });
    assert.equal(face.cotePorte, 'devant');
  });

  test('dépassé de plus de 3 m : demi-tour', () => {
    // 5 m plus loin dans le couloir, vers l'ouest, après la porte.
    const fin = pc.exterieur;
    const r = suivre(it, c, { x: fin.x - 5, y: fin.y + 0.9, niveau: 'R1', cap: Math.PI, incertitude: 0.5 }, { abscisse: it.longueur - 1, etape: c.etapes.length - 2 });
    assert.equal(r.etat, 'depasse');
    assert.match(r.message ?? '', new RegExp(`Vous avez dépassé ${nom}. Faites demi-tour`));
  });

  test('écart de plus de 5 m : recalcul', () => {
    const p = positionSimulee(it, 4);
    const r = suivre(it, c, { ...p, x: p.x + 8, incertitude: 1 });
    assert.equal(r.recalculer, true);
    assert.equal(r.etat, 'hors-itineraire');
  });

  test('un QR au palier valide l’étape d’escalier', () => {
    const iEsc = c.etapes.findIndex((e) => e.type === 'escalier');
    const enBas = etapePourRepere(planFac, it, c, 'QR-RDC-ESC-B');
    assert.equal(enBas?.etape, iEsc, 'au pied de l’escalier : l’étape devient « Montez »');
    const enHaut = etapePourRepere(planFac, it, c, 'QR-R1-ESC-B');
    assert.equal(enHaut?.etape, iEsc + 1, 'en haut : l’étape suivante');
  });

  test('validerParRepere prévient l’écran abonné', () => {
    const recus: string[] = [];
    const fin = ecouterReperes((id) => (recus.push(id), true));
    assert.equal(validerParRepere('QR-R1-ESC-B'), true);
    fin();
    assert.equal(validerParRepere('QR-R1-ESC-B'), false);
    assert.deepEqual(recus, ['QR-R1-ESC-B']);
  });
});

test('arrondi des distances', () => {
  assert.deepEqual([0.4, 3.4, 12, 13, 47, 54, 128].map(arrondirDistance), [1, 3, 10, 15, 45, 50, 130]);
});
