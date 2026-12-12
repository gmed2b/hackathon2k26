/** Écran 1 : la flotte. Une carte par navire, et la création d'un navire (vide ou jumeau). */
import { useState } from 'react';
import { api } from '../api';
import { Chargement, Erreur, useChargement, useNavigation, useNotifier } from '../commun';
import { dateCourte, nombre } from '../format';
import type { NavireFlotte } from '../types';

export function Flotte() {
  const { donnees, erreur, enCours, recharger } = useChargement(api.navires, []);
  const [creation, setCreation] = useState(false);

  return (
    <div className="page">
      <div className="page-titre">
        <div>
          <h1>La flotte</h1>
          <p className="sous-titre">
            Chaque navire a un brouillon que l’on corrige, des contrôles automatiques et des versions publiées. Les passagers
            ne voient que la dernière version publiée.
          </p>
        </div>
        <button className="bouton bouton-principal" onClick={() => setCreation(true)}>
          Nouveau navire
        </button>
      </div>
      {erreur ? <Erreur erreur={erreur} reessayer={recharger} /> : null}
      {enCours && !donnees ? <Chargement /> : null}
      <div className="grille-navires">
        {donnees?.map(n => <CarteNavire key={n.code} navire={n} />)}
      </div>
      {creation && donnees && (
        <NouveauNavire
          navires={donnees}
          fermer={() => setCreation(false)}
          cree={() => {
            setCreation(false);
            void recharger();
          }}
        />
      )}
    </div>
  );
}

function CarteNavire({ navire: n }: { navire: NavireFlotte }) {
  const { aller } = useNavigation();
  const ouvrir = (onglet: 'plan' | 'controles' | 'publier') => aller({ ecran: 'navire', code: n.code, onglet });
  const ponts = [...n.ponts].sort((a, b) => a.ordinal - b.ordinal);
  return (
    <article className="carte-navire">
      <header>
        <div>
          <h2>
            <button className="lien-titre" onClick={() => ouvrir('plan')}>
              {n.nom}
            </button>
          </h2>
          <div className="carte-meta">
            <span className="code">{n.code}</span>
            <span>{n.type === 'navire' ? 'Navire' : 'Bâtiment de démonstration'}</span>
            {n.gabarit && <span>jumeau de {n.gabarit}</span>}
          </div>
        </div>
        {n.aPublier ? (
          <span className="pastille pastille-jaune" title="Le brouillon diffère de la dernière version publiée">
            Modifications non publiées
          </span>
        ) : (
          <span className="pastille pastille-gris">À jour</span>
        )}
      </header>
      <dl className="chiffres">
        <div>
          <dt>Ponts</dt>
          <dd>{n.ponts.length}</dd>
        </div>
        <div>
          <dt>Cabines</dt>
          <dd>{nombre(n.comptes.cabines)}</dd>
        </div>
        <div>
          <dt>Espaces</dt>
          <dd>{nombre(n.comptes.unit)}</dd>
        </div>
        <div>
          <dt>Portes</dt>
          <dd>{nombre(n.comptes.opening)}</dd>
        </div>
        <div>
          <dt>Repères</dt>
          <dd>{nombre(n.comptes.repere)}</dd>
        </div>
      </dl>
      <div className="carte-ponts" aria-label="Ponts">
        {ponts.map(p => (
          <span key={p.id} className={p.parking ? 'pont-puce pont-garage' : 'pont-puce'} title={`${p.nom} · ${p.altitude_m} m`}>
            {p.court}
          </span>
        ))}
      </div>
      <button className="ligne-controles" onClick={() => ouvrir('controles')} title="Voir les contrôles">
        <span className={n.controles.erreur ? 'compte compte-erreur' : 'compte compte-ok'}>
          {n.controles.erreur} erreur{n.controles.erreur > 1 ? 's' : ''}
        </span>
        <span className="compte compte-alerte">
          {n.controles.alerte} alerte{n.controles.alerte > 1 ? 's' : ''}
        </span>
        <span className="compte compte-info">{n.controles.info} info</span>
      </button>
      <footer>
        <span>
          {n.derniereVersion ? (
            <>
              Version {n.derniereVersion.numero} · {dateCourte(n.derniereVersion.publieeLe)}
              {n.derniereVersion.auteur ? ` · ${n.derniereVersion.auteur}` : ''}
            </>
          ) : (
            'Jamais publié'
          )}
        </span>
        {n.fermetures > 0 && (
          <span className="pastille pastille-rouge">
            {n.fermetures} fermeture{n.fermetures > 1 ? 's' : ''}
          </span>
        )}
      </footer>
      <div className="carte-actions">
        <button className="bouton" onClick={() => ouvrir('plan')}>
          Ouvrir le plan
        </button>
        <button className="bouton bouton-discret" onClick={() => ouvrir('publier')}>
          Publier
        </button>
      </div>
    </article>
  );
}

