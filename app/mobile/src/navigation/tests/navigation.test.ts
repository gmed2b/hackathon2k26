/**
 * Tests du guidage : `npx --yes tsx --test src/navigation/tests/*.test.ts` (depuis app/mobile).
 *
 * Données : les paquets embarqués dans l'app (src/donnees/embarque), tels que le back les publie
 * (`GET /flotte/{code}/paquet`, `GET /reservation/{id}/paquet`). Démo dans le bâtiment de la fac, au R+1 seul :
 * Garage 3A (sortie de l'ascenseur) → cabine 8014 (porte de l'escalier A) et cabine 7213 (salle de cours, juste à
 * côté). Les trajets entre étages partent du hall du rez-de-chaussée (QR de l'entrée), à pied puis en PMR.
 * `CONSIGNES=1` affiche les consignes générées.
 */
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import paquetFac from '../../donnees/embarque/navire-FAC.json';
import paquetMse from '../../donnees/embarque/navire-MSE.json';
import resaFac from '../../donnees/embarque/reservation-DEMO-FAC-001.json';
import resaFamille from '../../donnees/embarque/reservation-FAMILLE-001.json';
import { adapterPaquetNavire, exporterPlanLocalisation, numerosDesPortes, trouverRepere } from '../adaptateur';
import { validerParRepere, ecouterReperes } from '../bus';
import type { PaquetNavire } from '../cf-navire';
import { arrondirDistance, genererConsignes, type Consignes } from '../consignes';
import { lePlusProche, resoudre } from '../destinations';
import { calculerItineraire, distancesDepuis, type Itineraire } from '../itineraire';
import type { Plan } from '../modele';
import { etapePourRepere, restant, suivre } from '../progression';
import { positionSimulee } from '../simulation';

const AFFICHER = process.env.CONSIGNES === '1';

const fac = adapterPaquetNavire(paquetFac as unknown as PaquetNavire);
const mse = adapterPaquetNavire(paquetMse as unknown as PaquetNavire);

function trajet(plan: Plan, depuis: string, vers: string, pmr = false, cabine = '7213') {
  const ctx = { cabine, garageVoiture: '3A-3B' };
  const d = resoudre(plan, depuis, ctx)[0];
  assert.ok(d, `départ introuvable : ${depuis}`);
  const a = lePlusProche(plan, d.noeud, resoudre(plan, vers, ctx), pmr);
  assert.ok(a, `destination introuvable : ${vers}`);
  const it = calculerItineraire(plan, d.noeud, a.noeud, { pmr });
  assert.ok(it, `pas d'itinéraire ${depuis} → ${vers}`);
  const c = genererConsignes(plan, it, { nomDestination: a.nom, nomDepart: d.nom });
  if (AFFICHER) {
    console.log(`\n### ${plan.id} ${d.nom} → ${a.nom}${pmr ? ' (PMR)' : ''} : ${c.resume} (chemin ${it.longueurTotale.toFixed(1)} m)`);
    for (const e of c.etapes) console.log(`${e.index + 1}. ${e.texte}${e.detail ? ` — ${e.detail}` : ''}`);
  }
  return { it, c, nom: a.nom };
}

/** Hall du rez-de-chaussée (QR de l'entrée) : départ des trajets entre étages de la fac. */
const HALL = 'repere:cfnav://fac-demo/repere/QR-RDC-ENTREE';

const modes = (it: Itineraire) => it.troncons.map((t) => t.mode);
const liaisons = (it: Itineraire) => [...new Set(it.troncons.flatMap((t) => (t.liaison ? [t.liaison] : [])))];
const textes = (c: Consignes) => c.etapes.map((e) => `${e.texte}${e.detail ? ` — ${e.detail}` : ''}`).join(' | ');

