// Génère le tableau blanc Excalidraw du projet « Le navire interactif ».
// Sortie : tableau.excalidraw (à ouvrir sur excalidraw.com ou dans l'extension VS Code)
//          index.html (visionneuse locale qui charge le SDK @excalidraw/excalidraw).
// Usage : node design/tableau-blanc/generer.mjs
// Le contenu est dans CONTENU ci-dessous : on modifie le texte, puis on relance.

import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ICI = dirname(fileURLToPath(import.meta.url));

// Couleurs de fond Excalidraw (palette standard), par rôle.
const C = {
  defi: "#fff3bf",
  persona: "#d0ebff",
  friction: "#ffd8a8",
  position: "#e5dbff",
  etapeWeb: "#ffec99",
  ideeWeb: "#fff9db",
  etapeBord: "#b2f2bb",
  ideeBord: "#ebfbee",
  stack: "#e9ecef",
  stackFort: "#a5d8ff",
  demarqueur: "#ffc9c9",
  question: "#f3f0ff",
  demo: "#c3fae8",
  recherche: "#fff0f6",
};

let seed = 1;
const elements = [];
const id = (p) => `${p}-${seed++}`;

function base(type, x, y, w, h, extra = {}) {
  return {
    id: id(type),
    type,
    x,
    y,
    width: w,
    height: h,
    angle: 0,
    strokeColor: "#1e1e1e",
    backgroundColor: "transparent",
    fillStyle: "solid",
    strokeWidth: 1,
    strokeStyle: "solid",
    roughness: 1,
    opacity: 100,
    groupIds: [],
    frameId: null,
    roundness: null,
    seed: seed * 7919,
    version: 1,
    versionNonce: seed * 104729,
    isDeleted: false,
    boundElements: null,
    updated: 1765360000000,
    link: null,
    locked: false,
    ...extra,
  };
}

// Coupe un texte en lignes selon une largeur approximative (Nunito ≈ 0,5 em par caractère).
function couper(texte, largeur, taille) {
  const max = Math.max(8, Math.floor(largeur / (taille * 0.5)));
  const lignes = [];
  for (const paragraphe of texte.split("\n")) {
    let ligne = "";
    for (const mot of paragraphe.split(" ")) {
      const essai = ligne ? `${ligne} ${mot}` : mot;
      if (essai.length > max && ligne) {
        lignes.push(ligne);
        ligne = mot;
      } else ligne = essai;
    }
    lignes.push(ligne);
  }
  return lignes;
}

function texte(x, y, contenu, { taille = 18, police = 6, largeur = 400, couleur = "#1e1e1e", groupe, cadre } = {}) {
  const lignes = couper(contenu, largeur, taille);
  const h = Math.ceil(lignes.length * taille * 1.25);
  const w = Math.min(largeur, Math.ceil(Math.max(...lignes.map((l) => l.length)) * taille * 0.52));
  const t = base("text", x, y, w, h, {
    strokeColor: couleur,
    text: lignes.join("\n"),
    originalText: lignes.join("\n"),
    fontSize: taille,
    fontFamily: police,
    textAlign: "left",
    verticalAlign: "top",
    containerId: null,
    autoResize: true,
    lineHeight: 1.25,
    groupIds: groupe ? [groupe] : [],
    frameId: cadre ?? null,
  });
  elements.push(t);
  return t;
}

// Hauteur d'une note avant de la dessiner (pour aligner une rangée).
function hauteurNote(titre, corps, w) {
  const lt = titre ? couper(titre, w - 32, 20).length : 0;
  const lc = corps ? couper(corps, w - 32, 17).length : 0;
  return 24 + lt * 25 + (titre && corps ? 8 : 0) + lc * 21.25 + 20;
}

