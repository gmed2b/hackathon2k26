/**
 * Vérification réelle de la prévision de mer : appelle vraiment Open-Meteo pour une traversée, comme la web app,
 * et affiche ce que verra le passager (état de la mer, maximum des vagues et du vent, détail par point et par heure).
 *
 *   npm run meteo                                                    # Toulon → Bastia, 12/12/2026 17:00 → 13/12 09:00
 *   npm run meteo -- Toulon Bastia 2026-12-12T17:00 2026-12-13T09:00
 *   npm run meteo -- --enregistrer tests/unit/fixtures/open-meteo-toulon-bastia-2026-12-12.json
 *
 * `--enregistrer` écrit les réponses brutes d'Open-Meteo (corps tels quels, avec l'URL et l'heure de la requête)
 * pour les tests unitaires : c'est une réponse ENREGISTRÉE, marquée comme telle dans le fichier.
 */
import { writeFileSync } from 'node:fs';
import { fetchSeaForecast } from '../src/services/meteoMarine.ts';

const args = process.argv.slice(2);
const at = args.indexOf('--enregistrer');
const out = at >= 0 ? args[at + 1] : null;
const positional = args.filter((_, i) => at < 0 || (i !== at && i !== at + 1));
const [depart = 'Toulon', arrivee = 'Bastia', dateDepart = '2026-12-12T17:00', dateArrivee = '2026-12-13T09:00'] = positional;

const recorded: { url: string; status: number; body: unknown }[] = [];
const recordingFetch: typeof fetch = async (input, init) => {
  const response = await fetch(input, init);
  const body = await response.clone().json().catch(() => null);
  recorded.push({ url: String(input), status: response.status, body });
  return response;
};

const now = new Date();
const result = await fetchSeaForecast({ id: 'verification', depart, arrivee, dateDepart, dateArrivee }, { fetch: recordingFetch, now });
console.log(`Traversée ${depart} → ${arrivee}, ${dateDepart} → ${dateArrivee} (heure de Paris), requête du ${now.toISOString()}`);
for (const r of recorded) console.log(`  GET ${r.url} → HTTP ${r.status}`);

if (result.status !== 'ok') {
  console.log(`Résultat : ${result.status}${result.status === 'unavailable' ? ` (${result.reason})` : ''} — aucune valeur affichée.`);
} else {
  const f = result.forecast;
  const fmt = (v: number | null, unit: string) => (v === null ? '—' : `${v} ${unit}`);
  console.log(`\nMer ${f.sea.label} (Douglas ${f.sea.code}, ${f.sea.wmo})`);
  console.log(`  vagues max ${f.wave.value} m (${f.wave.point}, ${f.wave.time})`);
  console.log(`  houle max  ${f.swell ? `${f.swell.value} m (${f.swell.point}, ${f.swell.time})` : '—'}`);
  console.log(`  vent max   ${f.wind ? `${f.wind.value} km/h, direction ${f.wind.direction}° (${f.wind.point}, ${f.wind.time})` : 'non disponible'}`);
  console.log(`  rafales    ${f.gusts ? `${f.gusts.value} km/h (${f.gusts.point}, ${f.gusts.time})` : '—'}`);
  console.log('\nPar point (maximum sur la traversée) :');
  for (const p of f.points) {
    console.log(`  ${p.point.label.padEnd(30)} demandé ${p.point.lat}, ${p.point.lon} · maille ${p.grid ? `${p.grid.lat}, ${p.grid.lon}` : '?'} · vagues ${fmt(p.wave, 'm')} · houle ${fmt(p.swell, 'm')} · vent ${fmt(p.wind, 'km/h')} · rafales ${fmt(p.gusts, 'km/h')}`);
  }
  console.log('\nHeure par heure (maximum des trois points) :');
  for (const h of f.hours) console.log(`  ${h.time}  vagues ${fmt(h.wave, 'm')}  houle ${fmt(h.swell, 'm')}  vent ${fmt(h.wind, 'km/h')}  rafales ${fmt(h.gusts, 'km/h')}`);
}

if (out) {
  writeFileSync(out, `${JSON.stringify({
    _description: 'Réponses RÉELLES d’Open-Meteo ENREGISTRÉES par scripts/meteo-traversee.ts (corps tels quels), pour les tests unitaires. '
      + 'Ce ne sont pas des valeurs actuelles : la prévision change à chaque run des modèles. Données Open-Meteo, licence CC BY 4.0.',
    _enregistre_le: now.toISOString(),
    traversee: { depart, arrivee, dateDepart, dateArrivee },
    requetes: recorded,
  }, null, 2)}\n`);
  console.log(`\nRéponses enregistrées dans ${out}`);
}