describe('adaptateur cf-navire → guidage', () => {
  test('fac : niveaux, cabines, lieux, portes, QR', () => {
    assert.equal(fac.type, 'batiment');
    assert.equal(fac.demo, true);
    assert.deepEqual(
      fac.niveaux.map((n) => [n.id, n.court, n.nom]),
      [
        ['FAC:level:RDC', 'RDC', 'rez-de-chaussée'],
        ['FAC:level:R1', 'R+1', '1er étage'],
        ['FAC:level:R2', 'R+2', '2e étage'],
      ],
    );
    assert.equal(fac.cabines.get('7213')?.niveau, 'FAC:level:R1');
    assert.equal(fac.cabines.get('7213')?.noeud, 'FAC:unit:r1-salle-1#centre');
    assert.equal(fac.cabines.get('8014')?.niveau, 'FAC:level:R1');
    assert.equal(fac.cabines.get('8014')?.noeud, 'FAC:unit:r1-escalier-a#centre');
    assert.equal(fac.reperes.length, 8);
    assert.ok(fac.portes.length >= 30);
    assert.ok(fac.portes.every((p) => p.noeud === null || fac.noeuds.has(p.noeud)));
    const garage = fac.lieux.find((l) => l.categorie === 'garage');
    assert.equal(garage?.id, '3A');
    assert.equal(garage?.nom, 'Garage 3A');
    const dolce = fac.lieux.find((l) => l.id === 'lieu-rdc-amphi');
    assert.equal(dolce?.nom, 'Dolce Vita');
    assert.equal(dolce?.categorie, 'restaurant');
    assert.equal(dolce?.espaceNom, 'Amphithéâtre');
    assert.ok(fac.lieux.some((l) => l.categorie === 'toilettes'));
    assert.deepEqual(fac.niveauxSansPlan, []);
  });

  test('repère du modèle : axe y retourné (y vers le sud), mètres', () => {
    // QR de l'entrée : (28,016 ; −31,552) dans le modèle (y vers le nord) → (28,016 ; 31,552) dans le guidage.
    const r = fac.reperes.find((x) => x.id === 'FAC:repere:QR-RDC-ENTREE')!;
    assert.deepEqual([r.x, r.y], [28.016, 31.552]);
    // Départ de la démo (Garage 3A) : devant l'ascenseur du R+1, (26,83 ; −17,5) dans le modèle.
    const n = fac.noeuds.get('FAC:section:garage-3A#point')!;
    assert.deepEqual([n.x, n.y, n.niveau, n.passage], [26.83, 17.5, 'FAC:level:R1', false]);
    // Les traces de marche partent du nœud `de`.
    for (const a of fac.aretes.filter((x) => x.trace.length)) {
      const de = fac.noeuds.get(a.de)!;
      assert.ok(Math.hypot(a.trace[0].x - de.x, a.trace[0].y - de.y) < 0.05, `trace inversée : ${a.de} → ${a.a}`);
    }
  });

  test('navire : ponts, cabines par numéro, zones de garage, liaisons de couleur', () => {
    assert.equal(mse.type, 'navire');
    assert.equal(mse.niveaux.length, 8);
    assert.deepEqual(mse.niveaux.slice(0, 2).map((n) => [n.court, n.nom, n.parking]), [
      ['Pont 3', 'pont 3', true],
      ['Pont 5', 'pont 5', true],
    ]);
    assert.ok(mse.cabines.size >= 432);
    assert.equal(mse.cabines.get('8466')?.niveau, 'MSE:level:pont-8');
    const garages = mse.lieux.filter((l) => l.categorie === 'garage');
    assert.equal(garages.length, 9);
    const g3a = garages.find((g) => g.id === '3A-3B')!;
    assert.deepEqual([g3a.couleur, g3a.pictogramme], ['bleu', 'hippocampe']);
    const vert = mse.liaisons.find((l) => l.id === 'MSE:relationship:escalier-vert')!;
    assert.deepEqual([vert.type, vert.nom, vert.couleur, vert.pictogramme], ['escalier', 'Escalier vert (poisson)', 'vert', 'poisson']);
    assert.ok(mse.lieux.some((l) => l.nom === 'Dolce Vita' && l.categorie === 'restaurant'));
    assert.ok(mse.lieux.some((l) => l.categorie === 'pont-exterieur'));
    assert.ok(mse.avertissement && mse.avertissementCatalogue, 'les données estimées et fictives restent signalées');
  });
});

