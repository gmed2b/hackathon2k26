/**
 * Client de l'API de l'atelier (app/back/app/routes/atelier.py).
 *
 * - URL : VITE_API_URL, sinon http://127.0.0.1:8000.
 * - Jeton : saisi dans l'en-tête, gardé pour la session (sessionStorage), envoyé en `Authorization: Bearer`.
 *   Sans ATELIER_JETON côté serveur, l'API n'accepte que les requêtes de ce poste.
 * - Auteur : nom saisi une fois (localStorage), envoyé en `X-Auteur` (publications, fermetures).
 * - Les lectures réessaient quelques fois : le serveur de développement redémarre parfois.
 */
import type {
  Affiche, Brouillon, Controles, Differences, Feature, Fermeture, Itineraire, Manifest, NavireFlotte, Probleme, Version,
  AttributsCabine,
} from './types';

export const API_URL: string = (import.meta.env.VITE_API_URL as string | undefined) ?? 'http://127.0.0.1:8000';

const CLE_JETON = 'atelier.jeton';
const CLE_AUTEUR = 'atelier.auteur';

export const session = {
  jeton: (): string => sessionStorage.getItem(CLE_JETON) ?? '',
  definirJeton: (v: string) => (v ? sessionStorage.setItem(CLE_JETON, v) : sessionStorage.removeItem(CLE_JETON)),
  auteur: (): string => localStorage.getItem(CLE_AUTEUR) ?? '',
  definirAuteur: (v: string) => (v ? localStorage.setItem(CLE_AUTEUR, v) : localStorage.removeItem(CLE_AUTEUR)),
};

export class ErreurApi extends Error {
  constructor(
    public statut: number,
    public code: string,
    message: string,
    public details: Record<string, unknown> = {},
  ) {
    super(message);
  }
  /** Problèmes de contrôle renvoyés avec une erreur 409 de publication. */
  get problemes(): Probleme[] {
    return Array.isArray(this.details.problemes) ? (this.details.problemes as Probleme[]) : [];
  }
}

const attendre = (ms: number) => new Promise(r => setTimeout(r, ms));

function entetes(json: boolean): HeadersInit {
  const h: Record<string, string> = {};
  if (json) h['Content-Type'] = 'application/json';
  const jeton = session.jeton();
  if (jeton) h.Authorization = `Bearer ${jeton}`;
  const auteur = session.auteur();
  // En-tête HTTP : Latin-1 seulement (le serveur le décode ainsi) ; « Mélissa » passe, le reste est retiré.
  if (auteur) h['X-Auteur'] = auteur.replace(/[^\x20-\x7e\xa0-\xff]/g, '').slice(0, 80);
  return h;
}

async function lireErreur(rep: Response): Promise<ErreurApi> {
  try {
    const corps = await rep.json();
    const e = corps?.erreur;
    if (e) return new ErreurApi(rep.status, e.code ?? 'ERREUR', e.message ?? rep.statusText, e.details ?? {});
    if (corps?.detail) return new ErreurApi(rep.status, 'ERREUR', typeof corps.detail === 'string' ? corps.detail : JSON.stringify(corps.detail));
  } catch {
    /* corps non JSON */
  }
  const messages: Record<number, string> = {
    401: 'Jeton de l’atelier manquant ou invalide.',
    403: 'Accès refusé : l’atelier n’accepte que ce poste ou un jeton valide.',
    404: 'Introuvable.',
  };
  return new ErreurApi(rep.status, 'ERREUR', messages[rep.status] ?? `Erreur ${rep.status}`);
}

