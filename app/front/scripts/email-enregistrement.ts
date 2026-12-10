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
  ? `Vous avez déjà choisi ${chosen.length > 1 ? 'les cabines' : 'la cabine'} ${chosen.join(' et ')}. Vous pouvez encore changer d’avis.`
  : `Votre réservation est faite et payée. Il ne vous reste qu’à choisir ${yourCabin} : vos informations sont déjà connues, rien à ressaisir.`;
const how = 'Un conseiller vous pose quelques questions (hublot, mal de mer, animal…) et vous montre sur le plan du navire la cabine qui vous convient, photos à l’appui.';
const notice = `Prototype réalisé pour le hackathon de l’Université de Corse (défi Corsica Ferries). Ce message n’est pas envoyé par Corsica Ferries.${fictive ? ' Réservation de démonstration : données fictives.' : ''}`;
const cta = chosen.length ? 'Voir ou changer ma cabine' : 'Choisir ma cabine';

/**
 * Photo du type de cabine payé : la même vue d'ensemble que la visite du module
 * (src/data/cabinPhotos.ts), présentée comme photo d'illustration, jamais comme LA cabine.
 */
const PHOTOS: Record<string, [file: string, caption: string]> = {
  interieure: ['cabineHO4.jpg', 'Cabine intérieure, sans hublot'],
  exterieure: ['cabineCC4.jpg', 'Cabine extérieure, avec hublot'],
  suite: ['cabineLUX.jpg', 'Suite, avec hublot'],
};
const photoInfo = data.categorie ? PHOTOS[data.categorie] : undefined;
const photo = photoInfo ? readFileSync(join(root, 'src/assets/cabins', photoInfo[0])) : null;

// Faits de la carte d'embarquement : uniquement ce que l'API fournit.
const facts: [string, string][] = [];
if (trip?.date) facts.push(['Date', trip.date]);
if (people) facts.push(['Passagers', people]);
if (booked) facts.push([n > 1 ? 'Cabines réservées' : 'Cabine réservée', booked.charAt(0).toUpperCase() + booked.slice(1)]);
facts.push(['Réservation', data.reservationId]);

const steps: [string, string][] = [
  ['Répondez à quelques questions', 'Hublot, mal de mer, animal à bord…'],
  ['Voyez la cabine sur le plan', `Le plan du ${data.navire} se place sur la cabine conseillée, photos à l’appui.`],
  ['Validez votre choix', 'Rien à ressaisir : votre réservation est déjà connue.'],
];

const FONT = "Montserrat,-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
const NAVY = '#252b6a';
const MUTED = '#4a4f7a';
const SOFT = '#f1f3f8';

