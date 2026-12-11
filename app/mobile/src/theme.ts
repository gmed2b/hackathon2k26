/**
 * Thème unique de l'app : couleurs, espacements, rayons et tailles de texte.
 *
 * Couleurs de marque relevées dans la feuille de style du site de Corsica Ferries
 * (voir docs/recherche/entreprise-et-charte.md) : marine #252B6A, jaune #FFED00, gris bleutés.
 * Les contrastes des paires texte / fond utilisées ici passent le niveau AA (4,5:1 pour le texte courant).
 */
export const couleurs = {
  marine: '#252B6A',
  marineFonce: '#1A1F52',
  /** Jaune des boutons (CSS du site). */
  jaune: '#FFED00',
  /** Jaune de l'icône et de l'écran de lancement (fichiers de assets/marque). */
  jauneMarque: '#F6E300',
  /** Fond des écrans, comme le gris clair de l'app officielle. */
  fond: '#F1F1F1',
  blanc: '#FFFFFF',
  grisBleu: '#DCE0EC',
  grisBleuClair: '#F1F3F8',
  /** Fond de l'onglet actif de la barre en pilule. */
  pastilleActive: '#E6E7EC',
  bordure: '#DBDCDD',
  separateur: '#EBEBEB',
  /** Texte principal (quasi noir, comme les titres d'en-tête de l'app officielle). */
  texte: '#1B1C22',
  /** Texte secondaire : 6,2:1 sur blanc, 5,6:1 sur le fond gris. */
  texteSecondaire: '#555A6E',
  /** Texte sur fond marine. */
  texteSurMarine: '#FFFFFF',
  texteSurMarineDoux: '#D5D8EE',
  erreur: '#B00010',
  succes: '#1F7A47',
  /** Bandeau « Donnée de démonstration ». */
  demoFond: '#FFF7B3',
  demoTexte: '#5C4A00',
  ombre: '#0B0F33',
  /** Voile derrière la barre d'action du bas : le fond des écrans, opaque (le contenu glisse dessous sans transparaître). */
  voile: '#F1F1F1',
} as const;

/**
 * Couleurs des zones de garage, d'après la signalétique du bord (plan de l'app officielle et panneau « Vous êtes ici »).
 * Teintes assombries pour que le texte blanc posé dessus reste lisible (contraste ≥ 4,5:1).
 * Les zones C-D sont orange sur le plan de l'app et rouges sur le panneau : la donnée du back dit « rouge ».
 */
export const couleursGarage: Record<string, { fond: string; clair: string; nom: string }> = {
  bleu: { fond: '#1769A8', clair: '#D7EAF7', nom: 'bleu' },
  rouge: { fond: '#C2410C', clair: '#FBE3D6', nom: 'rouge' },
  vert: { fond: '#2E7D32', clair: '#DCEFDD', nom: 'vert' },
};

/**
 * Police de la marque : Montserrat (licence SIL OFL), intégrée au binaire par le plugin expo-font
 * (voir app.json, graisses 400 à 800). iOS et Android choisissent le fichier selon fontWeight.
 */
export const police = 'Montserrat';

export const espace = { xs: 4, s: 8, m: 12, l: 16, xl: 24, xxl: 32 } as const;

export const rayons = { s: 8, m: 14, l: 20, pilule: 999 } as const;

/** Tailles de base : elles suivent le réglage de taille du texte du téléphone (Dynamic Type). */
export const texte = {
  enTete: { fontFamily: police, fontSize: 20, fontWeight: '600' as const, color: couleurs.texte },
  titre: { fontFamily: police, fontSize: 24, fontWeight: '700' as const, color: couleurs.marine },
  sousTitre: { fontFamily: police, fontSize: 18, fontWeight: '700' as const, color: couleurs.marine },
  corps: { fontFamily: police, fontSize: 16, fontWeight: '400' as const, color: couleurs.texte },
  corpsFort: { fontFamily: police, fontSize: 16, fontWeight: '600' as const, color: couleurs.texte },
  petit: { fontFamily: police, fontSize: 14, fontWeight: '400' as const, color: couleurs.texteSecondaire },
  libelle: { fontFamily: police, fontSize: 13, fontWeight: '600' as const, color: couleurs.texteSecondaire, letterSpacing: 1.2 },
  bouton: { fontFamily: police, fontSize: 16, fontWeight: '700' as const, letterSpacing: 0.5 },
} as const;

/** Cible tactile minimale (points), recommandation Apple et WCAG. */
export const CIBLE_MIN = 44;

/** Hauteur de la barre d'onglets en pilule, hors zone de sécurité. */
export const HAUTEUR_BARRE_ONGLETS = 68;

/** Écart entre le bas de l'écran et le bas de la barre d'onglets flottante (selon la zone de sécurité du téléphone). */
export const basBarreOnglets = (insetBas: number) => Math.max(insetBas - 6, espace.m);

/** Hauteur de l'action principale d'un écran (bouton de la barre d'action du bas). */
export const HAUTEUR_ACTION = 56;

export const ombre = {
  shadowColor: couleurs.ombre,
  shadowOpacity: 0.12,
  shadowRadius: 16,
  shadowOffset: { width: 0, height: 4 },
  elevation: 6,
} as const;
