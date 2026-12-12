# Plan vectoriel du Mega Serena (document de travail)

Reconstruction du plan de l'onglet « À bord » de l'app officielle : profil du navire, puis les ponts 11, 10, 9, 8, 7, 6, 5 et 3. Ce n'est pas un document officiel de Corsica Ferries.

| Fichier | Contenu |
|---|---|
| `plan-navire-mse.svg` | Plan généré. Chaque cabine est un `<g data-cabine="8124" data-pont="8">`, chaque service un `<g data-service="bar" data-nom="…">`, chaque pont un `<g id="pont-8">` |
| `plan-navire-mse.vectorcraft`, `.pdf`, `.png` | Exports VectorCraft (fichier natif éditable, PDF, aperçu) |
| `navire-mse.json` | Base de données issue du plan : 432 cabines, services, garages, escaliers, ascenseurs, dans un repère commun |
| `extraire_cabines.py` | Lit `docs/fournis/MSE-DECK-{7,8,11}.svg` et écrit `cabines-brutes.json` |
| `generer_plan.py` | Écrit le SVG et le JSON |

Régénérer :

```bash
uv run --with svgelements python extraire_cabines.py && python3 generer_plan.py
```

## Fiabilité des données

- **Cabines des ponts 7, 8 et 11 : vraie géométrie**, reprise des SVG du check-in (218, 172 et 42 cabines).
- **Tout le reste a été relevé à l'œil** sur les captures de l'app : coque, services, garages, escaliers et ascenseurs. Dans le JSON, ces éléments portent `source: "capture app, approx."`.
- Les captures sont à la même échelle que les SVG (575 px pour 1750 unités).

## Questions restées sans réponse

1. **Pont 11.** Le SVG du check-in place les cabines 1151-1192 vers l'arrière, alors que l'app les montre au milieu du navire. Nous avons recalé le bloc sur l'app. Laquelle des deux sources a raison ?
2. **Cabines absentes des SVG.** L'app annonce les plages 8401-8466 et 7201-7254, mais les SVG commencent à 8423 et 7213. Les cabines 8401-8422 et 7201-7212 existent-elles, et pourquoi ne sont-elles pas sélectionnables ?
3. **Bâbord et tribord.** Nous supposons que le haut du plan correspond à bâbord.
4. **Cabines extérieures.** Nous supposons qu'une cabine contre le bordé a un hublot.

Les fichiers de `docs/fournis/` et les données qui en sont tirées sont versionnés (dépôt privé depuis le 11/12/2026 : versionnés avec l'accord du mentor, à retirer avant toute publication).
