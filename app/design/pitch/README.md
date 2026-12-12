# Le pitch : 5 minutes, 8 slides (00 à 07), les démos au centre

| Fichier | Quoi |
|---|---|
| `web/` | **Le deck de l'oral** (reveal.js, hors ligne, vidéos des démos) : voir plus bas |
| `pitch-corsica-ferries.pdf` | Version PDF statique, secours sur n'importe quel ordinateur |
| `pitch-captures-secours.pdf` | 4 slides de captures réelles (atelier, web app, mobile), si une démo ne passe pas |
| `construire_deck.py` | Régénère les PDF via DeckCraft : `python3 construire_deck.py` (≈ 30 s ; les `.deckcraft` / `.pptx` intermédiaires ne sont plus versionnés) |
| `icones.py` | Les icônes (emojis rendus en PNG dans `captures/icones/`) : `uv run --with pillow python icones.py` |
| `captures/` | Captures réelles, logos (`captures/logos/` : Università di Corsica et sa Fondation), écrans du mobile (`captures/mobile/`) |
| `rendus/` | Chaque slide en PNG (non versionné, voir « Régénérer ») |

Charte : marine `#252B6A`, jaune `#FFED00`, gris bleuté `#DCE0EC`, fond `#F1F3F8`, Montserrat
(relevés dans le CSS du site, voir `docs/recherche/entreprise-et-charte.md`). Le jaune ne porte jamais de texte
sur fond clair (contraste 1,2:1), seulement sur marine (10,6:1).

## La trame

Peu de slides, l'expérience en direct. Le premier essai à blanc durait 6 min 30 sans la démo : on a gardé
l'accroche, l'existant en une slide, le référentiel, puis deux démos, la stack et le sketch.

| # | Temps | Slide | Ce qu'on fait (le texte complet est dans les notes) |
|---|---|---|---|
| 00 | avant | **Slide d'attente** | Logo Corsica Ferries, le défi, l'équipe, logos de l'Università di Corsica et de sa Fondation. Rien à dire. |
| 01 | 0:00 → 0:20 | L'accroche | À l'oral : « Vous avez tous réservé vos vacances au ski ? » Les icônes suivent ; le bandeau pose le défi. |
| 02 | 0:20 → 0:50 | Aujourd'hui | Chez Corsica Ferries, pas d'outil dédié pour tenir le plan des navires ; au check-in, une vue très simplifiée ; à bord, les panneaux font le job mais le QR de l'app ne propose rien de plus. « Poisson 4 » à l'oral. |
| 03 | 0:50 → 1:15 | Notre réponse : IMDF | Un référentiel normé (OGC), en JSON. Un navire = un fichier, le reste est calculé. |
| 04 | 1:15 → 2:00 | **Démo 1 : l'atelier** | En direct (ou `video/atelier.mp4`) : la flotte, éditer un pont, contrôler, publier, fermer un ascenseur. |
| 05 | 2:00 → 4:05 | **Démo 2 : du mail à la cabine** | Le mail, le choix de cabine (conseiller, mer du jour, 2D/3D, photos), puis l'iPhone en mode avion jusqu'à la cabine 8014. |
| 06 | 4:05 → 4:30 | La stack | Trois applis, une API, l'open data ; 2D d'abord, natif sur mobile, vos données restent chez vous. |
| 07 | 4:30 → 4:50 | **Sketch** | Au mégaphone dans l'amphi : « Libérez les cabines ! » ; « C'est où, Poisson 4 ? » ; Momo : « Ouvre l'application. » On finit là. |

## Le deck web (reveal.js) : la version de l'oral

`web/` : la même trame en reveal.js, animée, tout en local (reveal.js, three.js, Montserrat, images) : aucun réseau
nécessaire dans la salle.

```bash
python3 -m http.server 5195 --bind 127.0.0.1 --directory app/design/pitch/web   # depuis la racine du dépôt
```

Puis ouvrir `http://localhost:5195` dans Chrome, plein écran (`F`), et `S` pour la vue orateur (notes et chrono).
Flèches gauche / droite : les slides et leurs étapes. Flèche du bas sur les deux démos : les captures de secours.
La couverture fait tourner le Mega Serena en 3D (`web/assets/eclate.js`, modèle `data/navire/mega-serena-accueil.glb`),
qui s'éclate pont par pont en boucle et s'arrête dès qu'on quitte la slide. Le PDF reste le secours.