// Une note autocollante : rectangle + titre + corps, groupés pour se déplacer ensemble.
function note(x, y, w, couleur, titre, corps, cadre, h) {
  const groupe = id("g");
  const hauteur = h ?? hauteurNote(titre, corps, w);
  const r = base("rectangle", x, y, w, hauteur, {
    backgroundColor: couleur,
    strokeColor: "#495057",
    roundness: { type: 3 },
    groupIds: [groupe],
    frameId: cadre ?? null,
  });
  elements.push(r);
  let cy = y + 20;
  if (titre) {
    const t = texte(x + 16, cy, titre, { taille: 20, police: 6, largeur: w - 32, groupe, cadre });
    t.strokeColor = "#1e1e1e";
    cy += t.height + 8;
  }
  if (corps) texte(x + 16, cy, corps, { taille: 17, police: 6, largeur: w - 32, couleur: "#343a40", groupe, cadre });
  return r;
}

function fleche(x1, y1, x2, y2, cadre) {
  const a = base("arrow", x1, y1, Math.abs(x2 - x1), Math.abs(y2 - y1), {
    points: [
      [0, 0],
      [x2 - x1, y2 - y1],
    ],
    lastCommittedPoint: null,
    startBinding: null,
    endBinding: null,
    startArrowhead: null,
    endArrowhead: "arrow",
    elbowed: false,
    strokeWidth: 2,
    roundness: { type: 2 },
    frameId: cadre ?? null,
  });
  elements.push(a);
  return a;
}

// Un cadre (frame Excalidraw) nommé. Son contenu est construit par `remplir`.
function cadre(nom, x, y, w, h, remplir) {
  const f = base("frame", x, y, w, h, { name: nom, strokeColor: "#bbb", roundness: null });
  const debut = elements.length;
  remplir(f.id, x, y);
  // Le cadre vient après ses enfants dans l'ordre d'affichage.
  elements.push(f);
  return elements.slice(debut);
}

// Grille de notes : renvoie la hauteur occupée.
function grille(cadreId, x0, y0, notes, { cols = 3, w = 360, gap = 24, couleur }) {
  let y = y0;
  for (let i = 0; i < notes.length; i += cols) {
    const rang = notes.slice(i, i + cols);
    const h = Math.max(...rang.map(([t, c]) => hauteurNote(t, c, w)));
    rang.forEach(([t, c, coul], j) => note(x0 + j * (w + gap), y, w, coul ?? couleur, t, c, cadreId, h));
    y += h + gap;
  }
  return y - y0;
}

// Rangée d'étapes reliées par des flèches : renvoie la hauteur.
function parcours(cadreId, x0, y0, etapes, { w = 300, gap = 60, couleur }) {
  const h = Math.max(...etapes.map(([t, c]) => hauteurNote(t, c, w)));
  etapes.forEach(([t, c], i) => {
    const x = x0 + i * (w + gap);
    note(x, y0, w, couleur, t, c, cadreId, h);
    if (i < etapes.length - 1) fleche(x + w + 6, y0 + h / 2, x + w + gap - 6, y0 + h / 2, cadreId);
  });
  return h;
}

// ───────────────────────────── CONTENU ─────────────────────────────

texte(0, -260, "Le navire interactif · tableau blanc", { taille: 64, police: 5, largeur: 2400 });
texte(
  0,
  -170,
  "Hackathon Université de Corse, défi Corsica Ferries, 10 décembre 2026. Source du besoin : docs/defi.md uniquement. Maquette d'équipe, pas un document Corsica Ferries.",
  { taille: 24, police: 6, largeur: 2600, couleur: "#495057" },
);

// 1. Le défi
cadre("1 · Le défi (texte officiel)", 0, 0, 1180, 860, (f, x, y) => {
  grille(f, x + 30, y + 40, [
    ["Mission", "Une application web pour :\n① visualiser le navire et choisir sa cabine en connaissance de cause ;\n② se repérer et se déplacer à bord."],
    ["Contraintes", "• Moteur de réservation en GWT : on s'y greffe sans le reconstruire.\n• API mock : cabines disponibles, nombre à choisir, renvoi des numéros choisis.\n• À bord : dans l'app existante, via une webview.\n• 2D ou 3D au choix, à justifier."],
    ["Barème, dans l'ordre", "1 Réflexion et scénarios d'usage\n2 Expérience utilisateur\n3 Intégration à l'écosystème\n4 Code clair et réutilisable\n5 Nouvelles fonctionnalités\n6 Avancement du prototype\n7 Mobilité, hors ligne\n8 Sécurité\n9 Open data\n10 Cahier des charges complet"],
    ["À retenir", "Le rendu graphique du navire n'est PAS évalué. Ce qui rapporte : le besoin, l'UX, l'intégration.", C.demarqueur],
    ["Livrables", "Synthèse de la réflexion · prototype fullstack · démo du choix de cabine à l'orientation à bord · schéma d'architecture et d'intégration."],
    ["Deux besoins séparés", "A. L'enregistrement (site web, J-7).\nB. Le repérage à bord (app mobile).\nUn seul module web sert les deux."],
  ], { cols: 3, w: 360, couleur: C.defi });
});

