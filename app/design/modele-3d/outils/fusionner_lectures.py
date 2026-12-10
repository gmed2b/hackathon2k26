"""Fusionne les lectures du plan faites tuile par tuile (salles, mobilier, équipements, repères) en un fichier
donnees/semantique-pont-N.json par pont, sans relecture humaine ni agent.

    python3 outils/fusionner_lectures.py <journal.jsonl du workflow de lecture>

Les tuiles de 30 m se recouvrent de 4 m : un même élément peut être lu deux fois. Règles de fusion :
- salle : même nom (ou même type) et centres à moins de 2 m → une seule, emprise réunie ;
- zone de mobilier : même genre et emprises qui se chevauchent → réunies ;
- équipement : même type et centres à moins de 1,5 m → on garde la plus grande emprise ;
- repère manuscrit : même code → le premier.
Les numéros de salle « S… » lus sur les cartes de contrôle viennent d'une vectorisation antérieure : ils sont
remis à null (le constructeur retrouve la salle par le point repère).
"""
import json, sys, re
from pathlib import Path

ICI = Path(__file__).resolve().parent.parent
X0 = [-14, 12, 38, 64, 90, 116, 142]


def boite(e):
    x0, x1 = sorted((e["x0"], e["x1"])); y0, y1 = sorted((e["y0"], e["y1"]))
    return x0, y0, x1, y1


def chevauche(a, b, marge=0.0):
    return a[0] < b[2] + marge and b[0] < a[2] + marge and a[1] < b[3] + marge and b[1] < a[3] + marge


def reunir(e, f):
    a, b = boite(e), boite(f)
    e["x0"], e["y0"], e["x1"], e["y1"] = min(a[0], b[0]), min(a[1], b[1]), max(a[2], b[2]), max(a[3], b[3])


def centre(e):
    x0, y0, x1, y1 = boite(e)
    return (x0 + x1) / 2, (y0 + y1) / 2


def proche(a, b, d):
    (xa, ya), (xb, yb) = a, b
    return (xa - xb) ** 2 + (ya - yb) ** 2 < d * d


lectures = {}
etiquettes = {}
for ligne in open(sys.argv[1]):
    try:
        e = json.loads(ligne)
    except ValueError:
        continue
    if e.get("type") == "started":
        etiquettes[e.get("key")] = e.get("label", "")
    elif e.get("type") == "result" and isinstance(e.get("result"), dict):
        m = re.match(r"lire:pont(\d+)-t(\d+)", etiquettes.get(e["key"], ""))
        if m:
            lectures.setdefault(int(m.group(1)), {})[int(m.group(2))] = e["result"]

for p, tuiles in sorted(lectures.items()):
    salles, mobilier, equipements, reperes = [], [], [], {}
    for k in sorted(tuiles):
        t = tuiles[k]
        for s in t.get("salles", []):
            s = dict(s, region=None)
            c = (s["x"], s["y"])
            double = next((o for o in salles if (o["nom"] == s["nom"] or (o["type"] == s["type"] and not o["type"].startswith("cabine")))
                           and proche((o["x"], o["y"]), c, 2.0)), None)
            if double:
                reunir(double, s)
            elif not (s["nom"].startswith("Cabine ") and any(o["nom"] == s["nom"] for o in salles)):
                salles.append(s)
        for z in t.get("mobilier", []):
            z = dict(z)
            double = next((o for o in mobilier if o["genre"] == z["genre"] and chevauche(boite(o), boite(z), 0.3)), None)
            if double:
                reunir(double, z)
            else:
                mobilier.append(z)
        for q in t.get("equipements", []):
            q = dict(q)
            double = next((o for o in equipements if o["type"] == q["type"] and proche(centre(o), centre(q), 1.5)), None)
            if double:
                a, b = boite(double), boite(q)
                if (b[2] - b[0]) * (b[3] - b[1]) > (a[2] - a[0]) * (a[3] - a[1]):
                    double.update(q)
            else:
                equipements.append(q)
        for r in t.get("reperes_manuscrits", []):
            reperes.setdefault(r["code"], r)
    manquantes = [k for k in range(7) if k not in tuiles]
    remarque = "Fusion automatique des lectures par tuiles (outils/fusionner_lectures.py), sans relecture."
    if manquantes:
        bandes = ", ".join(f"x {X0[k]} à {X0[k] + 30} m" for k in manquantes)
        remarque += f" Tuiles non lues : {bandes}."
    sortie = ICI / "donnees" / f"semantique-pont-{p}.json"
    sortie.write_text(json.dumps({"pont": p, "salles": salles, "mobilier": mobilier, "equipements": equipements,
                                  "reperes_manuscrits": list(reperes.values()), "remarques": remarque},
                                 ensure_ascii=False, indent=1))
    print(f"pont {p} : {len(tuiles)} tuiles, {len(salles)} salles, {len(mobilier)} zones de mobilier, "
          f"{len(equipements)} équipements, {len(reperes)} repères → {sortie.name}")
