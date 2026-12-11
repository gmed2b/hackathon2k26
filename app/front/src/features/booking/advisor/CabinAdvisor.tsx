import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import {
  Accessibility, BedDouble, Check, Compass, KeyRound, Minus, PawPrint, RotateCcw, Send, Star, Sun, Users, UtensilsCrossed, Waves, X,
} from 'lucide-react';
import { useAdvisor, type ChatEntry } from '../../../stores/advisorStore';
import {
  answerLabel, buildQuestions, interpret, reactionTo, type AdvisorContext, type Answers, type IconName, type Question, type QuestionId,
} from './questions';
import type { Combo, ComboResult } from './combos';
import { AdvicePin } from './AdvicePin';
import { PREFER_MIDSHIP_LABEL, preferMidship, useMidshipPreferred } from './seaAdvice';
import { useCrossingForecast } from '../useSeaForecast';
import { calmNote, fetchedLabel, isRough, roughAdvice } from '../seaForecastText';

const ICONS: Record<IconName, typeof Users> = {
  users: Users, waves: Waves, sun: Sun, bed: BedDouble, star: Star, accessibility: Accessibility, paw: PawPrint,
  utensils: UtensilsCrossed, key: KeyRound, check: Check, x: X, minus: Minus,
};

const reduced = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

function Bubble({ from, children, note }: { from: ChatEntry['from']; children: ReactNode; note?: ReactNode }) {
  return <li className="fp-msg" data-from={from}>
    {from === 'agent' && <span className="fp-msg__avatar" aria-hidden><Compass className="fp-icon" /></span>}
    <div className="fp-msg__bubble">
      <span className="fp-sr-only">{from === 'agent' ? 'Conseiller : ' : 'Vous : '}</span>
      {children}
      {note && <small className="fp-msg__note">{note}</small>}
    </div>
  </li>;
}

interface Props {
  ctx: AdvisorContext;
  /** Propositions recalculées à chaque réponse (null avant la première). */
  advice: ComboResult | null;
  /** Cabine affichée sur le plan. */
  focused: string | null;
  onShow: (numero: string) => void;
  onChoose: (combo: Combo) => void;
  /** Dans le panneau « Besoin d'aide ? » : bouton pour le refermer. */
  onClose?: () => void;
}

const numbers = (combo: Combo) => combo.cabins.map(c => c.numero).join(' et ');

/**
 * Conseiller cabine, à côté du plan : une question à la fois, une réponse d'un geste (ou une phrase
 * libre). Dès la première réponse, il annonce la cabine qu'il conseille et le plan s'y déplace ;
 * chaque réponse suivante affine le conseil.
 */