// 2. Personas
cadre("2 · Qui voyage ? (personas)", 1240, 0, 1580, 860, (f, x, y) => {
  grille(f, x + 30, y + 40, [
    ["Famille en voiture, de nuit", "2 adultes, 2 enfants, embarquement tardif. Veut 2 cabines voisines, près de l'escalier de son garage, et retrouver la voiture le matin."],
    ["Senior peu à l'aise avec le numérique", "Veut du gros texte, peu de choix, une recommandation claire, un itinéraire sans réfléchir."],
    ["Personne à mobilité réduite", "Veut une cabine adaptée, l'ascenseur depuis le garage, un itinéraire sans marches."],
    ["Voyageur avec un chien", "Veut une cabine où les animaux sont acceptés ou le chenil, la zone de promenade, les toilettes pour chien."],
    ["Sujet au mal de mer", "Veut une cabine bien placée et savoir à l'avance l'état de la mer."],
    ["Chauffeur poids lourd, camping-car", "Souvent garé au pont principal. Veut une cabine proche de son accès (à confirmer avec les coaches)."],
    ["Passager étranger", "Veut l'interface dans sa langue, des pictogrammes, aucun texte ambigu."],
    ["Passager de jour sans cabine", "Veut trouver fauteuils, restaurants, espace enfants, et se repérer quand même."],
    ["Déjà connu au check-in", "Nombre de passagers, âges, PMR, animaux, véhicule (type, gabarit), traversée, horaires.\n→ On ne redemande rien.", C.demarqueur],
  ], { cols: 4, w: 360, couleur: C.persona });
});

// 3. Frictions
cadre("3 · Aujourd'hui : ce qui coince", 2880, 0, 1580, 860, (f, x, y) => {
  texte(x + 30, y + 30, "Enregistrement web (vidéo remise par Corsica Ferries)", { taille: 24, police: 5, largeur: 900, cadre: f });
  const h = grille(f, x + 30, y + 80, [
    ["Plan à l'aveugle", "Un seul pont, très zoomé : environ 15 s de défilement avant de cliquer."],
    ["Aucun repère", "Ni escalier, ni ascenseur, ni restaurant, ni bâbord/tribord. Les escaliers sont dans les SVG, mais commentés."],
    ["Infos après le clic", "Au survol, rien. La fiche est pauvre : photo type, capacité, numéro."],
    ["Légende confuse", "« Indisponible ou attribuée » : deux cas, une couleur. Toutes les cabines à hublot sont grises sans explication."],
    ["Validation floue", "Deux boutons, récap non mis à jour (3 passagers contre 4 sur la fiche)."],
    ["Le plan bouge seul", "Après le clic, le plan repart vers l'avant : la cabine choisie sort de l'écran."],
  ], { cols: 3, w: 480, couleur: C.friction });
  texte(x + 30, y + 100 + h, "App mobile, onglet « À bord » (captures)", { taille: 24, police: 5, largeur: 900, cadre: f });
  grille(f, x + 30, y + 150 + h, [
    ["Un QR, puis une image", "« Me repérer à bord » : scan d'un QR, puis plan éclaté statique de tous les ponts. Pas de recherche, pas d'itinéraire."],
    ["Garages couleur + animal", "« Poisson 3E », « Étoile 5C » : bonne idée, mais jamais reliée à la cabine ni au retour à la voiture."],
    ["Avis des stores", "2,8/5 sur iOS, 2,5/5 sur Android (relevé du 9/12). Plaintes : plan, clé, rien sans réseau."],
  ], { cols: 3, w: 480, couleur: C.friction });
});