describe('QR code → position et pont', () => {
  test('contenu imprimé, identifiant, code', () => {
    for (const cle of ['cfnav://fac-demo/repere/QR-R1-ESC-B', 'FAC:repere:QR-R1-ESC-B', 'QR-R1-ESC-B', 'R1-ESC-B']) {
      const r = trouverRepere(fac, cle);
      assert.equal(r?.id, 'FAC:repere:QR-R1-ESC-B', cle);
      assert.equal(r?.niveau, 'FAC:level:R1');
    }
    assert.equal(trouverRepere(fac, 'cfnav://fac-demo/repere/INCONNU'), null);
    const r = trouverRepere(mse, 'cfnav://MSE/repere/10A');
    assert.equal(r?.niveau, 'MSE:level:pont-10');
  });

  test('un QR scanné devient un départ, avec son pont', () => {
    const [d] = resoudre(fac, 'repere:cfnav://fac-demo/repere/QR-RDC-ENTREE');
    assert.equal(d.noeud, 'FAC:repere:QR-RDC-ENTREE#point');
    assert.match(d.precision ?? '', /rez-de-chaussée/);
    const { it } = trajet(fac, 'repere:cfnav://fac-demo/repere/QR-RDC-ENTREE', 'cabine:7213');
    assert.equal(it.cible.niveau, 'FAC:level:R1');
    assert.ok(liaisons(it).includes('FAC:relationship:escalier-b'));
  });
});

describe('démo au R+1 : sortie de l’ascenseur → cabines 8014 et 7213, côte à côte', () => {
  const etapes = (c: Consignes) => c.etapes.map((e) => e.texte);

  test('voiture (Garage 3A) → cabine 8014 : le couloir, une porte, sans escalier ni ascenseur', () => {
    for (const pmr of [false, true]) {
      const { it, c } = trajet(fac, 'voiture', 'cabine:8014', pmr, '8014');
      assert.equal(it.depart, 'FAC:section:garage-3A#point');
      assert.ok(Math.abs(it.longueurTotale - 17.6) < 0.5, `longueur ${it.longueurTotale}`);
      assert.ok(modes(it).every((m) => m === 'marche'));
      assert.ok(it.noeuds.every((n) => fac.noeuds.get(n)!.niveau === 'FAC:level:R1'));
      assert.equal(it.porteCible?.porte.id, 'FAC:opening:r1-p-escalier-a');
      assert.deepEqual(etapes(c), ['Suivez le couloir', 'Cabine 8014 : la porte devant vous', 'Vous y êtes']);
    }
  });

  test('la cabine 7213 est la porte juste avant, à droite', () => {
    const { it, c } = trajet(fac, 'voiture', 'cabine:7213', false, '7213');
    assert.equal(it.porteCible?.porte.id, 'FAC:opening:r1-p-salle-1');
    assert.deepEqual(etapes(c), ['Suivez le couloir', 'Cabine 7213 : 1re porte à droite', 'Vous y êtes']);
    const numeros = numerosDesPortes(fac);
    const [a, b] = ['8014', '7213'].map((n) => fac.portes.find((p) => numeros.get(p.id) === n)!.milieu);
    assert.ok(Math.hypot(a.x - b.x, a.y - b.y) < 3, 'les deux portes numérotées sont voisines');
  });

  test('le QR de l’ascenseur (R1-ASC) donne le même trajet', () => {
    const { c } = trajet(fac, 'repere:cfnav://fac-demo/repere/QR-R1-ASC', 'cabine:8014', false, '8014');
    assert.deepEqual(etapes(c), ['Suivez le couloir', 'Cabine 8014 : la porte devant vous', 'Vous y êtes']);
  });
});

