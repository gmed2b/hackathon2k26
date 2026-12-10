# Synthèse des besoins utilisateurs

> Sources : cahier des charges du hackathon (« Le navire interactif »), vidéo du parcours de choix de cabine actuel (22 s, écran GWT), photos des panneaux « Vous êtes ici » des ponts 9 et 10, plans SVG et exemple d'API. **Aucune enquête utilisateur n'a été menée** : les besoins ci-dessous sont déduits de ces sources et doivent être confirmés auprès de passagers et des équipes Corsica Ferries.

## Le problème (cahier des charges)

1. **Au check-in**, le passager choisit sa cabine sur un plan 2D, pont par pont, « sans vraiment se représenter où elle se situe dans le navire (près des escaliers ? loin du bruit ? proche du restaurant ?) ».
2. **Une fois à bord**, il a du mal à s'orienter pour trouver sa cabine, les boutiques et restaurants, la zone réservée aux chiens et les différents services.

Contraintes : intégration dans le moteur GWT **sans le reconstruire**, disponibilités et réservations gérées par les systèmes actuels (API simulée pour le hackathon), accès depuis le téléphone et affichage dans l'application existante via WebView.

## Parcours actuel observé (vidéo)

Étape « Installations » du check-in : plan vertical d'**un tiers de pont** à la fois (sélecteur Avant / Centre / Arrière et pictogramme du pont à gauche), cabines vertes (disponibles), grises (indisponibles), jaune (sélectionnée), récapitulatif de la traversée et du prix à droite, boutons « Étape précédente » / « Étape suivante » (ce dernier grisé tant que la sélection est incomplète).

| Point de friction | Conséquence | Réponse du module |
|---|---|---|
| Un tiers de pont visible, pas de vue d'ensemble | On ne sait pas où l'on est dans le navire | Pont entier, cadrage de lecture + mini-carte ; vue 3D des ponts empilés |
| États portés par la couleur seule | Difficile pour les daltoniens, ambigu au soleil | Couleur + motif + pictogramme + libellé vocal |
| Aucun repère (escaliers, restaurants, bruit) | Choix « à l'aveugle » | Assistant : critères justifiés, et ce qui ne peut pas être évalué est dit (calme, ascenseurs) |
| Aucune aide pour les besoins particuliers | Animal, PMR, famille découvrent après coup | Filtres et alertes issus des données de la réservation |
| Rien pour l'après-réservation | Le plan du check-in n'aide pas à bord | « Me repérer à bord » à partir de la cabine choisie, QR des panneaux |

## Profils de passagers (cités par le cahier des charges)

| Profil | Besoins | Ce que le module apporte | Limites actuelles (données) |
|---|---|---|---|
| **Famille** | Cabines assez grandes, proches les unes des autres | Capacité vs nombre de passagers, critère « cabines proches » (distance sur le plan) | — |
| **Passager avec un chien** | Cabine acceptant les animaux, accès à l'espace animaux | Filtre, critère bloquant, alerte si aucune cabine choisie n'accepte l'animal ; espaces « Pet Toilet » des ponts 7 et 10 dans l'annuaire | Emplacement précis des espaces animaux non fourni |
| **Personne à mobilité réduite** | Cabine accessible, trajet sans marche, toilettes adaptées | Filtre et critère bloquant (`accessiblePMR`), toilettes accessibles signalées (ponts 7, 9, 10), mode PMR du repérage | Ascenseurs et accessibilité des passages absents des données : **aucun trajet n'est présenté comme accessible** |
| **Premier voyage / touriste** | Comprendre le navire, trouver les services | Exploration par pont, annuaire de la signalétique, vue 3D | Emplacement des services sur le pont non fourni |
| **Passager à bord (téléphone)** | Se repérer vite, hors réseau | QR des panneaux, indications factuelles, fonctionnement hors connexion | Pas d'itinéraire tant que le graphe de circulation manque |

## Besoins transverses

- **Confiance** : ne jamais afficher une information inventée (emplacement, accessibilité, confirmation). Tout ce qui est simulé est étiqueté.
- **Continuité avec le site** : mêmes couleurs, typographie, boutons et ton que corsica-ferries.fr (voir `design-audit.md`).
- **Mobile d'abord** : cibles tactiles ≥ 44 px, panneau du bas, barre de validation fixe, lisible en plein soleil (contrastes AA).
- **Sécurité** : le module ne remplace pas les consignes de sécurité et d'évacuation.

## Priorités retenues (démarche « Comprendre, Imaginer, Prototyper »)

1. **Choisir sa cabine en connaissance de cause** (parcours le plus fréquent, au check-in) — réalisé de bout en bout.
2. **Visualiser le navire** (2D lisible d'abord ; la 3D aide à comprendre l'empilement des ponts) — réalisé ; le cahier des charges précise que le rendu graphique n'est pas évalué en soi, d'où la priorité donnée à la lisibilité et à l'intégration.
3. **Se repérer à bord** — réalisé sans itinéraire, faute de graphe de circulation ; l'algorithme est prêt et testé.
4. **Serrure connectée (Salto)** — information affichée uniquement ; aucune ouverture n'est tentée.

## À valider avec de vrais passagers

Compréhension de la vue 3D par rapport au plan 2D, utilité de l'assistant, vocabulaire (« proposée », « non proposée »), repères « gauche/droite en regardant vers la proue » plutôt que bâbord/tribord, usage réel des QR à bord.
