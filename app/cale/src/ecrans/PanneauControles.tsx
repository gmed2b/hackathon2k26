/** Onglet Contrôles : problèmes du brouillon, par gravité puis par règle ; un clic ouvre le pont et l'élément. */
import { useMemo } from 'react';
import { Chargement, Vide } from '../commun';
import { nomDe, pontDe, texte } from '../modele';
import type { Gravite, Probleme } from '../types';
import { useNavire } from './contexte';

const GRAVITES: { id: Gravite; libelle: string; aide: string }[] = [
  { id: 'erreur', libelle: 'Erreurs', aide: 'Elles bloquent la publication.' },
  { id: 'alerte', libelle: 'Alertes', aide: 'À regarder ; elles ne bloquent pas.' },
  { id: 'info', libelle: 'Informations', aide: 'Ce qui manque encore, sans gravité.' },
];

const REGLES: Record<string, string> = {
  schema: 'Forme des données (schéma cf-navire/1)',
  reference: 'Références vers un élément absent',
  geometrie: 'Géométrie invalide',
  chevauchement: 'Espaces qui se chevauchent',
  porte: 'Porte loin de ses espaces',
  position: 'Point hors de son espace',
  'qr-orientation': 'Orientation des QR non relevée',
  catalogue: 'Cabine absente du catalogue',
  reservation: 'Cabine vendue absente du plan',
  acces: 'Espace sans porte',
  isole: 'Partie isolée du reste',
  pmr: 'Cabine PMR sans chemin sans marche',
  graphe: 'Chemins impossibles à calculer',
};

export function PanneauControles() {
  const nav = useNavire();
  const c = nav.controles;

  const groupes = useMemo(() => {
    const m = new Map<Gravite, Map<string, Probleme[]>>();
    for (const p of c?.problemes ?? []) {
      if (!m.has(p.gravite)) m.set(p.gravite, new Map());
      const regles = m.get(p.gravite)!;
      regles.set(p.regle, [...(regles.get(p.regle) ?? []), p]);
    }
    return m;
  }, [c]);

  if (!c) return <Chargement texte="Calcul des contrôles…" />;

  return (
    <div className="panneau-defilant">
      <section className="bloc">
        <div className="bloc-titre">
          <h3>Contrôles du brouillon</h3>
          <button className="bouton bouton-petit" onClick={() => void nav.rechargerControles()} disabled={nav.controlesEnCours}>
            {nav.controlesEnCours ? 'Calcul…' : 'Relancer'}
          </button>
        </div>
        <div className="resume-controles">
          <span className={c.resume.erreur ? 'compte compte-erreur' : 'compte compte-ok'}>{c.resume.erreur} erreur{c.resume.erreur > 1 ? 's' : ''}</span>
          <span className="compte compte-alerte">{c.resume.alerte} alerte{c.resume.alerte > 1 ? 's' : ''}</span>
          <span className="compte compte-info">{c.resume.info} info</span>
        </div>
        <p className="aide">
          Schéma, références, géométrie, chevauchements, portes, espaces isolés, accès sans marche des cabines PMR. Les éléments
          concernés sont entourés sur le plan.
        </p>
      </section>
      {c.problemes.length === 0 && <Vide>Aucun problème : le brouillon peut être publié.</Vide>}
      {GRAVITES.filter(g => groupes.has(g.id)).map(g => (
        <section key={g.id} className={`bloc groupe-gravite gravite-${g.id}`}>
          <h3>
            {g.libelle} <span className="discret">· {g.aide}</span>
          </h3>
          {[...groupes.get(g.id)!].map(([regle, liste]) => (
            <details key={regle} className="regle" open={g.id !== 'info' && liste.length <= 12}>
              <summary>
                {REGLES[regle] ?? regle} <span className="compteur">{liste.length}</span>
              </summary>
              <ul className="liste-problemes">
                {liste.map((p, i) => {
                  const f = p.feature ? nav.idx.parId.get(p.feature) : undefined;
                  const pont = f ? pontDe(f, nav.idx.parId) : null;
                  return (
                    <li key={i}>
                      <button
                        className={p.feature === nav.selection ? 'probleme-ligne actif' : 'probleme-ligne'}
                        disabled={!f}
                        onClick={() => f && nav.selectionner(f.id, { centrer: true })}
                      >
                        <strong>{f ? nomDe(f, nav.idx.parId) : p.feature ?? 'Navire'}</strong>
                        {pont && <span className="discret"> · {texte(nav.idx.parId.get(pont)?.properties.short_name)}</span>}
                        <span className="message-probleme">{p.message}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </details>
          ))}
        </section>
      ))}
    </div>
  );
}
