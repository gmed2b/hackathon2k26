import { useEffect, useMemo, useState } from 'react';
import { Accessibility, ArrowLeft, KeyRound, Map as MapIcon, MapPin, PawPrint, Sparkles } from 'lucide-react';
import { Notice } from '../../../components/Notice';
import { useAdvisor } from '../../../stores/advisorStore';
import type { Cabin } from '../../../types/api';
import type { PlanCabin, ShipConfig } from '../../../types/ship';
import { DeckPlan2D } from '../../viewer/DeckPlan2D';
import type { DeckVisuals, VisualsByDeck } from '../../viewer/types';
import { typeLabel } from '../filters';
import { matchCount, type Combo, type ComboResult } from './combos';
import { CabinPhotos } from '../CabinPhotos';

interface Props {
  advice: ComboResult;
  ship: ShipConfig;
  visuals: VisualsByDeck;
  locate: (cabin: Cabin) => PlanCabin | undefined;
  onChoose: (combo: Combo) => void;
  onManual: () => void;
  describe?: (numero: string) => { title: string; lines: string[] } | null;
  /** Cabine dont la fiche est affichée (colonne de droite). */
  focused?: string | null;
  /** Clic sur une cabine (liste ou plan) : sa fiche s'affiche. */
  onCabin?: (numero: string) => void;
}

const MARK = { oui: '✓', partiel: '≈', non: '✗', 'non-evaluable': '?' } as const;
const SAY = { oui: 'Oui', partiel: 'En partie', non: 'Non', 'non-evaluable': 'Non évaluable' } as const;

/**
 * Écran « Notre conseil » : une proposition à la fois, ses raisons en clair, son emplacement
 * sur le plan officiel, un seul bouton pour la choisir. Les autres possibilités restent à un clic.
 */
