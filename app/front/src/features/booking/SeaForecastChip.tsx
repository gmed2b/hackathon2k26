import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, Check, ChevronRight, RefreshCw, Waves, X } from 'lucide-react';
import { useApp } from '../../app/context';
import { useAdvisor } from '../../stores/advisorStore';
import type { SeaForecast } from '../../services/meteoMarine';
import { PREFER_MIDSHIP_LABEL, useMidshipPreferred, usePreferMidship } from './advisor/seaAdvice';
import {
  BEYOND_HORIZON_TEXT, NBSP, RETRYABLE, UNAVAILABLE_REASON, UNAVAILABLE_TEXT, celsius, chipLabel, chipText, fetchedLabel, hourLabel,
  isRough, kmh, meters, roughAdvice, sector, seaPhrase, skyLabel, windFrom,
} from './seaForecastText';
import { useCrossingForecast } from './useSeaForecast';
import { SeaGlyph, SkyGlyph, WindArrow, WindGlyph } from './WeatherGlyphs';
import type { SkyAt } from '../../services/meteoMarine';

const OPEN_METEO = 'https://open-meteo.com/';
const dash = '—';

/**
 * Pastille « état de la mer » de la traversée réservée (bandeau de la réservation, billet de l'étape 1).
 * « Mer peu agitée · vagues 1,2 m · vent 15 km/h » ; un clic ou Entrée ouvre le détail (par point, heure par
 * heure, source et heure de récupération). Sans prévision, elle le dit : jamais de valeur par défaut.
 * Le détail est une boîte de dialogue native (Échap, focus gardé), rattachée à .fp-root pour que les styles
 * du bandeau qui l'accueille ne s'y appliquent pas.
 */