export function CabinAdvisor({ ctx, advice, focused, onShow, onChoose, onClose }: Props) {
  const { answers, log, answer, merge, say, finish, restart, announce, announced } = useAdvisor();
  const questions = useMemo(() => buildQuestions(ctx), [ctx]);
  const pending = questions.filter(q => !answers[q.id]);
  const current: Question | undefined = pending[0];
  const step = questions.length - pending.length + 1;
  const [typing, setTyping] = useState<QuestionId | null>(null);
  const [draft, setDraft] = useState('');
  const chat = useRef<HTMLOListElement>(null);
  // Prévision de mer de la traversée (Open-Meteo) : le conseiller la signale, il ne décide rien à la place du passager.
  const crossing = useCrossingForecast();
  const sea = crossing?.entry.status === 'ok' ? crossing.entry.forecast : null;
  const rough = !!sea && isRough(sea);
  const midship = useMidshipPreferred();

  // Petite pause « en train d'écrire » avant chaque question : la conversation se lit mieux.
  useEffect(() => {
    if (!current || reduced() || !log.length) return;
    setTyping(current.id);
    const t = setTimeout(() => setTyping(null), 400);
    return () => clearTimeout(t);
  }, [current?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const el = chat.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: reduced() ? 'auto' : 'smooth' });
  }, [log.length, current?.id, typing]);

  // Nouvelle meilleure proposition : le conseiller l'annonce (le plan s'y déplace en même temps).
  const best = advice?.combos[0];
  const bestKey = best?.cabins.map(c => c.numero).join('+') ?? '';
  useEffect(() => {
    if (!best || bestKey === announced) return;
    const many = best.cabins.length > 1;
    const met = best.criteria.filter(c => c.verdict === 'oui').map(c => c.label.toLowerCase());
    announce(bestKey, [{
      from: 'agent',
      text: announced
        ? `Avec cette réponse, je vous conseille plutôt ${many ? 'les cabines' : 'la cabine'} ${numbers(best)} (${best.where.toLowerCase()}).`
        : `D’après votre réponse, je vous conseille ${many ? 'les cabines' : 'la cabine'} ${numbers(best)} (${best.where.toLowerCase()}). Je vous ${many ? 'les' : 'la'} montre sur le plan.`,
      note: met.length ? `Répond à : ${met.join(', ')}.` : undefined,
    }]);
  }, [bestKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const done = (next: Answers) => questions.every(q => next[q.id]);

  const commit = (q: Question, value: string) => {
    answer(q.id, [value], [
      { from: 'agent', text: q.ask },
      { from: 'user', text: answerLabel(q, [value]) },
      { from: 'agent', text: reactionTo(q.id, [value], ctx) },
    ]);
    if (done({ ...answers, [q.id]: [value] })) finish();
  };

  const onText = (e: FormEvent) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text) return;
    setDraft('');
    const { answers: found, understood } = interpret(text, questions);
    if (!understood.length) {
      say([{ from: 'user', text }, {
        from: 'agent',
        text: 'Je n’ai pas bien compris. Je reconnais par exemple : hublot, mal de mer, chien, fauteuil, cabines proches, restaurants. Vous pouvez aussi toucher une réponse.',
      }]);
      return;
    }
    if (found.priorities && answers.priorities) found.priorities = [...new Set([...answers.priorities.filter(v => v !== 'none'), ...found.priorities])];
    const next: Answers = { ...answers, ...found };
    const notes = (Object.entries(found) as [QuestionId, string[]][]).map(([id, v]) => reactionTo(id, v, ctx));
    merge(found, [{ from: 'user', text }, { from: 'agent', text: `J’ai compris : ${understood.join(', ')}.`, note: notes.join(' ') }]);
    if (done(next)) finish();
  };

  return <section className="fp-advisor" aria-labelledby="fp-advisor-title">
    <header className="fp-advisor__head">
      <span className="fp-advisor__avatar" aria-hidden><Compass className="fp-icon" /></span>
      <div>
        <h2 id="fp-advisor-title" tabIndex={-1}>Votre conseiller cabine</h2>
        <p>Assistant automatique · sans connexion</p>
      </div>
      {current && <span className="fp-advisor__step">Question {step} sur {questions.length}</span>}
      {log.length > 0 && <button type="button" className="fp-advisor__restart" onClick={restart} aria-label="Recommencer les questions" title="Recommencer">
        <RotateCcw className="fp-icon" aria-hidden />
      </button>}
      {onClose && <button type="button" className="fp-advisor__restart fp-advisor__close" onClick={onClose} aria-label="Fermer l’aide" title="Fermer">
        <X className="fp-icon" aria-hidden />
      </button>}
    </header>
    <div className="fp-advisor__progress" aria-hidden><span style={{ width: `${((step - 1) / questions.length) * 100}%` }} /></div>

    <ol className="fp-chat" ref={chat} aria-live="polite" aria-relevant="additions">
      <Bubble from="agent">
        Bonjour ! Je vais vous aider à choisir {ctx.required > 1 ? `vos ${ctx.required} cabines` : 'votre cabine'}.
        À chaque réponse, je vous montre sur le plan {ctx.required > 1 ? 'celles' : 'celle'} que je vous conseille.
      </Bubble>
      {sea && rough && crossing && <Bubble from="agent" note={<>
        Prévision <a href="https://open-meteo.com/" target="_blank" rel="noopener noreferrer">Open-Meteo</a> récupérée le {fetchedLabel(sea.fetchedAt)}. Indicatif.
      </>}>
        {roughAdvice(sea, crossing.crossing.dateDepart)}
        {!midship && <button type="button" className="fp-btn fp-btn--sm fp-btn--primary fp-msg__action" onClick={() => preferMidship(ctx)}>
          <Waves className="fp-icon" aria-hidden /> {PREFER_MIDSHIP_LABEL}
        </button>}
      </Bubble>}
      {log.map(entry => <Bubble key={entry.id} from={entry.from} note={entry.note}>{entry.text}</Bubble>)}
      {current && (typing === current.id
        ? <li className="fp-msg" data-from="agent" aria-hidden><span className="fp-msg__avatar"><Compass className="fp-icon" /></span><div className="fp-msg__bubble fp-typing"><i /><i /><i /></div></li>
        : <Bubble from="agent" note={current.id === 'seasick' && sea ? [current.why, calmNote(sea)].filter(Boolean).join(' ') : current.why}>
          <strong className="fp-msg__ask">{current.ask}</strong>
        </Bubble>)}
      {!current && <Bubble from="agent">C’est tout pour mes questions. Choisissez ma proposition, regardez les autres, ou cliquez sur une autre cabine du plan.</Bubble>}
    </ol>

    {advice && <AdvicePin advice={advice} focused={focused} onShow={onShow} onChoose={onChoose} />}

    {current && typing !== current.id && <div className="fp-advisor__answers" role="group" aria-label={current.ask} data-count={current.options.length}>
      {current.options.map(o => {
        const Icon = o.icon ? ICONS[o.icon] : null;
        const suggested = current.suggested === o.value;
        return <button key={o.value} type="button" className="fp-answer" data-suggested={suggested} onClick={() => commit(current, o.value)}>
          {Icon && <Icon className="fp-icon" aria-hidden />}
          <span className="fp-answer__text">
            <span>{o.label}</span>
            {(o.hint || suggested) && <small>{o.hint ?? 'd’après votre réservation'}</small>}
          </span>
        </button>;
      })}
    </div>}

    <form className="fp-advisor__input" onSubmit={onText}>
      <label htmlFor="fp-advisor-text" className="fp-sr-only">Écrire au conseiller</label>
      <input id="fp-advisor-text" className="fp-input" autoComplete="off" value={draft} onChange={e => setDraft(e.target.value)}
        placeholder="Ou écrivez, ex. « avec hublot, j’ai le mal de mer »" />
      <button type="submit" className="fp-btn fp-btn--icon fp-btn--primary" aria-label="Envoyer au conseiller" disabled={!draft.trim()}><Send className="fp-icon" aria-hidden /></button>
    </form>
  </section>;
}
