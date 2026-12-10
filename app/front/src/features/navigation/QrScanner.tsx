import { useEffect, useRef, useState } from 'react';
import { Camera, CameraOff } from 'lucide-react';

interface DetectedBarcode { rawValue: string }
interface BarcodeDetectorLike { detect(source: CanvasImageSource): Promise<DetectedBarcode[]> }
declare global {
  interface Window { BarcodeDetector?: new (options?: { formats?: string[] }) => BarcodeDetectorLike }
}

export const canScan = () => typeof window !== 'undefined' && 'BarcodeDetector' in window && !!navigator.mediaDevices?.getUserMedia;

/**
 * Lecture d'un QR code de repère avec l'API BarcodeDetector (Chrome Android, WebView récentes).
 * Sans cette API, la saisie manuelle reste disponible. Aucune image n'est envoyée ni conservée.
 */
export function QrScanner({ onCode, onClose }: { onCode: (text: string) => void; onClose: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState<string | null>(null);
  const onCodeRef = useRef(onCode);
  onCodeRef.current = onCode;

  useEffect(() => {
    let stream: MediaStream | null = null;
    let timer = 0;
    let stopped = false;
    (async () => {
      try {
        if (!window.BarcodeDetector) throw new Error('Lecture de QR code non prise en charge par ce navigateur.');
        const detector = new window.BarcodeDetector({ formats: ['qr_code'] });
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
        if (stopped || !video.current) return;
        video.current.srcObject = stream;
        await video.current.play();
        const tick = async () => {
          if (stopped || !video.current) return;
          try {
            const codes = await detector.detect(video.current);
            if (codes[0]?.rawValue) {
              onCodeRef.current(codes[0].rawValue);
              return;
            }
          } catch { /* image non exploitable : on réessaie */ }
          timer = window.setTimeout(tick, 300);
        };
        void tick();
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Caméra indisponible.');
      }
    })();
    return () => {
      stopped = true;
      clearTimeout(timer);
      stream?.getTracks().forEach(t => t.stop());
    };
  }, []);

  return <div className="fp-scanner fp-stack">
    {error
      ? <p className="fp-notice fp-notice--warning" role="status"><CameraOff className="fp-icon" aria-hidden /> {error} Utilisez la saisie manuelle.</p>
      : <video ref={video} muted playsInline aria-label="Aperçu de la caméra pour lire le QR code du panneau" />}
    <button type="button" className="fp-btn fp-btn--outline fp-btn--sm" onClick={onClose}><Camera className="fp-icon" aria-hidden /> Fermer la caméra</button>
  </div>;
}
