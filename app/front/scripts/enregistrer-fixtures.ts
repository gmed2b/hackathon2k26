/**
 * Enregistre les données du mode `?mock` (sans back) depuis l'API réelle de l'équipe, au format exact des réponses.
 *
 *   npm run fixtures                       # back local sur http://127.0.0.1:8000
 *   npm run fixtures -- --api https://…    # autre back
 *
 * Sorties (src/data/mock/) :
 *   flotte-mse.json, flotte-fac.json      corps de GET /flotte/{code} (modèle cf-navire/1 + catalogue), octet pour octet
 *   reservations-enregistrees.json        corps de GET /reservation/{id}/cabines, par réservation, tels quels
 *
 * À lancer sur une base fraîchement importée (`uv run python -m app.importation` dans back/) : sinon les choix
 * de cabine faits pendant les essais seraient enregistrés comme choix par défaut.
 * EXEMPLE-001 n'est pas enregistrée : dans le mock, cet identifiant reste l'exemple officiel du mentor
 * (exemple-api-cabines.json), dont les cabines ne figurent volontairement sur aucun plan.
 */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

const args = process.argv.slice(2);
const option = (name: string, fallback: string) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
};
const api = option('api', 'http://127.0.0.1:8000').replace(/\/$/, '');
const out = join(import.meta.dirname, '..', 'src', 'data', 'mock');

const NAVIRES = ['MSE', 'FAC'];
const RESERVATIONS = ['FAMILLE-001', 'PMR-001', 'CHIEN-001', 'SUITE-001', 'DEMO-FAC-001'];

async function text(path: string): Promise<string> {
  const response = await fetch(`${api}${path}`, { headers: { Accept: 'application/json' } });
  if (!response.ok) throw new Error(`${path} : HTTP ${response.status}`);
  return response.text();
}

const write = (file: string, content: string) => {
  writeFileSync(join(out, file), content.endsWith('\n') ? content : `${content}\n`);
  console.log(`écrit : src/data/mock/${file}`);
};

for (const code of NAVIRES) {
  const body = await text(`/flotte/${code}`);
  const parsed = JSON.parse(body) as { modele?: { manifest?: { format?: string } } };
  if (parsed.modele?.manifest?.format !== 'cf-navire/1') throw new Error(`/flotte/${code} : format inattendu`);
  write(`flotte-${code.toLowerCase()}.json`, body);
}

const reservations: Record<string, unknown> = {
  _description: 'Réponses de GET /reservation/{id}/cabines enregistrées depuis le back de l’équipe (API simulée, '
    + 'réservations FICTIVES) par scripts/enregistrer-fixtures.ts. Corps des réponses tels quels.',
  _enregistre_le: new Date().toISOString().slice(0, 10),
};
for (const id of RESERVATIONS) reservations[id] = JSON.parse(await text(`/reservation/${id}/cabines`));
write('reservations-enregistrees.json', JSON.stringify(reservations, null, 1));