describe('trajets entre étages à la fac : hall du rez-de-chaussée → cabine 7213', () => {
  test('à pied : escalier B, environ 56 m, porte comptée', () => {
    const { it, c } = trajet(fac, HALL, 'cabine:7213');
    assert.equal(it.depart, 'FAC:repere:QR-RDC-ENTREE#point');
    assert.ok(Math.abs(it.longueurTotale - 55.8) < 0.3, `longueur ${it.longueurTotale}`);
    assert.deepEqual(liaisons(it), ['FAC:relationship:escalier-b']);
    assert.ok(!modes(it).includes('ascenseur'));
    assert.equal(it.cible.niveau, 'FAC:level:R1');
    assert.ok(it.porteCible?.porte.espaces.includes('FAC:unit:r1-salle-1'));
    assert.match(textes(c), /Montez l’escalier B \(hélicoïdal\) jusqu’au 1er étage/);
    assert.match(textes(c), /Cabine 7213 : (1re porte à (droite|gauche)|la porte devant vous)/);
    assert.equal(c.etapes[c.etapes.length - 1].texte, 'Vous y êtes');
    assert.match(c.resume, /^Environ \d+ min · \d+ m$/);
  });

  test('sans marches : l’ascenseur, aucune arête avec marche', () => {
    const { it, c } = trajet(fac, HALL, 'cabine:7213', true);
    assert.ok(Math.abs(it.longueurTotale - 40.9) < 0.3, `longueur ${it.longueurTotale}`);
    assert.deepEqual(liaisons(it), ['FAC:relationship:ascenseur']);
    assert.ok(!modes(it).includes('escalier'));
    for (let i = 0; i + 1 < it.noeuds.length; i++) {
      const v = fac.voisins.get(it.noeuds[i])!.filter((x) => x.vers === it.noeuds[i + 1]);
      assert.ok(v.some((x) => x.arete.sansMarche), `${it.noeuds[i]} → ${it.noeuds[i + 1]}`);
    }
    assert.match(textes(c), /Prenez l’ascenseur jusqu’au 1er étage/);
  });

  test('un point d’arrivée (cabine, lieu, QR) n’est jamais traversé', () => {
    for (const pmr of [false, true]) {
      const { it } = trajet(fac, HALL, 'cabine:7213', pmr);
      for (const id of it.noeuds.slice(1, -1)) assert.equal(fac.noeuds.get(id)!.passage, true, id);
    }
  });

  test('cabine → restaurant → voiture', () => {
    const { it, c } = trajet(fac, 'cabine:7213', 'lieu:lieu-rdc-amphi');
    assert.equal(it.cible.niveau, 'FAC:level:RDC');
    assert.ok(c.etapes.some((e) => e.versNiveau === 'FAC:level:RDC'));
    assert.equal(c.etapes[c.etapes.length - 1].detail, 'Dolce Vita');
    const retour = trajet(fac, 'lieu:lieu-rdc-amphi', 'voiture');
    assert.equal(retour.it.cible.niveau, 'FAC:level:R1', 'la voiture de la démo est à la sortie de l’ascenseur du R+1');
    assert.ok(modes(retour.it).some((m) => m === 'ascenseur' || m === 'escalier'));
    assert.equal(retour.it.porteCible, null, 'le couloir est traversable : on arrive au point, pas à une porte');
    assert.equal(retour.c.etapes[retour.c.etapes.length - 1].detail, 'Votre voiture');
  });

  test('les étapes avancent et chaque texte reste court', () => {
    for (const [a, b, pmr] of [[HALL, 'cabine:7213', false], ['cabine:7213', 'type:toilettes', true]] as const) {
      const { c } = trajet(fac, a, b, pmr);
      for (let i = 1; i < c.etapes.length; i++) assert.ok(c.etapes[i].debut >= c.etapes[i - 1].debut);
      for (const e of c.etapes) assert.ok(e.texte.length <= 60, `trop long : ${e.texte}`);
    }
  });
});