// 4. Position 2D / 3D
cadre("4 · Notre position : la bonne vue au bon moment", 4520, 0, 900, 860, (f, x, y) => {
  grille(f, x + 30, y + 40, [
    ["Le constat", "Les autres équipes feront toutes de la 3D. Le passager ne veut pas un modèle : il veut une réponse. Quelle cabine ? Par où ?"],
    ["Pourquoi pas tout en 3D", "Lent dans une webview, lourd hors ligne, difficile pour les seniors et les lecteurs d'écran, compliqué à greffer dans GWT."],
    ["Sélecteur de vue", "Liste · Plan 2D · Ponts empilés (isométrique) · 3D en option. Mêmes données, même composant."],
    ["Phrase pour le jury", "« Le rendu n'est pas évalué : nos choix suivent l'usage, pas l'effet. »", C.demarqueur],
  ], { cols: 2, w: 405, couleur: C.position });
});

// 5. Enregistrement
cadre("5 · ENREGISTREMENT · site web, moteur GWT, J-7", 0, 940, 3300, 1020, (f, x, y) => {
  texte(x + 30, y + 30, "Le parcours proposé", { taille: 28, police: 5, largeur: 900, cadre: f });
  const h = parcours(f, x + 30, y + 90, [
    ["0 · Point d'entrée", "Étape « Installations » du tunnel GWT. Notre module se monte dans la page avec l'id de réservation."],
    ["1 · Accueil", "On affiche ce qu'on sait : 4 passagers, 1 voiture, 1 chien, nuit Toulon → Bastia. Rien à ressaisir."],
    ["2 · Vos envies", "Assistant en 3 ou 4 questions à boutons : calme ? près des enfants, du restaurant, de la voiture ? mal de mer ? Chat ou voix en option."],
    ["3 · Nos propositions", "2 ou 3 cabines recommandées, chacune avec sa raison : « près de l'escalier de votre garage »."],
    ["4 · Explorer", "Navire entier → pont → zone. Cabines groupées par zone. Sélecteur Liste / 2D / Ponts empilés / 3D."],
    ["5 · Fiche cabine", "Photos ou 360° de la catégorie, ce qu'il y a au-dessus, en dessous, à côté, trajet depuis le garage, clé sur téléphone, avis."],
    ["6 · Valider", "Un seul bouton, récap à jour. Les numéros partent vers le système de réservation (POST)."],
    ["7 · Après", "Carte d'embarquement et paquet hors ligne du navire envoyés dans l'app."],
  ], { w: 340, gap: 56, couleur: C.etapeWeb });
  texte(x + 30, y + 130 + h, "Idées à greffer", { taille: 28, police: 5, largeur: 900, cadre: f });
  grille(f, x + 30, y + 190 + h, [
    ["Types de cabine en grand", "Carrousel plein écran : standard, hublot, luxe, PMR, chien. On comprend avant de choisir (façon billetterie de stade ou d'hôtel)."],
    ["Plusieurs cabines", "Répartir les passagers, proposer des cabines voisines ou face à face."],
    ["Mer du jour J", "Prévision Open-Meteo Marine pour la nuit de la traversée, reliée au conseil mal de mer (open data)."],
    ["Survol = tout", "Type, capacité, côté, distance à l'escalier, dès le survol ou le toucher."],
    ["« Pourquoi celle-ci ? »", "Chaque recommandation est expliquée et vient des données du plan, jamais inventée."],
    ["Accessible à tous", "Clavier, lecteur d'écran, gros texte, contraste AA, langues, aucun geste obligatoire."],
    ["Surclassement honnête", "Hublot ou luxe montrés avec photo et différence de prix réelle."],
    ["Zone de garage probable", "Selon le véhicule (poids lourd = pont principal) : à valider avec Corsica Ferries."],
  ], { cols: 4, w: 780, gap: 24, couleur: C.ideeWeb });
});