### La démo 1 (l'atelier) est une vidéo

`web/assets/video/atelier-demo.mp4` (50 s, 1920×1080) démarre seule sur la slide 04 ; on parle par-dessus, le minutage
est dans les notes orateur. Elle est tournée par un navigateur automatisé, sur une **copie** de la flotte : publier et
fermer l'ascenseur pendant le tournage ne touche pas à `navires/`.

Refaire la prise : lancer « tournage-back » (API sur la copie, port 8010) et « tournage-atelier » (port 5181) depuis
`.claude/launch.json`, puis `tournage/reset.sh`, `node tournage/tourner.cjs` (la prise brute) et
`uv run --with pillow python tournage/monter.py` (vitesses, zooms, titres d'étape). Les chemins de travail des scripts
pointent vers un dossier temporaire : à adapter avant de les relancer.

## Préparer la démo (la veille)

1. **La cabine du mobile = celle du web** : régénérer le paquet embarqué (voir `mobile/README.md`) après avoir
   choisi la cabine qu'on montrera sur le web.
2. **Le mail** : `cd front && npm run email -- FAMILLE-001 --site http://localhost:5176` puis ouvrir le `.eml`
   dans Mail, prêt dans un onglet.
3. **Les vidéos de secours** (facultatives, 45 s maximum chacune) : `video/atelier.mp4` (slide 04) et
   `video/simulation-fac.mp4` (slide 05), puis `python3 construire_deck.py` : elles prennent la place de l'image.
4. **Répéter trois fois au chrono**, la dernière avec le pilote qui tient les démos pendant que Mehdi parle.

## Le jour J : ordre des fenêtres

| Écran | Prêt sur | Secours |
|---|---|---|
| Deck (plein écran) | slide 00 | le PDF sur une clé |
| Atelier | `http://localhost:5180`, écran Flotte | `pitch-captures-secours.pdf`, slide 1 |
| Mail | onglet Mail ouvert sur le message | `pitch-captures-secours.pdf`, slide 2 |
| Web app | `http://localhost:5176/module/booking?reservationId=FAMILLE-001` (back lancé, `uv run python -m app.importation` fait) | `pitch-captures-secours.pdf`, slides 2 et 3 |
| iPhone | app Release, **mode avion**, onglet « À bord » | `pitch-captures-secours.pdf`, slide 4 |

Lancement : `cd back && uv run fastapi dev app/main.py` puis `cd front && npm run dev` (voir le README racine).
Sans réseau dans la salle : tout tourne sur le Mac, le mobile n'a besoin de rien ; la pastille « mer du jour »
affiche alors « Prévision non disponible », jamais une valeur inventée.

## Régénérer

```bash
python3 construire_deck.py
deckcraft-cli render pitch-corsica-ferries.deckcraft --all rendus
deckcraft-cli render pitch-captures-secours.deckcraft --all rendus/secours
```

## À savoir avant l'oral

- La slide 02 dit ce que nous avons constaté, sans jugement : les panneaux à bord font leur travail.
- La phrase du mentor sur la maintenance des plans est rapportée de son briefing oral : la dire comme telle, si on la dit.
- Si on a les mesures du test chronométré (avant / après), elles méritent une phrase à l'oral. Aucun chiffre tant
  qu'on ne les a pas mesurés.

### La démo 2 est aussi en vidéo

- `web/assets/video/web-enregistrement.mp4` (33 s) : le mail, la mer du jour, le conseiller, les photos, le choix, la validation. Tourné par `tournage/tourner-web.cjs` sur une copie des données (rien ne touche `navires/` ni la base), monté par `tournage/monter-web.py` (titres numérotés, zooms).
- `web/assets/video/mobile-a-bord.mp4` (16 s, x2) et `mobile-ar.mp4` (7 s, x1,5) : enregistrements d'écran de l'iPhone à la fac, barre d'état coupée, sans le son. L'écran « Mon compte » a été retiré.
- Sur la slide « Du garage à la porte », les deux téléphones jouent l'un après l'autre (script en bas de `index.html`).
- L'atelier (`atelier-demo.mp4`) est maintenant en x2 : 25 s.
