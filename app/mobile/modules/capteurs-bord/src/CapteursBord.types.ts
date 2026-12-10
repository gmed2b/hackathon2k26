import type { StyleProp, ViewStyle } from 'react-native';

/** Message du pont, au format de docs/contrat-pont-natif.md (champ « t » = type). */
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

/** Position précise calculée par l'écran de réalité augmentée (repère du plan, mètres). */
export type PositionAR = {
  x: number;
  y: number;
  niveau: string;
  /** Cap du plan (rad) vers lequel pointe la caméra, s'il est connu. */
  cap?: number;
  /** Écart type de la position (m) et du cap (degrés). */
  precision: number;
  precisionCap: number;
  /** Dernier recalage : QR code vu par la caméra, ou estimation du module web. */
  source: 'qr' | 'estime' | 'aucun';
  /** Les flèches au sol sont affichées (position et cap assez sûrs). */
  fleches: boolean;
  repere?: string;
};

export type EtatSuiviAR = { etat: 'normal' | 'limite' | 'indisponible'; raison?: string };

export type RepereAR = { id: string; distance?: number; cap: boolean };

export type GuidageARViewProps = {
  style?: StyleProp<ViewStyle>;
  /** Itinéraire, repères, niveaux et espaces (JSON du message « ouvrir-ar »). */
  donnees: string;
  /** Dernière estimation du module web (JSON du message « estimation »), ou chaîne vide. */
  estimation: string;
  /** Place laissée en bas par l'interface (points), pour le mini-plan. */
  margeBas?: number;
  onPosition?: (e: { nativeEvent: PositionAR }) => void;
  onEtat?: (e: { nativeEvent: EtatSuiviAR }) => void;
  onRepere?: (e: { nativeEvent: RepereAR }) => void;
};
