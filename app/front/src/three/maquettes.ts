/**
 * Navires qui ont une maquette 3D (GLB de `app/data/navire/`, chargé par `ShipModel3D.tsx`). Le repère de la maquette
 * doit être celui du modèle cf-navire/1 du navire : c'est le cas du Mega Serena (plan général du chantier).
 * Un navire absent de cette liste (la fac de la démonstration) s'affiche en plan 2D seulement.
 */
export const MAQUETTES = new Set(['MSE']);

export const hasMaquette = (code: string) => MAQUETTES.has(code);
