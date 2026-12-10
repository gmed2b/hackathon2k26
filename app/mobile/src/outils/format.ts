/** Mise en forme en français, sans dépendre de l'API Intl du moteur JavaScript. */

const JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const MOIS_COURTS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];

type Morceaux = { annee: number; mois: number; jour: number; heure: number; minute: number; jourSemaine: number };

/** Lit une heure locale « AAAA-MM-JJTHH:MM » telle quelle (heure du port, sans conversion de fuseau). */
function lireLocale(d: string): Morceaux {
  const [date, heure = '00:00'] = d.split('T');
  const [annee, mois, jour] = date.split('-').map(Number);
  const [h, m] = heure.split(':').map(Number);
  const jourSemaine = new Date(Date.UTC(annee, mois - 1, jour)).getUTCDay();
  return { annee, mois, jour, heure: h, minute: m, jourSemaine };
}

const deux = (n: number) => String(n).padStart(2, '0');

/** « 17 h 00 » */
export function heure(d: string): string {
  const m = lireLocale(d);
  return `${m.heure} h ${deux(m.minute)}`;
}

/** « samedi 12 décembre 2026 » */
export function dateLongue(d: string): string {
  const m = lireLocale(d);
  return `${JOURS[m.jourSemaine]} ${m.jour === 1 ? '1er' : m.jour} ${MOIS[m.mois - 1]} ${m.annee}`;
}

/** « sam. 12 déc. » */
export function dateCourte(d: string): string {
  const m = lireLocale(d);
  return `${JOURS[m.jourSemaine].slice(0, 3)}. ${m.jour} ${MOIS_COURTS[m.mois - 1]}`;
}

/** Date et heure d'un horodatage ISO, dans le fuseau du téléphone : « 10 décembre, 18 h 16 ». */
export function horodatage(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return `${d.getDate()} ${MOIS[d.getMonth()]}, ${d.getHours()} h ${deux(d.getMinutes())}`;
}

/** « 2 adultes, 2 enfants » */
export function passagers(p: { adultes: number; enfants: number; animaux: number }): string {
  const morceaux: string[] = [];
  if (p.adultes) morceaux.push(`${p.adultes} adulte${p.adultes > 1 ? 's' : ''}`);
  if (p.enfants) morceaux.push(`${p.enfants} enfant${p.enfants > 1 ? 's' : ''}`);
  if (p.animaux) morceaux.push(`${p.animaux} animal${p.animaux > 1 ? 'aux' : ''}`);
  return morceaux.join(', ') || 'Aucun passager';
}

const TYPES_CABINE: Record<string, string> = {
  interieure: 'Cabine intérieure',
  exterieure: 'Cabine extérieure',
  suite: 'Suite',
};

export function typeCabine(t: string | null | undefined): string {
  return (t && TYPES_CABINE[t]) || 'Cabine';
}

const VEHICULES: Record<string, string> = { voiture: 'Voiture', moto: 'Moto', camping_car: 'Camping-car', velo: 'Vélo' };

export function vehicule(v: string | null): string {
  if (!v) return 'Aucun véhicule';
  return VEHICULES[v] ?? v.charAt(0).toUpperCase() + v.slice(1);
}

/** Met une majuscule au premier caractère. */
export function capitale(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}