export function AdviceView({ advice, ship, visuals, locate, onChoose, onManual, describe, focused, onCabin }: Props) {
  const { preview, setPreview, restart } = useAdvisor();
  const { combos, unmet } = advice;
  const index = Math.min(preview, Math.max(0, combos.length - 1));
  const combo = combos[index];
  const key = combo?.cabins.map(c => c.numero).join('+') ?? '';
  const decks = useMemo(() => [...new Set((combo?.cabins ?? []).filter(c => locate(c)).map(c => c.pont))], [combo, locate]);
  const [deck, setDeck] = useState<number | undefined>(decks[0]);
  useEffect(() => setDeck(decks[0]), [key]); // eslint-disable-line react-hooks/exhaustive-deps

  // Sur l'aperçu : seules les cabines conseillées ressortent, le reste du pont est estompé.
  const deckVisuals = useMemo<DeckVisuals | undefined>(() => {
    const base = deck !== undefined ? visuals.get(deck) : undefined;
    if (!base || !combo) return undefined;
    const ids = new Set(combo.cabins.map(c => c.numero));
    const states = new Map(base.states);
    for (const id of ids) if (states.get(id) !== 'selected') states.set(id, 'recommended');
    return { states, dimmed: new Set([...states.keys()].filter(id => !ids.has(id))) };
  }, [visuals, deck, combo]);

  if (!combo) {
    return <section className="fp-advice-view fp-card">
      <h2 className="fp-subtitle" tabIndex={-1}>Aucune cabine à proposer</h2>
      <p>Aucune cabine n’est proposée pour cette réservation.</p>
    </section>;
  }

  const many = combo.cabins.length > 1;
  const good = combo.criteria.filter(c => c.verdict === 'oui' || c.verdict === 'partiel');
  const limits = combo.criteria.filter(c => c.verdict === 'non' || c.verdict === 'non-evaluable');
  const focusOnDeck = (focused && combo.cabins.some(c => c.numero === focused && c.pont === deck) ? focused : null)
    ?? combo.cabins.find(c => c.pont === deck && locate(c))?.numero ?? null;

  return <div className="fp-advice-view">
    {unmet.length > 0 && <Notice tone="warning" title="Une de vos demandes est impossible">
      Aucune combinaison ne respecte : {unmet.join(', ').toLowerCase()}. Voici les plus proches.
    </Notice>}

    <article className="fp-card fp-offer" aria-labelledby="fp-pick-title">
      <div className="fp-offer__info">
        <p className="fp-offer__rank"><Sparkles className="fp-icon" aria-hidden /> {index === 0 ? 'Notre conseil' : `Autre possibilité`}</p>
        <h2 id="fp-pick-title" className="fp-offer__title" tabIndex={-1}>{many ? 'Cabines' : 'Cabine'} {combo.cabins.map(c => c.numero).join(' et ')}</h2>
        <p className="fp-offer__where"><MapPin className="fp-icon" aria-hidden /> {combo.where}</p>
        <CabinPhotos cabins={combo.cabins} />

        <ul className="fp-offer__cabins">
          {combo.cabins.map(c => <li key={c.numero} data-focused={focused === c.numero}>
            {onCabin
              ? <button type="button" className="fp-offer__num" onClick={() => onCabin(c.numero)} aria-pressed={focused === c.numero} aria-label={`Voir le détail de la cabine ${c.numero}`}>{c.numero}</button>
              : <span className="fp-offer__num">{c.numero}</span>}
            <span>
              <strong>{typeLabel(c.type)}</strong> · {c.capacite} place{c.capacite > 1 ? 's' : ''}
              {(c.animauxAcceptes || c.accessiblePMR || c.serrureConnectee) && <span className="fp-offer__extras">
                {c.animauxAcceptes && <span><PawPrint className="fp-icon" aria-hidden /> Animaux acceptés</span>}
                {c.accessiblePMR && <span><Accessibility className="fp-icon" aria-hidden /> Accessible</span>}
                {c.serrureConnectee && <span><KeyRound className="fp-icon" aria-hidden /> S’ouvre avec le téléphone</span>}
              </span>}
            </span>
          </li>)}
        </ul>

        {good.length > 0 && <>
          <h3 className="fp-offer__h">Pourquoi ce choix</h3>
          <ul className="fp-reasons">
            {good.map(c => <li key={c.id} data-verdict={c.verdict}>
              <span aria-hidden>{MARK[c.verdict]}</span>
              <span><span className="fp-sr-only">{SAY[c.verdict]} : </span><strong>{c.label}</strong> — {c.reason}</span>
            </li>)}
          </ul>
        </>}
        {limits.length > 0 && <details className="fp-limits">
          <summary>À savoir ({limits.length})</summary>
          <ul className="fp-reasons">
            {limits.map(c => <li key={c.id} data-verdict={c.verdict}>
              <span aria-hidden>{MARK[c.verdict]}</span>
              <span><span className="fp-sr-only">{SAY[c.verdict]} : </span><strong>{c.label}</strong> — {c.reason}</span>
            </li>)}
          </ul>
        </details>}

        <button type="button" className="fp-btn fp-btn--primary fp-btn--lg fp-btn--block fp-offer__cta" onClick={() => onChoose(combo)}>
          {many ? 'Choisir ces cabines' : 'Choisir cette cabine'}
        </button>
      </div>

      <div className="fp-offer__map">
        {decks.length > 1 && <div className="fp-segmented fp-segmented--sm" role="group" aria-label="Pont affiché">
          {decks.map(d => <button key={d} type="button" aria-pressed={d === deck} onClick={() => setDeck(d)}>Pont {d}</button>)}
        </div>}
        {deck !== undefined
          ? <>
            <p className="fp-offer__maptitle"><strong>Pont {deck}</strong> · où se trouvent ces cabines</p>
            <div className="fp-stage fp-stage--preview">
              <DeckPlan2D ship={ship} deck={deck} visuals={deckVisuals} focused={focusOnDeck} minimap={false} wheelZoom={false} describe={describe} onCabin={onCabin} />
            </div>
            <p className="fp-offer__legend"><span className="fp-swatch fp-swatch--recommended" aria-hidden>★</span> Cabines conseillées · les autres cabines sont estompées</p>
          </>
          : <p className="fp-muted">{many ? 'Ces cabines ne figurent pas sur les plans fournis : elles restent choisissables.' : 'Cette cabine ne figure pas sur les plans fournis : elle reste choisissable.'}</p>}
      </div>
    </article>

    {combos.length > 1 && <section className="fp-alts" aria-labelledby="fp-alts-title">
      <h3 id="fp-alts-title" className="fp-offer__h">Autres possibilités</h3>
      <div className="fp-alts__list">
        {combos.map((c, i) => {
          if (i === index) return null;
          const { met, total } = matchCount(c);
          return <button key={c.cabins.map(x => x.numero).join('+')} type="button" className="fp-alt" onClick={() => setPreview(i)}>
            <span className="fp-alt__rank">{i === 0 ? 'Notre conseil' : `Possibilité ${i + 1}`}</span>
            <strong>{c.cabins.length > 1 ? 'Cabines' : 'Cabine'} {c.cabins.map(x => x.numero).join(' et ')}</strong>
            <span className="fp-alt__where">{c.where}</span>
            <span className="fp-alt__score">{met} sur {total} de vos critères</span>
          </button>;
        })}
      </div>
    </section>}

    <div className="fp-flow-links">
      <button type="button" className="fp-btn fp-btn--ghost" onClick={restart}><ArrowLeft className="fp-icon" aria-hidden /> Modifier mes réponses</button>
      <button type="button" className="fp-btn fp-btn--ghost" onClick={onManual}><MapIcon className="fp-icon" aria-hidden /> Choisir moi-même sur le plan</button>
    </div>
  </div>;
}
