/**
 * Interface : fiche du navire (données sourcées de l'équipe), vues
 * prédéfinies, ambiance, plein écran, chargement et erreurs.
 */
import { NAVIRE } from '../parametres.js';

const entier = new Intl.NumberFormat('fr-FR');
const metres = (v) => `${new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(v)} m`;
const date = (iso) => new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(`${iso}T12:00:00`));

/** Lignes de la fiche, toutes lues dans app/back/data/reel/navire.json. */
function lignesFiche(n) {
  const lignes = [['Compagnie', 'Corsica Ferries']];
  if (n.longueurM) lignes.push(['Longueur', metres(n.longueurM)]);
  if (n.largeurM) lignes.push(['Largeur', metres(n.largeurM)]);
  if (n.tirantDEauM) lignes.push(['Tirant d’eau', metres(n.tirantDEauM)]);
  if (n.passagersMax) lignes.push(['Passagers', `jusqu’à ${entier.format(n.passagersMax)}`]);
  if (n.vehiculesMax) lignes.push(['Véhicules', `jusqu’à ${entier.format(n.vehiculesMax)}`]);
  const cabines = n.capacitesPlanChantier?.cabinesPassagers?.total;
  if (cabines) lignes.push(['Cabines passagers', entier.format(cabines)]);
  if (n.vitesseMaxNoeuds) lignes.push(['Vitesse maximale', `${new Intl.NumberFormat('fr-FR').format(n.vitesseMaxNoeuds)} nœuds`]);
  if (n.lignesObservees?.length) lignes.push(['Lignes', n.lignesObservees.map((l) => l.replace(' - ', ' ↔ ')).join(' · ')]);
  const t = n.premiereTraversee;
  if (t) lignes.push(['Première traversée', `${date(t.date)}, ${t.depart} → ${t.arrivee}`]);
  const ancien = n.anciensNoms?.at(-1)?.nom;
  if (n.miseEnService) {
    lignes.push(['Histoire', [
      `Mis en service en ${n.miseEnService}${n.chantier ? ` (${n.chantier})` : ''}`,
      ancien ? `ex-${ancien}` : null,
      n.refonte ? `refonte : ${n.refonte}` : null,
    ].filter(Boolean).join(' · ')]);
  }
  return lignes;
}

export function creerInterface() {
  const $ = (id) => document.getElementById(id);
  const app = $('app');
  const fiche = $('fiche');
  const boutonsVues = [...document.querySelectorAll('[data-vue]')];
  const boutonAmbiance = $('bouton-ambiance');
  const boutonPleinEcran = $('bouton-plein-ecran');
  const chargement = $('chargement');
  const texte = $('chargement-texte');
  const barre = $('chargement-barre');
  const reessayer = $('chargement-reessayer');

  // Fiche du navire.
  const dl = $('fiche-donnees');
  for (const [terme, valeur] of lignesFiche(NAVIRE)) {
    const dt = document.createElement('dt');
    dt.textContent = terme;
    const dd = document.createElement('dd');
    dd.textContent = valeur;
    dl.append(dt, dd);
  }
  // Ouverte sur grand écran, repliée sur mobile.
  fiche.open = matchMedia('(min-width: 900px) and (min-height: 620px)').matches;

  // Plein écran (masqué si le navigateur ne le permet pas, par exemple sur iPhone).
  const peutPleinEcran = document.fullscreenEnabled || document.webkitFullscreenEnabled;
  const elementPleinEcran = () => document.fullscreenElement || document.webkitFullscreenElement;
  if (!peutPleinEcran) boutonPleinEcran.hidden = true;
  boutonPleinEcran.addEventListener('click', () => {
    if (elementPleinEcran()) (document.exitFullscreen || document.webkitExitFullscreen).call(document);
    else (app.requestFullscreen || app.webkitRequestFullscreen).call(app);
  });
  const majPleinEcran = () => {
    const actif = Boolean(elementPleinEcran());
    boutonPleinEcran.setAttribute('aria-pressed', String(actif));
    boutonPleinEcran.querySelector('span').textContent = actif ? 'Quitter le plein écran' : 'Plein écran';
  };
  document.addEventListener('fullscreenchange', majPleinEcran);
  document.addEventListener('webkitfullscreenchange', majPleinEcran);

  function marquerVue(nom) {
    for (const b of boutonsVues) b.setAttribute('aria-pressed', String(b.dataset.vue === nom));
  }

  return {
    marquerVue,
    surVue(rappel) {
      for (const b of boutonsVues) {
        b.addEventListener('click', () => {
          marquerVue(b.dataset.vue);
          rappel(b.dataset.vue);
        });
      }
    },
    surAmbiance(rappel) {
      boutonAmbiance.addEventListener('click', () => {
        const coucher = boutonAmbiance.getAttribute('aria-pressed') !== 'true';
        boutonAmbiance.setAttribute('aria-pressed', String(coucher));
        rappel(coucher);
      });
    },
    /** fraction entre 0 et 1, ou null si la taille du fichier est inconnue. */
    progression(fraction) {
      chargement.hidden = false;
      chargement.classList.remove('chargement--fini', 'chargement--erreur');
      reessayer.hidden = true;
      barre.hidden = false;
      const indetermine = fraction === null;
      barre.classList.toggle('chargement__barre--indetermine', indetermine);
      if (indetermine) {
        barre.removeAttribute('aria-valuenow');
        texte.textContent = 'Chargement du navire…';
      } else {
        const pourcent = Math.round(fraction * 100);
        barre.setAttribute('aria-valuenow', String(pourcent));
        barre.style.setProperty('--progression', `${pourcent}%`);
        texte.textContent = `Chargement du navire… ${pourcent} %`;
      }
    },
    fini() {
      chargement.classList.add('chargement--fini');
      setTimeout(() => { chargement.hidden = true; }, 600);
    },
    erreur(message, rappelReessayer) {
      chargement.hidden = false;
      chargement.classList.add('chargement--erreur');
      texte.textContent = message;
      barre.hidden = true;
      reessayer.hidden = !rappelReessayer;
      reessayer.onclick = rappelReessayer;
    },
  };
}
