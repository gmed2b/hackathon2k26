/**
 * Paramètres faciles à modifier de la vitrine 3D.
 *
 * Unités : couleurs en hexadécimal sRGB, distances en mètres, angles en degrés,
 * durées et périodes en secondes.
 *
 * Les dimensions du navire viennent de app/back/data/reel/navire.json (données
 * sourcées de l'équipe back) ; elles ne sont pas recopiées ici.
 */
import fiche from '../back/data/reel/navire.json';

const navire = fiche.donnees;

export const PARAMETRES = {
  modele: {
    // null = maquette de l'équipe (app/data/navire/mega-serena-accueil.glb, ~745 Ko).
    // Pour un autre fichier : déposez-le dans public/models/ et écrivez
    // par exemple '/models/mega_serena.glb'.
    url: null,
    // Rotation à appliquer si la proue du modèle ne pointe pas vers +X.
    rotationDeg: 0,
    // Cache les cabines et cloisons intérieures, invisibles de l'extérieur.
    masquerInterieurs: true,
    // Inscription « corsica ferries · sardinia ferries » et tête de Maure (dessin simplifié),
    // partagées avec le choix de cabine : app/front/src/three/marquages.ts.
    marquages: true,
  },

  navire: {
    // Mise à l'échelle automatique : la boîte englobante du modèle est ramenée
    // à cette longueur hors tout.
    longueurM: navire.longueurM,
    // La quille est placée à cette profondeur : la flottaison tombe sur la mer.
    tirantDEauM: navire.tirantDEauM,
    // Multiplicateur appliqué après la mise à l'échelle automatique.
    echelle: 1,
  },

  // Couleurs mesurées sur la photo de référence, puis éclaircies pour
  // compenser l'ombre et l'exposition de la photo.
  couleurs: {
    jaune: '#dea200',
    blanc: '#f3f4f1',
    marine: '#15244a',
    noir: '#0e1013',
    carene: '#6e2216',
    canot: '#e0501c',
    vitrage: '#0f1a33',
  },

  // Corrections de la coque, dans le repère du modèle de l'équipe (mètres
  // depuis la quille). Mesurées sur la photo : 10 px ≈ 1 m.
  // Mettre corriger à false pour garder les couleurs d'origine du modèle.
  coque: {
    corriger: true,
    finCareneM: 7.3, // bande rouge : jusqu'à 0,5 m au-dessus de la flottaison
    filetMarineM: [8.0, 8.9], // filet bleu marine sous l'inscription
    hautJauneM: 17.2, // coque jaune jusqu'à 10,4 m au-dessus de la flottaison
  },

  cheminee: {
    corriger: true,
    // Étendue de la cheminée dans le modèle de l'équipe (lue dans le GLB).
    xM: [39.5, 63.5],
    yM: [34.2, 44.0],
    // Bandes de bas en haut, en fraction de la hauteur : marine, jaune, noir.
    bandes: [0.17, 0.63],
  },

  mer: {
    vitesseVagues: 1, // 0 = mer figée
    tailleVagues: 4, // plus grand = vagues plus petites
    distorsion: 0.9, // déformation du reflet du navire
  },

  mouvement: {
    roulisDeg: 0.6,
    periodeRoulis: 11,
    tangageDeg: 0.22,
    periodeTangage: 7.5,
    pilonnementM: 0.15,
    periodePilonnement: 9,
  },

  effets: {
    // Vitesse apparente de l'eau le long de la coque (≈ 8 nœuds).
    vitesseEauMs: 4,
    // Haut de la cheminée, dans le repère du modèle de l'équipe.
    sortieFumeeM: { x: 53, y: 46, z: 0 },
  },

  camera: {
    fov: 32,
    distanceMin: 60,
    distanceMax: 1400,
    dureeTransition: 1.6,
  },

  rendu: {
    pixelRatioMax: 2,
    // Part des reflets du ciel sur le navire (carte d'environnement).
    intensiteEnvironnement: 0.6,
  },

  // Ordinateur / mobile (écran tactile ou petit écran).
  qualite: {
    ordinateur: { ombres: 2048, reflet: 1024, ecume: 900, fumee: 110 },
    mobile: { ombres: 1024, reflet: 512, ecume: 420, fumee: 60 },
  },

  // Ambiances : toutes les valeurs sont interpolées pendant la transition.
  ambiances: {
    jour: {
      elevation: 38,
      azimut: 150,
      turbidite: 2.2,
      rayleigh: 1.1,
      mieCoefficient: 0.004,
      mieDirectionnel: 0.8,
      nuages: 0,
      soleilIntensite: 2.3,
      cielIntensite: 0.55,
      exposition: 0.42,
      soleilCouleur: '#fff5e6',
      cielCouleur: '#d4e6ff',
      solCouleur: '#2b5a5d',
      merCouleur: '#0f4a4f',
      merReflet: '#ffffff',
      ecumeCouleur: '#f2f8fb',
      fumeeCouleur: '#b4bac0',
    },
    coucher: {
      elevation: 3.5,
      azimut: 235,
      turbidite: 6,
      rayleigh: 2.6,
      mieCoefficient: 0.006,
      mieDirectionnel: 0.92,
      nuages: 0.3,
      soleilIntensite: 2.4,
      cielIntensite: 0.55,
      exposition: 0.38,
      soleilCouleur: '#ffad6b',
      cielCouleur: '#ffc8a0',
      solCouleur: '#1c2f45',
      merCouleur: '#0b2f3f',
      merReflet: '#ffa060',
      ecumeCouleur: '#e8c4ae',
      fumeeCouleur: '#6f6a6e',
    },
  },
};

// Données affichées dans la fiche du navire.
export const NAVIRE = navire;