describe('consignes qui parlent des lieux, en peu d’étapes', () => {
  const ENTREE = 'repere:cfnav://fac-demo/repere/QR-RDC-ENTREE';
  const etapes = (c: Consignes) => c.etapes.map((e) => e.texte);

  test('du hall du rez-de-chaussée à la cabine 8014 sans marches : 4 étapes et l’arrivée', () => {
    const { c } = trajet(fac, ENTREE, 'cabine:8014', true, '8014');
    assert.deepEqual(etapes(c), [
      'Traversez le hall jusqu’à l’ascenseur',
      'Prenez l’ascenseur jusqu’au 1er étage',
      'Sortez de l’ascenseur, puis prenez le couloir à droite',
      'Cabine 8014 : la porte devant vous',
      'Vous y êtes',
    ]);
  });

  test('du hall du rez-de-chaussée à la cabine 8014 par les escaliers : 4 étapes et l’arrivée', () => {
    const { c } = trajet(fac, ENTREE, 'cabine:8014', false, '8014');
    assert.deepEqual(etapes(c), [
      'Traversez le hall jusqu’à l’escalier B (hélicoïdal)',
      'Montez l’escalier B (hélicoïdal) jusqu’au 1er étage',
      'Sortez de l’escalier, puis prenez le couloir à gauche',
      'Cabine 8014 : la porte devant vous',
      'Vous y êtes',
    ]);
  });

  test('un trajet typique fait peu d’étapes, sans virage parasite ni mètres inutiles', () => {
    const cas: [Plan, string, string, boolean, string, number][] = [
      [fac, ENTREE, 'cabine:8014', true, '8014', 5],
      [fac, ENTREE, 'cabine:8014', false, '8014', 5],
      [fac, 'voiture', 'cabine:8014', false, '8014', 3],
      [fac, 'voiture', 'cabine:7213', false, '7213', 5],
      [fac, 'voiture', 'cabine:7213', true, '7213', 5],
      [fac, 'cabine:8014', 'voiture', false, '8014', 5],
      [fac, 'cabine:7213', 'type:toilettes', true, '7213', 3],
      [mse, 'voiture', 'cabine', false, '7243', 6],
      [mse, 'voiture', 'cabine', true, '7243', 6],
      [mse, 'voiture', 'cabine', false, '8466', 7],
      [mse, 'cabine', 'type:restaurant', false, '7243', 4],
      [mse, 'cabine', 'voiture', false, '7243', 4],
    ];
    for (const [plan, de, vers, pmr, cabine, max] of cas) {
      const { c } = trajet(plan, de, vers, pmr, cabine);
      const nom = `${plan.id} ${de} → ${vers}${pmr ? ' sans marches' : ''}`;
      assert.ok(c.etapes.length <= max, `${nom} : ${c.etapes.length} étapes (${etapes(c).join(' | ')})`);
      for (let i = 1; i < c.etapes.length; i++) {
        const [a, b] = [c.etapes[i - 1], c.etapes[i]];
        // Deux étapes à pied de suite sans virage : elles auraient dû n'en faire qu'une.
        assert.ok(!(a.type === 'marche' && b.type === 'marche' && a.niveau === b.niveau), `${nom} : « ${a.texte} » puis « ${b.texte} »`);
      }
      for (const e of c.etapes) {
        assert.ok(e.texte.length <= 60, `trop long : ${e.texte}`);
        // Les mètres ne sont donnés que pour un long lieu (20 m et plus).
        for (const [, d] of `${e.texte} ${e.detail ?? ''}`.matchAll(/[Ss]ur (\d+) m\b/g)) assert.ok(Number(d) >= 20, `${nom} : « ${e.texte} — ${e.detail} »`);
        assert.doesNotMatch(e.texte, /Avancez sur|Tournez légèrement/);
      }
    }
  });

  test('depuis n’importe quel garage du navire : une seule étape jusqu’à l’escalier, sans demi-tour ni virage dans les allées', () => {
    const garages = mse.lieux.filter((l) => l.categorie === 'garage');
    assert.ok(garages.length >= 6);
    for (const g of garages) {
      for (const cabine of ['8466', '7243']) {
        const ctx = { cabine, garageVoiture: g.id };
        const d = resoudre(mse, 'voiture', ctx)[0];
        const a = lePlusProche(mse, d.noeud, resoudre(mse, 'cabine', ctx), false)!;
        const it = calculerItineraire(mse, d.noeud, a.noeud, { pmr: false })!;
        const c = genererConsignes(mse, it, { nomDestination: a.nom, nomDepart: d.nom });
        const nom = `${g.id} → ${cabine} : ${c.etapes.map((e) => e.texte).join(' | ')}`;
        const [premiere, deuxieme] = c.etapes;
        // Soit la voiture est au pied de l'escalier, soit on traverse le garage jusqu'à lui, en une étape.
        if (premiere.type === 'marche') {
          assert.match(premiere.texte, /^Traversez le garage jusqu’à l’(escalier|ascenseur)/, nom);
          assert.ok(deuxieme.type === 'escalier' || deuxieme.type === 'ascenseur', nom);
        } else assert.equal(premiere.type, 'escalier', nom);
        assert.ok(!c.etapes.some((e) => e.picto === 'demi-tour'), nom);
        assert.ok(!c.etapes.some((e) => /^Tournez/.test(e.texte)), nom);
      }
    }
  });

  test('on sort de la cabine et on prend le couloir', () => {
    const { c } = trajet(fac, 'cabine:7213', 'type:toilettes', true, '7213');
    assert.equal(c.etapes[0].texte, 'Sortez de la cabine, puis prenez le couloir à gauche');
    assert.equal(c.etapes[0].picto, 'gauche');
    const mer = trajet(mse, 'cabine', 'type:restaurant', false, '7243').c;
    assert.match(mer.etapes[0].texte, /^Sortez de la cabine, puis allez à (droite|gauche) dans le hall/);
    assert.match(mer.etapes[0].detail ?? '', /Jusqu’à l’escalier rouge · Suivez les panneaux rouges à l’étoile de mer/);
  });

  test('la phrase lue dit tout, même ce qui ne tient pas à l’écran', () => {
    const { c } = trajet(mse, 'cabine', 'voiture', false, '7243');
    assert.equal(c.etapes[0].texte, 'Sortez de la cabine, puis traversez le hall');
    assert.equal(c.etapes[0].annonce, 'Sortez de la cabine, traversez le hall, puis suivez la coursive, sur 20 mètres. Suivez les panneaux bleus à l’hippocampe.');
  });
});

