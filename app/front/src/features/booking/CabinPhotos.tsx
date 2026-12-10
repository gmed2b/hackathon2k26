import { useState } from 'react';
import { Images } from 'lucide-react';
import { showcaseFor, type CabinShowcase } from '../../data/cabinPhotos';
import { CabinTour } from '../../components/CabinTour';
import type { Cabin } from '../../types/api';

/**
 * Photos des cabines proposées, là où l'on choisit : une vignette par type de cabine, qui ouvre
 * la visite en grand. Ce sont des photos d'illustration du TYPE de cabine (© Corsica Ferries),
 * pas de la cabine numérotée : la légende le dit toujours.
 */
export function CabinPhotos({ cabins, size = 'md' }: { cabins: Cabin[]; size?: 'sm' | 'md' }) {
  const [tour, setTour] = useState<{ showcase: CabinShowcase; label: string } | null>(null);
  const byType = new Map<string, { showcase: CabinShowcase; numeros: string[] }>();
  for (const c of cabins) {
    const showcase = showcaseFor(c.type);
    if (!showcase) continue;
    const entry = byType.get(c.type) ?? { showcase, numeros: [] };
    entry.numeros.push(c.numero);
    byType.set(c.type, entry);
  }
  if (!byType.size) return null;

  return <div className="fp-cphotos" data-size={size}>
    {[...byType.values()].map(({ showcase, numeros }) => {
      const label = `Cabine${numeros.length > 1 ? 's' : ''} ${numeros.join(' et ')}`;
      return <figure key={showcase.key} className="fp-cphotos__item">
        <button type="button" onClick={() => setTour({ showcase, label })} aria-label={`Voir les photos : ${showcase.title} (cabine${numeros.length > 1 ? 's' : ''} ${numeros.join(', ')})`}>
          <img src={showcase.photos[0]} alt="" loading="lazy" />
          <span className="fp-cphotos__more"><Images className="fp-icon" aria-hidden /> {showcase.photos.length} photo{showcase.photos.length > 1 ? 's' : ''}</span>
        </button>
        <figcaption>{showcase.title} · photo d’illustration</figcaption>
      </figure>;
    })}
    {tour && <CabinTour showcase={tour.showcase} cabinLabel={`${tour.label} · photos d’illustration`} onClose={() => setTour(null)} />}
  </div>;
}
