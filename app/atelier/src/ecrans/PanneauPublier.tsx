/**
 * Onglet Publier : ce qui a changé depuis la dernière version, la note de version, la publication (refusée s'il
 * reste des erreurs) et l'historique. Une version publiée est immuable ; les passagers voient la dernière.
 */
import { useState } from 'react';
import { api, ErreurApi, session } from '../api';
import { Chargement, Erreur, useChargement, useNotifier } from '../commun';
import { dateCourte, pluriel } from '../format';
import { nomDe, NOMS_TYPES, typeDe } from '../modele';
import type { Probleme, TypeFeature } from '../types';
import { useNavire } from './contexte';

export function PanneauPublier({ aPublier }: { aPublier: boolean }) {
  const nav = useNavire();
  const notifier = useNotifier();
  const diff = useChargement(() => api.differences(nav.code), [nav.code, nav.brouillon.empreinte]);
  const [note, setNote] = useState('');
  const [envoi, setEnvoi] = useState(false);
  const [bloquants, setBloquants] = useState<Probleme[] | null>(null);
  const prochaine = (nav.versions[nav.versions.length - 1]?.numero ?? 0) + 1;

  const publier = async () => {
    if (!session.auteur() && !window.confirm('Votre nom n’est pas renseigné (en haut à droite) : la version sera signée « atelier ». Publier quand même ?')) return;
    setEnvoi(true);
    setBloquants(null);
    try {
      const v = await api.publier(nav.code, note.trim());
      notifier(`Version ${v.numero} publiée : les passagers la reçoivent à leur prochaine mise à jour.`, 'succes');
      setNote('');
      await Promise.all([nav.rechargerVersions(), diff.recharger()]);
    } catch (e) {
      if (e instanceof ErreurApi && e.code === 'CONTROLES_EN_ERREUR') {
        setBloquants(e.problemes);
        // Le brouillon a peut-être été modifié ailleurs : on se remet à jour sur le serveur.
        void nav.rechargerBrouillon();
        void nav.rechargerControles();
      }
      notifier.erreur(e);
    } finally {
      setEnvoi(false);
    }
  };

  const d = diff.donnees;
  const total = d ? d.ajoutes.length + d.retires.length + d.modifies.length : 0;
  const erreurs = nav.controles?.resume.erreur ?? 0;

  const liste = (titre: string, ids: string[], classe: string, cliquable: boolean) =>
    ids.length > 0 && (
      <details className="regle" open={ids.length <= 15}>
        <summary>
          {titre} <span className={`compteur ${classe}`}>{ids.length}</span>
        </summary>
        <ul className="liste-compacte">
          {ids.slice(0, 200).map(id => {
            const f = nav.idx.parId.get(id);
            return (
              <li key={id}>
                {cliquable && f ? (
                  <button className="lien" onClick={() => nav.selectionner(id, { centrer: true })}>
                    {nomDe(f, nav.idx.parId)}
                  </button>
                ) : (
                  <span className="mono">{id}</span>
                )}
                <span className="discret"> · {NOMS_TYPES[typeDe(id) as TypeFeature] ?? typeDe(id)}</span>
              </li>
            );
          })}
          {ids.length > 200 && <li className="discret">… et {ids.length - 200} autres</li>}
        </ul>
      </details>
    );

  return (
    <div className="panneau-defilant">
      <section className="bloc">
        <h3>{d?.version ? `Différences avec la version ${d.version}` : 'Première version : tout est nouveau'}</h3>
        {diff.erreur ? <Erreur erreur={diff.erreur} reessayer={diff.recharger} /> : null}
        {!d && !diff.erreur && <Chargement />}
        {d && total === 0 && !d.catalogue_modifie && <p className="vide">Le brouillon est identique à la dernière version.</p>}
        {d && (
          <>
            {liste('Ajoutés', d.ajoutes, 'compteur-ok', true)}
            {liste('Modifiés', d.modifies, 'compteur-alerte', true)}
            {liste('Retirés', d.retires, 'compteur-erreur', false)}
            {d.catalogue_modifie && <p className="encart">Le catalogue des cabines a changé.</p>}
          </>
        )}
      </section>

      <section className="bloc">
        <h3>Publier la version {prochaine}</h3>
        {erreurs > 0 && (
          <p className="texte-erreur">
            {pluriel(erreurs, 'erreur')} bloque{erreurs > 1 ? 'nt' : ''} la publication : voyez l’onglet Contrôles.
          </p>
        )}
        <label className="champ">
          <span>Note de version</span>
          <textarea rows={3} value={note} placeholder="Ce qui change pour l’équipage et les passagers" onChange={e => setNote(e.target.value)} />
        </label>
        <button className="bouton bouton-principal pleine-largeur" disabled={envoi || !aPublier} onClick={() => void publier()}>
          {envoi ? 'Publication…' : aPublier ? `Publier la version ${prochaine}` : 'Rien à publier'}
        </button>
        <p className="aide">Les contrôles sont relancés par le serveur au moment de publier. Une version publiée ne se modifie plus.</p>
        {bloquants && bloquants.length > 0 && (
          <ul className="liste-problemes">
            {bloquants.map((p, i) => (
              <li key={i}>
                <button className="probleme-ligne" onClick={() => p.feature && nav.selectionner(p.feature, { centrer: true })}>
                  <strong>{p.feature ? nomDe(nav.idx.parId.get(p.feature) ?? { id: p.feature, feature_type: 'unit', type: 'Feature', geometry: null, properties: {} }) : 'Navire'}</strong>
                  <span className="message-probleme">{p.message}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="bloc">
        <h3>Historique</h3>
        {nav.versions.length === 0 ? (
          <p className="vide">Aucune version publiée.</p>
        ) : (
          <ol className="historique" reversed>
            {[...nav.versions].reverse().map(v => (
              <li key={v.numero}>
                <div className="historique-tete">
                  <strong>Version {v.numero}</strong>
                  <span className="discret">{dateCourte(v.publieeLe)}</span>
                </div>
                <div>{v.note || <span className="discret">Sans note</span>}</div>
                <small className="discret">
                  {v.auteur} · {v.controles.erreur} erreur, {v.controles.alerte} alertes, {v.controles.info} info · <span className="mono">{v.empreinte}</span>
                </small>
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}
