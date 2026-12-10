# Notes : vision de l'enregistrement (Mehdi, 10/12)

Le parcours
- tout part du mail de Corsica Ferries : « votre voyage dans 3 jours, faites votre enregistrement »
- clic → la web app s'ouvre avec le billet déjà chargé : nb de passagers, voiture ou pas, cabine ou pas, catégorie de cabine payée (hublot, sans hublot, luxe…), PMR, chien
- l'étape sert à choisir l'emplacement de sa cabine, comme le choix du siège en avion
- on ne montre que la catégorie payée (hublot → seulement les cabines hublot)

L'écran
- immersion 3D du navire dès l'arrivée, belle vue d'ensemble
- DA Corsica Ferries mais ultra moderne : UI flottante, panneaux un peu transparents
- propre, accessible, simple, vraie UI travaillée (chercher les règles de design à jour)
- bascule 3D / 2D, mode vue de dessus
- vue éclatée : le navire s'ouvre pont par pont, on met en avant les ponts qui ont des cabines
- travellings de caméra entre les ponts, tout est cliquable
- cabines cliquables et numérotées, catégories distinguées
- clic sur une cabine → grande modale avec vue panoramique de l'intérieur
- responsive mobile et web

Le petit agent (chat)
- recommande la meilleure cabine
- prévient de la météo et de l'état de la mer le jour de la traversée
- demande si on a le mal de mer → conseille l'arrière ou le centre, ça tangue moins que les côtés
- règles de conseil simples, écrites en dur

Données
- tout vient du back : numéros, catégories, disponibilités (contrat : GET /reservation/{id}/cabines)
- le modèle 3D ne porte que la géométrie et le numéro de cabine : la jointure se fait sur `numero`

Mobile
- même modèle, même vue éclatée dans la WebView
- se positionner dans le navire en 2D pour la vue AR, même repère en mètres que le modèle
