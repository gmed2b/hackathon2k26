// Fichier généré par app/data/outils/lieux_navire_mse.mjs le 2026-12-10. Ne pas modifier à la main :
// relancer « node app/data/outils/lieux_navire_mse.mjs » depuis la racine du dépôt.

/**
 * Lieux du Mega Serena (services et garages) en mètres, dans le repère du modèle 3D
 * (app/design/modele-3d) : x le long du navire depuis la perpendiculaire arrière vers l'avant,
 * y vers bâbord. Altitude : celle du pont.
 *
 * Origine : services relevés à l'œil sur les captures de l'app officielle (navire-mse.json,
 * « capture app, approx. »), convertis par une transformation affine ajustée (moindres
 * carrés robustes) sur 406 des 432 cabines communes aux SVG du check-in et au plan
 * général (26 cabines aberrantes écartées). Les SVG étant schématiques, l'écart
 * entre les deux sources est de 2,71 m en moyenne quadratique (médiane 1,74 m, 90 % sous
 * 4,70 m) : toutes ces positions sont approximatives et doivent être présentées comme telles.
 */

export interface LieuNavire {
  id: string
  /** Nom affiché (français quand le nom relevé est générique). */
  nom: string
  /** Nom tel que relevé sur l'app officielle. */
  nom_source: string
  categorie: string
  pont: number
  /** Mètres, le long du navire depuis la perpendiculaire arrière, vers l'avant. */
  x: number
  /** Mètres, vers bâbord (négatif vers tribord). */
  y: number
  approximatif: boolean
  source: string
}

/** Transformation des unités des SVG du check-in (u, v) vers les mètres du modèle (x, y). */
export const CONVERSION_SVG_VERS_METRES = {
  x: [0.090917, -0.005406, -8.396159] as const,
  y: [0.000031, -0.084276, 13.729607] as const,
  /** Cabines communes aux deux sources. */
  cabines_communes: 432,
  /** Cabines retenues pour l'ajustement (les autres ont un écart supérieur à seuil_ecart_m). */
  cabines_ajustees: 406,
  seuil_ecart_m: 7.74,
  cabines_ecartees: ["1151","8126","8127","8145","8234","7108","7127","7156","7232","7301","7310","7311","7319","7320","7321","7322","7342","7344","7345","7346","7347","7348","7349","7350","7351","7457"],
  /** Écart en mètres entre position convertie et position sur le plan général (cabines retenues). */
  residu_m: { rms: 2.71, mediane: 1.74, p90: 4.70, max: 7.53 },
  /** Même écart, en comptant aussi les cabines écartées. */
  residu_toutes_cabines_m: { rms: 7.26, mediane: 1.87, max: 113.46 },
  residu_par_pont_m: { 7: { rms: 2.60, max: 7.53 }, 8: { rms: 2.53, max: 7.07 }, 11: { rms: 3.72, max: 6.76 } },
}

