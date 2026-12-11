"""Assemble la page de l'étude UX : modele.html + mesures.json -> index.html (données incluses dans la page).

Usage : python3 construire.py   (depuis ce dossier)
"""
import json
from pathlib import Path

ici = Path(__file__).parent
modele = (ici / 'modele.html').read_text(encoding='utf-8')
donnees = json.loads((ici / 'mesures.json').read_text(encoding='utf-8'))
bloc = json.dumps(donnees, ensure_ascii=False, separators=(',', ':')).replace('</', '<\\/')
assert modele.count('__DATA__') == 1, 'le modèle doit contenir un seul __DATA__'
(ici / 'index.html').write_text(modele.replace('__DATA__', bloc), encoding='utf-8')
print('index.html écrit')
