# docs/

Le [README à la racine](../../README.md) explique le projet. Ce dossier garde les sources, les contrats et les études.

## Les sources

| Document | Contenu |
|---|---|
| [defi.md](defi.md) | Le texte officiel du défi, transcrit à l'identique |
| [briefing-mentor.md](briefing-mentor.md) | Le briefing oral du mentor du 10/12 : enregistrement et réservation, l'existant, les fichiers remis |
| `fournis/` | Les fichiers remis par Corsica Ferries : plans SVG du Mega Serena, vidéo du choix de cabine, exemple d'API, photo du panneau du pont 9, captures de l'app officielle, plans d'évacuation de la fac. Ils sont versionnés avec l'accord du mentor parce que le dépôt est privé. **Il faut les retirer avant toute publication.** |

## Les contrats et le fonctionnement

| Document | Contenu |
|---|---|
| [contrat-api.md](contrat-api.md), [fournis/exemple-api-cabines.json](fournis/exemple-api-cabines.json) | L'API de choix de cabine (front ↔ back) et ce que le back y ajoute |
| [integration.md](integration.md) | L'intégration du module de choix de cabine dans le moteur GWT et dans la WebView d'une app |
| [reperage-ar.md](reperage-ar.md) | Le repérage en réalité augmentée : le principe, le format des QR codes, ce qui a été mesuré et ce qui ne l'a pas été |

## Les études

| Document | Contenu |
|---|---|
| [etude-ux.md](etude-ux.md) | L'étude UX du 11/12 : le placement des actions sous le pouce, mesuré avant et après la refonte ([page interactive](etude-ux/index.html)) |
| [recherche/](recherche/) | Les veilles faites pendant le hackathon : l'app et le site Corsica Ferries, la charte, le parcours de check-in, Corsica Linea, les usagers, les capteurs, la localisation, l'AR |

Les veilles de `recherche/` sont datées. Elles ont servi à choisir, et certaines décrivent des pistes abandonnées ensuite (un module web dans une WebView, des balises Bluetooth). Ce qui a été construit est décrit dans le README racine et dans le README de chaque appli.
