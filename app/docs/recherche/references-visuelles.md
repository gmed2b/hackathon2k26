# Références : viewers 3D, plans interactifs, choix de place, orientation à bord

Veille du 10/12/2026 pour le défi « Le navire interactif ». Chaque URL a été ouverte ou retrouvée dans les résultats de recherche ; les cas non vérifiés sont signalés.

**Prudence sur « fait avec Claude »** : seule la référence n°8 l'indique explicitement. Les autres attributions à une IA viennent de posts ou de listes communautaires. Aucune démo vérifiée faite avec Claude ne porte sur un choix de cabine ou de siège.

## 1. Démos communautaires

| # | Référence | Ce qu'elle montre | À reprendre |
|---|---|---|---|
| 1 | [StadiView](https://github.com/fengjun8/stadiview) | Stade 3D en three.js : on choisit un siège et la caméra s'y rend en vue subjective. Page indexée mais en 404 lors de la vérification | Une transition « vue d'ensemble → vue depuis la cabine » |
| 2 | [Codrops, Cinema Seat Preview](https://tympanus.net/codrops/2016/01/12/cinema-seat-preview-experiment/) | Aperçu en perspective de la vue depuis le siège | La vue depuis sa place, réalisable en CSS ou avec une photo |
| 3 | [Codrops, Interactive 3D Mall Map](https://github.com/codrops/Interactive3DMallMap/) | Étages en SVG empilés en perspective CSS 3D, sans WebGL. Un clic ouvre un étage, avec repères et recherche | **La plus utile** : on empile les SVG de ponts existants |
| 4 | [Inside Lloyd's](https://lloyds.cristianexer.dev/) | Vue éclatée ou assemblée, étages supérieurs en fantôme, coupe (R3F, Drei). D'après le README, fait avec un modèle OpenAI | Les ponts du dessus en fantôme |
| 5 | [MapTiler, 3D model interaction](https://docs.maptiler.com/sdk-js/examples/3d-js-model-interaction/) | Au survol, l'étage sort comme un tiroir | Une micro-animation pour mettre un pont en avant |
| 6 | [Tutelia](https://tutelia.io/en/esempio) | Passage d'un plan 2D à une maison 3D visitable | Extruder les murs à partir des SVG |
| 7 | [Rhumb Line](https://shockingmike.github.io/rhumb-line/) | Cabine de navire en 3D procédurale : la qualité baisse si l'image saccade, et il existe une version sans WebGL | Ce repli pour les webviews sur petits téléphones |
| 8 | [ha-3d-floorplan](https://github.com/joris-db/ha-3d-floorplan) | Skill Claude Code qui construit une maison « dollhouse » three.js à partir d'un plan. Non vérifié par la communauté | La méthode : gabarit HTML et modélisation à partir du plan |
| 9 | [awesome-opus-5.5-usecase](https://github.com/coolbat/awesome-opus-5.5-usecase) | Liste de démos attribuées à Opus 5.5, sans vérification : [Saigon isométrique](https://0xabys.github.io/saigon-rush-hour/), [Varsovie en voxels](https://p.migdal.pl/warsaw-vibe-voxel/), [Kigumi](https://re-presentation.jp/tool/KigumiArchitecture.html), [vue écorchée DJI Dock](https://budotsmedia.com/uas/dji-dock4-matrice5td/) | Une isométrie lisible et des vues en coupe |
| 10 | [ISO-GLOW, post X](https://x.com/Aprilzz423/status/2109294655489868227) | Skill Claude « orbite + isométrie exacte ». **Non vérifié** (le site renvoie une erreur 402) | Un bouton pour passer en vue isométrique |
| 11 | [daily.dev, critique de la vague Opus + three.js](https://daily.dev/posts/opus-5-5-plus-three-js-is-being-called-agi-by-people-who-skipped-blender-g8r4jd0wp) | Bilan critique des démos virales d'octobre 2026 | Une phrase pour le jury : nos choix suivent l'usage, pas l'effet spectaculaire |
| 12 | [Blueprint3D Modern](https://discourse.threejs.org/t/blueprint3d-modern-a-full-typescript-three-js-r181-rewrite-of-the-abandoned-blueprint3d-floor-planner/90610) | Éditeur de plans 2D et 3D en TypeScript | Le passage du plan au volume |

## 2. Croisière et ferry

| # | Référence | Ce qu'elle montre | À reprendre |
|---|---|---|---|
| 13 | [CruiseDeckPlans](https://www.cruisedeckplans.com/ships/index.php) | On superpose deux ponts. Le « cabin check » dit ce qu'il y a au-dessus et en dessous d'une cabine | **« Au-dessus, en dessous, à côté »** : la vraie question du passager |
| 14 | [VV Insider, Deck Plan Tool](https://vvinsider.com/deck-plans/) | Fiche cabine avec avantages, inconvénients, photos et avis | Une fiche cabine qui donne des avantages et des inconvénients |
| 15 | [Royal Caribbean, Wayfinders](https://www.royalcaribbean.com/sgp/en/faq/questions/what-are-wayfinders) | Bornes interactives aux ascenseurs et plans dans l'app | L'ascenseur comme repère principal |
| 16 | [MSC for Me](https://www.msccruises.com/int/on-board/internet-and-apps/msc-for-me) | Carte des ponts utilisable sur le Wi-Fi du bord et avant le départ | La même carte avant et pendant la traversée, hors ligne |
| 17 | [MSC, visite 360° par catégorie](https://www.msccruisesusa.com/cruise/ships/msc-euribia/staterooms-and-suites) | Une visite 360° par catégorie de cabine | Le 360° par catégorie, plus réaliste que par cabine |
| 18 | [Celebrity / Nuvo360](https://www.nuvo360.com/model-client/celebrity-cruise-virtual-tours-nuvo360-cruise-virtual-tours-matterport-summer-vacation-3d-photographer/), [Cunard](https://tours.cunard.co.uk/agents/) | Visites Matterport intégrables | L'intégration par iframe, compatible avec GWT |
| 19 | [NetFerry](https://it.netferry.com/faqs/a-bordo), [Grimaldi](https://www.grimaldi-lines.com/it/blog/traghetti-grimaldi-scegli-la-sistemazione-piu-adatta-a-te/) | Choisir une cabine précise est rare en Méditerranée : on passe par un formulaire ou par l'offre Suite Grimaldi | **Notre différence pour le jury** |
| 20 | [CruiseMapper, plans de ferries](https://www.cruisemapper.com/deckplans/Stena-Britannica-ferry-1886) | Plans pont par pont repris des PDF des compagnies | La norme du secteur, notre point de départ |
| 21 | [Ambassador, « Let's Cruise »](https://cruiseindustrynews.com/cruise-news/2023/04/ambassador-cruise-line-launches-lets-cruise-app/) | Visite en réalité augmentée, avant le départ | L'AR sert à se projeter, pas à se guider à bord |

## 3. Billetterie, sièges, hôtel

| # | Référence | Ce qu'elle montre | À reprendre |
|---|---|---|---|
| 22 | [Ticketmaster, plan interactif](https://blog.ticketmaster.com/interactive-seating-chart/), [vue depuis le siège](https://www.engadget.com/2017/05/11/ticketmaster-shows-view-any-seat/) | Salles modélisées en 3D à partir des plans | La vue depuis sa place au moment du choix |
| 23 | [3D Digital Venue](https://3ddigitalvenue.com/venue-mapping-solutions/) | Vue 360° depuis chaque siège, vendue aux salles | La preuve qu'il existe un marché, et un argument de montée en gamme |
| 24 | [seats.io, intégration](https://docs.seats.io/docs/renderer/embed-a-floor-plan) | Un script, un `<div>`, `new seatsio.SeatingChart({...})` | **Le modèle d'intégration dans GWT** |
| 25 | [AeroLOPA](https://www.aerolopa.com/about) | Plans 2D précis, sièges en vert, jaune ou rouge, position des hublots | Un bon plan 2D vaut mieux qu'une 3D moyenne |
| 26 | [Amadeus 3D SeatMapVR](https://amadeus.com/en/airlines/products/3dseatmapvr) | Vue 360° au moment de la réservation, pour faire monter en gamme | L'argument commercial pour Corsica Ferries |
| 27 | [Mirai, réservation d'hôtel en 3D](https://www.mirai.com/blog/mirai-the-worlds-first-native-3d-hotel-booking-engine/) | La 3D s'ajoute au moteur existant : mêmes filtres, mêmes prix | Comme pour nous : on garde GWT et on y greffe la vue |
| 28 | [Hotelverse](https://hotelverse.tech/en/digital-twins/) | On choisit la chambre exacte et on paie certains attributs (vue, étage) | Les attributs qu'on peut vendre : côté mer, calme, proche de l'ascenseur |
| 29 | [Punta Cándor, choisir sa chambre](https://www.hace.es/en/punta-candor-suites/choose-your-room) | Le choix est ouvert à plus de 7 jours de l'arrivée, avec un supplément | Afficher clairement les règles métier |

## 4. Orientation à bord et AR

| # | Référence | Ce qu'elle montre | À reprendre |
|---|---|---|---|
| 30 | [Mappedin, Stacked Maps](https://developer.mappedin.com/web-sdk/v5/stacked-maps), [multi-étages](https://developer.mappedin.com/gallery/multi-floor-navigation/) | Étages empilés en accordéon, itinéraire qui passe par les escaliers et les ascenseurs | **Le visuel clé de l'orientation à bord** |
| 31 | [MazeMap](https://www.mazemap.com/developer-api) | Intégration par iframe, lien d'URL ou API JS | Un lien direct « ouvrir sur la cabine 8124 » depuis l'app React Native |
| 32 | [Gatwick + Pointr](https://techcrunch.com/2017/05/25/gatwick-airport-now-has-2000-beacons-for-indoor-navigation/) | Environ 2 000 balises BLE pour obtenir un point bleu | Ce qui justifie de ne pas faire d'AR en direct à bord |
| 33 | [Google Indoor Live View](https://blog.google/intl/en-au/products/explore-get-answers/indoor-live-view-sydney-airport/) | Flèches en AR dans les aéroports | Les mêmes flèches et indications, sur une carte 2D |
| 34 | [Apple IMDF](https://register.apple.com/resources/imdf/), [OGC](https://docs.ogc.org/cs/20-094/) | Données GeoJSON : niveaux, espaces (units), portes (openings) | **Notre modèle de données** : pont = niveau, cabine ou service = espace |
| 35 | [FOSS4G 2025, MapLibre + IMDF](https://talks.osgeo.org/foss4g-2025/talk/Y3UMBY/), [indoorequal](https://github.com/indoorequal/maplibre-gl-indoorequal) | Sélecteur de niveau | Le sélecteur de pont |

## 5. Briques techniques

| # | Référence | Usage pour nous |
|---|---|---|
| 36 | [react-three-fiber](https://github.com/pmndrs/react-three-fiber) + drei | Si on va jusqu'à la 3D |
| 37 | [three-pathfinding](https://github.com/donmccurdy/three-pathfinding) | Trop lourd pour deux jours : un graphe de nœuds et l'algorithme de Dijkstra suffisent |
| 38 | [`<model-viewer>`](https://modelviewer.dev/examples/annotations/) | Option : maquette du navire en AR « sur la table » (WebXR, Quick Look). Comportement dans une webview non vérifié |
| 39 | [svg-pan-zoom](https://github.com/bumbu/svg-pan-zoom), [panzoom](https://github.com/anvaka/panzoom) | Zoom et déplacement sur les SVG dès le premier jour |
| 40 | [8th Wall, fin de l'hébergement](https://roadtovr.com/niantic-webar-platform-8th-wall-open-source/) | À éviter : préférer WebXR ou model-viewer |

## Cinq idées à reprendre, de la plus rentable à la moins rentable sur deux jours

1. **Ponts empilés en CSS 3D à partir des SVG** (n°3, n°30). Un clic ouvre le pont à plat, les ponts du dessus passent en fantôme. Pas de WebGL : ça fonctionne dans GWT comme dans la webview.
2. **« Autour de votre cabine »** (n°13, n°14). À la sélection d'une cabine, on affiche ce qu'il y a au-dessus, en dessous et à côté : bar, piscine, ascenseur, garage. C'est calculé à partir de `navire-mse.json`.
3. **Filtres et code couleur avec un panneau latéral** (n°25, n°27, n°28) : calme, proche de mon garage, hublot, PMR, chien, famille.
4. **Itinéraire sur plusieurs ponts** (n°30, n°33) : graphe et Dijkstra, recalé au scan d'un QR code aux escaliers. Pas de point bleu.
5. **Vue depuis la cabine, 360° par catégorie** (n°17, n°22), avec en bonus le navire en AR via `<model-viewer>`.

**Intégration (notre proposition, aucune source ne la décrit)** : un custom element autonome `<cf-ship-view navire="MSE" pont="8" cabine="8124">` qui émet `CustomEvent('cabine-choisie')`. GWT le monte dans un `<div>` via JsInterop, comme seats.io (n°24). L'app React Native le charge dans sa webview et dialogue par `postMessage`. Un seul bundle sert les deux usages.
