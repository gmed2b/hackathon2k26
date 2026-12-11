import { useMemo, useRef, useState } from 'react';
import { API_URL, session } from './api';
import { ContexteMessages, ContexteNavigation, messageErreur, useNavigation, type Message, type Notifier, type Ton } from './commun';
import { Flotte } from './ecrans/Flotte';
import { EspaceNavire } from './ecrans/EspaceNavire';
import { useRoute, type Route } from './route';

/** Coquille de l'atelier : en-tête, écran courant (flotte ou navire), messages. */
export function App() {
  const [route, aller, remplacer] = useRoute();
  const [messages, setMessages] = useState<Message[]>([]);
  const compteur = useRef(0);

  const notifier = useMemo<Notifier>(() => {
    const f = (texte: string, ton: Ton = 'info') => {
      const id = ++compteur.current;
      setMessages(m => [...m.slice(-3), { id, texte, ton }]);
      setTimeout(() => setMessages(m => m.filter(x => x.id !== id)), ton === 'erreur' ? 8000 : 3500);
    };
    return Object.assign(f, { erreur: (e: unknown) => f(messageErreur(e), 'erreur') });
  }, []);

  return (
    <ContexteNavigation.Provider value={{ route, aller, remplacer }}>
      <ContexteMessages.Provider value={notifier}>
        <div className="app">
          <Entete route={route} />
          <main className="contenu">
            {route.ecran === 'flotte' ? <Flotte /> : <EspaceNavire key={route.code} code={route.code} />}
          </main>
          <div className="messages" role="status" aria-live="polite">
            {messages.map(m => (
              <div key={m.id} className={`message message-${m.ton}`}>
                {m.texte}
              </div>
            ))}
          </div>
        </div>
      </ContexteMessages.Provider>
    </ContexteNavigation.Provider>
  );
}

function Entete({ route }: { route: Route }) {
  const { aller } = useNavigation();
  return (
    <header className="entete">
      <a
        className="marque"
        href="#/"
        onClick={e => {
          e.preventDefault();
          aller({ ecran: 'flotte' });
        }}
      >
        <span className="marque-nom">Corsica Ferries</span>
        <span className="marque-outil">Atelier des plans</span>
      </a>
      <nav className="fil" aria-label="Fil d’Ariane">
        <a href="#/">Flotte</a>
        {route.ecran === 'navire' && (
          <>
            <span aria-hidden>›</span>
            <span>{route.code}</span>
          </>
        )}
      </nav>
      <div className="entete-session">
        <ChampSession
          libelle="Votre nom"
          titre="Nom inscrit dans l’historique des publications et des fermetures"
          valeur={session.auteur()}
          enregistrer={session.definirAuteur}
        />
        <ChampSession
          libelle="Jeton"
          titre={`Jeton de l’atelier (si le serveur ${API_URL} en demande un). Gardé pour cette session seulement.`}
          valeur={session.jeton()}
          enregistrer={session.definirJeton}
          secret
        />
      </div>
    </header>
  );
}

function ChampSession(props: { libelle: string; titre: string; valeur: string; enregistrer: (v: string) => void; secret?: boolean }) {
  const [v, setV] = useState(props.valeur);
  return (
    <label className="champ-session" title={props.titre}>
      <span>{props.libelle}</span>
      <input
        type={props.secret ? 'password' : 'text'}
        value={v}
        autoComplete="off"
        placeholder={props.secret ? 'facultatif' : 'à renseigner'}
        onChange={e => setV(e.target.value)}
        onBlur={() => props.enregistrer(v.trim())}
        onKeyDown={e => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
      />
    </label>
  );
}