// 6. À bord
cadre("6 · À BORD · app mobile React Native, webview, hors ligne", 3360, 940, 2400, 1020, (f, x, y) => {
  texte(x + 30, y + 30, "Le parcours proposé", { taille: 28, police: 5, largeur: 900, cadre: f });
  const h = parcours(f, x + 30, y + 90, [
    ["Avant d'embarquer", "Paquet du navire téléchargé : plans, itinéraires, carte d'embarquement. « Prêt hors connexion »."],
    ["Au garage", "Scan du panneau « Poisson 3E » : la place est mémorisée."],
    ["Vers ma cabine", "Pas à pas : escalier de couleur → pont 8 → couloir tribord. Recalé à chaque QR. Variante PMR par ascenseur."],
    ["À la cabine", "« Ouvrir ma cabine » au bon moment, sur le même écran."],
    ["Pendant la traversée", "Plan par pont et recherche : restaurant, bar, boutique, chenil, enfants, info, toilettes. Horaires."],
    ["Le matin", "« Retour à la voiture » proposé avant l'ouverture des garages."],
  ], { w: 330, gap: 56, couleur: C.etapeBord });
  texte(x + 30, y + 130 + h, "Idées à greffer", { taille: 28, police: 5, largeur: 900, cadre: f });
  grille(f, x + 30, y + 190 + h, [
    ["Changement de pont", "Détecté au baromètre (escaliers, ascenseurs), recalé au QR."],
    ["Évacuation", "Mon point de rassemblement et mon chemin depuis ma cabine. Les panneaux affichent déjà les parcours de fuite."],
    ["Assistant", "« Où est le chenil ? » en texte ou à la voix, réponses en cartes."],
    ["Réalité augmentée", "Flèches au sol après le scan d'un QR. Piste production, à valider (navire en mouvement)."],
    ["Partager", "Ma cabine ou mon point de rendez-vous aux accompagnants, par un QR."],
    ["Mode chien", "Horaires du chenil, zone de promenade, rappels."],
    ["Wi-Fi local du bord", "Mises à jour des plans et des horaires sans Internet (capacité à demander)."],
    ["Gros texte et voix", "Instructions lues à voix haute, contraste fort."],
  ], { cols: 4, w: 560, gap: 24, couleur: C.ideeBord });
});

// 7. Stack et intégration
cadre("7 · Données, stack, intégration", 0, 2040, 2600, 980, (f, x, y) => {
  const bx = (cx, cy, w, t, c, coul = C.stack) => note(x + cx, y + cy, w, coul, t, c, f);
  const a = bx(30, 60, 330, "Plans CSV par navire", "Fournis par Corsica Ferries.");
  const b = bx(420, 60, 330, "Import (script)", "CSV → espaces, portes, POI, graphe de navigation.");
  const c = bx(810, 60, 380, "Base de données", "Navire, ponts, cabines, lieux, accès. Un navire = un fichier au même format → toute la flotte.");
  const d = bx(1250, 60, 380, "API REST (FastAPI)", "Navire, itinéraires, recommandations.", C.stackFort);
  const m = bx(1250, 330, 380, "API mock réservation", "GET cabines disponibles + nombre à choisir. POST numéros choisis.", C.stackFort);
  const mod = bx(1700, 60, 420, "Module web unique <cf-navire>", "TypeScript, Vite, SVG + CSS 3D, three.js en option. Fonctionne hors ligne.", C.stackFort);
  const g = bx(2180, 20, 380, "Site GWT", "Un <script> + une balise. JsInterop. Événement « cabines-choisies ».");
  const r = bx(2180, 250, 380, "App React Native", "Webview + pont natif : QR, capteurs, clé de cabine, paquet hors ligne.");
  const ia = bx(1700, 330, 420, "Assistant IA (check-in, en ligne)", "Outils limités aux cabines de l'API. Répond par des composants, pas par du texte libre.");
  bx(30, 330, 560, "Open data", "Open-Meteo Marine (état de la mer). Portail Open Data Corsica (à explorer).");
  bx(30, 560, 560, "Sécurité", "Jeton de réservation signé, postMessage avec origine vérifiée, CSP, aucune donnée perso dans l'URL.", C.demarqueur);
  bx(650, 560, 560, "Hors ligne", "Le paquet du navire est servi localement par l'app à la webview. Le Wi-Fi du bord sert aux mises à jour.");
  bx(1270, 560, 560, "Pourquoi un seul module", "Même composant dans GWT et dans l'app : un code, une équipe, toute la flotte.");
  const mid = (n) => n.y + n.height / 2;
  fleche(a.x + a.width + 6, mid(a), b.x - 6, mid(b), f);
  fleche(b.x + b.width + 6, mid(b), c.x - 6, mid(c), f);
  fleche(c.x + c.width + 6, mid(c), d.x - 6, mid(d), f);
  fleche(d.x + d.width + 6, mid(d), mod.x - 6, mid(mod), f);
  fleche(m.x + m.width + 6, mid(m), mod.x - 6, mod.y + mod.height - 10, f);
  fleche(mod.x + mod.width + 6, mid(mod), g.x - 6, mid(g), f);
  fleche(mod.x + mod.width + 6, mid(mod) + 20, r.x - 6, mid(r), f);
  fleche(ia.x + ia.width / 2, ia.y - 6, mod.x + mod.width / 2, mod.y + mod.height + 6, f);
});

