/**
 * Ce que partagent tous les écrans : messages, navigation, chargement des données.
 * (Séparé de App.tsx pour éviter un import circulaire App → écrans → App.)
 */
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { ErreurApi } from './api';
import type { Route } from './route';

// --- messages (bandeau en bas à droite) ------------------------------------------------------------

export type Ton = 'info' | 'succes' | 'erreur';
export interface Message {
  id: number;
  texte: string;
  ton: Ton;
}
export interface Notifier {
  (texte: string, ton?: Ton): void;
  erreur: (e: unknown) => void;
}
export const ContexteMessages = createContext<Notifier>(Object.assign(() => {}, { erreur: () => {} }));
export const useNotifier = () => useContext(ContexteMessages);

export function messageErreur(e: unknown): string {
  if (e instanceof ErreurApi) return e.message;
  if (e instanceof Error) return e.message;
  return String(e);
}

// --- navigation ---------------------------------------------------------------------------------

export interface Navigation {
  route: Route;
  aller: (r: Route) => void;
  remplacer: (r: Route) => void;
}
export const ContexteNavigation = createContext<Navigation | null>(null);
export const useNavigation = () => useContext(ContexteNavigation)!;

// --- chargement ---------------------------------------------------------------------------------

/** Charge une ressource et la recharge à la demande. */
export function useChargement<T>(charger: () => Promise<T>, deps: unknown[]): {
  donnees: T | null;
  erreur: unknown;
  enCours: boolean;
  recharger: () => Promise<void>;
  definir: (f: (t: T | null) => T | null) => void;
} {
  const [etat, setEtat] = useState<{ donnees: T | null; erreur: unknown; enCours: boolean }>({ donnees: null, erreur: null, enCours: true });
  const tour = useRef(0);
  const recharger = useCallback(async () => {
    const n = ++tour.current;
    setEtat(e => ({ ...e, enCours: true }));
    try {
      const donnees = await charger();
      if (n === tour.current) setEtat({ donnees, erreur: null, enCours: false });
    } catch (erreur) {
      if (n === tour.current) setEtat(e => ({ ...e, erreur, enCours: false }));
    }
  }, deps);
  useEffect(() => {
    void recharger();
  }, [recharger]);
  const definir = useCallback((f: (t: T | null) => T | null) => setEtat(e => ({ ...e, donnees: f(e.donnees) })), []);
  return { ...etat, recharger, definir };
}

export function Chargement({ texte = 'Chargement…' }: { texte?: string }) {
  return <div className="chargement">{texte}</div>;
}

export function Erreur({ erreur, reessayer }: { erreur: unknown; reessayer?: () => void }) {
  return (
    <div className="bloc-erreur" role="alert">
      <strong>Impossible de charger.</strong> {messageErreur(erreur)}
      {reessayer && (
        <button className="bouton bouton-petit" onClick={reessayer}>
          Réessayer
        </button>
      )}
    </div>
  );
}

export function Vide({ children }: { children: ReactNode }) {
  return <p className="vide">{children}</p>;
}
