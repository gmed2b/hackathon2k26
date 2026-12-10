# back/

API et données (L3).

- **Stack** : Python + FastAPI, base SQLite, paquet JSON par navire pour le mode hors ligne. Options étudiées et raisons du choix : [CHOIX-TECHNIQUES.md](CHOIX-TECHNIQUES.md).
- **Contrat avec le front** : [../docs/contrat-api.md](../docs/contrat-api.md).
- **Données sources** : plans SVG du mentor dans `data/plans/` (fond du navire, ponts 7, 8 et 11 du Mega Serena).
- **Données réelles** : ce qu'on sait du Mega Serena par des sources publiques (panneau de bord, site officiel, presse, Wikipédia), sourcé élément par élément : [data/reel/](data/reel/README.md).
- **Données fictives** : ce qui manque est inventé, rangé dans `data/fictif/`, étiqueté et remplaçable domaine par domaine. Plan : [DONNEES-FICTIVES.md](DONNEES-FICTIVES.md).
