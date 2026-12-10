import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '../styles/index.css';
import { App } from './App';

/**
 * Point d'entrée du module (page /module/). L'ancien prototype (index.html → src/main.tsx)
 * reste disponible à la racine. Le module se monte dans n'importe quel conteneur hôte.
 */
export function mount(container: HTMLElement) {
  const root = createRoot(container);
  root.render(<StrictMode><App /></StrictMode>);
  return () => root.unmount();
}

const container = document.getElementById('ferrypilot-module');
if (container) mount(container);

// Service worker limité au périmètre /module/ (n'interfère pas avec celui du prototype).
if (import.meta.env.PROD && 'serviceWorker' in navigator && !new URLSearchParams(location.search).has('nosw')) {
  navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(error => console.warn('Service worker non enregistré', error));
}
