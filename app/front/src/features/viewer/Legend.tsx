export type LegendKind = 'booking' | 'explore' | 'navigation';

/** Légende : chaque état combine couleur + symbole/motif (jamais la couleur seule). */
export function Legend({ kind = 'booking' }: { kind?: LegendKind }) {
  return <ul className="fp-legend" aria-label="Légende du plan">
    {kind === 'booking' && <>
      <li><span className="fp-swatch fp-swatch--available" aria-hidden>123</span>Proposée pour votre réservation</li>
      <li><span className="fp-swatch fp-swatch--selected" aria-hidden>✓</span>Votre sélection</li>
      <li><span className="fp-swatch fp-swatch--recommended" aria-hidden>★</span>Recommandée par l’assistant</li>
    </>}
    {kind === 'navigation' && <>
      <li><span className="fp-swatch fp-swatch--marker" aria-hidden>A</span>Votre position</li>
      <li><span className="fp-swatch fp-swatch--marker fp-swatch--dest" aria-hidden>B</span>Destination</li>
    </>}
    {kind === 'booking'
      ? <li><span className="fp-swatch fp-swatch--unavailable" aria-hidden /> Non proposée (attribuée, indisponible ou hors réservation)</li>
      : <li><span className="fp-swatch fp-swatch--neutral" aria-hidden /> Cabine (plan officiel) — touchez-la pour la sélectionner</li>}
  </ul>;
}
