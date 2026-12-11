/** Panneau de gauche de l'onglet Plan : recherche, outils de création, calques, légende, liaisons du pont. */
import { useMemo, useState } from 'react';
import type { Calques } from '../composants/Plan';
import { BadgeSource } from '../composants/Champs';
import { pluriel } from '../format';
import { COULEURS, COULEURS_SIGNALETIQUE, etatSource, nomDe, rechercher, sourceDe, texte } from '../modele';
import { useNavire } from './contexte';

export type Outil = 'selection' | 'espace' | 'porte' | 'repere' | 'lieu' | 'equipement';

const OUTILS: { id: Outil; libelle: string; aide: string }[] = [
  { id: 'selection', libelle: 'Sélection', aide: 'Cliquez un élément pour le modifier ; glissez un repère ou un lieu pour le déplacer.' },
  { id: 'espace', libelle: 'Espace', aide: 'Glissez sur le plan pour tracer un espace rectangulaire.' },
  { id: 'porte', libelle: 'Porte', aide: 'Cliquez les deux espaces à relier : la porte se pose sur leur mur commun.' },
  { id: 'repere', libelle: 'Repère QR', aide: 'Cliquez où l’affiche sera collée.' },
  { id: 'lieu', libelle: 'Lieu', aide: 'Restaurant, bar, boutique : cliquez où le placer.' },
  { id: 'equipement', libelle: 'Équipement', aide: 'Toilettes, information, défibrillateur… : cliquez où le placer.' },
];

const NOMS_CALQUES: { id: keyof Calques; libelle: string }[] = [
  { id: 'etiquettes', libelle: 'Numéros et noms' },
  { id: 'portes', libelle: 'Portes' },
  { id: 'zones', libelle: 'Zones (garages)' },
  { id: 'reperes', libelle: 'Repères QR' },
  { id: 'lieux', libelle: 'Lieux et équipements' },
];

const NOMS_ETATS: Record<string, string> = {
  verifie: 'Vérifié', 'a-verifier': 'À vérifier', estime: 'Estimé ou interpolé', fictif: 'Fictif', inconnu: 'Sans provenance',
};

