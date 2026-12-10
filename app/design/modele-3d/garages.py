"""Garages des ponts 3 et 5 (et véhicules du pont 6), pour construire_navire.py.

ATTENTION, RECONSTRUCTION : le plan général fourni (feuilles 1/3 et 2/3) ne contient pas les ponts 1 à 5.
- altitudes des ponts 3 et 5 : vue longitudinale du GA ;
- contour : forme de coque du modèle à cette altitude ;
- découpage en zones (poisson, étoile de mer, hippocampe ; lettres A à F) : relevé sur l'app de bord, approximatif
  (design/plan-navire/navire-mse.json) ;
- cages d'escalier et d'ascenseur : prolongement vers le bas de celles relevées sur le pont 6 (GA), sinon positions
  de l'app ;
- files de stationnement et véhicules : ILLUSTRATIFS (largeurs de file usuelles, remplissage aléatoire reproductible).
Chaque objet porte la propriété « fiabilite » pour que la visionneuse puisse le signaler.
"""
import json, math, random
from pathlib import Path

import bpy
import interieur
from interieur import Maille, poser

ICI = Path(__file__).resolve().parent

# zones relevées sur l'app (en mètres, converties depuis navire-mse.json : 1750 unités = x −10,3 → 143,5 m)
ZONES = {
    6: [(15.6, 58.3, "poisson", "EF"), (58.3, 96.8, "etoile", "CD"), (96.8, 122.0, "hippocampe", "AB")],
    5: [(-1.0, 52.5, "poisson", "EF"), (52.5, 92.5, "etoile", "CD"), (92.5, 139.3, "hippocampe", "AB")],
    3: [(-4.1, 36.5, "poisson", "EF"), (36.5, 92.5, "etoile", "CD"), (92.5, 148.7, "hippocampe", "AB")],
}
COULEUR_ZONE = {"poisson": "peinture_verte", "etoile": "peinture_rouge", "hippocampe": "peinture_bleue"}
NOM_SYMBOLE = {"poisson": "Poisson", "etoile": "Étoile de mer", "hippocampe": "Hippocampe"}
U_M = (143.5 - -10.3) / 1750


def cages_verticales():
    """Cages d'escalier et d'ascenseur qui descendent jusqu'aux garages : relevées sur le pont 6 (lecture du GA),
    sinon positions de l'app (x seulement, y supposé dans l'axe)."""
    f = ICI / "donnees" / "semantique-pont-6.json"
    cages = []
    if f.exists():
        sem = json.loads(f.read_text())
        for e in sem.get("equipements", []):
            if e["type"] in ("escalier", "ascenseur", "monte_charge"):
                x0, x1 = sorted((e["x0"], e["x1"])); y0, y1 = sorted((e["y0"], e["y1"]))
                cages.append({"type": "escalier" if e["type"] == "escalier" else "ascenseur", "x0": x0, "x1": x1, "y0": y0, "y1": y1,
                              "orientation": e.get("orientation", ""), "source": "GA pont 6, prolongé vers le bas"})
    if not cages:
        app = json.loads((ICI.parent / "plan-navire" / "navire-mse.json").read_text())
        for s in app["escaliers"]:
            x = -10.3 + s["x"] * U_M
            cages.append({"type": "escalier", "x0": x - 3.0, "x1": x + 3.0, "y0": -1.6, "y1": 1.6, "orientation": "vers_avant",
                          "source": "app de bord, approx."})
        for s in app["ascenseurs"]:
            x = -10.3 + s["x"] * U_M
            cages.append({"type": "ascenseur", "x0": x - 1.1, "x1": x + 1.1, "y0": -1.1, "y1": 1.1, "orientation": "",
                          "source": "app de bord, approx."})
    return cages


def _bloque(x0, x1, y0, y1, boites, marge=0.4):
    return any(x0 < b[1] + marge and x1 > b[0] - marge and y0 < b[3] + marge and y1 > b[2] - marge for b in boites)


