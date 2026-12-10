import { useEffect, type RefObject } from 'react';
import type { HostBridge } from '../services/host/bridge';

/** Mode intégré : signale la hauteur du module à l'hôte (iframe auto-dimensionnée). */
export function useHostResize(ref: RefObject<HTMLElement | null>, bridge: HostBridge | null, enabled: boolean) {
  useEffect(() => {
    const el = ref.current;
    if (!el || !bridge || !enabled) return;
    let last = 0;
    let frame = 0;
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const height = Math.ceil(el.getBoundingClientRect().height);
        if (Math.abs(height - last) < 2) return;
        last = height;
        bridge.emit({ type: 'module:resize', payload: { height } });
      });
    });
    observer.observe(el);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [ref, bridge, enabled]);
}