function NouveauNavire({ navires, fermer, cree }: { navires: NavireFlotte[]; fermer: () => void; cree: () => void }) {
  const notifier = useNotifier();
  const [code, setCode] = useState('');
  const [nom, setNom] = useState('');
  const [type, setType] = useState<'navire' | 'batiment'>('navire');
  const [jumeau, setJumeau] = useState('');
  const [envoi, setEnvoi] = useState(false);
  const codeValide = /^[A-Z0-9]{2,8}$/.test(code);
  const pris = navires.some(n => n.code === code);

  const envoyer = async (e: React.FormEvent) => {
    e.preventDefault();
    setEnvoi(true);
    try {
      const r = await api.creerNavire({ code, nom: nom.trim() || code, type, ...(jumeau ? { modele_de: jumeau } : {}) });
      notifier(`${r.nom} (${r.code}) créé : ${r.comptes.unit ?? 0} espaces.`, 'succes');
      cree();
    } catch (err) {
      notifier.erreur(err);
    } finally {
      setEnvoi(false);
    }
  };

  return (
    <div className="voile" role="dialog" aria-modal="true" aria-labelledby="titre-nouveau" onClick={fermer}>
      <form className="dialogue" onSubmit={envoyer} onClick={e => e.stopPropagation()}>
        <h2 id="titre-nouveau">Nouveau navire</h2>
        <label className="champ">
          <span>Code</span>
          <input
            value={code}
            autoFocus
            maxLength={8}
            placeholder="MVI"
            onChange={e => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
          />
          <small className={pris ? 'aide aide-erreur' : 'aide'}>
            {pris ? 'Ce code existe déjà.' : '2 à 8 lettres majuscules ou chiffres. Il ne change plus ensuite.'}
          </small>
        </label>
        <label className="champ">
          <span>Nom</span>
          <input value={nom} placeholder="Mega Victoria" onChange={e => setNom(e.target.value)} />
        </label>
        <fieldset className="champ">
          <legend>Type</legend>
          <label className="radio">
            <input type="radio" checked={type === 'navire'} onChange={() => setType('navire')} /> Navire
          </label>
          <label className="radio">
            <input type="radio" checked={type === 'batiment'} onChange={() => setType('batiment')} /> Bâtiment de démonstration
          </label>
        </fieldset>
        <label className="champ">
          <span>À partir d’un navire jumeau</span>
          <select value={jumeau} onChange={e => setJumeau(e.target.value)}>
            <option value="">Non, un navire vide</option>
            {navires.map(n => (
              <option key={n.code} value={n.code}>
                {n.nom} ({n.code}) : brouillon copié
              </option>
            ))}
          </select>
          <small className="aide">
            Le plan, les repères et le catalogue sont copiés ; on ne corrige ensuite que les différences.
          </small>
        </label>
        <div className="dialogue-actions">
          <button type="button" className="bouton bouton-discret" onClick={fermer}>
            Annuler
          </button>
          <button type="submit" className="bouton bouton-principal" disabled={!codeValide || pris || envoi}>
            {envoi ? 'Création…' : 'Créer le navire'}
          </button>
        </div>
      </form>
    </div>
  );
}
