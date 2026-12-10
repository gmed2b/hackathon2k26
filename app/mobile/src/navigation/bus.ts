/**
 * Lien minimal entre le scanner de QR codes et l'écran de guidage, sans dépendance :
 * l'écran de guidage s'abonne, le scanner appelle `validerParRepere(id)`.
 */
type Ecouteur = (idRepere: string) => boolean;

const ecouteurs = new Set<Ecouteur>();

/**
 * Un QR « cfnav://<plan>/repere/<id> » vient d'être lu. Renvoie vrai si un guidage en cours l'a pris en compte
 * (étape validée, ou départ choisi) : le scanner peut alors revenir à l'écran de guidage.
 */
export function validerParRepere(idRepere: string): boolean {
  let pris = false;
  for (const e of ecouteurs) pris = e(idRepere) || pris;
  return pris;
}

/** Abonnement de l'écran de guidage ; renvoie la fonction de désabonnement. */
export function ecouterReperes(e: Ecouteur): () => void {
  ecouteurs.add(e);
  return () => {
    ecouteurs.delete(e);
  };
}
