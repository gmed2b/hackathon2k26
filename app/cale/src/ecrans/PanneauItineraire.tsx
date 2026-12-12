/**
 * Onglet Itinéraire de test : départ et arrivée (clic sur le plan, numéro de cabine, code de repère, nom de lieu),
 * PMR ; le tracé est dessiné sur chaque pont traversé et les consignes sont listées. S'il y a des fermetures, on
 * montre aussi l'itinéraire sans elles, pour voir ce qu'elles changent.
 */
import { useMemo, useState } from 'react';
import { api } from '../api';
import { useNotifier } from '../commun';
import { duree, metres } from '../format';
import { rechercher, texte } from '../modele';
import type { Itineraire } from '../types';
import { useNavire } from './contexte';

export interface PointItineraire {
  saisie: string;
  /** Ce qu'on envoie à l'API ; vide = on cherche la saisie dans le modèle. */
  reference?: string;
}

function liaisonsDe(r: Itineraire | null): string[] {
  return (r?.etapes ?? []).filter(e => e.type === 'ascenseur' || e.type === 'escalier').map(e => e.liaison ?? '');
}

/** Le formulaire et son résultat vivent dans l'espace du navire : ils survivent à un changement d'onglet. */
export interface EtatItineraire {
  depart: PointItineraire;
  arrivee: PointItineraire;
  pmr: boolean;
  version: string;
  avecFermetures: boolean;
  resultat: Itineraire | null;
  sansFermetures: Itineraire | null;
  erreur: string | null;
}

export const ITINERAIRE_VIDE: EtatItineraire = {
  depart: { saisie: '' },
  arrivee: { saisie: '' },
  pmr: false,
  version: 'brouillon',
  avecFermetures: true,
  resultat: null,
  sansFermetures: null,
  erreur: null,
};