describe('même chemin que le back (itinéraires du paquet passager)', () => {
  const cas: [Plan, { de: string; a: string; pmr: boolean; longueur_m: number }[]][] = [
    [fac, resaFac.itineraires],
    [mse, resaFamille.itineraires.slice(0, 8)],
  ];
  for (const [plan, liste] of cas) {
    test(`${plan.id} : ${liste.length} itinéraires garage ↔ cabine`, () => {
      for (const ref of liste) {
        const de = resoudre(plan, ref.de)[0] ?? resoudre(plan, `cabine:${ref.de}`)[0];
        const a = resoudre(plan, ref.a)[0] ?? resoudre(plan, `cabine:${ref.a}`)[0];
        const it = calculerItineraire(plan, de.noeud, a.noeud, { pmr: ref.pmr });
        assert.ok(it, `${ref.de} → ${ref.a}`);
        assert.ok(Math.abs(it.longueurTotale - ref.longueur_m) < 0.2, `${ref.de} → ${ref.a}${ref.pmr ? ' PMR' : ''} : ${it.longueurTotale.toFixed(1)} m, back ${ref.longueur_m} m`);
      }
    });
  }
});

describe('navire', () => {
  test('garage 3A-3B → cabine 8466 : escalier vert (poisson), panneaux', () => {
    const { it, c } = trajet(mse, 'voiture', 'cabine', false, '8466');
    assert.equal(it.cible.niveau, 'MSE:level:pont-8');
    assert.match(textes(c), /Montez l’escalier vert jusqu’au pont 8 — Suivez les panneaux verts au poisson/);
    // Le garage se traverse d'un trait, avec la distance (elle aide sur 100 m) et les panneaux à suivre.
    assert.match(textes(c), /Traversez le garage jusqu’à l’escalier vert — Sur 100 m · Suivez les panneaux verts au poisson/);
    const esc = c.etapes.find((e) => e.type === 'escalier')!;
    assert.deepEqual([esc.couleur, esc.pictogramme], ['vert', 'poisson']);
    assert.ok(c.etapes.some((e) => e.type === 'porte'));
  });

  test('en PMR : ascenseur seulement', () => {
    const { it } = trajet(mse, 'voiture', 'cabine', true, '8466');
    assert.ok(!modes(it).includes('escalier'));
    assert.ok(modes(it).includes('ascenseur'));
  });

  test('toilettes les plus proches de la cabine, distances depuis la cabine', () => {
    const { it } = trajet(mse, 'cabine', 'type:toilettes', false, '8466');
    assert.ok(mse.lieux.some((l) => l.categorie === 'toilettes' && l.noeud === it.arrivee));
    const d = distancesDepuis(mse, mse.cabines.get('8466')!.noeud);
    const dolce = mse.lieux.find((l) => l.nom === 'Dolce Vita')!;
    assert.ok((d.get(dolce.noeud) ?? 0) > 10);
  });
});

