/**
 * DÉMONSTRATION (simulé, voir SPEC.md section 8) : le bâtiment de la fac joue le Mega Serena.
 *
 * L'écran d'accueil montre le vrai navire en 3D, avec ses lieux. Mais on ne peut marcher qu'à
 * la fac : chaque lieu du navire qui a une « doublure » à la fac y mène, et l'étage de la fac
 * où l'on se trouve est montré comme un pont du navire. L'interface le dit à l'écran.
 */

/** Lieu du navire (navire-mse.ts) → lieu de la fac (data/fac/batiment.json) qui le joue. */
export const DOUBLURES: Record<string, string> = {
  'p3-garage-hippocampe': 'lieu-rdc-entree',
  'p9-restaurant': 'lieu-rdc-amphi',
  'p9-toilettes': 'lieu-rdc-sanitaires',
  'p10-toilettes': 'lieu-rdc-sanitaires',
  'p11-bar': 'lieu-r2-grande-salle',
  'cabine-7213': 'lieu-r1-salle-conseil',
}

/** Étage de la fac → pont du navire qu'il représente dans le scénario (garage → cabine). */
export const PONT_DU_NIVEAU: Record<string, number> = { RDC: 3, R1: 7, R2: 8 }

/**
 * Cabine du passager de la démonstration. Position tirée du plan général du navire
 * (design/modele-3d/donnees/cabines-ga.json, numéro lu par OCR), en mètres, repère du modèle.
 */
export const CABINE_DEMO = { id: 'cabine-7213', nom: 'Cabine 7213', categorie: 'cabine', pont: 7, x: 85.8, y: -7.33 }