export function PanneauItineraire(props: {
  etat: EtatItineraire;
  changer: (f: (e: EtatItineraire) => EtatItineraire) => void;
  choixPoint: 'depart' | 'arrivee' | null;
  choisirSurPlan: (c: 'depart' | 'arrivee' | null) => void;
}) {
  const nav = useNavire();
  const notifier = useNotifier();
  const { pmr, version, avecFermetures, sansFermetures, erreur } = props.etat;
  const [enCours, setEnCours] = useState(false);
  const maj = (patch: Partial<EtatItineraire>) => props.changer(e => ({ ...e, ...patch }));
  const points = { depart: props.etat.depart, arrivee: props.etat.arrivee };

  const suggestions = useMemo(() => {
    const noms = new Set<string>();
    for (const r of rechercher(nav.idx, points.depart.saisie, 8)) noms.add(r.libelle);
    for (const r of rechercher(nav.idx, points.arrivee.saisie, 8)) noms.add(r.libelle);
    return [...noms];
  }, [nav.idx, points.depart.saisie, points.arrivee.saisie]);

  /** Texte saisi → référence comprise par l'API (numéro, code de repère, identifiant, pos:…). */
  const resoudre = (p: PointItineraire): string => {
    if (p.reference) return p.reference;
    const s = p.saisie.trim();
    if (!s) return '';
    if (s.startsWith('pos:') || /^[A-Z0-9]{2,8}:[a-z]+:/.test(s)) return s;
    const numero = s.replace(/^cabine\s*/i, '');
    if (nav.idx.cabines.has(numero)) return numero;
    const repere = s.replace(/^rep[eè]re\s*/i, '');
    for (const r of nav.idx.parPont.values()) if (r.repere.some(x => String(x.properties.code).toLowerCase() === repere.toLowerCase())) return repere;
    return rechercher(nav.idx, s, 1)[0]?.reference ?? s;
  };

  const calculer = async () => {
    const de = resoudre(points.depart);
    const a = resoudre(points.arrivee);
    if (!de || !a) return maj({ erreur: 'Choisissez un départ et une arrivée.' });
    setEnCours(true);
    maj({ erreur: null, sansFermetures: null });
    try {
      const r = await api.itineraire(nav.code, de, a, pmr, version, avecFermetures);
      const sans = avecFermetures && nav.fermetures.length ? await api.itineraire(nav.code, de, a, pmr, version, false) : null;
      maj({ resultat: r, sansFermetures: sans, erreur: r.trouve ? null : (r.raison ?? 'Aucun chemin.') });
      const premier = r.trouve ? r.etapes?.[0] : undefined;
      if (premier) nav.changerPont(premier.pont);
    } catch (e) {
      maj({ resultat: null, erreur: e instanceof Error ? e.message : String(e) });
      notifier.erreur(e);
    } finally {
      setEnCours(false);
    }
  };

  const r = props.etat.resultat;
  const nomPont = (id?: string) => texte(nav.idx.parId.get(id ?? '')?.properties.name) ?? id ?? '';
  const nomLiaison = (id: string) => texte(nav.idx.parId.get(id)?.properties.name) ?? id;
  const differe = sansFermetures?.trouve !== r?.trouve || liaisonsDe(sansFermetures).join() !== liaisonsDe(r).join() || sansFermetures?.longueur_m !== r?.longueur_m;

  const champ = (cle: 'depart' | 'arrivee', libelle: string) => (
    <div className="champ">
      <span>{libelle}</span>
      <div className="ligne-champs serre">
        <input
          list="suggestions-itineraire"
          value={points[cle].saisie}
          placeholder={cle === 'depart' ? 'Garage 5C-5D, repère 7A…' : '8466, Dolce Vita…'}
          onChange={e => {
            const saisie = e.target.value;
            props.changer(e => ({ ...e, [cle]: { saisie } }));
          }}
          onKeyDown={e => e.key === 'Enter' && void calculer()}
        />
        <button
          className={props.choixPoint === cle ? 'bouton bouton-petit actif' : 'bouton bouton-petit'}
          onClick={() => props.choisirSurPlan(props.choixPoint === cle ? null : cle)}
          title="Cliquer sur le plan pour choisir ce point"
        >
          Sur le plan
        </button>
      </div>
      {points[cle].reference && <small className="aide mono">{points[cle].reference}</small>}
    </div>
  );

  return (
    <div className="panneau-defilant">
      <section className="bloc">
        <h3>Tester un itinéraire</h3>
        <datalist id="suggestions-itineraire">
          {suggestions.map(s => (
            <option key={s} value={s} />
          ))}
        </datalist>
        {champ('depart', 'Départ')}
        <button
          className="lien"
          onClick={() => props.changer(e => ({ ...e, depart: e.arrivee, arrivee: e.depart }))}
          title="Inverser départ et arrivée"
        >
          ⇅ Inverser
        </button>
        {champ('arrivee', 'Arrivée')}
        <label className="champ-case">
          <input type="checkbox" checked={pmr} onChange={e => maj({ pmr: e.target.checked })} />
          <span>Personne à mobilité réduite (sans marche)</span>
        </label>
        <label className="champ-case">
          <input type="checkbox" checked={avecFermetures} onChange={e => maj({ avecFermetures: e.target.checked })} />
          <span>
            Tenir compte des fermetures du jour {nav.fermetures.length ? <span className="pastille pastille-rouge">{nav.fermetures.length}</span> : <span className="discret">(aucune)</span>}
          </span>
        </label>
        <label className="champ">
          <span>Sur</span>
          <select value={version} onChange={e => maj({ version: e.target.value })}>
            <option value="brouillon">le brouillon</option>
            {[...nav.versions].reverse().map(v => (
              <option key={v.numero} value={String(v.numero)}>
                la version {v.numero} publiée
              </option>
            ))}
          </select>
        </label>
        <button className="bouton bouton-principal pleine-largeur" onClick={() => void calculer()} disabled={enCours}>
          {enCours ? 'Calcul…' : 'Calculer l’itinéraire'}
        </button>
        {erreur && <p className="texte-erreur">{erreur}</p>}
      </section>

      {sansFermetures && r && (
        <section className="bloc encart-comparaison">
          <h3>Sans les fermetures du jour</h3>
          {differe ? (
            <p>
              {sansFermetures.trouve ? (
                <>
                  {metres(sansFermetures.longueur_m ?? 0)}
                  {liaisonsDe(sansFermetures).length ? `, par ${liaisonsDe(sansFermetures).map(nomLiaison).join(' puis ')}` : ''}.
                </>
              ) : (
                'Aucun chemin.'
              )}{' '}
              Avec les fermetures :{' '}
              {r.trouve ? (
                <>
                  {metres(r.longueur_m ?? 0)}
                  {liaisonsDe(r).length ? `, par ${liaisonsDe(r).map(nomLiaison).join(' puis ')}` : ''}.
                </>
              ) : (
                <strong>aucun chemin{r.pmr ? ' sans marche' : ''}.</strong>
              )}
            </p>
          ) : (
            <p>Les fermetures ne changent pas cet itinéraire.</p>
          )}
        </section>
      )}

      {r?.trouve && r.etapes && (
        <section className="bloc">
          <div className="resume-itineraire">
            <strong>{metres(r.longueur_m ?? 0)}</strong>
            <span>
              environ {duree(r.duree_s ?? 0)}
              {r.duree_estimee ? ' (estimation)' : ''}
            </span>
            {r.pmr && <span className="pastille pastille-bleu">Sans marche</span>}
          </div>
          <p className="discret">
            {r.depart?.nom} → {r.arrivee?.nom} · {(r.ponts ?? []).map(p => texte(nav.idx.parId.get(p)?.properties.short_name)).join(' → ')}
          </p>
          <ol className="etapes">
            {r.etapes.map((e, i) => (
              <li key={i} className={`etape-ligne etape-${e.type}${e.pont === nav.pontId ? ' sur-ce-pont' : ''}`}>
                <button
                  onClick={() => {
                    nav.changerPont(e.pont);
                    const p = e.point ?? e.trace?.[0];
                    if (p) nav.centrer(p);
                  }}
                >
                  <span className="etape-type">
                    {e.type === 'depart' ? 'Départ' : e.type === 'arrivee' ? 'Arrivée' : e.type === 'marche' ? metres(e.distance_m ?? 0) : e.type === 'ascenseur' ? 'Ascenseur' : 'Escalier'}
                  </span>
                  <span>{e.texte}</span>
                  {(e.type === 'ascenseur' || e.type === 'escalier') && (
                    <small className="discret">
                      {nomPont(e.pont)} → {nomPont(e.vers_pont)}
                      {nav.fermes.has(e.liaison ?? '') ? ' · fermé !' : ''}
                    </small>
                  )}
                </button>
              </li>
            ))}
          </ol>
        </section>
      )}

    </div>
  );
}
