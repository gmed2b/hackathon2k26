/**
 * Mail « Choisissez votre cabine » d'une réservation : un bouton qui ouvre directement le choix de
 * cabine de CETTE réservation (rien à ressaisir). Les informations viennent du backend de l'équipe
 * (GET /reservation/:id/cabines) : rien n'est inventé, ce qui manque n'est pas écrit.
 *
 *   npm run email                       # FAMILLE-001
 *   npm run email -- CHIEN-001
 *   npm run email -- PMR-001 --site http://localhost:5176 --api http://127.0.0.1:8000 --to moi@example.com,toi@example.com
 *   npm run email -- FAMILLE-001 --from moi@gmail.com --to a@example.com   # expéditeur : votre propre adresse
 *
 * Écrit dans artifacts/emails/ :
 *   enregistrement-<id>.eml   s'ouvre dans Mail (double-clic), logo intégré ;
 *   enregistrement-<id>.html  s'ouvre dans le navigateur.
 *
 * Prototype du hackathon : le mail le dit en haut et en bas, et n'utilise aucune adresse de
 * Corsica Ferries comme expéditeur.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { Crossing, Passengers } from '../src/types/api.ts';
import { bookedCabinsLabel, crossingInfo, passengerParts } from '../src/features/booking/reservationInfo.ts';

const root = resolve(import.meta.dirname, '..');

function option(name: string, fallback: string): string {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
}
const reservationId = process.argv.slice(2).find((a, i, all) => !a.startsWith('--') && !all[i - 1]?.startsWith('--')) ?? 'FAMILLE-001';
const site = option('site', 'http://localhost:5176').replace(/\/$/, '');
const api = option('api', 'http://127.0.0.1:8000').replace(/\/$/, '');
/** Expéditeur affiché : votre propre adresse si le mail est réellement envoyé (jamais une adresse de Corsica Ferries). */
const from = option('from', 'prototype@example.com');
/** Destinataires affichés, séparés par des virgules. */
const to = option('to', 'vous@example.com').split(',').map(a => a.trim()).filter(Boolean);

interface BackendReservation {
  reservationId: string;
  navire: string;
  passagers: Passengers;
  nbCabinesAChoisir: number;
  cabinesChoisies: (string | { numero: string })[];
  categorie?: string;
  placesParCabine?: number;
  traversee?: Crossing;
  source?: string;
}

async function load(): Promise<BackendReservation> {
  const url = `${api}/reservation/${encodeURIComponent(reservationId)}/cabines`;
  let res: Response;
  try {
    res = await fetch(url);
  } catch {
    console.error(`Backend injoignable (${api}). Lancez-le dans app/back : uv run fastapi dev app/main.py`);
    process.exit(1);
  }
  if (!res.ok) {
    console.error(`Réservation ${reservationId} : le backend répond ${res.status} (${url}).`);
    process.exit(1);
  }
  return await res.json() as BackendReservation;
}

const escape = (text: string) => text.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const wrap76 = (b64: string) => b64.replace(/.{1,76}/g, line => `${line}\r\n`);
const b64 = (text: string) => wrap76(Buffer.from(text, 'utf8').toString('base64'));
const header = (text: string) => `=?UTF-8?B?${Buffer.from(text, 'utf8').toString('base64')}?=`;

const data = await load();
const link = `${site}/module/booking?reservationId=${encodeURIComponent(data.reservationId)}`;
const n = data.nbCabinesAChoisir;
const yourCabin = n > 1 ? `vos ${n} cabines` : 'votre cabine';
const trip = data.traversee ? crossingInfo(data.traversee) : null;
const chosen = data.cabinesChoisies.map(c => typeof c === 'string' ? c : c.numero);
const people = [...passengerParts(data.passagers), data.passagers.animaux > 0 ? (data.passagers.animaux > 1 ? `${data.passagers.animaux} animaux` : '1 animal') : null]
  .filter(Boolean).join(', ');
const booked = bookedCabinsLabel(data as never);
const fictive = data.source === 'fictif';

