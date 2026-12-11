/**
 * Catalogue des cabines : attributs commerciaux (catégorie, capacité, PMR, animaux, serrure connectée), hors plan.
 * Chaque modification est enregistrée aussitôt dans le brouillon (PUT …/catalogue/cabines/{numero}).
 */
import { useMemo, useState } from 'react';
import { useNotifier } from '../commun';
import { BadgeSource } from '../composants/Champs';
import { pluriel } from '../format';
import { CATEGORIES_CABINE, sourceDe, texte } from '../modele';
import type { AttributsCabine } from '../types';
import { useNavire } from './contexte';

const CATEGORIES = CATEGORIES_CABINE;
const SOURCES = [
  { valeur: 'fictif', libelle: 'Fictif' },
  { valeur: 'a_verifier', libelle: 'À vérifier' },
  { valeur: 'reel', libelle: 'Réel' },
];

interface Ligne {
  numero: string;
  pont: string | null;
  ordinal: number;
  surPlan: boolean;
  unite?: string;
  attributs?: AttributsCabine;
}

export function Catalogue() {
  const nav = useNavire();
  const notifier = useNotifier();
  const [pont, setPont] = useState('');
  const [filtre, setFiltre] = useState('');
  const [seulementManquantes, setSeulementManquantes] = useState(false);
  const [enCours, setEnCours] = useState<string | null>(null);
  const catalogue = nav.brouillon.catalogue;
  const cabines = catalogue.cabines ?? {};

  const lignes = useMemo<Ligne[]>(() => {
    const m = new Map<string, Ligne>();
    for (const [numero, u] of nav.idx.cabines) {
      const level = nav.idx.parId.get(u.properties.level_id);
      m.set(numero, { numero, pont: u.properties.level_id, ordinal: level?.properties.ordinal ?? 0, surPlan: true, unite: u.id, attributs: cabines[numero] });
    }
    for (const [numero, a] of Object.entries(cabines)) if (!m.has(numero)) m.set(numero, { numero, pont: null, ordinal: 999, surPlan: false, attributs: a });
    return [...m.values()].sort((a, b) => a.ordinal - b.ordinal || a.numero.localeCompare(b.numero, 'fr', { numeric: true }));
  }, [nav.idx, cabines]);

  const visibles = lignes.filter(
    l => (!pont || l.pont === pont) && (!filtre || l.numero.includes(filtre.trim())) && (!seulementManquantes || !l.attributs || !l.surPlan),
  );
  const fictives = Object.values(cabines).filter(a => a.source === 'fictif').length;

  const changer = async (l: Ligne, patch: Partial<AttributsCabine>) => {
    const suite: AttributsCabine = { ...(l.attributs ?? { source: 'a_verifier' }), ...patch };
    setEnCours(l.numero);
    try {
      await nav.mettreAJourCatalogue(l.numero, suite);
    } catch (e) {
      notifier.erreur(e);
    } finally {
      setEnCours(null);
    }
  };

  return (
    <div className="page page-tableau">
      <div className="page-titre">
        <div>
          <h2>Catalogue des cabines</h2>
          <p className="sous-titre">
            Ce que vend la réservation pour chaque cabine. Le plan dit où elle est ; le catalogue dit ce qu’elle offre. Chaque
            modification est enregistrée dans le brouillon.
          </p>
        </div>
      </div>
      {(catalogue._avertissement || fictives > 0) && (
        <div className="bandeau-fictif" role="note">
          <strong>Valeurs fictives.</strong>{' '}
          {catalogue._avertissement ??
            `${pluriel(fictives, 'cabine')} ont des attributs inventés pour la démonstration : ils ne décrivent pas le vrai navire.`}
          {Array.isArray(catalogue._regles) && (
            <details>
              <summary>Comment elles ont été tirées</summary>
              <ul>
                {catalogue._regles.map((r, i) => (
                  <li key={i}>{r}</li>
                ))}
              </ul>
            </details>
          )}
        </div>
      )}
      <div className="barre-filtres">
        <label className="champ">
          <span>Pont</span>
          <select value={pont} onChange={e => setPont(e.target.value)}>
            <option value="">Tous les ponts</option>
            {nav.idx.ponts.map(p => (
              <option key={p.id} value={p.id}>
                {texte(p.properties.name)}
              </option>
            ))}
          </select>
        </label>
        <label className="champ">
          <span>Numéro</span>
          <input type="search" value={filtre} placeholder="74…" onChange={e => setFiltre(e.target.value)} />
        </label>
        <label className="champ-case">
          <input type="checkbox" checked={seulementManquantes} onChange={e => setSeulementManquantes(e.target.checked)} />
          <span>Seulement les incohérences (absentes du plan ou du catalogue)</span>
        </label>
        <span className="discret">{pluriel(visibles.length, 'cabine')}</span>
      </div>
      <div className="tableau-defilant">
        <table className="tableau">
          <thead>
            <tr>
              <th>Numéro</th>
              <th>Pont</th>
              <th>Catégorie</th>
              <th>Capacité</th>
              <th>PMR</th>
              <th>Animaux</th>
              <th>Serrure connectée</th>
              <th>Source</th>
              <th>Plan</th>
            </tr>
          </thead>
          <tbody>
            {visibles.map(l => {
              const a = l.attributs;
              const u = l.unite ? nav.idx.parId.get(l.unite) : undefined;
              return (
                <tr key={l.numero} className={enCours === l.numero ? 'en-cours' : undefined}>
                  <td className="mono">
                    <strong>{l.numero}</strong>
                  </td>
                  <td>{l.pont ? texte(nav.idx.parId.get(l.pont)?.properties.short_name) : '—'}</td>
                  {a ? (
                    <>
                      <td>
                        <select value={String(a.categorie ?? '')} onChange={e => void changer(l, { categorie: e.target.value })}>
                          {!CATEGORIES.some(c => c.valeur === a.categorie) && <option value={String(a.categorie ?? '')}>{String(a.categorie ?? '—')}</option>}
                          {CATEGORIES.map(c => (
                            <option key={c.valeur} value={c.valeur}>
                              {c.libelle}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td>
                        <input
                          type="number"
                          min={1}
                          max={8}
                          className="nombre"
                          value={a.capacite ?? ''}
                          onChange={e => void changer(l, { capacite: e.target.value === '' ? undefined : Number(e.target.value) })}
                        />
                      </td>
                      {(['accessiblePMR', 'animauxAcceptes', 'serrureConnectee'] as const).map(k => (
                        <td key={k} className="centre">
                          <input type="checkbox" checked={!!a[k]} aria-label={k} onChange={e => void changer(l, { [k]: e.target.checked })} />
                        </td>
                      ))}
                      <td>
                        <select
                          className={a.source === 'fictif' ? 'select-fictif' : undefined}
                          value={String(a.source ?? '')}
                          onChange={e => void changer(l, { source: e.target.value })}
                        >
                          {!SOURCES.some(s => s.valeur === a.source) && <option value={String(a.source ?? '')}>{String(a.source ?? '—')}</option>}
                          {SOURCES.map(s => (
                            <option key={s.valeur} value={s.valeur}>
                              {s.libelle}
                            </option>
                          ))}
                        </select>
                      </td>
                    </>
                  ) : (
                    <td colSpan={6}>
                      <span className="texte-alerte">Absente du catalogue.</span>{' '}
                      <button
                        className="bouton bouton-petit"
                        onClick={() =>
                          void changer(l, { categorie: 'interieure', capacite: 2, accessiblePMR: false, animauxAcceptes: false, serrureConnectee: false, source: 'a_verifier' })
                        }
                      >
                        Ajouter (à vérifier)
                      </button>
                    </td>
                  )}
                  <td>
                    {u ? (
                      <button className="lien" onClick={() => nav.selectionner(u.id, { centrer: true })} title="Voir sur le plan">
                        <BadgeSource source={sourceDe(u)} />
                      </button>
                    ) : (
                      <span className="texte-erreur">Absente du plan</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