def stationner(p, z0, pivot, colls, demi_largeur, x_min, x_max, boites, largeur_file, types, graine, exclure_y=None):
    """Remplit des files longitudinales de véhicules (ILLUSTRATIF)."""
    rng = random.Random(graine)
    parent = bpy.data.objects.new(f"Vehicules_pont_{p}", None)
    colls["Vehicules"].objects.link(parent)
    parent.parent = pivot
    parent["fiabilite"] = "illustratif : remplissage aléatoire, pas un plan de chargement"
    B = max(demi_largeur(x, z0 + 0.5) for x in range(int(x_min), int(x_max), 4))
    n_files = int((2 * B - 1.2) // largeur_file)
    y_depart = -n_files * largeur_file / 2 + largeur_file / 2
    nb = 0
    for k in range(n_files):
        yc = y_depart + k * largeur_file
        if exclure_y and exclure_y[0] < yc < exclure_y[1]:
            continue
        x = x_min + rng.uniform(0.3, 2.0)
        while x < x_max:
            nom, L, l, h = rng.choices(types, weights=[t[4] for t in types])[0][:4]
            if x + L > x_max:
                break
            ok = all(abs(yc) + l / 2 + 0.35 < demi_largeur(xx, z0 + 0.6) for xx in (x, x + L))
            if ok and not _bloque(x, x + L, yc - l / 2, yc + l / 2, boites) and rng.random() < 0.55:
                sens = 90.0 if rng.random() < 0.92 else -90.0      # avant du véhicule vers l'avant du navire (sortie par l'étrave)
                o = poser(nom, {"largeur": l, "profondeur": L}, x + L / 2, yc, z0 + 0.005, sens, colls["Vehicules"], parent,
                          {"pont": p, "fiabilite": "illustratif"}, nom_objet=f"{nom}_{p}_{nb:03d}")
                o["couleur_aleatoire"] = True
                nb += 1
            x += L + rng.uniform(0.45, 0.9)
    return nb


def construire_garage(p, z0, z_haut, pivot, colls, contour_coque, demi_largeur):
    """Pont garage reconstruit (3 ou 5) : dalle, zones colorées, files, cages verticales, véhicules."""
    fiab = "reconstruit : pont absent du plan fourni (feuille 3/3 manquante)"
    contour = contour_coque(z0)
    hauteur = z_haut - z0 - 0.3
    m = Maille()
    m.prisme(contour, z0 - 0.3, z0 - 0.002, "peinture_grise", "sol_garage")
    m.objet(f"Dalle_pont_{p}", colls["Ponts"], pivot, {"pont": p, "fiabilite": fiab})

    # bandes de couleur des zones le long du bordé, au sol et sur la paroi (repérage du véhicule)
    bandes = Maille()
    marquage = Maille()
    for x0, x1, symbole, lettres in ZONES[p]:
        mat = COULEUR_ZONE[symbole]
        for cote, lettre in ((1, lettres[0]), (-1, lettres[1])):
            pas = 1.0
            xs = [x0 + k * pas for k in range(int((x1 - x0) / pas) + 1)]
            for xa, xb in zip(xs, xs[1:]):
                ya, yb = cote * (demi_largeur(xa, z0 + 1.0) - 0.05), cote * (demi_largeur(xb, z0 + 1.0) - 0.05)
                if abs(ya) < 1.5 or abs(yb) < 1.5:
                    continue
                bandes.segment((xa, ya), (xb, yb), 0.03, z0 + 1.4, z0 + 2.2, mat)          # bandeau peint sur la paroi
                ya2, yb2 = ya - cote * 0.5, yb - cote * 0.5
                bandes.plat([(xa, ya), (xb, yb), (xb, yb2), (xa, ya2)], z0 + 0.004, mat)  # liseré au sol
            e = bpy.data.objects.new(f"Zone_garage_{p}{lettre}", None)
            e.empty_display_type = "CUBE"; e.empty_display_size = 0.5
            colls["Salles"].objects.link(e)
            e.parent = pivot
            e.location = ((x0 + x1) / 2, cote * demi_largeur((x0 + x1) / 2, z0) * 0.5, z0 + 1.6)
            e["nom"] = f"Garage {p}{lettre} — {NOM_SYMBOLE[symbole]}"
            e["type"] = "garage"; e["pont"] = p; e["zone"] = f"{p}{lettre}"; e["symbole"] = symbole
            e["emprise"] = [x0, 0.0 if cote > 0 else -demi_largeur((x0 + x1) / 2, z0), x1, demi_largeur((x0 + x1) / 2, z0) if cote > 0 else 0.0]
            e["fiabilite"] = "zones relevées sur l'app de bord, approximatives"
    bandes.objet(f"Zones_garage_pont_{p}", colls["Garages"], pivot, {"pont": p, "fiabilite": "app de bord, approx."})

    # cages verticales (escaliers, ascenseurs) avec leur encaissement
    cages = cages_verticales()
    boites = []
    enc = Maille()
    for c in cages:
        x0, x1, y0, y1 = c["x0"] - 0.25, c["x1"] + 0.25, c["y0"] - 0.25, c["y1"] + 0.25
        if not all(abs(y) < demi_largeur(x, z0 + 0.5) - 0.3 for x in (x0, x1) for y in (y0, y1)):
            continue
        boites.append((x0, x1, y0, y1))
        for a, b in (((x0, y0), (x1, y0)), ((x1, y0), (x1, y1)), ((x1, y1), (x0, y1)), ((x0, y1), (x0, y0))):
            enc.segment(a, b, 0.2, z0, z0 + hauteur, "peinture_blanche", prolonge=0.1)
        cx, cy = (c["x0"] + c["x1"]) / 2, (c["y0"] + c["y1"]) / 2
        lx, ly = c["x1"] - c["x0"], c["y1"] - c["y0"]
        if c["type"] == "escalier":
            monte = interieur.ORIENT.get(c["orientation"], 90.0 if lx >= ly else 180.0)
            long_ = lx if abs(math.sin(math.radians(monte))) > 0.5 else ly
            large = ly if abs(math.sin(math.radians(monte))) > 0.5 else lx
            poser("escalier_deux_volees", {"largeur": round(min(max(large, 1.2), 6.0), 2), "profondeur": round(min(max(long_, 2.0), 12.0), 2),
                                           "hauteur": round(z_haut - z0, 2)},
                  cx, cy, z0, monte + 180.0, colls["Equipements_ponts"], pivot, {"pont": p, "type": "escalier", "fiabilite": c["source"]})
        else:
            poser("ascenseur", {"largeur": round(min(max(lx, 1.2), 3.0), 2), "profondeur": round(min(max(ly, 1.2), 3.0), 2),
                                "hauteur": round(z_haut - z0, 2)},
                  cx, cy, z0, 0.0, colls["Equipements_ponts"], pivot, {"pont": p, "type": "ascenseur", "fiabilite": c["source"]})
        # porte de la cage côté garage (repère pour l'itinéraire voiture → cabine)
        porte = bpy.data.objects.new(f"Acces_{c['type']}_{p}_{len(boites)}", None)
        porte.empty_display_type = "SINGLE_ARROW"
        colls["Salles"].objects.link(porte); porte.parent = pivot
        porte.location = (cx, cy, z0 + 1.0)
        porte["nom"] = ("Escalier" if c["type"] == "escalier" else "Ascenseur") + f" — pont {p}"
        porte["type"] = c["type"]; porte["pont"] = p; porte["fiabilite"] = c["source"]
    enc.objet(f"Encaissements_pont_{p}", colls["Cloisons"], pivot, {"pont": p, "fiabilite": fiab})

    # files de stationnement (marquage au sol) : 3,1 m (poids lourds) au pont 3, 2,5 m (voitures) au pont 5
    largeur_file = 3.1 if p == 3 else 2.5
    xs_min = min(z[0] for z in ZONES[p]) + 1.0
    xs_max = max(z[1] for z in ZONES[p]) - 1.0
    B = max(demi_largeur(x, z0 + 0.5) for x in range(int(xs_min), int(xs_max), 4))
    n_files = int((2 * B - 1.2) // largeur_file)
    y_depart = -n_files * largeur_file / 2
    for k in range(n_files + 1):
        y = y_depart + k * largeur_file
        x = xs_min
        while x < xs_max:
            xb = min(x + 3.0, xs_max)
            if all(abs(y) + 0.2 < demi_largeur(xx, z0 + 0.3) for xx in (x, xb)) and not _bloque(x, xb, y - 0.1, y + 0.1, boites, 0.2):
                marquage.plat([(x, y - 0.06), (xb, y - 0.06), (xb, y + 0.06), (x, y + 0.06)], z0 + 0.006,
                              "marquage_jaune" if abs(y) < 0.01 else "marquage_blanc")
            x += 4.0                                                     # trait de 3 m, vide de 1 m
    marquage.objet(f"Marquage_pont_{p}", colls["Garages"], pivot, {"pont": p, "fiabilite": "illustratif"})

    # véhicules (illustratifs)
    if p == 3:
        types = [("semi_remorque", 16.5, 2.55, 4.0, 3), ("camionnette", 5.4, 2.05, 2.6, 2), ("voiture", 4.5, 1.85, 1.5, 4)]
    else:
        types = [("voiture", 4.4, 1.82, 1.5, 8), ("camionnette", 5.2, 2.0, 2.5, 1)]
    n = stationner(p, z0, pivot, colls, demi_largeur, xs_min, xs_max, boites, largeur_file, types, graine=p)
    print(f"garage pont {p} : {len(boites)} cages, {n} véhicules (illustratifs)")
    return boites
