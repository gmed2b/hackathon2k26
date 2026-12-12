# Les navires de la flotte (format cf-navire/1)

Un seul modèle par navire, d'où sortent le plan 2D, les plans SVG du check-in, le graphe de navigation, les paquets
hors ligne, les affiches QR et l'export IMDF. On ne redessine pas un plan à la main : on corrige le modèle, on
publie, le reste est recalculé par le back.

Le format (profil d'IMDF, ses deux écarts, la provenance obligatoire `cf.source`) et la façon dont un navire est rangé
sur disque sont décrits dans le [README racine, section 5](../../README.md#5-imdf-et-le-format-cf-navire1). Le schéma
complet : [schema/cf-navire-1.schema.json](schema/cf-navire-1.schema.json).

## Navires présents

| Code | Nom | Version publiée | D'où vient le modèle |
|---|---|---|---|
| `MSE` | Mega Serena | v3 | Plan général du chantier (Forship 26-000-001), lu par OCR et vectorisé dans `design/modele-3d/` ; numéros des SVG du check-in. 432 cabines (ponts 7, 8 et 11). Ponts 1, 2, 4 et 12 absents ; ponts 3 et 5 estimés |
| `FAC` | Fac (démonstration) | v5 | Relevé CAO des plans d'évacuation ([../data/fac/cao/](../data/fac/cao/README.md)), puis retouché dans l'atelier. Au R+1, la salle de cours joue la cabine 7213, la porte de l'escalier A la cabine 8014, et le garage 3A est devant l'ascenseur |

Les fichiers `sources/` du Mega Serena (plan général en PDF, SVG du check-in, relevés) sont des documents de Corsica
Ferries ou de Forship. Ils sont versionnés avec l'accord du mentor parce que le dépôt est privé, et doivent être retirés
avant toute publication.

## Le workflow

1. **Amorcer** un navire depuis ses documents, une seule fois : un importeur par navire
   (`back/app/navires/importeurs/mse.py`, `fac.py`) écrit `modele/`. **Le relancer écrase le brouillon**, y compris
   les retouches faites dans l'atelier.
2. **Corriger et compléter** dans l'atelier ([../atelier/](../atelier/README.md)) : espaces, portes, lieux, QR, catalogue.
3. **Contrôler** : schéma, références, géométrie, chevauchements, portes, espaces isolés, accès sans marche des
   cabines PMR. Une erreur bloque la publication.
4. **Publier** : une version immuable (`versions/vNNNN.json`), avec sa note et son auteur. L'API passagers (`/flotte`)
   sert la dernière.
5. **Mettre à jour la base des réservations** : `cd back && uv run python -m app.importation`, puis redémarrer l'API.
6. **Exploiter** : fermer un ascenseur ou une coursive depuis l'atelier. Les itinéraires l'évitent tout de suite,
   sans republier (`exploitation.json`, hors git).

Un navire jumeau (même plan) se crée dans l'atelier à partir d'un autre : on ne corrige que les différences.

## Commandes

```bash
cd back
uv run python -m app.navires.importeurs.fac        # amorcer la fac depuis son relevé (écrase le brouillon)
uv run python -m app.navires.importeurs.mse        # amorcer le Mega Serena (écrase le brouillon)
uv run pytest -q tests/test_navires.py             # contrôles, graphe, itinéraires, cycle de publication
```

L'importeur du Mega Serena lit aussi `design/modele-3d/donnees/`. La variable `MSE_PLAN_PDF` permet de lui donner le
PDF du plan général, qu'il copie dans `sources/` ; sans elle, l'import tourne quand même.

## Limites

- **Rien n'est vérifié sur place.** Tous les éléments des deux modèles portent `verifie: false`. Sur le Mega Serena,
  les positions viennent d'un OCR et d'une vectorisation du plan général, et une partie est interpolée ou estimée
  (ponts garage 3 et 5, zones de garage, une cinquantaine d'espaces). Sur la fac, l'échelle est estimée à ±6 %.
- **Les 34 QR du Mega Serena sont supposés** : ce sont des repères manuscrits relevés sur le scan du plan général
  (7A à 11F). Rien ne confirme que ce soient les QR « Scan & Go » du bord.
- **Les attributs des cabines sont fictifs** pour les deux navires (`catalogue.json`, `source: fictif`).
- **Le modèle publié de la fac n'est plus celui de l'importeur** : la v5 a été retouchée dans l'atelier (démo au R+1).
  Relancer `importeurs.fac` reviendrait à l'ancienne disposition (cabine 8014 au R+2, garage dans le hall du RDC).
- **Brouillon sans verrou** : deux personnes qui modifient le même brouillon en même temps s'écrasent (le dernier enregistrement gagne). Une version publiée, elle, n'est jamais écrasée (voir [back/README.md](../back/README.md#limites)).
