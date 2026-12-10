import { create } from 'zustand';

export type ViewMode = '2d' | '3d';
export type CameraView = 'iso' | 'top' | 'side';
export type DeckLayout = 'stack' | 'explode' | 'isolate';

interface ViewerState {
  deck: number;
  mode: ViewMode;
  camera: CameraView;
  layout: DeckLayout;
  /** Rendre translucides les ponts au-dessus du pont actif. */
  ghostUpper: boolean;
  /** Incrémenté pour demander un recadrage caméra (« Réinitialiser »). */
  cameraRevision: number;
  webgl: 'unknown' | 'ok' | 'indisponible';
  setDeck: (deck: number) => void;
  setMode: (mode: ViewMode) => void;
  setCamera: (camera: CameraView) => void;
  setLayout: (layout: DeckLayout) => void;
  setGhostUpper: (value: boolean) => void;
  resetCamera: () => void;
  setWebgl: (value: ViewerState['webgl']) => void;
}

export const useViewer = create<ViewerState>(set => ({
  deck: 7,
  mode: '2d',
  camera: 'iso',
  layout: 'stack',
  ghostUpper: true,
  cameraRevision: 0,
  webgl: 'unknown',
  setDeck: deck => set({ deck }),
  setMode: mode => set({ mode }),
  setCamera: camera => set(state => ({ camera, cameraRevision: state.cameraRevision + 1 })),
  setLayout: layout => set({ layout }),
  setGhostUpper: ghostUpper => set({ ghostUpper }),
  resetCamera: () => set(state => ({ camera: 'iso', layout: 'stack', cameraRevision: state.cameraRevision + 1 })),
  setWebgl: webgl => set(webgl === 'indisponible' ? { webgl, mode: '2d' } : { webgl }),
}));
