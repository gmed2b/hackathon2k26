/**
 * Génère la réservation de démonstration DEMO-PLAN-001.
 *
 *   npm run generate:demo
 *
 * - Numéros de cabine : RÉELS, tirés des plans SVG (plan.generated.json).
 * - Type : déduit du pictogramme hublot du plan (hublot → « exterieure », sinon « interieure »).
 * - Capacité, PMR, animaux, serrure connectée, disponibilité : FICTIFS (tirage pseudo-aléatoire
 *   à graine fixe, donc reproductible). Le fichier le déclare dans `_description`.
 * Le format est strictement celui de l'exemple d'API du hackathon.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { Cabin, ReservationCabins } from '../src/types/api.ts';
import type { ShipPlanData } from '../src/types/ship.ts';

const root = resolve(import.meta.dirname, '..');
const plan: ShipPlanData = JSON.parse(readFileSync(join(root, 'src/data/ships/mse/plan.generated.json'), 'utf8'));

// PRNG mulberry32 à graine fixe : sortie identique à chaque exécution.
let seed = 20261210;
const random = () => {
  seed |= 0;
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const pick = <T,>(items: T[], count: number) => {
  const pool = [...items];
  const out: T[] = [];
  while (out.length < count && pool.length) out.push(pool.splice(Math.floor(random() * pool.length), 1)[0]);
  return out;
};

const perDeck: Record<string, number> = { '7': 18, '8': 14, '11': 10 };
const cabins: Cabin[] = [];
for (const [deck, count] of Object.entries(perDeck)) {
  for (const c of pick(plan.decks[deck].cabins, count)) {
    const capacite = [2, 2, 3, 4, 4][Math.floor(random() * 5)];
    cabins.push({
      numero: c.id,
      pont: Number(deck),
      type: c.portholeGlyph ? 'exterieure' : 'interieure',
      capacite,
      accessiblePMR: random() < 0.12,
      animauxAcceptes: random() < 0.18,
      serrureConnectee: random() < 0.5,
    });
  }
}
cabins.sort((a, b) => a.pont - b.pont || a.numero.localeCompare(b.numero, 'fr', { numeric: true }));

// Garantir au moins deux cabines adaptées à chaque besoin pour la démonstration.
const ensure = (key: 'accessiblePMR' | 'animauxAcceptes', n: number) => {
  for (const c of cabins.filter(c => !c[key]).slice(0, Math.max(0, n - cabins.filter(c => c[key]).length))) c[key] = true;
};
ensure('accessiblePMR', 3);
ensure('animauxAcceptes', 4);

const reponse: ReservationCabins = {
  reservationId: 'DEMO-PLAN-001',
  navire: 'Mega Serena (démonstration)',
  passagers: { adultes: 4, enfants: 2, animaux: 1, mobiliteReduite: false },
  nbCabinesAChoisir: 2,
  cabinesDisponibles: cabins,
  cabinesChoisies: [],
};

const conflict = cabins.find(c => c.pont === 7 && c.capacite >= 3)?.numero ?? cabins[0].numero;
const out = {
  _description:
    'Données 100 % FICTIVES de démonstration. Numéros de cabine réels issus des plans SVG du Mega Serena ; ' +
    'type déduit du pictogramme hublot du plan ; capacité, accessibilité PMR, animaux, serrure connectée et ' +
    'disponibilités tirés au hasard (graine fixe). Ne représente aucune disponibilité réelle.',
  _genere_par: 'scripts/generate-demo-reservation.ts',
  _simulation: {
    _explication: 'Avec ?mock=conflit, le mock renvoie 409 CABINE_INDISPONIBLE au premier POST contenant ces cabines, puis les retire des disponibilités.',
    conflitsAuPost: [conflict],
  },
  reponse,
};
writeFileSync(join(root, 'src/data/mock/demo-plan-001.json'), JSON.stringify(out, null, 1) + '\n');
console.log(`✔ DEMO-PLAN-001 : ${cabins.length} cabines (${Object.entries(perDeck).map(([d, n]) => `pont ${d}: ${n}`).join(', ')}), conflit simulé sur ${conflict}`);