// 8. Démarqueurs
cadre("8 · Les idées que personne n'aura", 2660, 2040, 1500, 980, (f, x, y) => {
  grille(f, x + 30, y + 40, [
    ["Voiture → cabine → voiture", "Le chemin est calculé dès le check-in, puis le matin pour revenir au véhicule."],
    ["Évacuation", "Mon point de rassemblement depuis ma cabine."],
    ["Au-dessus, en dessous, à côté", "Savoir si un bar ou la salle des machines est à côté avant de choisir."],
    ["Cabines voisines", "Une famille sur deux cabines reste ensemble."],
    ["La mer de cette nuit", "Prévision réelle + conseil d'emplacement."],
    ["Un module, deux usages", "Le même composant dans GWT et dans l'app."],
    ["Un assistant qui montre", "Il répond par des boutons et des cartes de cabines, pas par un pavé de texte."],
    ["Prêt hors connexion", "Un indicateur clair avant d'embarquer."],
  ], { cols: 3, w: 460, couleur: C.demarqueur });
});

// 9. Questions
cadre("9 · Questions aux coaches", 4220, 2040, 760, 980, (f, x, y) => {
  grille(f, x + 30, y + 40, [
    ["CSV", "Quand arrivent-ils ? Quel format ?"],
    ["GWT", "Peut-on ajouter un <script> ou une iframe dans la page ?"],
    ["Garage", "Connaît-on la zone de garage selon le véhicule ?"],
    ["QR codes", "Contiennent-ils un identifiant de pont ou de position ?"],
    ["Wi-Fi du bord", "Le portail Wi-Fi (Seafy) peut-il servir nos données sans forfait ? Quelle capacité ?"],
    ["Clé et avis", "Quels navires ont la serrure connectée ? Y a-t-il des avis clients ?"],
    ["Plusieurs cabines", "Le choix se fait-il pour toutes les cabines d'un coup ?"],
  ], { cols: 2, w: 335, couleur: C.question });
});

// 10. Démo
cadre("10 · Démo en 2 minutes", 5040, 2040, 720, 980, (f, x, y) => {
  grille(f, x + 30, y + 40, [
    ["0:00", "Le problème en une phrase, avec la vidéo actuelle (15 s à l'aveugle)."],
    ["0:20", "Check-in : l'assistant propose 2 cabines, on voit où elles sont et pourquoi."],
    ["0:50", "Validation : les numéros repartent vers l'API mock."],
    ["1:05", "À bord : scan au garage, chemin jusqu'à la cabine, en mode avion."],
    ["1:35", "Le matin : retour à la voiture. Le schéma d'architecture."],
    ["1:50", "Ce qui est simulé, dit clairement."],
  ], { cols: 1, w: 660, gap: 18, couleur: C.demo });
});