describe('temps et distance restants (panneau du guidage)', () => {
  for (const [plan, depuis, vers, pmr] of [
    [fac, 'voiture', 'cabine:8014', true],
    [fac, 'voiture', 'cabine:8014', false],
    [mse, 'garage:3A-3B', 'cabine:8466', false],
  ] as const) {
    test(`${plan.id} ${depuis} → ${vers}${pmr ? ' (sans marches)' : ''} : du tout au rien, sans jamais remonter`, () => {
      const { it } = trajet(plan, depuis, vers, pmr, '8014');
      const debut = restant(it, 0);
      assert.ok(Math.abs(debut.distance - it.longueur) < 1e-6, 'au départ, toute la longueur');
      assert.ok(Math.abs(debut.dureeS - it.dureeS) < 1e-6, 'au départ, toute la durée de l’itinéraire');
      const fin = restant(it, it.longueur);
      assert.equal(fin.distance, 0);
      assert.equal(fin.dureeS, 0);
      let prec = debut;
      for (let s = 0; s <= it.longueur; s += 0.25) {
        const r = restant(it, s);
        assert.ok(r.distance <= prec.distance + 1e-9 && r.dureeS <= prec.dureeS + 1e-9, `remonte à s=${s}`);
        prec = r;
      }
    });
  }
});

