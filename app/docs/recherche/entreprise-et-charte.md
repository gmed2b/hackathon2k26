# Corsica Ferries : l'entreprise et sa charte graphique

Recherche documentaire pour le hackathon de l'Université de Corse (défi Corsica Ferries : réserver et localiser sa cabine à bord). Faite le 9 décembre 2026.

Légende : **[vérifié]** = lu directement dans la source citée ; **[presse]** = rapporté par un média ou un site tiers, pas confirmé par la compagnie ; **[supposition]** = déduction de notre part, à valider.

Note de méthode : le site `www.corsica-ferries.fr` renvoie une erreur 403 aux outils automatiques. Nous ne l'avons pas contourné. Nous avons lu à la place la version anglaise `www.corsica-ferries.co.uk`, qui sert exactement la même feuille de style (même chemin `/html/2018/css/...`, mêmes ressources sur `co.corsicaferries.com`) et le même logo français (`corsica-logo_fr.png`).

---

## Résumé en 5 points

1. **Compagnie bastiaise fondée en 1968** par Pascal Lota (sous le nom Corsica Line), jaune depuis 1973. Société par actions simplifiée (SAS) dont le siège est au 5 bis avenue Pascal Lota à Bastia. La société présidente est **Lota Maritime**. Depuis 2017, le contrôle appartient à Pierre Mattei et aux cadres dirigeants, et non plus à la famille Lota.
2. **Leader du transport maritime vers la Corse** : 66 % des passagers maritimes en 2025 (Corse Net Infos, 30 mai 2026), sur environ 4,1 millions de passagers maritimes. Elle dessert aussi la Sardaigne et les Baléares (Majorque, Minorque). Chiffre d'affaires de 384 M€ en 2024, avec une perte nette de 13 M€ (Xerfi).
3. **Flotte fin 2026 : 10 navires**, tous sous pavillon italien. Le dernier arrivé est le *Mega Serena* (ex-*Stena Vision*, premier voyage le 28 mai 2026). Le *Mega Express Five* (vendu, devenu *Mega X*) et le *Corsica Express Three* (vendu en 2025) ne font plus partie de la flotte.
4. **Couleurs vérifiées dans le CSS officiel** : jaune `#FFED00` et bleu marine `#252B6A` (500 occurrences, la couleur la plus utilisée du site), plus des gris bleutés (`#DCE0EC`, `#F1F3F8`). La police principale est **Montserrat** (libre, licence SIL OFL). Les polices d'accroche *Summer Loving* et *Market Pro* sont des fontes commerciales.
5. **Le parcours à bord passe déjà par l'application**. Elle propose des QR codes pour s'orienter dans le navire, un « Parking Memo » pour retrouver son véhicule au garage et, en 2026, l'ouverture de la cabine avec le smartphone. Les textes vouvoient. Les garages codés par couleur et par animal sont visibles sur la photo du panneau 2023 du Mega Victoria (aucune source écrite).

---

## Partie A : l'entreprise

### A.1 Histoire, siège, groupe, dirigeants

| Élément | Donnée | Statut et source |
|---|---|---|
| Fondation | 1968 à Bastia par Pascal P. Lota, sous le nom **Corsica Line**. Premier navire : *Corsica Express* (600 passagers, 60 véhicules), entre l'Italie et la Corse | [vérifié] page « Our story » du site officiel ; Wikipédia FR (Gênes-Bastia à partir du 24 mai 1968) |
| Nom et couleur | Nom « Corsica Ferries » et coque jaune adoptés en **1973**. La coque d'origine était bleu marine, avec une bande jaune sur la cheminée | [presse] Wikipédia FR |
| Sardinia Ferries | Rachat de TTE / Sardinia Ferries en 1981, marques réunies en 2001 | Wikipédia FR ; site officiel |
| Tête de Maure | Portée sur les cheminées depuis 1989 | [presse] Wikipédia FR |
| Raison sociale et statut | Corsica Ferries, **SAS**, SIREN 496 320 151, code NAF 50.10Z | [vérifié] fiche Xerfi |
| Siège | Immeuble « Le Palais de la Mer », 5 bis avenue Pascal Lota, 20200 Bastia. Base opérationnelle italienne à Vado Ligure (Savone) | Xerfi ; Wikipédia FR/EN |
| Groupe | Président de la SAS : **Lota Maritime** (orthographié « LOTA MARITTIME » chez Xerfi). Un projet de traité de fusion publié en 2026 indique « Corsica Ferries SAS représentée par son président Lota Maritime SAS ». Les salariés navigants dépendent de **Forship S.p.A.** (Italie) | Xerfi ; corsicaferries.biz ; Wikipédia FR |
| Actionnariat | En 2017, la famille Lota cède le contrôle à **Pierre Mattei** (président du directoire de Lota Maritime depuis 1999) et aux cadres dirigeants. Frédéric Lota a contesté l'opération. Wikipédia FR cite une holding suisse, Winch Holding, détenue par P. Mattei | [presse] informare.it (mai 2017), Shippax, Wikipédia FR |
| Dirigeants cités récemment | Pierre Mattei, cité comme propriétaire par Ferry Shipping News (novembre 2025) ; Fabien Agostini, directeur des opérations (TourMaG, 4 mai 2026) | [presse] |
| Pascal Lota | Décédé le 19 janvier 2016. Un navire porte son nom depuis 2017 | Wikipédia FR |