export function PanneauPlan(props: {
  outil: Outil;
  changerOutil: (o: Outil) => void;
  porteA: string | null;
  porteVersExterieur: () => void;
  calques: Calques;
  changerCalques: (c: Calques) => void;
  fondDisponible: boolean;
  fondDeclare: boolean;
}) {
  const nav = useNavire();
  const [requete, setRequete] = useState('');
  const resultats = useMemo(() => rechercher(nav.idx, requete), [nav.idx, requete]);
  const contenu = nav.idx.parPont.get(nav.pontId);
  const pont = nav.idx.parId.get(nav.pontId);

  const types = useMemo(() => {
    const m = new Map<string, number>();
    for (const u of contenu?.unit ?? []) m.set(u.properties.cf?.type ?? 'autre', (m.get(u.properties.cf?.type ?? 'autre') ?? 0) + 1);
    return [...m].sort((a, b) => b[1] - a[1]);
  }, [contenu]);

  const etats = useMemo(() => {
    const m = new Map<string, number>();
    for (const f of [...(contenu?.unit ?? []), ...(contenu?.opening ?? []), ...(contenu?.repere ?? [])]) {
      const e = etatSource(f.feature_type === 'repere' ? f.properties.source : sourceDe(f)).niveau;
      m.set(e, (m.get(e) ?? 0) + 1);
    }
    return m;
  }, [contenu]);

  const liaisons = useMemo(
    () =>
      [...nav.idx.parId.values()].filter(
        r => r.feature_type === 'relationship' && (r.properties.intermediary ?? []).some((x: { id: string }) => nav.idx.parId.get(x.id)?.properties.level_id === nav.pontId),
      ),
    [nav.idx, nav.pontId],
  );

  const aller = (id: string) => {
    nav.selectionner(id, { centrer: true });
    setRequete('');
  };

  const outil = OUTILS.find(o => o.id === props.outil)!;

  return (
    <div className="panneau-defilant">
      <section className="bloc">
        <label className="recherche">
          <span className="visuellement-cache">Rechercher</span>
          <input
            type="search"
            placeholder="Cabine 7457, repère 7A, Dolce Vita…"
            value={requete}
            onChange={e => setRequete(e.target.value)}
            onKeyDown={e => {
              if (e.key === 'Enter' && resultats[0]) aller(resultats[0].id);
            }}
          />
        </label>
        {requete && (
          <ul className="resultats">
            {resultats.length === 0 && <li className="vide">Aucun résultat.</li>}
            {resultats.map(r => (
              <li key={r.id + r.libelle}>
                <button onClick={() => aller(r.id)}>
                  <strong>{r.libelle}</strong>
                  <span>{r.detail}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="bloc">
        <h3>Outils</h3>
        <div className="outils" role="radiogroup" aria-label="Outil">
          {OUTILS.map(o => (
            <button
              key={o.id}
              role="radio"
              aria-checked={o.id === props.outil}
              className={o.id === props.outil ? 'outil actif' : 'outil'}
              onClick={() => props.changerOutil(o.id)}
              title={o.aide}
            >
              {o.libelle}
            </button>
          ))}
        </div>
        <p className="aide">{outil.aide}</p>
        {props.outil === 'porte' && props.porteA && (
          <button className="bouton bouton-petit" onClick={props.porteVersExterieur}>
            Porte vers l’extérieur (hors plan)
          </button>
        )}
      </section>

      <section className="bloc">
        <div className="bloc-titre">
          <h3>{texte(pont?.properties.name) ?? 'Pont'}</h3>
          <button className="lien" onClick={() => nav.selectionner(nav.pontId)}>
            Modifier le pont
          </button>
        </div>
        <p className="discret">
          {pluriel(contenu?.unit.length ?? 0, 'espace')} · {pluriel(contenu?.opening.length ?? 0, 'porte')} ·{' '}
          {pluriel(contenu?.repere.length ?? 0, 'repère')} · altitude {String(pont?.properties.cf?.altitude_m ?? '—')} m{' '}
          <BadgeSource source={pont?.properties.cf?.source} />
        </p>
        {liaisons.length > 0 && (
          <ul className="liste-compacte">
            {liaisons.map(r => (
              <li key={r.id}>
                <button className="lien-liaison" onClick={() => nav.selectionner(r.id, { centrer: true })}>
                  <span
                    className="pastille-couleur"
                    style={{ background: COULEURS_SIGNALETIQUE[String(r.properties.cf?.couleur ?? '').toLowerCase()] ?? '#8a8d94' }}
                  />
                  {nomDe(r)}
                  {r.properties.cf?.pictogramme && !nomDe(r).toLowerCase().includes(String(r.properties.cf.pictogramme).toLowerCase()) ? (
                    <span className="discret"> · {r.properties.cf.pictogramme}</span>
                  ) : null}
                  {nav.fermes.has(r.id) && <span className="pastille pastille-rouge">fermé</span>}
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="bloc">
        <h3>Calques</h3>
        {NOMS_CALQUES.map(c => (
          <label key={c.id} className="champ-case">
            <input type="checkbox" checked={props.calques[c.id]} onChange={e => props.changerCalques({ ...props.calques, [c.id]: e.target.checked })} />
            <span>{c.libelle}</span>
          </label>
        ))}
        <label className="champ-case" title={props.fondDeclare && !props.fondDisponible ? 'Image non servie : l’API ne publie pas encore les fonds de pont (voir README).' : undefined}>
          <input
            type="checkbox"
            disabled={!props.fondDisponible}
            checked={props.calques.fond && props.fondDisponible}
            onChange={e => props.changerCalques({ ...props.calques, fond: e.target.checked })}
          />
          <span>
            Plan général en fond
            {!props.fondDeclare && <span className="discret"> (aucun pour ce pont)</span>}
            {props.fondDeclare && !props.fondDisponible && <span className="discret"> (image indisponible)</span>}
          </span>
        </label>
        <label className="champ-case">
          <input type="checkbox" checked={props.calques.provenance} onChange={e => props.changerCalques({ ...props.calques, provenance: e.target.checked })} />
          <span>Colorer par provenance</span>
        </label>
      </section>

      <section className="bloc">
        <h3>{props.calques.provenance ? 'Provenance des données du pont' : 'Légende'}</h3>
        {props.calques.provenance ? (
          <ul className="legende">
            {['verifie', 'a-verifier', 'estime', 'fictif', 'inconnu']
              .filter(e => etats.get(e))
              .map(e => (
                <li key={e}>
                  <span className={`case-legende provenance-${e}`} />
                  {NOMS_ETATS[e]} <span className="discret">{etats.get(e)}</span>
                </li>
              ))}
          </ul>
        ) : (
          <ul className="legende">
            {types.map(([t, n]) => (
              <li key={t}>
                <span className="case-legende" style={{ background: COULEURS[t] === 'none' ? 'transparent' : COULEURS[t] }} />
                {t} <span className="discret">{n}</span>
              </li>
            ))}
            <li>
              <span className="case-legende case-ferme" />
              fermé aujourd’hui
            </li>
          </ul>
        )}
        <p className="aide">
          Rien n’est vérifié sur place tant que la case « Vérifié » n’est pas cochée : {etats.get('verifie') ?? 0} élément(s) vérifié(s) sur ce
          pont.
        </p>
      </section>
      {nav.selection === null && contenu && contenu.unit.length === 0 && (
        <p className="vide">
          Ce pont n’a pas encore d’espace. Prenez l’outil « Espace » et glissez sur le plan.
        </p>
      )}
    </div>
  );
}