export function SeaForecastChip({ variant = 'chip' }: {
  /**
   * `chip` : la pastille sur une ligne (récapitulatif, mode intégré). `panel` : la météo de la traversée en grand,
   * moitié droite du bandeau de l'étape 1 (mer, vent, ciel aux deux ports), avec des icônes animées.
   */
  variant?: 'chip' | 'panel';
} = {}) {
  const forecast = useCrossingForecast();
  const preferred = useMidshipPreferred();
  const preferMidship = usePreferMidship();
  const { runtime } = useApp();
  const go = useAdvisor(s => s.go);
  const setAdvisorOpen = useAdvisor(s => s.setAdvisorOpen);
  const [open, setOpen] = useState(false);
  const [host, setHost] = useState<Element | null>(null);
  const anchor = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  const status = forecast?.entry.status ?? null;
  // La boîte de dialogue est rattachée à .fp-root (trouvé depuis la pastille, une fois celle-ci affichée).
  useEffect(() => {
    const found = anchor.current?.closest('.fp-root') ?? null;
    if (found !== host) setHost(found);
  });

  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (open && !d.open) {
      if (typeof d.showModal === 'function') d.showModal(); else d.setAttribute('open', '');
    } else if (!open && d.open) {
      if (typeof d.close === 'function') d.close(); else d.removeAttribute('open');
    }
  }, [open, host, status]);

  // Échap ou fermeture native : l'état suit, et le focus revient à la pastille.
  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    const onClose = () => { setOpen(false); trigger.current?.focus({ preventScroll: true }); };
    d.addEventListener('close', onClose);
    return () => d.removeEventListener('close', onClose);
  }, [host, status]);

  if (!forecast) return null;
  const { entry, crossing, retry } = forecast;
  const panel = variant === 'panel';
  const root = panel ? 'fp-sea fp-wx' : 'fp-sea';

  if (entry.status === 'loading') {
    return <div className={root} data-state="loading" ref={anchor}>
      <p className="fp-sea__note"><Waves className="fp-icon" aria-hidden /> {panel ? 'Météo de votre traversée…' : 'Prévision de mer…'}</p>
    </div>;
  }
  if (entry.status === 'beyond-horizon') {
    return <div className={root} data-state="horizon" ref={anchor}>
      <p className="fp-sea__note"><Waves className="fp-icon" aria-hidden /> {BEYOND_HORIZON_TEXT}.</p>
    </div>;
  }

  const ok = entry.status === 'ok' ? entry.forecast : null;
  const rough = ok ? isRough(ok) : false;
  const close = () => setOpen(false);
  const onPrefer = () => {
    preferMidship();
    close();
    // Le plan et le conseiller montrent aussitôt la cabine conseillée avec ce critère.
    go('choix');
    if (!runtime.embedded) setAdvisorOpen(true);
  };
  // Une Échap dans la boîte ne ferme qu'elle (pas le conseiller ouvert derrière).
  const onKeyDown = (e: KeyboardEvent<HTMLDialogElement>) => { if (e.key === 'Escape') e.stopPropagation(); };

  const body = <dialog ref={dialog} className="fp-sea__dialog" aria-labelledby={titleId} onKeyDown={onKeyDown}
    onClick={e => { if (e.target === e.currentTarget) close(); }}>
    <div className="fp-sea__panel">
      <header className="fp-sea__head">
        <h2 id={titleId} className="fp-subtitle">Mer et vent prévus pour votre traversée</h2>
        <button type="button" className="fp-btn fp-btn--icon fp-btn--ghost" onClick={close} aria-label="Fermer"><X className="fp-icon" aria-hidden /></button>
      </header>
      <p className="fp-sea__trip">
        {crossing.depart} → {crossing.arrivee} · {hourLabel(crossing.dateDepart, true)} → {hourLabel(crossing.dateArrivee, true)}
      </p>
      {ok ? <Detail forecast={ok} rough={rough} preferred={preferred} dateDepart={crossing.dateDepart} onPrefer={onPrefer} />
        : entry.status === 'unavailable' && <>
          <p className="fp-sea__verdict"><strong>{UNAVAILABLE_TEXT}.</strong> {UNAVAILABLE_REASON[entry.reason]}</p>
          <p className="fp-sea__method">Aucune valeur n’est affichée sans prévision.</p>
          {RETRYABLE.includes(entry.reason) && <button type="button" className="fp-btn fp-btn--secondary" onClick={retry}>
            <RefreshCw className="fp-icon" aria-hidden /> Réessayer
          </button>}
        </>}
    </div>
  </dialog>;

  const state = ok ? (rough ? 'rough' : 'calm') : 'unavailable';
  const credit = ok && <a className="fp-sea__credit" href={OPEN_METEO} target="_blank" rel="noopener noreferrer">Prévision Open-Meteo</a>;

  if (panel) {
    return <div className={root} data-state={state} ref={anchor}>
      <button ref={trigger} type="button" className="fp-wx__card" aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(true)}
        aria-label={ok ? panelLabel(ok) : `Météo de votre traversée${NBSP}: ${UNAVAILABLE_TEXT.toLowerCase()}. Afficher le détail.`}>
        <span className="fp-wx__head">
          <span>Météo de votre traversée</span>
          <span className="fp-wx__more">Détail<ChevronRight className="fp-icon" aria-hidden /></span>
        </span>
        {ok ? <span className="fp-wx__grid">
          <span className="fp-wx__item fp-wx__item--sea">
            <SeaGlyph code={ok.sea.code} />
            <span className="fp-wx__text">
              <strong>{rough && <AlertTriangle className="fp-icon" aria-hidden />}{seaPhrase(ok)}</strong>
              <small>vagues jusqu’à {meters(ok.wave.value)}</small>
            </span>
          </span>
          <span className="fp-wx__item">
            <WindGlyph />
            <span className="fp-wx__text">
              <strong>{ok.wind ? `Vent ${kmh(ok.wind.value)}` : 'Vent non disponible'}</strong>
              {ok.wind?.direction != null && <small><WindArrow from={ok.wind.direction} />{windFrom(ok.wind.direction)}</small>}
            </span>
          </span>
          {(ok.sky.depart || ok.sky.arrivee) && <span className="fp-wx__item fp-wx__item--sky">
            {ok.sky.depart && <SkyLine sky={ok.sky.depart} port={ok.from.nom} />}
            {ok.sky.arrivee && <SkyLine sky={ok.sky.arrivee} port={ok.to.nom} />}
          </span>}
        </span>
          : <span className="fp-wx__none"><Waves className="fp-icon" aria-hidden /> {UNAVAILABLE_TEXT}</span>}
      </button>
      {credit}
      {host && createPortal(body, host)}
    </div>;
  }

  return <div className="fp-sea" data-state={state} ref={anchor}>
    <button ref={trigger} type="button" className="fp-sea__chip" aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(true)}
      aria-label={ok ? chipLabel(ok) : `${UNAVAILABLE_TEXT}${NBSP}: prévision de mer pour votre traversée. Afficher le détail.`}>
      {rough ? <AlertTriangle className="fp-icon" aria-hidden /> : <Waves className="fp-icon" aria-hidden />}
      <span className="fp-sea__text">{ok ? chipText(ok) : UNAVAILABLE_TEXT}</span>
      <ChevronRight className="fp-icon fp-sea__more" aria-hidden />
    </button>
    {credit}
    {host && createPortal(body, host)}
  </div>;
}