export const LIEUX_MSE: LieuNavire[] = [
  {
    "id": "p11-bar",
    "nom": "Lido Beach Bar",
    "nom_source": "Lido Beach Bar",
    "categorie": "bar",
    "pont": 11,
    "x": 6.4,
    "y": -0.2,
    "approximatif": true,
    "source": "capture app, approx."
  },
  {
    "id": "p11-pont-exterieur",
    "nom": "Pont soleil et piscines",
    "nom_source": "Pont soleil et piscines",
    "categorie": "pont-exterieur",
    "pont": 11,
    "x": 44.6,
    "y": -0.2,
    "approximatif": true,
    "source": "capture app, approx."
  },
  {
    "id": "p10-bar",
    "nom": "Palace (bar dansant)",
    "nom_source": "Palace (dancing bar)",
    "categorie": "bar",
    "pont": 10,
    "x": 10.1,
    "y": -0.2,
    "approximatif": true,
    "source": "capture app, approx."
  },
  {
    "id": "p10-toilettes",
    "nom": "Toilettes",
    "nom_source": "Toilettes",
    "categorie": "toilettes",
    "pont": 10,
    "x": 34.3,
    "y": 3.6,
    "approximatif": true,
    "source": "capture app, approx."
  },
  {
    "id": "p10-chiens",
    "nom": "Espace chiens",
    "nom_source": "Pet toilet (zone chiens)",
    "categorie": "chiens",
    "pont": 10,
    "x": 68.8,
    "y": 10.4,
    "approximatif": true,
    "source": "capture app, approx."
  },
  {
    "id": "p9-bar",
    "nom": "Yellow's",
    "nom_source": "Yellow's",
    "categorie": "bar",
    "pont": 9,
    "x": 4.5,
    "y": -0.2,
    "approximatif": true,
    "source": "capture app, approx."
  },
  {
    "id": "p9-bar-2",
    "nom": "Riviera Lounge",
    "nom_source": "Riviera Lounge",
    "categorie": "bar",
    "pont": 9,
    "x": 47.9,
    "y": 7.8,
    "approximatif": true,
    "source": "capture app, approx."
  },
  {
    "id": "p9-toilettes",
    "nom": "Toilettes",
    "nom_source": "Toilettes",
    "categorie": "toilettes",
    "pont": 9,
    "x": 59.9,
    "y": 2,
    "approximatif": true,
    "source": "capture app, approx."
  },
  {
    "id": "p9-cafe",
    "nom": "Sweet Café",
    "nom_source": "Sweet Café",
    "categorie": "cafe",
    "pont": 9,
    "x": 80,
    "y": 4.1,
    "approximatif": true,
    "source": "capture app, approx."
  },
  {
    "id": "p9-self-service",
    "nom": "Main Street",
    "nom_source": "Main Street",
    "categorie": "self-service",
    "pont": 9,
    "x": 99.9,
    "y": 7.9,
    "approximatif": true,
    "source": "capture app, approx."
  },
  {
    "id": "p9-restaurant",
    "nom": "Dolce Vita",
    "nom_source": "Dolce Vita",
    "categorie": "restaurant",
    "pont": 9,
    "x": 91.1,
    "y": -8.6,
    "approximatif": true,
    "source": "capture app, approx."
  },
  {
    "id": "p9-jeux",
    "nom": "Salle de jeux",
    "nom_source": "Game room",
    "categorie": "jeux",
    "pont": 9,
    "x": 114.4,
    "y": 10,
    "approximatif": true,
    "source": "capture app, approx."
  },
  {
    "id": "p9-enfants",
    "nom": "Espace enfants",
    "nom_source": "Kids room / Play room",
    "categorie": "enfants",
    "pont": 9,
    "x": 128.1,
    "y": 7.9,
    "approximatif": true,
    "source": "capture app, approx."
  },
  {
    "id": "p9-cafe-2",
    "nom": "Sweet Café",
    "nom_source": "Sweet Café",
    "categorie": "cafe",
    "pont": 9,
    "x": 124.3,
    "y": -7.3,
    "approximatif": true,
    "source": "capture app, approx."
  },
  {
    "id": "p9-spa",
    "nom": "Spa",
    "nom_source": "Wellness spa",
    "categorie": "spa",
    "pont": 9,
    "x": 141.3,
    "y": -10.2,
    "approximatif": true,
    "source": "capture app, approx."
  },
  {
    "id": "p9-fauteuil",
    "nom": "Fauteuils Pullman",
    "nom_source": "Fauteuils Pullman 901-930",
    "categorie": "fauteuil",
    "pont": 9,
    "x": 145.6,
    "y": 2.8,
    "approximatif": true,
    "source": "capture app, approx."
  },
  {
    "id": "p8-boutique",
    "nom": "Boutique",
    "nom_source": "Boutique shop / Promenade",
    "categorie": "boutique",
    "pont": 8,
    "x": 51.5,
    "y": -0.2,
    "approximatif": true,
    "source": "capture app, approx."
  },
  {
    "id": "p7-info",
    "nom": "Information",
    "nom_source": "Information",
    "categorie": "info",
    "pont": 7,
    "x": 67.8,
    "y": -0.1,
    "approximatif": true,
    "source": "capture app, approx."
  },
  {
    "id": "p7-chiens",
    "nom": "Espace chiens",
    "nom_source": "Pet toilet",
    "categorie": "chiens",
    "pont": 7,
    "x": -8.1,
    "y": -12.6,
    "approximatif": true,
    "source": "capture app, approx."
  },
  {
    "id": "p6-garage-poisson",
    "nom": "Garage Poisson (6E, 6F)",
    "nom_source": "poisson 6E 6F",
    "categorie": "garage",
    "pont": 6,
    "x": 39.6,
    "y": 0,
    "approximatif": true,
    "source": "capture app, approx. ; relevé en x seulement, épingle sur l'axe du navire"
  },
  {
    "id": "p6-garage-etoile",
    "nom": "Garage Étoile (6C, 6D)",
    "nom_source": "etoile 6C 6D",
    "categorie": "garage",
    "pont": 6,
    "x": 81.6,
    "y": 0,
    "approximatif": true,
    "source": "capture app, approx. ; relevé en x seulement, épingle sur l'axe du navire"
  },
  {
    "id": "p6-garage-hippocampe",
    "nom": "Garage Hippocampe (6A, 6B)",
    "nom_source": "hippocampe 6A 6B",
    "categorie": "garage",
    "pont": 6,
    "x": 114.5,
    "y": 0,
    "approximatif": true,
    "source": "capture app, approx. ; relevé en x seulement, épingle sur l'axe du navire"
  },
  {
    "id": "p5-garage-poisson",
    "nom": "Garage Poisson (5E, 5F)",
    "nom_source": "poisson 5E 5F",
    "categorie": "garage",
    "pont": 5,
    "x": 28,
    "y": 0,
    "approximatif": true,
    "source": "capture app, approx. ; relevé en x seulement, épingle sur l'axe du navire"
  },
  {
    "id": "p5-garage-etoile",
    "nom": "Garage Étoile (5C, 5D)",
    "nom_source": "etoile 5C 5D",
    "categorie": "garage",
    "pont": 5,
    "x": 76.4,
    "y": 0,
    "approximatif": true,
    "source": "capture app, approx. ; relevé en x seulement, épingle sur l'axe du navire"
  },
  {
    "id": "p5-garage-hippocampe",
    "nom": "Garage Hippocampe (5A, 5B)",
    "nom_source": "hippocampe 5A 5B",
    "categorie": "garage",
    "pont": 5,
    "x": 121.3,
    "y": 0,
    "approximatif": true,
    "source": "capture app, approx. ; relevé en x seulement, épingle sur l'axe du navire"
  },
  {
    "id": "p3-garage-poisson",
    "nom": "Garage Poisson (3E, 3F)",
    "nom_source": "poisson 3E 3F",
    "categorie": "garage",
    "pont": 3,
    "x": 18.1,
    "y": 0,
    "approximatif": true,
    "source": "capture app, approx. ; relevé en x seulement, épingle sur l'axe du navire"
  },
  {
    "id": "p3-garage-etoile",
    "nom": "Garage Étoile (3C, 3D)",
    "nom_source": "etoile 3C 3D",
    "categorie": "garage",
    "pont": 3,
    "x": 68.1,
    "y": 0,
    "approximatif": true,
    "source": "capture app, approx. ; relevé en x seulement, épingle sur l'axe du navire"
  },
  {
    "id": "p3-garage-hippocampe",
    "nom": "Garage Hippocampe (3A, 3B)",
    "nom_source": "hippocampe 3A 3B",
    "categorie": "garage",
    "pont": 3,
    "x": 126.1,
    "y": 0,
    "approximatif": true,
    "source": "capture app, approx. ; relevé en x seulement, épingle sur l'axe du navire"
  }
]
