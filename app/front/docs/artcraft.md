# Lien avec ArtCraft (maquettes)

Les maquettes du projet (`app/design/maquettes/generer_maquettes.py`) sont des fichiers Craft
(`.figcraft`, `.vectorcraft`). ArtCraft Launcher installe les applications Craft et fournit un
serveur MCP qui permet à Claude Code de les piloter : ouvrir une maquette, lire un écran,
l'exporter en PNG pour le comparer au front.

## Mise en place (une fois par machine)

1. Lancer **ArtCraft Launcher** depuis `/Applications` (pas depuis l'image disque montée).
2. Installer l'application Craft qui ouvre les maquettes.
3. Réglages › **AI agents** › cocher **Let AI agents use Craft apps**. Tant que cette case est
   décochée, le serveur répond « AI agents are turned off for the Craft apps ».
4. Déclarer le serveur dans Claude Code pour ce projet, portée locale (le chemin est propre au Mac,
   il ne va pas dans le dépôt) :

   ```bash
   claude mcp add artcraft --scope local -- "/Applications/ArtCraft Launcher.app/Contents/MacOS/craft-ai-mcp" --stdio
   ```

   Dans l'application de bureau, la même entrée se trouve dans `~/.claude.json`, sous
   `projects["…/hackathon2k26"].mcpServers.artcraft`.
5. Ouvrir une nouvelle session Claude Code : les outils `craft_list_apps`, `craft_find_tools`,
   `craft_describe_tool` et `craft_call_tool` sont alors disponibles.

## Ce que le front reprend des maquettes

Écrans W01 à W09 de la page « Enregistrement web », **sans le tunnel de réservation** : la
réservation est déjà faite et payée sur le site, le module ne sert qu'à choisir sa cabine et à la
voir en photos. Les étapes Votre réservation, Vérification, Installations, Prestations, Paiement et
Confirmation des maquettes ne sont donc pas reproduites, pas plus que les prix.
