# Idées de l'équipe (brouillon du 10/12/2026)

> Repris du Google Doc de l'équipe. Le tri est une proposition, à valider ensemble.

## Ce qu'on sait de l'existant (infos des coaches)

- Aujourd'hui, l'enregistrement et le choix de cabine se font dans **l'application web**, sur des **plans SVG 2D** pont par pont (fichiers `MSE-DECK-*.svg` dans `docs/fournis/`, MSE = Mega Serena).
- Le CSV des plans n'est pas encore fourni.
- À bord, des **QR codes** sont posés sur le plan affiché à chaque pont, en général près des escaliers (« SCAN & GO » sur le panneau). Ils ouvrent l'application mobile actuelle.
- L'application mobile est en **React Native** (JavaScript). Notre web app y sera affichée dans une webview.

## Le projet

- Simplifier l'enregistrement.
- Choisir sa cabine : étages, types (hublot, double, PMR, animaux, serrure ouvrable avec l'app mobile).
- Se repérer à bord : QR codes, accès aux garages, points de vente.

## Idées en vrac, triées

| Idée | Tri proposé | Pourquoi |
|---|---|---|
| Recommandation de cabines selon les préférences (mal de mer, proximité de certains lieux) | **Cœur** | C'est le problème n°1 du défi : choisir « en connaissance de cause » |
| Mode PMR | **Cœur** | Cité dans le défi, itinéraire sans marches |
| Passager avec chien : localiser le chenil, la zone chien | **Cœur** | Cité dans le défi |
| Simple d'utilisation | **Cœur** | Barème : expérience utilisateur en 2e position |
| Mode hors ligne | **Cœur** | Barème : mobilité ; pas de réseau fiable à bord |
| Cacher les cabines déjà réservées | **Cœur** | Fourni par l'API mock (cabines disponibles) |
| Fiche d'identité pour chaque élément du plan (cabine, restaurant, service) | **Cœur** | Utile au choix et à l'orientation |
| Changer d'étage automatiquement grâce à l'altitude (baromètre) | **Démarqueur** | Faisable via l'app mobile hôte, voir la note sur le repérage |
| Dès l'enregistrement, arrivée sur la maquette du navire | **Démarqueur** | Relie le choix de cabine et l'orientation à bord |
| Indiquer par couleur les zones où il y a le plus de monde | Plus tard | Pas de donnée réelle de fréquentation |
| Mini agent IA par chat et à la voix pour la recommandation | Plus tard | Spectaculaire, mais pas dans le barème ; risque de démo |
| Montrer l'état de la mer prévu ([Open-Meteo Marine](https://open-meteo.com/en/docs/marine-weather-api)) | Plus tard | Coche « open data » (9e sur 10 au barème), à relier au mal de mer |
| Intranet du bateau avec le portail | Plus tard | Hors du défi |
| Prévenir ou non de sa présence à bord | Plus tard | Usage à préciser |
