// Pitch · comportements du deck : ambiance par slide, compteurs, pied de page.
const deck = Reveal;
const options = ({
  width: 1920, height: 1080, margin: 0, minScale: 0.1, maxScale: 4,
  hash: true, controls: true, controlsTutorial: false, progress: true, center: false,
  slideNumber: 'c/t', showSlideNumber: 'speaker',
  transition: 'fade', transitionSpeed: 'default', backgroundTransition: 'fade',
  plugins: [RevealNotes],
});

const ambiance = (slide) => {
  const t = slide?.dataset.ton || 'sombre';
  document.body.classList.toggle('clair', t === 'clair');
  document.body.classList.toggle('jaune', t === 'jaune');
  document.body.classList.toggle('sans-pied', slide?.dataset.pied === 'non');
};

// Compteurs : de 0 à la valeur, en 1,4 s, quand la slide devient visible.
const compte = (slide) => {
  slide.querySelectorAll('[data-compte]').forEach((el, i) => {
    const fin = Number(el.dataset.compte);
    const t0 = performance.now() + 400 + i * 120;
    const pas = (t) => {
      const k = Math.min(1, Math.max(0, (t - t0) / 1400));
      el.textContent = Math.round(fin * (1 - Math.pow(1 - k, 4)));
      if (k < 1) requestAnimationFrame(pas);
    };
    el.textContent = '0';
    requestAnimationFrame(pas);
  });
};

// Les étapes d'une démo déjà passées restent allumées.
const etapes = () => {
  document.querySelectorAll('.pas li.fragment').forEach((li) => {
    li.classList.toggle('fini', li.classList.contains('visible') && !li.classList.contains('current-fragment'));
  });
};

deck.on('ready', (e) => { ambiance(e.currentSlide); compte(e.currentSlide); });
deck.on('slidechanged', (e) => { ambiance(e.currentSlide); compte(e.currentSlide); etapes(); });
deck.on('fragmentshown', etapes);
deck.on('fragmenthidden', etapes);
deck.initialize(options);