/** Une ligne du ciel : l'icône, le port, la température (le libellé du temps est lu et au survol). */
function SkyLine({ sky, port }: { sky: SkyAt; port: string }) {
  return <span className="fp-wx__sky" title={`${port}${NBSP}: ${skyLabel(sky.code).toLowerCase()}`}>
    <SkyGlyph code={sky.code} isDay={sky.isDay} />
    <span>{port}</span>
    <strong>{sky.temperature === null ? dash : celsius(sky.temperature)}</strong>
  </span>;
}

/** Ce que lit un lecteur d'écran sur le panneau : il commence par le texte visible, puis chaque valeur. */
function panelLabel(f: SeaForecast): string {
  const sky = (s: SkyAt | null, where: string) => s && `${where}${NBSP}: ${skyLabel(s.code).toLowerCase()}${s.temperature === null ? '' : `, ${celsius(s.temperature)}`}`;
  return [
    `Météo de votre traversée${NBSP}: ${seaPhrase(f).toLowerCase()}, vagues jusqu’à ${meters(f.wave.value)}`,
    f.wind ? `vent jusqu’à ${kmh(f.wind.value)}${f.wind.direction === null ? '' : ` ${windFrom(f.wind.direction)}`}` : 'vent non disponible',
    sky(f.sky.depart, `${f.from.nom} au départ`),
    sky(f.sky.arrivee, `${f.to.nom} à l’arrivée`),
  ].filter(Boolean).join(', ') + '. Afficher le détail.';
}