async function requete<T>(methode: string, chemin: string, corps?: unknown, essais = methode === 'GET' ? 4 : 1): Promise<T> {
  let derniere: unknown;
  for (let i = 0; i < essais; i++) {
    try {
      const rep = await fetch(API_URL + chemin, {
        method: methode,
        headers: entetes(corps !== undefined),
        body: corps !== undefined ? JSON.stringify(corps) : undefined,
      });
      if (!rep.ok) {
        // Serveur en cours de redémarrage : on réessaie les lectures.
        if (rep.status >= 502 && i < essais - 1) {
          await attendre(800 * (i + 1));
          continue;
        }
        throw await lireErreur(rep);
      }
      const type = rep.headers.get('content-type') ?? '';
      return (type.includes('application/json') ? await rep.json() : await rep.blob()) as T;
    } catch (e) {
      if (e instanceof ErreurApi) throw e;
      derniere = e;
      if (i < essais - 1) await attendre(800 * (i + 1));
    }
  }
  throw new ErreurApi(0, 'INJOIGNABLE', `Serveur injoignable (${API_URL}). Vérifiez que le back tourne.`, { cause: String(derniere) });
}

const enc = encodeURIComponent;
const N = (code: string) => `/atelier/navires/${enc(code)}`;

export const api = {
  navires: () => requete<NavireFlotte[]>('GET', '/atelier/navires'),
  creerNavire: (d: { code: string; nom: string; type: 'navire' | 'batiment'; modele_de?: string }) =>
    requete<{ code: string; nom: string; comptes: Record<string, number> }>('POST', '/atelier/navires', d),

  brouillon: (code: string) => requete<Brouillon>('GET', `${N(code)}/brouillon`),
  manifest: (code: string, m: Manifest) => requete<{ empreinte: string }>('PUT', `${N(code)}/manifest`, m),
  poser: (code: string, f: Feature) =>
    requete<{ empreinte: string; problemes: Probleme[] }>('PUT', `${N(code)}/features/${enc(f.id)}`, f),
  retirer: (code: string, id: string) => requete<{ empreinte: string }>('DELETE', `${N(code)}/features/${enc(id)}`),
  cabine: (code: string, numero: string, a: AttributsCabine) =>
    requete<{ empreinte: string }>('PUT', `${N(code)}/catalogue/cabines/${enc(numero)}`, a),

  controles: (code: string) => requete<Controles>('GET', `${N(code)}/controles`),
  differences: (code: string) => requete<Differences>('GET', `${N(code)}/differences`),
  publier: (code: string, note: string) => requete<Version>('POST', `${N(code)}/publier`, { note }),
  versions: (code: string) => requete<Version[]>('GET', `${N(code)}/versions`),

  itineraire: (code: string, de: string, a: string, pmr: boolean, version = 'brouillon', avecFermetures = true) =>
    requete<Itineraire>(
      'GET',
      `${N(code)}/itineraire?de=${enc(de)}&a=${enc(a)}&pmr=${pmr}&version=${enc(version)}&avec_fermetures=${avecFermetures}`,
    ),

  fermetures: (code: string) => requete<Fermeture[]>('GET', `${N(code)}/fermetures`),
  fermer: (code: string, id: string, motif: string) => requete<Fermeture>('POST', `${N(code)}/fermetures`, { id, motif }),
  rouvrir: (code: string, id: string) => requete<{ rouvert: string }>('DELETE', `${N(code)}/fermetures/${enc(id)}`),

  affiches: (code: string, version = 'brouillon') => requete<Affiche[]>('GET', `${N(code)}/affiches?version=${enc(version)}`),
  fond: (code: string, pont: string) => requete<Blob>('GET', `${N(code)}/fonds/${enc(pont)}`, undefined, 1),
  supprimerNavire: (code: string) => requete<{ supprime: string }>('DELETE', N(code)),
  empreinte: (code: string) => requete<{ empreinte: string }>('GET', `${N(code)}/empreinte`),
  exportImdf: (code: string, version = 'brouillon') => requete<Blob>('GET', `${N(code)}/export/imdf?version=${enc(version)}`),
};

/** Télécharge un Blob sous un nom de fichier. */
export function telecharger(blob: Blob, nom: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nom;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
