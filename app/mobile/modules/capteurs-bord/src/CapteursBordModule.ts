import { NativeModule, requireNativeModule } from 'expo';

import type { CapteursBordModuleEvents, OptionsDemarrage } from './CapteursBord.types';

declare class CapteursBordModule extends NativeModule<CapteursBordModuleEvents> {
  /** Capteurs disponibles sur cet appareil (pas, cap, altimetre, ar, qr, ar-guidage, foule, balises). */
  capacites(): string[];
  demarrer(options: OptionsDemarrage): Promise<void>;
  arreter(): Promise<void>;
  /** Zone du plan où se trouve l'utilisateur, annoncée par Bluetooth pour l'affluence. */
  definirZone(zone: string): void;
  /** Lecture rapide des QR codes (et caméra allumée si l'odométrie ARKit est coupée). */
  scannerQr(actif: boolean): Promise<void>;
  /** Démonstration : ce téléphone joue une balise iBeacon fixe. */
  devenirBalise(major: number, minor: number): Promise<void>;
}

export default requireNativeModule<CapteursBordModule>('CapteursBord');
