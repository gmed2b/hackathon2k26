import { requireNativeModule, requireNativeView } from 'expo';
import * as React from 'react';

import type { GuidageARViewProps } from './CapteursBord.types';

const NativeView: React.ComponentType<GuidageARViewProps> = requireNativeView('GuidageAR');
const Module = requireNativeModule<{ disponible(): boolean }>('GuidageAR');

/** Écran de guidage en réalité augmentée (ARKit + RealityKit), sur la session caméra partagée. */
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