describe('progression', () => {
  const { it, c, nom } = trajet(fac, HALL, 'cabine:7213');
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

  test('« Arrivé » près de la porte, pas si l’incertitude est trop grande', () => {
    const p = { x: pc.porte.milieu.x, y: pc.porte.milieu.y, niveau: pc.porte.niveau };
    assert.equal(suivre(it, c, { ...p, incertitude: 0.8 }).etat, 'arrive');
    const flou = suivre(it, c, { ...p, incertitude: 6 });
    assert.notEqual(flou.etat, 'arrive');
  });

  test('côté de la porte selon le cap', () => {
    const p = positionSimulee(it, it.longueur - 3);
    const capChemin = p.cap!;
    const etat = { abscisse: it.longueur - 4, etape: c.etapes.length - 3 };
    const n = Math.atan2(pc.normale.y, pc.normale.x);
    const face = suivre(it, c, { ...p, cap: n, incertitude: 0.5 }, etat);
    assert.equal(face.cotePorte, 'devant');
    // La porte est à droite quand la normale est à +90° du cap (y vers le bas : angle positif = à droite).
    const droite = suivre(it, c, { ...p, cap: n - Math.PI / 2, incertitude: 0.5 }, etat);
    assert.equal(droite.cotePorte, 'droite');
    assert.match(droite.message ?? '', /à votre droite/);
    const gauche = suivre(it, c, { ...p, cap: n + Math.PI / 2, incertitude: 0.5 }, etat);
    assert.equal(gauche.cotePorte, 'gauche');
    assert.ok(Number.isFinite(capChemin));
  });

  test('dépassé de plus de 3 m : demi-tour', () => {
    const a = positionSimulee(it, it.longueur - 2);
    const b = positionSimulee(it, it.longueur);
    const l = Math.hypot(b.x - a.x, b.y - a.y);
    const loin = { x: b.x + ((b.x - a.x) / l) * 5, y: b.y + ((b.y - a.y) / l) * 5, niveau: b.niveau, cap: b.cap, incertitude: 0.5 };
    const r = suivre(it, c, loin, { abscisse: it.longueur - 1, etape: c.etapes.length - 2 });
    assert.equal(r.etat, 'depasse');
    assert.match(r.message ?? '', new RegExp(`Vous avez dépassé ${nom}. Faites demi-tour`));
  });

  test('écart de plus de 5 m : recalcul', () => {
    const p = positionSimulee(it, 4);
    const r = suivre(it, c, { ...p, x: p.x + 8, y: p.y + 8, incertitude: 1 });
    assert.equal(r.recalculer, true);
    assert.equal(r.etat, 'hors-itineraire');
  });

  test('un QR au palier valide l’étape d’escalier', () => {
    const iEsc = c.etapes.findIndex((e) => e.type === 'escalier');
    const enBas = etapePourRepere(fac, it, c, 'cfnav://fac-demo/repere/QR-RDC-ESC-B');
    assert.equal(enBas?.etape, iEsc, 'au pied de l’escalier : l’étape devient « Montez »');
    const enHaut = etapePourRepere(fac, it, c, 'QR-R1-ESC-B');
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

test('plan du localisateur natif : niveaux, espaces, graphe, QR, portes', () => {
  const p = JSON.parse(exporterPlanLocalisation(fac, { 'QR-RDC-ENTREE': -90 })) as {
    niveaux: { id: string }[];
    espaces: { polygone: number[][] }[];
    noeuds: { id: string }[];
    liaisons: { de: string; a: string; mode: string; denivele?: number }[];
    reperes: { id: string; contenu: string; orientation_deg?: number }[];
    portes: { id: string; axe: number[][]; numero?: string }[];
  };
  assert.equal(p.niveaux.length, 3);
  assert.ok(p.espaces.length > 30 && p.espaces.every((e) => e.polygone.length >= 3));
  const ids = new Set(p.noeuds.map((n) => n.id));
  assert.ok(p.liaisons.every((l) => ids.has(l.de) && ids.has(l.a)));
  assert.ok(p.liaisons.some((l) => l.mode === 'escalier' && (l.denivele ?? 0) !== 0));
  const entree = p.reperes.find((r) => r.contenu === 'cfnav://fac-demo/repere/QR-RDC-ENTREE');
  assert.equal(entree?.orientation_deg, -90);
  assert.ok(p.portes.length >= 30);
  // Numéros à coller à la fac : l'entrée de chaque salle qui joue une cabine, côté circulation.
  const numerotees = p.portes.filter((po) => po.numero).map((po) => `${po.id}=${po.numero}`);
  assert.deepEqual(numerotees.sort(), ['FAC:opening:r1-p-escalier-a=8014', 'FAC:opening:r1-p-salle-1=7213']);
});

test('numéros des portes : une porte par cabine du navire, côté coursive', () => {
  const numeros = numerosDesPortes(mse);
  assert.ok(numeros.size >= 450, `${numeros.size} portes numérotées`);
  const parCabine = new Map<string, number>();
  for (const n of numeros.values()) parCabine.set(n, (parCabine.get(n) ?? 0) + 1);
  assert.ok([...parCabine.values()].every((k) => k === 1));
  assert.ok([...parCabine.keys()].every((n) => mse.cabines.has(n)));
});

test('à la fac, le trajet par l’ascenseur entre dans la cabine 8014 par la porte numérotée', () => {
  const { it } = trajet(fac, 'repere:cfnav://fac-demo/repere/QR-RDC-ENTREE', 'cabine:8014', true, '8014');
  const porte = fac.portes.find((po) => numerosDesPortes(fac).get(po.id) === '8014');
  assert.ok(porte?.noeud && it.noeuds.includes(porte.noeud), 'le trajet ne passe pas par la porte numérotée');
  assert.ok(it.noeuds.some((n) => fac.noeuds.get(n)?.type === 'ascenseur'));
});

test('arrondi des distances', () => {
  assert.deepEqual([0.4, 3.4, 12, 13, 47, 54, 128].map(arrondirDistance), [1, 3, 10, 15, 45, 50, 130]);
});