function Detail({ forecast: f, rough, preferred, dateDepart, onPrefer }: {
  forecast: SeaForecast; rough: boolean; preferred: boolean; dateDepart: string; onPrefer: () => void;
}) {
  const near = (nom: string) => `près ${/^[aeiouyàâéèêîïôû]/i.test(nom) ? 'd’' : 'de '}${nom}`;
  const where = { depart: near(f.from.nom), large: 'au large', arrivee: near(f.to.nom) };
  const overnight = f.window.start.slice(0, 10) !== f.window.end.slice(0, 10);
  const m = (v: number | null) => (v === null ? dash : meters(v));
  const k = (v: number | null) => (v === null ? dash : kmh(v));
  return <>
    <p className="fp-sea__verdict">
      <strong>{seaPhrase(f)}</strong> (degré {f.sea.code} sur 9 de l’échelle de Douglas).
    </p>
    <ul className="fp-sea__facts">
      <li>Vagues{NBSP}: jusqu’à <strong>{meters(f.wave.value)}</strong> ({where[f.wave.point]}, vers {hourLabel(f.wave.time, overnight)})</li>
      {f.swell && <li>Dont houle{NBSP}: jusqu’à {meters(f.swell.value)}</li>}
      <li>Vent{NBSP}: {f.wind
        ? <>jusqu’à <strong>{kmh(f.wind.value)}</strong>{f.wind.direction !== null && `, secteur ${sector(f.wind.direction)}`}{f.gusts && `, rafales jusqu’à ${kmh(f.gusts.value)}`}</>
        : 'prévision non disponible'}</li>
      {f.sky.depart && <li>Au départ ({f.from.nom}, {hourLabel(f.sky.depart.time, overnight)}){NBSP}: {skyLabel(f.sky.depart.code).toLowerCase()}{f.sky.depart.temperature !== null && `, ${celsius(f.sky.depart.temperature)}`}</li>}
      {f.sky.arrivee && <li>À l’arrivée ({f.to.nom}, {hourLabel(f.sky.arrivee.time, overnight)}){NBSP}: {skyLabel(f.sky.arrivee.code).toLowerCase()}{f.sky.arrivee.temperature !== null && `, ${celsius(f.sky.arrivee.temperature)}`}</li>}
    </ul>

    {rough && <div className="fp-sea__advice">
      <p>{roughAdvice(f, dateDepart)}</p>
      {preferred
        ? <p className="fp-sea__done"><Check className="fp-icon" aria-hidden /> Le conseiller privilégie déjà le milieu du navire et les ponts bas.</p>
        : <button type="button" className="fp-btn fp-btn--primary" onClick={onPrefer}>{PREFER_MIDSHIP_LABEL}</button>}
      <small>Une suggestion{NBSP}: le choix de la cabine reste le vôtre.</small>
    </div>}

    <div className="fp-sea__scroll">
      <table className="fp-sea__table">
        <caption>Par point{NBSP}: le plus fort pendant la traversée</caption>
        <thead><tr><th scope="col">Point</th><th scope="col">Vagues</th><th scope="col">Houle</th><th scope="col">Vent</th><th scope="col">Rafales</th></tr></thead>
        <tbody>{f.points.map(p => <tr key={p.point.id}>
          <th scope="row" title={p.point.label}>{p.point.short}</th><td>{m(p.wave)}</td><td>{m(p.swell)}</td><td>{k(p.wind)}</td><td>{k(p.gusts)}</td>
        </tr>)}</tbody>
      </table>
    </div>

    <details className="fp-sea__hours">
      <summary>Heure par heure</summary>
      <div className="fp-sea__scroll">
        <table className="fp-sea__table">
          <caption>Chaque heure{NBSP}: le plus fort des trois points</caption>
          <thead><tr><th scope="col">Heure</th><th scope="col">Vagues</th><th scope="col">Houle</th><th scope="col">Vent</th><th scope="col">Rafales</th></tr></thead>
          <tbody>{f.hours.map(h => <tr key={h.time}>
            <th scope="row">{hourLabel(h.time, overnight)}</th><td>{m(h.wave)}</td><td>{m(h.swell)}</td><td>{k(h.wind)}</td><td>{k(h.gusts)}</td>
          </tr>)}</tbody>
        </table>
      </div>
    </details>

    <p className="fp-sea__method">
      Valeurs les plus fortes prévues entre {hourLabel(f.window.start, overnight)} et {hourLabel(f.window.end, overnight)}, en trois points{NBSP}:
      le port de départ, le milieu du trajet à vol d’oiseau (pas la route exacte du navire) et le port d’arrivée.
      Hauteur significative des vagues{NBSP}; état de la mer selon l’échelle de Douglas de l’OMM, termes de Météo-France.
      Ciel et température{NBSP}: sur chaque port, à l’heure pleine du départ et à celle qui suit l’arrivée.
      Prévision indicative{NBSP}: elle ne remplace pas les informations de la compagnie.
    </p>
    <p className="fp-sea__source">
      Prévision <a href={OPEN_METEO} target="_blank" rel="noopener noreferrer">Open-Meteo</a> (données sous licence CC BY 4.0),
      récupérée le {fetchedLabel(f.fetchedAt)}.
    </p>
  </>;
}