const subject = trip
  ? `Choisissez ${yourCabin} · ${trip.route}, ${trip.date?.toLowerCase() ?? ''}`.replace(/, $/, '')
  : `Choisissez ${yourCabin} · réservation ${data.reservationId}`;

// Récapitulatif : uniquement ce que l'API fournit.
const rows: [string, string][] = [['Réservation', data.reservationId]];
if (trip) {
  rows.push(['Traversée', `${trip.route} · ${data.navire}`]);
  if (trip.date) rows.push(['Date', trip.date]);
  const times = [trip.departure && `Départ ${trip.departure}`, trip.arrival && `arrivée ${trip.arrival}${trip.arrivalDay ? ` ${trip.arrivalDay}` : ''}`].filter(Boolean).join(' · ');
  if (times) rows.push(['Horaires', times]);
} else rows.push(['Navire', data.navire]);
if (people) rows.push(['Passagers', people]);
if (booked) rows.push([n > 1 ? 'Cabines réservées' : 'Cabine réservée', booked.charAt(0).toUpperCase() + booked.slice(1)]);
if (chosen.length) rows.push([n > 1 ? 'Vos cabines' : 'Votre cabine', `${chosen.join(', ')} (déjà choisie${chosen.length > 1 ? 's' : ''}, modifiable)`]);

const intro = chosen.length
  ? `Vous avez déjà choisi ${chosen.length > 1 ? 'les cabines' : 'la cabine'} ${chosen.join(' et ')}. Vous pouvez encore changer d’avis jusqu’au départ.`
  : `Votre réservation est faite et payée. Il ne vous reste qu’à choisir ${yourCabin} : vos informations sont déjà connues, rien à ressaisir.`;
const how = 'Un conseiller vous pose quelques questions (hublot, mal de mer, animal…) et vous montre sur le plan du navire la cabine qui vous convient, photos à l’appui.';
const notice = `Prototype réalisé pour le hackathon de l’Université de Corse (défi Corsica Ferries). Ce message n’est pas envoyé par Corsica Ferries.${fictive ? ' Réservation de démonstration : données fictives.' : ''}`;

function html(logoSrc: string): string {
  const row = ([k, v]: [string, string]) => `<tr>
          <td style="padding:8px 0;border-bottom:1px solid #dce0ec;font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:.04em;color:#555a7a;width:38%;vertical-align:top;">${escape(k)}</td>
          <td style="padding:8px 0;border-bottom:1px solid #dce0ec;font-size:14px;font-weight:600;color:#1d2150;">${escape(v)}</td>
        </tr>`;
  return `<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escape(subject)}</title>
</head>
<body style="margin:0;padding:0;background:#f4f5fa;">
<div style="display:none;max-height:0;overflow:hidden;">${escape(`Choisissez ${yourCabin} en quelques clics, réservation ${data.reservationId}.`)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f5fa;">
  <tr><td align="center" style="padding:24px 12px;">
    <table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;background:#ffffff;border-radius:16px;overflow:hidden;font-family:Montserrat,Arial,Helvetica,sans-serif;color:#1d2150;">
      <tr><td style="background:#252b6a;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
          <td style="background:#ffed00;padding:14px 20px;width:1%;"><img src="${logoSrc}" width="126" height="44" alt="Corsica Ferries" style="display:block;border:0;"></td>
          <td style="padding:12px 20px;color:#ffffff;font-size:15px;font-weight:700;">Corsica Ferries<br>
            <span style="display:inline-block;margin-top:6px;padding:3px 8px;border-radius:6px;background:#ffed00;color:#252b6a;font-size:11px;font-weight:700;">Prototype hackathon · non officiel</span></td>
        </tr></table>
      </td></tr>
      <tr><td style="padding:32px 32px 8px;">
        <p style="margin:0 0 8px;font-size:12px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:#555a7a;">Votre traversée approche</p>
        <h1 style="margin:0 0 14px;font-size:24px;line-height:1.25;color:#1d2150;">Choisissez ${escape(yourCabin)} à bord du ${escape(data.navire)}</h1>
        <p style="margin:0;font-size:15px;line-height:1.55;color:#3a3f63;">Bonjour,<br>${escape(intro)}</p>
      </td></tr>
      <tr><td style="padding:16px 32px 8px;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
        ${rows.map(row).join('\n        ')}
        </table>
      </td></tr>
      <tr><td align="center" style="padding:24px 32px 8px;">
        <a href="${escape(link)}" style="display:inline-block;padding:14px 32px;background:#ffed00;border:3px solid #ffed00;border-radius:3px;color:#252b6a;font-size:15px;font-weight:700;text-transform:uppercase;text-decoration:none;">${chosen.length ? 'Voir ou changer ma cabine' : 'Choisir ma cabine'}</a>
      </td></tr>
      <tr><td style="padding:16px 32px 28px;font-size:14px;line-height:1.55;color:#3a3f63;">
        ${escape(how)}
        <p style="margin:16px 0 0;font-size:12px;line-height:1.5;color:#555a7a;">Le bouton ne s’ouvre pas ? Copiez ce lien dans votre navigateur :<br><a href="${escape(link)}" style="color:#252b6a;word-break:break-all;">${escape(link)}</a></p>
      </td></tr>
      <tr><td style="padding:16px 32px;background:#eef0f7;font-size:11px;line-height:1.5;color:#555a7a;">${escape(notice)}</td></tr>
    </table>
  </td></tr>
</table>
</body>
</html>
`;
}