À vérifier : la version anglaise de Wikipédia cite un propriétaire « Duilio Corporation / Andrea Duilio ». Aucune autre source ne le confirme et c'est contradictoire avec Xerfi et la presse. **Ne pas reprendre.**

**Chiffres financiers** (Xerfi, comptes de la SAS de Bastia) [vérifié] :

| Année | Chiffre d'affaires | Résultat net |
|---|---|---|
| 2022 | 292 M€ | 28 M€ |
| 2023 | 306 M€ | 8,1 M€ |
| 2024 | 384 M€ | −13 M€ |

**Effectifs** : la SAS française déclare seulement 20 à 49 salariés (Xerfi), parce que les équipages sont employés par Forship en Italie. Wikipédia FR donne « 1 000 à 1 700 salariés » pour l'ensemble, sans source précise [presse].

### A.2 Lignes, ports, trafic, part de marché

**Ports** (site officiel, TourMaG du 4 mai 2026, Wikipédia) :
- **Continent français** : Toulon (port principal), Nice, Sète (lignes lancées en 2024).
- **Italie** : Savone (Vado Ligure), Livourne, Piombino, Civitavecchia (mini-croisière 2026).
- **Corse** : Bastia, Ajaccio, L'Île-Rousse, Porto-Vecchio (Calvi par le passé).
- **Sardaigne** : Golfo Aranci, Porto Torres.
- **Baléares** : Alcúdia (Majorque), Minorque.
- **Île d'Elbe** : Portoferraio. Selon Wikipédia FR, les lignes estivales régulières se sont arrêtées en 2025 et la filiale Elba Ferries a été revendue à BluNavy en 2025. L'île reste une escale de la mini-croisière de mai 2026.

**Exemples de lignes** (Wikipédia EN) : Nice–Bastia, Nice–L'Île-Rousse, Toulon–Ajaccio, Toulon–Bastia, Toulon–Porto-Vecchio, Livourne–Bastia, Savone–Bastia, Livourne–Golfo Aranci, Toulon–Porto Torres, Toulon–Alcúdia, Toulon–Minorque. **Nouveautés 2026** : Sète–Porto Torres et Sète–Ajaccio (une fois par semaine à partir du 18 avril, sauf en août), deux rotations hebdomadaires Toulon–Sardaigne (TourMaG, 4 mai 2026).

**Trafic et part de marché** :

| Indicateur | Valeur | Date | Source |
|---|---|---|---|
| Passagers maritimes, toutes compagnies, Corse | environ 4,1 millions | 2025 | Corse Net Infos, 30 mai 2026 |
| Part de Corsica Ferries dans ce trafic | **66 %** | 2025 | Corse Net Infos, 30 mai 2026 |
| Passagers Corsica Ferries vers la Corse | environ 2,7 millions | 2025 | [supposition] calcul 66 % × 4,1 M |
| Passagers, toutes destinations | 3,5 millions, dont 1,85 M entre le continent français et la Corse | 2019 | Wikipédia FR |
| Passagers par an | « plus de 2,8 millions » | non daté | Wikipédia EN |
| Part continent français–Corse | 83 % | 2015 | Wikipédia FR |

### A.3 Flotte fin 2026

Tous les navires sont sous **pavillon italien**. Les capacités varient selon les sources. Nous indiquons en premier la source officielle quand elle existe.

