# /// script
# requires-python = ">=3.10"
# dependencies = ["trimesh>=4.0", "shapely>=2.0", "numpy>=1.24", "mapbox-earcut>=1.0"]
# ///
"""batiment-v2.json (cf-plan/2) → maquette 3D simple batiment-v2.glb (murs extrudés, sols par espace).

    uv run app/data/outils/plan_vers_glb.py

Un nœud glTF par espace, nommé par son id (sol de 5 cm posé à l'altitude du niveau, ou du
demi-niveau pour le couloir du R+2), un nœud « murs-<NIV> » par niveau (murs extrudés sur la
hauteur d'étage) et un nœud « escalier-<id> » par cage d'escalier. Repère glTF : X vers l'est,
Y vers le haut, Z vers le sud, centré sur le milieu du bâtiment (comme batiment.glb).
Hauteurs ESTIMÉES (voir batiment-v2.json, champ « hauteurs »).
"""
from __future__ import annotations

import json
from pathlib import Path

import numpy as np
import trimesh
from shapely.geometry import Polygon

ICI = Path(__file__).resolve().parent
FAC = ICI.parent / "fac"
HAUTEUR_DERNIER_ETAGE = 3.0  # m, estimée (le R+2 n'a pas d'étage au-dessus dans le relevé)
EPAISSEUR_SOL = 0.05

COULEURS = {  # RGBA
    "mur": (226, 224, 218, 255), "salle": (198, 214, 232, 255), "amphi": (232, 206, 170, 255),
    "couloir": (240, 240, 236, 255), "hall": (244, 236, 214, 255), "sanitaires": (200, 230, 222, 255),
    "escalier": (170, 186, 214, 255), "ascenseur": (220, 180, 220, 255), "palier": (236, 236, 236, 255),
    "local": (214, 214, 214, 255), "eas": (240, 226, 140, 255),
}


def prisme(contour, z0: float, h: float, centre, couleur) -> trimesh.Trimesh:
    m = trimesh.creation.extrude_polygon(Polygon(contour).buffer(0), h)
    cx, cy = centre
    # (x, y_plan, z) → glTF (x - cx, z + z0, y_plan - cy) ; trimesh réoriente les faces (déterminant négatif)
    T = np.array([[1, 0, 0, -cx], [0, 0, 1, z0], [0, 1, 0, -cy], [0, 0, 0, 1]], float)
    m.apply_transform(T)
    m.visual = trimesh.visual.TextureVisuals(material=trimesh.visual.material.PBRMaterial(
        baseColorFactor=couleur, metallicFactor=0.0, roughnessFactor=0.9))
    return m


def main() -> None:
    plan = json.loads((FAC.parent.parent / "navires" / "FAC" / "sources" / "batiment-v2.json").read_text())
    alt = {n["id"]: n["altitude"] for n in plan["niveaux"]}
    ordre = sorted(alt, key=alt.get)
    hauteur = {n: (alt[ordre[i + 1]] - alt[n] if i + 1 < len(ordre) else HAUTEUR_DERNIER_ETAGE)
               for i, n in enumerate(ordre)}
    xs = [p[0] for m in plan["murs"] for p in m["polygone"]]
    ys = [p[1] for m in plan["murs"] for p in m["polygone"]]
    centre = ((min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2)

    scene = trimesh.Scene()
    for e in plan["espaces"]:
        z0 = e.get("altitude", alt[e["niveau"]])
        m = prisme(e["polygone"], z0 - EPAISSEUR_SOL, EPAISSEUR_SOL, centre, COULEURS.get(e["type"], COULEURS["local"]))
        scene.add_geometry(m, node_name=e["id"], geom_name=e["id"])
    for niv in ordre:
        murs = [prisme(m["polygone"], alt[niv], hauteur[niv], centre, COULEURS["mur"])
                for m in plan["murs"] if m["niveau"] == niv]
        if murs:
            scene.add_geometry(trimesh.util.concatenate(murs), node_name=f"murs-{niv}", geom_name=f"murs-{niv}")
    for s in plan["escaliers"]:
        if s["exterieur"]:
            continue
        m = prisme(s["polygone"], alt[s["niveau"]], 0.02, centre, COULEURS["escalier"])
        scene.add_geometry(m, node_name=f"escalier-{s['id']}", geom_name=f"escalier-{s['id']}")
    scene.metadata["extras"] = {"source": plan["source"], "echelle": plan["echelle"], "hauteurs": plan["hauteurs"],
                                "centre_plan": [round(c, 3) for c in centre]}
    sortie = FAC / "batiment-v2.glb"
    sortie.write_bytes(scene.export(file_type="glb"))
    print(f"{sortie.relative_to(ICI.parent.parent)} : {len(scene.graph.nodes_geometry)} nœuds, "
          f"centre du plan {centre[0]:.2f}, {centre[1]:.2f} ; {sortie.stat().st_size // 1024} Ko")


if __name__ == "__main__":
    main()
