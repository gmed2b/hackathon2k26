# Le pitch : 5 minutes, 13 slides (00 à 12)

| Fichier | Quoi |
|---|---|
| `pitch-corsica-ferries.deckcraft` | Le deck à éditer (DeckCraft), notes de l'orateur sur chaque slide |
| `pitch-corsica-ferries.pptx` / `.pdf` | Les exports (le PDF sert de secours sur n'importe quel ordinateur) |
| `construire_deck.py` | Régénère le deck : `python3 construire_deck.py` (≈ 30 s) |
| `captures/` | Captures réelles : vidéo du check-in actuel, SVG fournis, choix de cabine, conseiller, vue 3D, photos, météo, maquette 3D |
| `captures/mobile/` | Les écrans de la nouvelle app mobile ; tant qu'ils manquent, la slide 08 prend ceux de l'étude UX |
| `rendus/` | Chaque slide en PNG 1920×1080 : `slide-00.png` à `slide-12.png` (voir « Régénérer » plus bas) |

Charte : marine `#252B6A`, jaune `#FFED00`, gris bleuté `#DCE0EC`, fond `#F1F3F8`, Montserrat
(relevés dans le CSS du site, voir `docs/recherche/entreprise-et-charte.md`). Le jaune ne porte jamais de texte
sur fond clair (contraste 1,2:1), seulement sur marine (10,6:1).

## La trame

Le défi, l'existant, notre réponse (le référentiel, puis les outils), la stack, et la démo en direct à la fin :
si un souci technique arrive, tout a déjà été dit.

| # | Temps | Slide | Ce qu'on dit (le texte complet est dans les notes) |
|---|---|---|---|
| 00 | 0:00 → 0:10 | **Titre** | Équipe PNJ : Lysandre-Ange (L3), Mohamed (M1), Mélissa (M2), Mehdi (M1). Logo Corsica Ferries, le défi. |
| 01 | 0:10 → 0:30 | Le défi | Deux moments : choisir sans se représenter (J-7), se repérer à bord. Ce qui est demandé (dossier du 10/12). |
| 02 | 0:30 → 0:50 | Aujourd'hui, côté passager | Leur vidéo du check-in, le panneau du pont 9. « Poisson 4 », ça veut dire quoi ? Mains levées. |
| 03 | 0:50 → 1:10 | Aujourd'hui, côté Corsica Ferries | Les SVG noir sur blanc, un par pont, dessinés à la main. Le constat du mentor : immaintenable. |
| 04 | 1:10 → 1:35 | Notre réponse : IMDF | Un référentiel normé (OGC), ouvert, en JSON. Un navire = un fichier, le reste est calculé. |
| 05 | 1:35 → 1:55 | L'atelier | Le back-office de la flotte : amorcer, corriger, contrôler, publier, exploiter. La fac est un navire de plus. |
| 06 | 1:55 → 2:15 | Web app : voir et choisir | La réservation arrive du mail comme aujourd'hui ; on montre tout le pont. 2D pour choisir, 3D pour se représenter. |
| 07 | 2:15 → 2:35 | Web app : ce qu'on ajoute | Le conseiller, la mer du jour (Open-Meteo), les photos de la cabine. |
| 08 | 2:35 → 2:55 | App mobile | Du garage à la cabine comme sur un GPS : parking, plan, tracé, voix, réalité augmentée, sans réseau. |
| 09 | 2:55 → 3:15 | La stack | Trois applis, une API, l'open data ; 2D d'abord, natif sur mobile, vos données restent chez vous. |
| 10 | 3:15 → 3:30 | Le bilan | Ce qui marche, ce qui est simulé, la suite. Une ligne par colonne, pas plus. |
| 11 | 3:30 → 4:45 | **Démo en direct** | Le mail → la web app → l'iPhone en mode avion, jusqu'à la cabine 8014. |
| 12 | 4:45 → 5:00 | Fin | La phrase, merci, questions, sur la maquette 3D. Rester sur cette slide. |

## Préparer la démo (la veille)

1. **La cabine du mobile = celle du web** : régénérer le paquet embarqué (voir `mobile/README.md`) après avoir
   choisi la cabine qu'on montrera sur le web.
2. **Le mail** : `cd front && npm run email -- FAMILLE-001 --site http://localhost:5176` puis ouvrir le `.eml`
   dans Mail, prêt dans un onglet.
3. **La vidéo de secours de la fac** (facultative) : la monter à 45 s maximum, l'enregistrer en
   `video/simulation-fac.mp4`, puis `python3 construire_deck.py` : elle prend la place des étapes de la slide 11.
4. **Répéter trois fois au chrono**, la dernière avec le pilote qui tient la démo pendant que Mehdi parle.

## Le jour J : ordre des fenêtres

| Écran | Prêt sur | Secours |
|---|---|---|
| Deck (plein écran) | slide 00 | le PDF sur une clé |
| Mail | onglet Mail ouvert sur le message | slide 06 |
| Web app | `http://localhost:5176/module/booking?reservationId=FAMILLE-001` (back lancé, `uv run python -m app.importation` fait) | slides 06 et 07 (captures réelles) |
| iPhone | app Release, **mode avion**, onglet « Ma traversée » | slide 08 |

Lancement : `cd back && uv run fastapi dev app/main.py` puis `cd front && npm run dev` (voir le README racine).
Sans réseau dans la salle : tout tourne sur le Mac, le mobile n'a besoin de rien ; la pastille « mer du jour »
affiche alors « Prévision non disponible », jamais une valeur inventée.

## Régénérer

```bash
python3 construire_deck.py
deckcraft-cli render pitch-corsica-ferries.deckcraft --all rendus
cd rendus && for i in $(seq 1 13); do mv slide-$(printf %02d $i).png tmp-$(printf %02d $((i-1))).png; done && for f in tmp-*.png; do mv "$f" "slide-${f#tmp-}"; done
```

## À compléter avant l'oral

- Les écrans de la nouvelle app mobile dans `captures/mobile/` (`accueil-a-bord`, `guidage-plan`, `guidage-etapes`,
  `guidage-ar`, en PNG), puis régénérer : la slide 08 et la ligne « Ça marche » de la slide 10 suivent.
- Si on a les mesures du test chronométré (avant / après), elles méritent une ligne en slide 10 : c'est la
  meilleure réponse à « pourquoi pas un simple plan PDF ? ». Aucun chiffre tant qu'on ne les a pas mesurés.
- Le constat du mentor (slide 03) est rapporté de son briefing oral : le dire comme tel.