| # | Navire | Type | Construit | Dans la flotte depuis | Passagers | Véhicules | Cabines | Sources |
|---|---|---|---|---|---|---|---|---|
| 1 | **Mega Express** | Ferry rapide (NGV) | 2001 | 2001 | 1 756 | 550 | ~300 [presse, Direct Ferries] | Wikipédia FR/EN |
| 2 | **Mega Express Two** | Ferry rapide | 2001 | 2001 | 1 756 | 550 | n.c. | Wikipédia FR/EN |
| 3 | **Mega Express Three** | Ferry rapide (ancien navire amiral) | 2001 | 2004 | 2 100 à 2 108 | 650 à 670 | n.c. | Wikipédia FR/EN ; site officiel |
| 4 | **Mega Express Four** | Ferry rapide | 1995 | 2006 | 1 880 à 2 000 | 650 | n.c. | Wikipédia FR/EN |
| 5 | **Mega Smeralda** | Cruise-ferry (171,5 m) | 1985 | 2008 | 2 000 | 560 | **539** [vérifié, site officiel] | page flotte officielle |
| 6 | **Mega Andrea** | Cruise-ferry, sistership du *Mega Smeralda* | 1986 | 2015 | 2 000 | 560 | **539** [vérifié, site officiel] | page flotte officielle |
| 7 | **Pascal Lota** (ex-*Superstar*) | Ferry rapide (Fincantieri, Ancône) | 2008 | 2017 | 2 080 à 2 300 | 665 | 297 [presse, CruiseMapper] | Wikipédia FR/EN |
| 8 | **Mega Regina** (ex-*Mariella*) | Cruise-ferry | 1985 | 2021 | 2 500 | 665 à 700 | 840 [presse, CruiseMapper] | Wikipédia FR/EN ; site officiel (« jusqu'à 2 500 / 700 ») |
| 9 | **Mega Victoria** (ex-*Amorella*) | Cruise-ferry | 1988 | mai 2023 | 2 400 à 2 420 | 450 | **460** [presse concordante] | Corse Net Infos, 22 mai 2023 ; InfoTravel, 30 mai 2023 |
| 10 | **Mega Serena** (ex-*Stena Vision*) | Cruise-ferry (175 m, environ 39 000 GT) | 1987 | **28 mai 2026** | 1 700 à 2 500 selon les sources | 550 à 570 | n.c. | TourMaG ; Ferry Shipping News ; Shipping Italy (achat annoncé le 21 novembre 2025) |

n.c. = non communiqué dans les sources consultées.

Le *Mega Smeralda* a un spa (site officiel). Le *Mega Victoria* a des cabines intérieures, extérieures, Luxe et « dog friendly », ainsi qu'une Family Room conçue par Play Mart (InfoTravel). Le site officiel indique que toutes les cabines ont une douche, des toilettes, des draps et des serviettes. On peut y accéder environ 30 minutes après le départ, et il faut les libérer 30 minutes avant l'arrivée (45 minutes pour une traversée de nuit).

**Mouvements récents**

| Navire | Mouvement | Date | Source |
|---|---|---|---|
| Mega Serena (ex-*Stena Vision*) | **Arrivé.** Achat annoncé en novembre 2025, refonte au chantier San Giorgio de Gênes, premier voyage Toulon–Bastia | 28 mai 2026 | TourMaG ; Ferry Shipping News |
| Mega Express Five | **Vendu.** Une première rumeur citait Tarco Marine, mais l'acheteur confirmé est Bridgemans Services Group, qui le transforme en hôtel flottant *Mega X* (275 cabines) | annonce en janvier 2026 | Shipping Italy, 9 janvier 2026 ; Shippax |
| Corsica Express Three | **Vendu** (acheteur cité : BluNavy selon Wikipédia FR, Seajets sous le nom *Express* selon Wikipédia EN, **contradictoire**) | 2025 | Wikipédia FR/EN |
| Corsica Marina Seconda | Vendu à Tarco Marine, devenu *Al Jabara* | 2024–2025 | Wikipédia ; Shippax |
| Sardinia Vera | Démoli à Aliağa (Turquie) | printemps 2024 | Wikipédia FR |
| Corsica Victoria | Remplacé par le *Mega Victoria*, devenu *Queen Rinas* (mer Rouge) | 2023 | Wikipédia ; Shippax |
| Sardinia Regina | Cédé, devenu *Kevalay Queen* | 2021 | Wikipédia |

Attention : le *Corsica Express Three* mentionné dans la consigne **ne fait plus partie de la flotte** (vendu en 2025). L'infobox de Wikipédia EN, qui le liste encore, n'est pas à jour.

### A.4 Positionnement et contexte (résumé neutre)

- **Modèle** : compagnie privée qui opère sans subvention de délégation de service public (DSP), avec des tarifs d'appel bas et des navires jaunes très reconnaissables. Elle a pris la première place sur l'axe continent–Corse à partir de 2002–2004 (site officiel, Wikipédia FR).
- **Concurrence** : **Corsica Linea** (deuxième opérateur en 2025) et **La Méridionale**, toutes deux au départ de Marseille et titulaires de la DSP. On trouve aussi **Moby Lines** (troisième en 2025 selon Corse Net Infos).
- **DSP** : pour 2023–2030, l'Assemblée de Corse a attribué les lignes de Marseille à Corsica Linea et La Méridionale (délibération du 20 décembre 2022). La Commission européenne a validé une aide de 853,6 M€. Le **19 octobre 2026**, saisie par Corsica Ferries, la cour administrative d'appel de Marseille a annulé cinq contrats de DSP des périodes 2019–2020 et 2021–2022. La Collectivité de Corse a annoncé un pourvoi devant le Conseil d'État (Corse Net Infos, 22 octobre 2026).
- **« Aide sociale »** : de 2002 à 2014, Corsica Ferries a perçu à Toulon une aide sociale par passager, de 15 € par passager au départ, versée au titre de la continuité territoriale. Après un long contentieux, la cour administrative d'appel de Marseille a confirmé le 15 février 2018 la condamnation de la Collectivité de Corse à lui verser **84,7 M€** (Wikipédia FR). Le dossier reste politiquement sensible en Corse.
- **Critiques récurrentes** (Wikipédia FR) : pavillon international italien et accusations de dumping social. L'inspection du travail a relevé 221 infractions lors de trois contrôles entre octobre 2023 et novembre 2024. Un commandant a été condamné pour dégazage.

Pour le hackathon : rester factuel et ne pas prendre parti sur ces sujets dans le pitch.

---

## Partie B : identité visuelle

### B.1 Origine des couleurs

Fichiers lus en texte :
- **CSS principal** : `https://www.corsica-ferries.co.uk/html/2018/css/styles.$1t7lu4dktda8.css` (781 Ko, minifié, lu le 9 décembre 2026). Ce fichier est également référencé par le site français.
- **Méta-balises de la page d'accueil** : `<link rel="mask-icon" color="#252b6a">`, `msapplication-TileColor = #ffed00`, `theme-color = #ffed00` (et `#F3F3F3`).
- **Manifeste PWA** : `https://www.corsica-ferries.co.uk/site.webmanifest` donne `theme_color` et `background_color = #f6e300`.

Couleurs les plus fréquentes dans le CSS [vérifié, comptage automatique] : `#252b6a` (500), `#ffed00` (160), blanc (234), `#ebebeb` (52), `#f1f1f1` (50), `#dce0ec` (42, plus 18 en `#dce0ed`), `#dbdcdd` (25), `#8a8d94` (23), `#f1f3f8` (22).

Rôles observés dans le CSS [vérifié] :
- `body { font-family: "Montserrat", sans-serif; font-size: 14px }`, `body a { color: #252b6a }`.
- `.btn-grey, .btn-primary { background-color: #252b6a; color: white; border-radius: 0 }` : bouton de base bleu marine, angles droits.
- `.btn-primary { background-color: #ffed00; color: #252b6a; border: 2px solid #ffed00; font-weight: 700 }` : bouton principal jaune avec texte marine.
- `.btn-grey { background-color: #dce0ec; color: #252b6a }` : bouton secondaire.
- `.Footer-contact { background-color: #ebebeb; border-top: 2px solid #ffed00; color: #252B6A; text-transform: uppercase }`.
- Bandeau de recherche : `background: rgba(0,32,110,0.75)`. Fond de pop-in : `rgba(0,32,110,0.92)` (bleu nuit translucide).
- États : désactivé `#8a8d94`, erreur `#D8000C`, succès et coche `#89e474` / `#9CE142`.
- Survol du calendrier : `#FEE100`. Accès rapide au menu : `#ffed03`. Ce sont des variantes du jaune.
- Corsica Club : dégradé « gold » de `#aa8834` à `#cdab4d`.

**Logo SVG non officiel** (Wikipédia EN, `File:Corsica_ferries.svg`, en *fair use*) : ses couleurs sont `#023F88` (bleu) et `#FFCB05` (jaune). Elles **ne correspondent pas** au site actuel. Il s'agit d'une ancienne version ou d'une approximation, donc ces deux valeurs ne doivent pas servir de référence.

**Bleu de l'application iOS (`#2B2D6E`)** : **non vérifié**. Nous n'avons pas décompilé l'application. La valeur est très proche du `#252B6A` du site (écart de quelques unités par canal). [supposition] Il s'agit très probablement du même bleu de marque. Utilisez `#252B6A`, qui est la valeur sourcée.

### B.2 Tableau des jetons de design (prêt à copier)

| Nom | Hex | Usage | Source |
|---|---|---|---|
| `cf-yellow` | `#FFED00` | Jaune de marque : boutons principaux, liserés, pastilles, coque | styles.css (160 occ.), `.btn-primary`, `theme-color`, `msapplication-TileColor` |
| `cf-yellow-hover` | `#FEE100` | Survol sur fond jaune (jours du calendrier) | styles.css `.datePickerDay:hover` |
| `cf-yellow-app` | `#F6E300` | Couleur de l'icône PWA et de l'écran de lancement | site.webmanifest |
| `cf-navy` | `#252B6A` | Bleu marine de marque : texte, liens, titres, boutons de base, pictogrammes | styles.css (500 occ.), `body a`, `mask-icon` |
| `cf-navy-overlay` | `rgba(0,32,110,0.75)` | Voile bleu sur les photos et le formulaire de recherche | styles.css `.headingBlock-textFormWrapper-form` |
| `cf-blue-grey` | `#DCE0EC` | Boutons secondaires, ombres de listes déroulantes | styles.css `.btn-grey`, `.dropdownList-header` |
| `cf-blue-grey-50` | `#F1F3F8` | Fonds de champs et de pastilles (CO₂, compteur de passagers) | styles.css `.stepper-wrapper input`, `.CorsicaMenu-vignette` |
| `cf-grey-100` | `#F1F1F1` | Fonds neutres, fond des images en chargement | styles.css |
| `cf-grey-200` | `#EBEBEB` | Pied de page, séparateurs | styles.css `.Footer-contact`, `.Footer-menu` |
| `cf-grey-300` | `#DBDCDD` | Bordures | styles.css (25 occ.) |
| `cf-grey-500` | `#8A8D94` | Texte et boutons désactivés | styles.css `.BookingSubmit:disabled` |
| `cf-white` | `#FFFFFF` | Fond principal, texte sur marine | styles.css |
| `cf-error` | `#D8000C` | Messages d'erreur | styles.css `.cf-MessagePopup.error` |
| `cf-success` | `#89E474` | Coches « oui » des comparatifs | styles.css `.bool-yes` |
| `cf-success-alt` | `#9CE142` | Coche arrondie | styles.css `.icon-checked--rounded` |
| `cf-gold-start` | `#AA8834` | Début du dégradé Corsica Club « gold » | styles.css `.CorsicaClub-Advantages-banner-top>div.gold` |
| `cf-gold-end` | `#CDAB4D` | Fin du même dégradé | idem |

Couleurs propres à des campagnes ponctuelles (à ne pas reprendre) : `#8D0035` / `#C0004D` (ventes privées), `#00B5FC` / `#FFEA32` (mesures sanitaires 2020), `#FA5022` (partenaire de paiement Alma), `#0C4976` (bon cadeau).

Contraste [supposition, calcul WCAG à refaire dans l'outil de l'équipe] : `#252B6A` sur `#FFED00` et sur blanc passe largement le seuil AA. Le blanc sur `#FFED00` est illisible, d'où le texte marine sur les boutons jaunes du site.

### B.3 Proposition de variables CSS

```css
:root {
  /* Marque (source : styles.css du site officiel, déc. 2026) */
  --cf-yellow: #FFED00;
  --cf-yellow-hover: #FEE100;
  --cf-yellow-app: #F6E300;        /* site.webmanifest */
  --cf-navy: #252B6A;
  --cf-navy-overlay: rgba(0, 32, 110, 0.75);
  --cf-navy-scrim: rgba(0, 32, 110, 0.92);

  /* Neutres */
  --cf-white: #FFFFFF;
  --cf-blue-grey: #DCE0EC;
  --cf-blue-grey-50: #F1F3F8;
  --cf-grey-100: #F1F1F1;
  --cf-grey-200: #EBEBEB;
  --cf-grey-300: #DBDCDD;
  --cf-grey-500: #8A8D94;

  /* États */
  --cf-error: #D8000C;
  --cf-success: #89E474;
  --cf-success-alt: #9CE142;

  /* Fidélité */
  --cf-gold-gradient: linear-gradient(to right, #AA8834, #CDAB4D);

  /* Typographie */
  --cf-font-sans: "Montserrat", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
  --cf-font-display: "Pacifico", "Montserrat", cursive; /* substitut libre de Summer Loving, à valider */
  --cf-font-size-base: 14px;   /* body du site */
  --cf-weight-regular: 400;
  --cf-weight-medium: 500;
  --cf-weight-semibold: 600;
  --cf-weight-bold: 700;
  --cf-weight-black: 900;

  /* Formes (valeurs les plus fréquentes dans le CSS) */
  --cf-radius-none: 0;     /* boutons .btn-primary */
  --cf-radius-sm: 3px;
  --cf-radius-md: 4px;
  --cf-radius-lg: 8px;
  --cf-radius-pill: 9999px;

  /* Rôles */
  --cf-text: var(--cf-navy);
  --cf-link: var(--cf-navy);
  --cf-bg: var(--cf-white);
  --cf-btn-primary-bg: var(--cf-yellow);
  --cf-btn-primary-fg: var(--cf-navy);
  --cf-btn-secondary-bg: var(--cf-blue-grey);
  --cf-btn-secondary-fg: var(--cf-navy);
}
```

### B.4 Polices

| Police | Où | Rôle observé | Licence | Alternative libre |
|---|---|---|---|---|
| **Montserrat** (300, 400, 500, 600, 700, 900) | `@font-face` dans styles.css. Fichiers auto-hébergés `/html/fonts/montserrat-v18-latin-*.woff2`, préchargés dans le `<head>` | Police de tout le site : `body`, titres (`.HeadingBlock-text h1` en 700, majuscules) | **Libre** (SIL Open Font License, Google Fonts). Le nom de fichier `montserrat-v18` correspond au format de google-webfonts-helper | Aucune nécessaire : `https://fonts.google.com/specimen/Montserrat` |
| **SummerLovingSolid-Regular** | `@font-face` vers `/html/2022/fonts/webfonts2022/3961C1_0_0.woff2`, préchargé sur la page d'accueil | Titres manuscrits des campagnes : `.vente-privee`, `.black-friday`, sous-titres du slider (110 à 130 px) | **Commerciale** [supposition : un nom de fichier comme `3961C1_0_0` est typique des kits MyFonts] | Pacifico, Yellowtail ou Kaushan Script (Google Fonts) [supposition sur la ressemblance, à valider visuellement] |
| **Market Pro** | `@font-face` vers `/html/2018/fonts/iconfonts/MarketPro.woff2` | Effets de titre de promotion (`.effet-titre`), mots en majuscules (`.Escapade-overlay-header em`) | **Commerciale** [supposition, fonte non distribuée sous licence libre à notre connaissance] | Lobster ou Kaushan Script [supposition] |
| `iconfont` | `/html/iconfont/20241119/iconfont.woff2` | Pictogrammes maison : cabine, cabine vue mer, cabine luxe, cabine adaptée, PMR, fauteuil, voiture, moto, chien, chat, Wi-Fi, piscine, spa, restauration, check-in, `icon-mascot`… | Propriétaire (ne pas réutiliser) | Lucide, Phosphor ou Material Symbols (libres), en trait simple, couleur `--cf-navy` |
| `yellow-cares-iconfont` | `/html/2018/fonts/iconfonts/` | Pictogrammes du programme « Yellow Cares » | Propriétaire | idem |
| Palanquin Dark, Noto Sans JP, Roboto, Venn, HelveticaLTStd | styles.css, une à trois occurrences chacune | Pages ponctuelles (mesures sanitaires) ou widgets tiers (Alma…) | Variable | À ignorer |

Aucune référence à Google Fonts (CDN) ni à Adobe Fonts / Typekit dans la page d'accueil ou dans le CSS [vérifié].

### B.5 Logo

- **Fichier officiel du site** : PNG uniquement. Logo principal `https://co.corsicaferries.com/html/2017/img/logo/corsica-logo_fr.png` (237 × 83, texte alternatif « Corsica Ferries Sardinia Ferries »), version mobile `.../corsica-logo-mobile.png`, logo Corsica Club `.../club-logo.png` [vérifié dans le HTML]. **Le site ne publie pas de logo SVG.**
- **SVG officiel partiel** : `https://www.corsica-ferries.co.uk/safari-pinned-tab.svg`. C'est la **tête de Maure** seule, monochrome (vectorisée avec potrace), de profil, avec un bandeau blanc noué sur le front et une boucle d'oreille. Le site lui associe la couleur `#252b6a` [vérifié].
- **SVG non officiel** : `https://upload.wikimedia.org/wikipedia/en/d/d6/Corsica_ferries.svg` (Wikipédia EN, licence *fair use*, généré avec Illustrator 14). On y voit le logotype horizontal « corsica ferries [tête de Maure] sardinia ferries » en lettres bas de casse à empattements, bleues sur un bandeau jaune. Ses couleurs (`#023F88`, `#FFCB05`) diffèrent de la charte actuelle.
- **Règles d'usage** : **aucune charte publique trouvée** (pas d'espace presse avec règles de zone de protection ou de taille minimale).
- [supposition] Pour le prototype : utiliser le PNG officiel ou demander le fichier vectoriel au contact Corsica Ferries du hackathon. Indiquer dans le pitch qu'il s'agit d'une maquette non officielle. Ne pas modifier la tête de Maure, qui est un emblème corse sensible.

