/**
 * Dossier de la page du module, quelle que soit la route :
 *   /module/, /module, /module/index.html, /module/booking  →  /module/
 * Les ressources (plans, photos) et les routes sont résolues à partir de ce dossier,
 * ce qui fonctionne en développement, après build, dans une iframe et dans une WebView.
 * `VITE_MODULE_ASSETS_URL` permet de servir les ressources depuis un autre emplacement (CDN).
 */
export const MODULE_ROUTE_SEGMENT = /\/(booking|explore|navigation)\/?$/;

export function moduleDirectory(pathname: string = typeof location === 'undefined' ? '/' : location.pathname): string {
  const path = pathname.replace(MODULE_ROUTE_SEGMENT, '/').replace(/\/index\.html$/, '/');
  return path.endsWith('/') ? path : `${path}/`;
}

export function moduleAssetsUrl(): string {
  const configured = import.meta.env?.VITE_MODULE_ASSETS_URL as string | undefined;
  return configured ? configured.replace(/\/?$/, '/') : moduleDirectory();
}
