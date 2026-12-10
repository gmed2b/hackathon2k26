/** Rappelle où le module s'insère dans le parcours de check-in existant (écran « Installations »). */
const STEPS = ['Votre réservation', 'Vérification', 'Installations', 'Prestations', 'Paiement', 'Confirmation'];

export function ContextSteps() {
  return <div className="fp-context">
    <span className="fp-muted">Parcours check-in existant :</span>
    <ol className="fp-steps" aria-label="Étapes du check-in Corsica Ferries (référence)">
      {STEPS.map(step => <li key={step} aria-current={step === 'Installations' ? 'step' : undefined}><span>{step}</span></li>)}
    </ol>
    <span className="fp-badge fp-badge--sim">Module proposé pour l’étape « Installations »</span>
  </div>;
}
