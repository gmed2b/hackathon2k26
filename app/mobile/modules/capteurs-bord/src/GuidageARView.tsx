import { requireNativeModule, requireNativeView } from 'expo';
import * as React from 'react';

import type { GuidageARViewProps } from './CapteursBord.types';

const NativeView: React.ComponentType<GuidageARViewProps> = requireNativeView('GuidageAR');
const Module = requireNativeModule<{ disponible(): boolean }>('GuidageAR');

/**
 * Écran de guidage en réalité augmentée (ARKit + RealityKit), avec le localisateur natif :
 * flèches au sol seulement quand la position est sûre, mini-plan, consigne, arrivée.
 * Cinq touchers sur le titre lancent ou arrêtent l'enregistrement de la session (cf-session/1).
 */
export default function GuidageARView(props: GuidageARViewProps) {
  return <NativeView {...props} />;
}

/** L'appareil sait-il faire de la réalité augmentée ? */
export function guidageArDisponible(): boolean {
  try {
    return Module.disponible();
  } catch {
    return false;
  }
}
