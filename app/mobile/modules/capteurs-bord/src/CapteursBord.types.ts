import type { StyleProp, ViewStyle } from 'react-native';

/** Message de l'ancien pont vers la WebView (champ « t » = type). API plus appelée par l'app : voir mobile/README.md, « Limites ». */
export type MessagePont = { t: string; [cle: string]: unknown };

export type CapteursBordModuleEvents = {
  onMesures: (lot: { messages: MessagePont[] }) => void;
};

export type OptionsDemarrage = {
  /** Odométrie ARKit (caméra allumée) en plus des pas. */
  ar: boolean;
  /** Affluence anonyme par Bluetooth entre téléphones qui utilisent le module. */
  foule: boolean;
  /** Écoute des balises iBeacon (demande la localisation). */
  balises: boolean;
};

export type CapteursBordViewProps = {
  style?: StyleProp<ViewStyle>;
};

/** Point de l'itinéraire, dans le repère du plan (m). Deux points consécutifs de niveaux
 * différents sont un escalier ou un ascenseur (pas de flèches entre eux). */
export type PointGuidage = { x: number; y: number; niveau: string };

export type DestinationGuidage = {
  nom: string;
  x: number;
  y: number;
  niveau: string;
  /** Milieu de la porte de la destination : l'arrivée et « la porte est à votre gauche » se jugent devant elle. */
  porte?: { x: number; y: number } | null;
};

/** État de la position, envoyé environ 5 fois par seconde par l'écran de réalité augmentée. */
export type EstimationGuidage = {
  /** `inconnue` tant qu'aucun QR code n'a été lu ; `converge` = position sûre, flèches permises. */
  etat: 'inconnue' | 'converge' | 'ambigu' | 'perdu';
  /** Position sur le plan (m), absente si `inconnue`. */
  x?: number;
  y?: number;
  niveau?: string;
  /** Cap de la caméra sur le plan (rad, atan2(dy, dx), y vers le bas). */
  cap?: number;
  /** Rayon d'incertitude (m) calculé par le localisateur. */
  rayon?: number;
  /** Espace du plan où se trouve la position. */
  espace?: string;
  /** Suivi ARKit de la caméra. */
  suivi: 'normal' | 'limite' | 'indisponible';
  /** La caméra est perdue : la position avance avec les pas. */
  repliMarche?: boolean;
  /** Les flèches sont affichées. */
  fleches: boolean;
  /** Arrivé à destination. */
  arrive: boolean;
  /** Distance parcourue le long de l'itinéraire (m). */
  abscisse?: number;
};

export type ArriveeGuidage = { destination: string; x?: number; y?: number; niveau?: string };

export type GuidageARViewProps = {
  style?: StyleProp<ViewStyle>;
  /** Plan du lieu (cf-plan/1 ou cf-plan/2) : JSON en texte. */
  plan?: string;
  /** Ou chemin d'un fichier du plan sur le téléphone. */
  cheminPlan?: string;
  /** Itinéraire en points du plan, avec leur niveau. */
  itineraire: PointGuidage[];
  destination?: DestinationGuidage | null;
  /** Consigne d'étape calculée par l'app (virage, escalier). L'écran la remplace près de la porte et à l'arrivée. */
  consigne?: string | null;
  /** Position de départ connue (touchée sur le plan), cap inconnu. Facultatif. */
  depart?: { x: number; y: number; niveau: string; rayon?: number } | null;
  /** Place laissée en bas par l'interface (points). */
  margeBas?: number;
  onEstimation?: (e: { nativeEvent: EstimationGuidage }) => void;
  onArrivee?: (e: { nativeEvent: ArriveeGuidage }) => void;
  onFermer?: () => void;
};