const text = [
  'PROTOTYPE HACKATHON, NON OFFICIEL',
  '',
  `Choisissez ${yourCabin} à bord du ${data.navire}`,
  '',
  'Bonjour,',
  intro,
  '',
  ...rows.map(([k, v]) => `${k} : ${v}`),
  '',
  `${chosen.length ? 'Voir ou changer ma cabine' : 'Choisir ma cabine'} : ${link}`,
  '',
  how,
  '',
  notice,
  '',
].join('\r\n');

const logo = readFileSync(join(root, 'src/assets/brand/corsica-ferries-logo.png'));
const stamp = `${Date.now().toString(36)}.${data.reservationId}`;
const [rel, alt] = [`rel-${stamp}`, `alt-${stamp}`];
const eml = [
  `From: ${header('Corsica Ferries (prototype)')} <${from}>`,
  `To: ${to.map(a => `<${a}>`).join(', ')}`,
  `Subject: ${header(subject)}`,
  `Date: ${new Date().toUTCString()}`,
  `Message-ID: <${stamp}@example.com>`,
  'MIME-Version: 1.0',
  `Content-Type: multipart/related; boundary="${rel}"; type="multipart/alternative"`,
  '',
  `--${rel}`,
  `Content-Type: multipart/alternative; boundary="${alt}"`,
  '',
  `--${alt}`,
  'Content-Type: text/plain; charset=UTF-8',
  'Content-Transfer-Encoding: base64',
  '',
  b64(text),
  `--${alt}`,
  'Content-Type: text/html; charset=UTF-8',
  'Content-Transfer-Encoding: base64',
  '',
  b64(html('cid:logo@corsica-ferries')),
  `--${alt}--`,
  '',
  `--${rel}`,
  'Content-Type: image/png; name="logo.png"',
  'Content-Transfer-Encoding: base64',
  'Content-ID: <logo@corsica-ferries>',
  'Content-Disposition: inline; filename="logo.png"',
  '',
  wrap76(logo.toString('base64')),
  `--${rel}--`,
  '',
].join('\r\n');

const out = join(root, 'artifacts/emails');
mkdirSync(out, { recursive: true });
const base = join(out, `enregistrement-${data.reservationId}`);
writeFileSync(`${base}.eml`, eml);
writeFileSync(`${base}.html`, html(`data:image/png;base64,${logo.toString('base64')}`));
console.log(`Mail « ${subject} »`);
console.log(`  lien   ${link}`);
console.log(`  Mail   ${base}.eml`);
console.log(`  page   ${base}.html`);
