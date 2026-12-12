import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, X } from 'lucide-react';
import type { CabinShowcase } from '../data/cabinPhotos';
import { CabinPanorama } from './CabinPanorama';

/**
 * Visite d'un type de cabine : vue immersive + vignettes + description officielle.
 * Fenêtre modale (Échap pour fermer, focus piégé, retour au déclencheur).
 */
export function CabinTour({ showcase, cabinLabel, onClose }: { showcase: CabinShowcase; cabinLabel?: string; onClose: () => void }) {
  const [index, setIndex] = useState(0);
  const ref = useRef<HTMLDivElement>(null);
  const id = useId();
  // La fenêtre est rendue à la racine du module (.fp-root) : posée dans la fiche du plan,
  // un ancêtre animé (transform) la confinerait à la taille de la fiche sur grand écran.
  const [root, setRoot] = useState<Element | null>(null);
  const marker = <span hidden ref={el => { if (el && !root) setRoot(el.closest('.fp-root') ?? document.body); }} />;

  useEffect(() => {
    if (!root) return;
    const previous = document.activeElement as HTMLElement | null;
    ref.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'Tab' && ref.current) {
        const items = ref.current.querySelectorAll<HTMLElement>('button, [href], [tabindex]:not([tabindex="-1"])');
        if (!items.length) return;
        const first = items[0];
        const last = items[items.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      previous?.focus?.();
    };
  }, [onClose, root]);

  const photo = showcase.photos[Math.min(index, showcase.photos.length - 1)];

  const dialog = <div className="fp-tour" role="dialog" aria-modal="true" aria-labelledby={id} ref={ref} tabIndex={-1}>
    <div className="fp-tour__backdrop" onClick={onClose} aria-hidden />
    <div className="fp-tour__panel">
      <header className="fp-tour__head">
        <div>
          <p className="fp-tour__eyebrow">{cabinLabel ?? 'Visite de la cabine'}</p>
          <h2 id={id}>{showcase.title} <span>· {showcase.tagline}</span></h2>
        </div>
        <button type="button" className="fp-tour__close" onClick={onClose} aria-label="Fermer la visite"><X aria-hidden /></button>
      </header>
      <div className="fp-tour__body">
        <div className="fp-tour__view">
          <CabinPanorama src={photo} alt={`${showcase.title}, vue ${index + 1} sur ${showcase.photos.length}`} />
          {showcase.photos.length > 1 && <ul className="fp-tour__thumbs" aria-label="Autres vues">
            {showcase.photos.map((url, i) => <li key={url}>
              <button type="button" aria-pressed={i === index} aria-label={`Vue ${i + 1}`} onClick={() => setIndex(i)}>
                <img src={url} alt="" loading="lazy" />
              </button>
            </li>)}
          </ul>}
        </div>
        <aside className="fp-tour__info">
          <p>{showcase.description}</p>
          <ul>
            {showcase.features.map(f => <li key={f}><Check aria-hidden />{f}</li>)}
          </ul>
          <p className="fp-tour__note">Photos d’illustration de ce type de cabine (© Corsica Ferries). L’aménagement exact peut varier selon le navire et la cabine.</p>
        </aside>
      </div>
    </div>
  </div>;

  return <>{marker}{root && createPortal(dialog, root)}</>;
}