### B.6 Style, ton, éléments récurrents

- **Ton des textes : vouvoiement** [vérifié]. La description App Store en français dit par exemple « Accédez à vos réservations… », « Enregistrez-vous et choisissez votre cabine », « Rejoignez le Corsica Club ». Les phrases sont courtes, à l'impératif, orientées vers les avantages (« plus besoin d'imprimer »). Les titres sont souvent en **majuscules** et en Montserrat gras (CSS `text-transform: uppercase` sur les titres, le pied de page et les boutons).
- **Photos** [supposition, d'après les noms de fichiers et le contenu vu] : scènes de vacances lumineuses (couples, familles), mer turquoise, navires jaunes en mer. Par exemple, le visuel de la page d'accueil en décembre 2026 s'appelle `Ouverture_resas_2027_couple.jpg`. Sur les photos, le site superpose un voile bleu nuit translucide (`rgba(0,32,110,0.75)`) qui porte le formulaire de recherche.
- **Pictogrammes** : police d'icônes maison au trait, monochrome bleu marine, avec un pictogramme par type de cabine (intérieure, vue mer, luxe, adaptée/PMR, exclusive) et par service.
- **Éléments récurrents** : coque et cheminée **jaunes** avec la tête de Maure sur la cheminée (depuis 1989 selon Wikipédia FR), noms de navires en « Mega … », double marque Corsica Ferries / Sardinia Ferries, programme de fidélité **Corsica Club** (badges white, yellow, silver, gold), programme environnemental « Yellow Cares ». Le site utilise souvent l'expression « the yellow ships » (page « Our story »).
- **Mascotte** : le CSS contient une icône `icon-mascot` et une image `soleil.png` pour un jeu. Nous n'avons trouvé **ni le nom ni la description officielle d'une mascotte** [non vérifié].
- **Slogans** : aucun slogan institutionnel stable trouvé. La page d'accueil anglaise affiche des accroches commerciales (« 48 hours to change your mind », comparateur de destinations) [vérifié, version anglaise].

### B.7 Signalétique et orientation à bord

- **Vérifié** : la page officielle de l'application indique « Use the QR codes to find your way around the boat at any time » et « Find your vehicle easily by flashing QR code ». Le *Mega Victoria* (2023) est équipé de **« Parking Memo »**, un système de repérage du véhicule au garage, utilisable avec l'application ou un lecteur de QR code, qui guide aussi entre les ponts et les espaces (Corse Net Infos, 22 mai 2023 ; InfoTravel, 30 mai 2023).
- **Vérifié (presse)** : en 2026, l'application sert de **clé de cabine** (« plus besoin de passer à la réception »), stocke les cartes d'embarquement et permet de modifier une traversée (TourMaG, 4 mai 2026). La fiche App Store mentionne aussi « choisissez votre cabine ». C'est directement lié au défi du hackathon.
- **Vérifié sur photo** : **garages codés par couleur et par animal** sur le *Mega Victoria*. Le panneau de bord de 2023 (photo hhvferry, dans `../references/02-plans-ponts/mega-victoria_plan-2023_photo_hhv.jpg`) montre les garages des ponts 3 à 5 en aplats orange, vert, bleu et rouge, avec un animal par pont : hippocampe (pont 5), crabe et pieuvre (pont 4), étoile de mer et poisson (pont 3). Les couleurs reprennent celles des cages d'escalier. Le panneau porte aussi un point rouge « vous êtes ici » (pont 6). Aucune source écrite publique ne le décrit, et on ne sait pas si les autres navires suivent le même système.

---

## Sources

Site officiel (lu le 9 décembre 2026 ; le site .fr bloque les accès automatiques, nous avons lu le .co.uk) :
- Page d'accueil : https://www.corsica-ferries.co.uk/
- Feuille de style : https://www.corsica-ferries.co.uk/html/2018/css/styles.$1t7lu4dktda8.css
- Manifeste : https://www.corsica-ferries.co.uk/site.webmanifest
- Pictogramme SVG : https://www.corsica-ferries.co.uk/safari-pinned-tab.svg
- Flotte : https://www.corsica-ferries.co.uk/ferry/corsica.html
- Histoire : https://www.corsica-ferries.co.uk/shipping-company/corsica.html
- Application : https://www.corsica-ferries.co.uk/travel/app.html
- Cabines : https://www.corsica-ferries.co.uk/cheap-fare/cabins.html
- Logo PNG : https://co.corsicaferries.com/html/2017/img/logo/corsica-logo_fr.png
- Application iOS (fiche App Store FR, version 3.4.12 du 21 septembre 2026) : https://apps.apple.com/fr/app/corsica-ferries/id1072157006

Encyclopédies et données d'entreprise :
- Wikipédia FR : https://fr.wikipedia.org/wiki/Corsica_Ferries
- Wikipédia EN : https://en.wikipedia.org/wiki/Corsica_Ferries
- Logo SVG non officiel (Wikipédia EN) : https://en.wikipedia.org/wiki/File:Corsica_ferries.svg
- Xerfi, fiche entreprise : https://www.xerfi.com/etudes-par-entreprise/corsica-ferries_496320151

Presse :
- Corse Net Infos, trafic 2025 (30 mai 2026) : https://www.corsenetinfos.corsica/Transports-plus-de-85-millions-de-passagers-ont-transite-par-la-Corse-en-2025_a90890.html
- Corse Net Infos, annulation de contrats de DSP (22 octobre 2026) : https://www.corsenetinfos.corsica/DSP-maritime-Cinq-contrats-annules-la-Collectivite-de-Corse-va-se-tourner-vers-le-Conseil-d-Etat_a93302.html
- Corse Net Infos, Mega Victoria (22 mai 2023) : https://www.corsenetinfos.corsica/Corsica-Ferries-Le-Mega-Victoria-a-mis-le-cap-sur-Bastia_a71346.html
- InfoTravel, Mega Victoria (30 mai 2023) : https://www.infotravel.fr/?p=49590
- TourMaG, offre été 2026 et transformation numérique (4 mai 2026) : https://www.tourmag.com/Corsica-Ferries-renforce-son-offre-estivale-2026-et-accelere-sa-transformation-digitale_a131627.html
- TourMaG, premier voyage du Mega Serena : https://www.tourmag.com/Corsica-Ferries-le-Mega-Serena-realise-sa-premiere-traversee-_a131997.html
- TourMaG, achat du Stena Vision : https://www.tourmag.com/Corsica-Ferries-fait-l-acquisition-du-Stena-Vision_a129481.html
- Shipping Italy, achat du Mega Serena (21 novembre 2025) : https://www.shippingitaly.it/2025/11/21/ufficializzato-da-corsica-sardinia-ferries-lacquisto-del-traghetto-ribattezzato-mega-serena/
- Shipping Italy, Mega Express Five cédé (9 janvier 2026) : https://www.shippingitaly.it/2026/01/09/futuro-da-hotel-per-il-traghetto-mega-express-five-ceduto-da-corsica-ferries/
- Ferry Shipping News, mouvements de flotte (21 novembre 2025) : https://ferryshippingnews.com/vessels-in-out-for-corsica-ferries-fleet
- Ferry Shipping News, retour en service du Mega Serena : https://ferryshippingnews.com/tag/mega-serena/
- Shippax, changements de flotte (18 novembre 2025) : https://www.shippax.com/en/news/changes-may-be-underway-at-corsica-ferries.aspx
- Shippax, floatel Mega X : https://www.shippax.com/en/news/bridgemans-services-group-expands-global-fleet-with-the-addition-of-floatel-mega-x-.aspx
- Informare, cession par la famille Lota (mai 2017) : https://www.informare.it/news/gennews/2017/20170520-famiglia-Lota-cede-controllo-Corsica-S-Ferries-Pierre-Mattei-top-manageruk.asp
- L'Écho touristique, attribution de la DSP : https://www.lechotouristique.com/article/ferry-vers-la-corse-corsica-linea-et-la-meridionale-remportent-le-marche
- CruiseMapper (cabines, source tierce) : https://www.cruisemapper.com/ships/Mega-Regina-ferry-1906 et https://www.cruisemapper.com/ships/Pascal-Lota-ferry-1965

Sources demandées mais non consultées : corsica-ferries.fr (erreur 403 aux outils automatiques), ferry-site.dk et hhvferry (non trouvés par la recherche pour ces navires), Mer et Marine (rien de plus récent trouvé que les sources ci-dessus).