// 11. Recherche : l'essentiel des trois rapports de docs/recherche/
cadre("11 · Ce que dit la recherche", 0, 3100, 5760, 400, (f, x, y) => {
  const blocs = [
    ["Le site Corsica Ferries (site-corsica-ferries.md)", [
      ["On réserve un type, jamais une place", "Le pont et le numéro de cabine n'arrivent qu'au check-in, à J-7, hors du tunnel de réservation."],
      ["Aucun plan de navire en ligne", "Ni page par navire, ni plan de ponts, ni service situé sur un pont. Le Mega Serena n'a pas de page."],
      ["Le repérage se vend déjà 170 €", "L'« Accueil Privilège » accompagne jusqu'à la cabine. Notre itinéraire offre ce service à tous."],
      ["Mobilité réduite jamais demandée", "Seulement des cabines « accessible PMR ». Ajouter un chien efface sans prévenir la cabine choisie."],
    ]],
    ["Les usagers (usagers-et-fonctionnalites.md)", [
      ["En voiture et en famille", "55 % des touristes arrivent en bateau, 80 % d'entre eux avec leur voiture. Familles : 41 % (Insee et ATC, 2017)."],
      ["Une nuit à bord", "74 % des départs France → Corse passent la nuit à bord, 11 h en médiane (notre calcul sur le GTFS 2026 de Corsica Ferries)."],
      ["Tous les âges", "22,2 % des habitants ont 65 ans ou plus (Insee, 2026). 70 % des 70 ans et plus ont un smartphone (Crédoc, 2024)."],
      ["Ce que disent les avis", "Trustpilot : 2,7/5 sur 560 avis. Cabines, photos jugées trompeuses, garages serrés et mal signalés."],
    ]],
    ["La technique (techno-ar-ia-integration.md)", [
      ["L'AR, seulement bornée", "Aucun armateur ne guide par flèches AR. WebXR absent sur iOS. Piste : QR, puis flèche native sur 20 à 30 m, plan 2D toujours là."],
      ["L'agent rend des critères", "Le modèle renvoie des critères structurés, le code choisit dans l'API, l'interface affiche nos composants (principe A2UI)."],
      ["Hors ligne par l'app hôte", "Service workers peu fiables en WKWebView : l'app télécharge un paquet navire et le sert en local."],
      ["Wi-Fi payant à bord", "Seafy (Starlink), dès 4,99 € pour 24 h. Aucun accès gratuit aux contenus du bord trouvé."],
    ]],
  ];
  blocs.forEach(([titre, notes], i) => {
    const bx = x + 30 + i * 1900;
    texte(bx, y + 30, titre, { taille: 28, police: 5, largeur: 1820, cadre: f });
    grille(f, bx, y + 90, notes, { cols: 2, w: 890, gap: 24, couleur: C.recherche });
  });
});

// ───────────────────────────── SORTIE ─────────────────────────────

const scene = {
  type: "excalidraw",
  version: 2,
  source: "https://excalidraw.com",
  elements,
  appState: { viewBackgroundColor: "#ffffff", gridSize: 20 },
  files: {},
};

writeFileSync(join(ICI, "tableau.excalidraw"), JSON.stringify(scene, null, 1));

const html = `<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Le navire interactif · tableau blanc</title>
<link rel="stylesheet" href="https://esm.sh/@excalidraw/excalidraw@0.18.1/dist/prod/index.css">
<style>html,body,#app{height:100%;margin:0}</style>
<script>window.EXCALIDRAW_ASSET_PATH = "https://esm.sh/@excalidraw/excalidraw@0.18.1/dist/prod/";</script>
</head>
<body>
<div id="app"></div>
<script type="module">
import React from "https://esm.sh/react@19.1.0";
import { createRoot } from "https://esm.sh/react-dom@19.1.0/client";
import { Excalidraw } from "https://esm.sh/@excalidraw/excalidraw@0.18.1?deps=react@19.1.0,react-dom@19.1.0";
const scene = ${JSON.stringify(scene)};
createRoot(document.getElementById("app")).render(
  React.createElement(Excalidraw, {
    langCode: "fr-FR",
    initialData: { elements: scene.elements, appState: { ...scene.appState }, scrollToContent: true },
  }),
);
</script>
</body>
</html>
`;
writeFileSync(join(ICI, "index.html"), html);
console.log(`${elements.length} éléments écrits dans tableau.excalidraw et index.html`);
