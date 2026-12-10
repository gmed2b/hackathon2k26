import { useState, type FormEvent } from 'react';
import { Search, SlidersHorizontal } from 'lucide-react';
import { useBooking } from '../../stores/bookingStore';
import { activeFilterCount, typeLabel } from './filters';

interface Props {
  types: string[];
  maxCapacity: number;
  /** Recherche d'un numéro exact : renvoie un message d'état à annoncer. */
  onSearch: (numero: string) => string;
}

export function FiltersPanel({ types, maxCapacity, onSearch }: Props) {
  const { filters, setFilters, resetFilters } = useBooking();
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState('');
  const count = activeFilterCount(filters);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const q = filters.query.trim();
    setMessage(q ? onSearch(q) : '');
  };

  return <section className="fp-panel fp-stack" aria-labelledby="fp-filters-title" data-open={open}>
    <form className="fp-stack" role="search" onSubmit={submit}>
      <label className="fp-label" htmlFor="fp-search">Rechercher une cabine</label>
      <div className="fp-input-group">
        <input id="fp-search" className="fp-input" inputMode="numeric" autoComplete="off" placeholder="N° de cabine, ex. 7141"
          value={filters.query} onChange={e => { setFilters({ query: e.target.value.replace(/\D/g, '').slice(0, 5) }); setMessage(''); }} />
        <button type="submit" className="fp-btn fp-btn--icon fp-btn--primary" aria-label="Localiser la cabine"><Search className="fp-icon" aria-hidden /></button>
      </div>
      <p className="fp-small fp-muted" role="status" aria-live="polite">{message}</p>
    </form>

    <div className="fp-row fp-row--between">
      <h2 id="fp-filters-title" className="fp-subtitle">Filtres{count ? ` (${count})` : ''}</h2>
      <button type="button" className="fp-btn fp-btn--sm fp-btn--outline fp-filters-toggle" aria-expanded={open}
        aria-controls="fp-filters-body" onClick={() => setOpen(o => !o)}>
        <SlidersHorizontal className="fp-icon" aria-hidden /> {open ? 'Masquer' : 'Afficher'}
      </button>
    </div>

    <div id="fp-filters-body" className="fp-filters-body fp-stack">
      <fieldset className="fp-stack">
        <legend className="fp-label">Type (donnée de la réservation)</legend>
        <div className="fp-chips">
          {types.map(t => <button key={t} type="button" className="fp-chip" aria-pressed={filters.types.includes(t)}
            onClick={() => setFilters({ types: filters.types.includes(t) ? filters.types.filter(x => x !== t) : [...filters.types, t] })}>
            {typeLabel(t)}
          </button>)}
        </div>
      </fieldset>

      <div className="fp-field">
        <label className="fp-label" htmlFor="fp-capacity">Capacité minimale</label>
        <select id="fp-capacity" className="fp-select" value={filters.minCapacity}
          onChange={e => setFilters({ minCapacity: Number(e.target.value) })}>
          <option value={0}>Indifférente</option>
          {Array.from({ length: maxCapacity }, (_, i) => i + 1).map(n => <option key={n} value={n}>{n} place{n > 1 ? 's' : ''} ou plus</option>)}
        </select>
      </div>

      <fieldset className="fp-stack">
        <legend className="fp-label">Équipements</legend>
        <label className="fp-check"><input type="checkbox" checked={filters.pmr} onChange={e => setFilters({ pmr: e.target.checked })} />
          <span>Accessible PMR<small>Selon la réservation</small></span></label>
        <label className="fp-check"><input type="checkbox" checked={filters.pets} onChange={e => setFilters({ pets: e.target.checked })} />
          <span>Animaux acceptés<small>Cabine adaptée à votre compagnon</small></span></label>
        <label className="fp-check"><input type="checkbox" checked={filters.smartLock} onChange={e => setFilters({ smartLock: e.target.checked })} />
          <span>Serrure connectée<small>Information affichée, aucune ouverture à distance</small></span></label>
      </fieldset>

      <label className="fp-check"><input type="checkbox" checked={filters.hideUnavailable} onChange={e => setFilters({ hideUnavailable: e.target.checked })} />
        <span>Estomper les cabines non proposées</span></label>

      <button type="button" className="fp-btn fp-btn--ghost fp-btn--sm" onClick={() => { resetFilters(); setMessage(''); }} disabled={!count && !filters.query}>
        Réinitialiser les filtres
      </button>
    </div>
  </section>;
}