function html(src: { logo: string; photo: string | null }): string {
  const fact = ([k, v]: [string, string]) => `<td class="fact" width="50%" style="width:50%;padding:8px 8px 8px 0;vertical-align:top;">
                <div style="font-size:12px;font-weight:600;color:${MUTED};">${escape(k)}</div>
                <div style="margin-top:3px;font-size:15px;font-weight:700;line-height:1.35;color:${NAVY};">${escape(v)}</div>
              </td>`;
  const factRows = Array.from({ length: Math.ceil(facts.length / 2) }, (_, i) => facts.slice(i * 2, i * 2 + 2))
    .map(pair => `<tr>${pair.map(fact).join('')}${pair.length < 2 ? '<td class="fact" width="50%"></td>' : ''}</tr>`).join('\n            ');
  const step = ([title, detail]: [string, string], i: number) => `<tr>
            <td width="32" style="width:32px;padding:10px 0;vertical-align:top;">
              <div style="width:32px;height:32px;line-height:32px;border-radius:50%;background:#ffed00;color:${NAVY};font-size:14px;font-weight:800;text-align:center;">${i + 1}</div>
            </td>
            <td style="padding:10px 0 10px 14px;vertical-align:top;">
              <div style="font-size:15px;font-weight:700;color:${NAVY};">${escape(title)}</div>
              <div style="margin-top:2px;font-size:14px;line-height:1.45;color:${MUTED};">${escape(detail)}</div>
            </td>
          </tr>`;
  const ticket = trip && trip.departure && trip.arrival && data.traversee ? `<tr><td style="padding:20px 22px 16px;">
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
              <td width="30%" style="width:30%;vertical-align:bottom;">
                <div style="font-size:28px;font-weight:800;line-height:1;letter-spacing:-.02em;color:${NAVY};">${escape(trip.departure)}</div>
                <div style="margin-top:6px;font-size:14px;font-weight:700;color:${NAVY};">${escape(data.traversee.depart)}</div>
              </td>
              <td align="center" style="padding:0 10px 4px;vertical-align:bottom;">
                ${trip.duration ? `<div style="font-size:12px;font-weight:700;color:${MUTED};">${escape(trip.duration)}</div>` : ''}
                <div style="margin:6px 0;height:0;border-top:2px dashed #bec1d4;font-size:0;line-height:0;">&nbsp;</div>
                <div style="font-size:12px;color:${MUTED};">${escape(data.navire)}</div>
              </td>
              <td width="30%" align="right" style="width:30%;vertical-align:bottom;text-align:right;">
                <div style="font-size:28px;font-weight:800;line-height:1;letter-spacing:-.02em;color:${NAVY};">${escape(trip.arrival)}</div>
                <div style="margin-top:6px;font-size:14px;font-weight:700;color:${NAVY};">${escape(data.traversee.arrivee)}${trip.arrivalDay ? `<span style="display:block;font-size:12px;font-weight:500;color:${MUTED};">${escape(trip.arrivalDay)}</span>` : ''}</div>
              </td>
            </tr></table>
          </td></tr>
          <tr><td style="padding:0 22px;"><div style="height:0;border-top:1px solid #dce0ec;font-size:0;line-height:0;">&nbsp;</div></td></tr>` : '';
  const chosenChip = chosen.length ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin-top:16px;"><tr>
            <td style="padding:8px 14px;border-radius:999px;background:#e7f3e8;font-size:13px;font-weight:700;color:#1e5b22;">✓ ${escape(`${chosen.length > 1 ? 'Cabines' : 'Cabine'} ${chosen.join(', ')} déjà choisie${chosen.length > 1 ? 's' : ''} · vous pouvez encore changer`)}</td>
          </tr></table>` : '';
  return `<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light">
<meta name="supported-color-schemes" content="light">
<title>${escape(subject)}</title>
<style>
  @media (max-width: 520px) {
    .px { padding-left: 20px !important; padding-right: 20px !important; }
    .h1 { font-size: 26px !important; }
    .fact { display: block !important; width: 100% !important; }
    .btn { display: block !important; padding-left: 16px !important; padding-right: 16px !important; }
  }
</style>
</head>
<body style="margin:0;padding:0;background:#e9ecf4;">
<div style="display:none;max-height:0;overflow:hidden;">${escape(`Choisissez ${yourCabin} en quelques clics, réservation ${data.reservationId}.`)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#e9ecf4;">
  <tr><td align="center" style="padding:28px 12px;">
    <table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;background:#ffffff;border-radius:24px;overflow:hidden;font-family:${FONT};color:${NAVY};">
      <tr><td class="px" style="background:#ffed00;padding:18px 28px;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
          <td style="vertical-align:middle;"><img src="${src.logo}" width="114" height="40" alt="Corsica Ferries" style="display:block;border:0;"></td>
          <td align="right" style="vertical-align:middle;">
            <span style="display:inline-block;padding:6px 12px;border-radius:999px;background:${NAVY};color:#ffffff;font-size:11px;font-weight:700;white-space:nowrap;">Prototype · non officiel</span>
          </td>
        </tr></table>
      </td></tr>
      ${src.photo ? `<tr><td style="font-size:0;line-height:0;"><img src="${src.photo}" width="600" alt="${escape(`Photo d’illustration : ${photoInfo![1].toLowerCase()}`)}" style="display:block;width:100%;max-width:600px;height:auto;border:0;"></td></tr>` : ''}
      <tr><td class="px" style="padding:${src.photo ? '10px' : '32px'} 32px 0;">
        ${src.photo ? `<div style="font-size:11px;color:${MUTED};">Photo d’illustration · ${escape(photoInfo![1].toLowerCase())}</div>` : ''}
        <div style="margin-top:${src.photo ? '22px' : '0'};"><span style="display:inline-block;padding:6px 12px;border-radius:999px;background:${SOFT};font-size:12px;font-weight:700;color:${NAVY};">Votre traversée approche</span></div>
        <h1 class="h1" style="margin:14px 0 6px;font-size:32px;line-height:1.15;font-weight:800;letter-spacing:-.02em;color:${NAVY};">Choisissez ${escape(yourCabin)}</h1>
        <p style="margin:0;font-size:16px;font-weight:600;color:${MUTED};">à bord du ${escape(data.navire)}</p>
        <p style="margin:18px 0 0;font-size:15px;line-height:1.6;color:#33385e;">Bonjour,<br>${escape(intro)}</p>
      </td></tr>
      <tr><td class="px" style="padding:24px 32px 0;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${SOFT};border-radius:18px;">
          ${ticket}
          <tr><td style="padding:12px 22px 14px;">
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
            ${factRows}
            </table>
          </td></tr>
        </table>
        ${chosenChip}
      </td></tr>
      <tr><td class="px" align="center" style="padding:28px 32px 6px;">
        <a class="btn" href="${escape(link)}" style="display:inline-block;padding:17px 44px;border-radius:999px;background:#ffed00;color:${NAVY};font-size:16px;font-weight:800;text-decoration:none;text-align:center;">${escape(cta)}&nbsp;&nbsp;→</a>
      </td></tr>
      <tr><td class="px" style="padding:28px 32px 4px;">
        <div style="height:0;border-top:1px solid #e3e6ef;font-size:0;line-height:0;">&nbsp;</div>
        <h2 style="margin:24px 0 6px;font-size:18px;font-weight:800;color:${NAVY};">Comment ça marche</h2>
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
          ${steps.map(step).join('\n          ')}
        </table>
      </td></tr>
      <tr><td class="px" style="padding:16px 32px 30px;">
        <p style="margin:0;font-size:12px;line-height:1.5;color:${MUTED};">Le bouton ne s’ouvre pas ? Copiez ce lien dans votre navigateur :<br><a href="${escape(link)}" style="color:${NAVY};word-break:break-all;">${escape(link)}</a></p>
      </td></tr>
    </table>
    <table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;font-family:${FONT};">
      <tr><td align="center" style="padding:18px 24px 8px;font-size:11px;line-height:1.55;color:${MUTED};">${escape(notice)}</td></tr>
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
  `${cta} : ${link}`,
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
  b64(html({ logo: 'cid:logo@corsica-ferries', photo: photo ? 'cid:photo@corsica-ferries' : null })),
  `--${alt}--`,
  '',
  `--${rel}`,
  'Content-Type: image/png; name="logo.png"',
  'Content-Transfer-Encoding: base64',
  'Content-ID: <logo@corsica-ferries>',
  'Content-Disposition: inline; filename="logo.png"',
  '',
  wrap76(logo.toString('base64')),
  ...(photo ? [
    `--${rel}`,
    'Content-Type: image/jpeg; name="cabine.jpg"',
    'Content-Transfer-Encoding: base64',
    'Content-ID: <photo@corsica-ferries>',
    'Content-Disposition: inline; filename="cabine.jpg"',
    '',
    wrap76(photo.toString('base64')),
  ] : []),
  `--${rel}--`,
  '',
].join('\r\n');

const out = join(root, 'artifacts/emails');
mkdirSync(out, { recursive: true });
const base = join(out, `enregistrement-${data.reservationId}`);
writeFileSync(`${base}.eml`, eml);
writeFileSync(`${base}.html`, html({
  logo: `data:image/png;base64,${logo.toString('base64')}`,
  photo: photo ? `data:image/jpeg;base64,${photo.toString('base64')}` : null,
}));
console.log(`Mail « ${subject} »`);
console.log(`  lien   ${link}`);
console.log(`  Mail   ${base}.eml`);
console.log(`  page   ${base}.html`);
