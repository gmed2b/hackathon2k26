"""Génère la maquette 3D du bâtiment dans Blender, à partir de batiment.json.

Même principe que pour un navire : la 3D se déduit des données (cf-plan/1),
on ne la modélise pas à la main.

Sorties :
  ../fac/batiment.glb             maquette à l'échelle réelle (Three.js, visionneuses glTF)
  ../fac/batiment.blend           scène Blender (vue éclatée, pour retoucher les rendus)
  ../fac/rendu-isometrique.png    vue isométrique éclatée avec un itinéraire « garage → cabine »

Lancer (Blender en arrière-plan, sans interface) :
  /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup -P blender_fac.py
"""

from __future__ import annotations

import heapq
import json
import math
from pathlib import Path

import bmesh
import bpy
from mathutils import Vector

ICI = Path(__file__).resolve().parent
FAC = ICI.parent / "fac"
PLAN = json.loads((FAC / "batiment.json").read_text(encoding="utf-8"))

ECART_ECLATE = 15.0         # m entre deux étages dans la vue éclatée
HAUTEUR_MUR = 1.1           # murs bas : vue « maison de poupée »
EPAISSEUR_MUR = 0.14
EPAISSEUR_DALLE = 0.25
DEPART, ARRIVEE = "rdc-entree", "r1-salle-conseil"

TEINTES = {
    "salle": "#FFFFFF", "amphi": "#F3F4FA", "hall": "#FFFBD6", "couloir": "#E9ECF5",
    "sanitaires": "#E3F2F8", "escalier": "#252B6A", "ascenseur": "#252B6A",
}


def rgb(hexa: str, alpha: float = 1.0):
    h = hexa.lstrip("#")
    srgb = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    lin = [c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in srgb]
    return (*lin, alpha)


_materiaux: dict[str, bpy.types.Material] = {}


def materiau(nom: str, hexa: str, emission: float = 0.0, rugosite: float = 0.6):
    if nom in _materiaux:
        return _materiaux[nom]
    m = bpy.data.materials.new(nom)
    m.use_nodes = True
    bsdf = m.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = rgb(hexa)
    bsdf.inputs["Roughness"].default_value = rugosite
    if emission:
        bsdf.inputs["Emission Color"].default_value = rgb(hexa)
        bsdf.inputs["Emission Strength"].default_value = emission
    m.diffuse_color = rgb(hexa)
    _materiaux[nom] = m
    return m


def vers_blender(x: float, y: float, z: float, centre) -> Vector:
    """cf-plan : x vers l'est, y vers le sud. Blender : X est, Y nord, Z haut."""
    return Vector((x - centre[0], -(y - centre[1]), z))


def prisme(bm, contour, z0, z1):
    """Extrude un contour 2D (liste de Vector, z ignoré) entre z0 et z1."""
    bas = [bm.verts.new((p.x, p.y, z0)) for p in contour]
    face = bm.faces.new(bas)
    if face.normal.z > 0:
        face.normal_flip()
    ext = bmesh.ops.extrude_face_region(bm, geom=[face])
    nouveaux = [g for g in ext["geom"] if isinstance(g, bmesh.types.BMVert)]
    bmesh.ops.translate(bm, verts=nouveaux, vec=(0, 0, z1 - z0))


def mur(bm, a: Vector, b: Vector, z0, z1, ep=EPAISSEUR_MUR):
    d = (b - a)
    d.z = 0
    if d.length < 1e-3:
        return
    n = Vector((-d.y, d.x, 0)).normalized() * (ep / 2)
    prolong = d.normalized() * (ep / 2)
    a2, b2 = a - prolong, b + prolong
    prisme(bm, [a2 + n, b2 + n, b2 - n, a2 - n], z0, z1)


def objet(nom: str, bm, mat, collection):
    me = bpy.data.meshes.new(nom)
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(nom, me)
    ob.data.materials.append(mat)
    collection.objects.link(ob)
    return ob


def plus_court_chemin(depart: str, arrivee: str) -> list[str]:
    voisins: dict[str, list[tuple[str, float]]] = {}
    for l in PLAN["liaisons"]:
        voisins.setdefault(l["de"], []).append((l["a"], l["longueur"]))
        voisins.setdefault(l["a"], []).append((l["de"], l["longueur"]))
    dist, prec, file = {depart: 0.0}, {}, [(0.0, depart)]
    while file:
        d, n = heapq.heappop(file)
        if n == arrivee:
            break
        if d > dist.get(n, math.inf):
            continue
        for v, w in voisins.get(n, []):
            if d + w < dist.get(v, math.inf):
                dist[v], prec[v] = d + w, n
                heapq.heappush(file, (d + w, v))
    chemin = [arrivee]
    while chemin[-1] != depart:
        chemin.append(prec[chemin[-1]])
    return chemin[::-1]


def vider_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    _materiaux.clear()


def construire(ecart: float | None, avec_itineraire: bool):
    """ecart=None : altitudes réelles ; sinon vue éclatée."""
    niveaux = {n["id"]: n for n in PLAN["niveaux"]}
    alt = {nid: (n["altitude"] if ecart is None else n["ordre"] * ecart) for nid, n in niveaux.items()}
    xs = [p[0] for e in PLAN["espaces"] for p in e["polygone"]]
    ys = [p[1] for e in PLAN["espaces"] for p in e["polygone"]]
    centre = ((min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2)

    racine = bpy.data.collections.new(PLAN["id"])
    bpy.context.scene.collection.children.link(racine)
    mat_mur = materiau("mur", "#C9CDE0")
    for nid, niv in niveaux.items():
        col = bpy.data.collections.new(f"niveau-{nid}")
        racine.children.link(col)
        z = alt[nid]
        esp = [e for e in PLAN["espaces"] if e["niveau"] == nid]
        # Dalles : une par type, légèrement décalées pour que escaliers et ascenseur passent dessus
        for typ in sorted({e["type"] for e in esp}):
            bm = bmesh.new()
            dz = 0.02 if typ in ("escalier", "ascenseur") else 0.0
            for e in esp:
                if e["type"] == typ:
                    contour = [vers_blender(x, y, 0, centre) for x, y in e["polygone"]]
                    prisme(bm, contour, z - EPAISSEUR_DALLE, z + dz)
            objet(f"{nid}-sol-{typ}", bm, materiau(f"sol-{typ}", TEINTES.get(typ, "#FFFFFF")), col)
        # Murs : contour de chaque pièce fermée (les couloirs et le hall restent ouverts)
        bm = bmesh.new()
        for e in esp:
            if e["type"] in ("couloir", "hall", "escalier"):
                continue
            pts = [vers_blender(x, y, 0, centre) for x, y in e["polygone"]]
            for a, b in zip(pts, pts[1:] + pts[:1]):
                mur(bm, a, b, z, z + HAUTEUR_MUR)
        objet(f"{nid}-murs", bm, mat_mur, col)
        # Escaliers : marches stylisées
        for e in esp:
            if e["type"] != "escalier":
                continue
            bm = bmesh.new()
            pts = [vers_blender(x, y, 0, centre) for x, y in e["polygone"]]
            x0, x1 = min(p.x for p in pts), max(p.x for p in pts)
            y0, y1 = min(p.y for p in pts), max(p.y for p in pts)
            marches = 8
            for i in range(marches):
                ya, yb = y0 + (y1 - y0) * i / marches, y0 + (y1 - y0) * (i + 1) / marches
                prisme(bm, [Vector((x0 + .1, ya, 0)), Vector((x1 - .1, ya, 0)),
                            Vector((x1 - .1, yb, 0)), Vector((x0 + .1, yb, 0))], z, z + 0.08 * (i + 1))
            objet(f"{e['id']}-marches", bm, materiau("escalier", "#FFED00"), col)
        # Étiquette du niveau
        if ecart is not None:
            txt = bpy.data.curves.new(f"etiquette-{nid}", "FONT")
            txt.body = {"RDC": "RDC", "R1": "R+1", "R2": "R+2"}.get(nid, nid)
            txt.size = 2.6
            txt.extrude = 0.08
            ob = bpy.data.objects.new(f"etiquette-{nid}", txt)
            ob.location = vers_blender(min(xs) - 9, max(ys) + 2, z + 0.2, centre)
            ob.rotation_euler = (math.radians(90), 0, math.radians(45))
            ob.data.materials.append(materiau("texte", "#252B6A"))
            col.objects.link(ob)

    # Ascenseur : une colonne continue à l'échelle réelle, un bloc par étage en vue éclatée
    bm = bmesh.new()
    for e in (e for e in PLAN["espaces"] if e["type"] == "ascenseur"):
        c = sum((vers_blender(x, y, 0, centre) for x, y in e["polygone"]), Vector()) / len(e["polygone"])
        contour = [c + (vers_blender(x, y, 0, centre) - c) * 0.8 for x, y in e["polygone"]]
        z = alt[e["niveau"]]
        haut = (z + HAUTEUR_MUR + 1.2) if ecart is not None else (max(alt.values()) + HAUTEUR_MUR + 0.6)
        if ecart is None and z > 0:
            continue
        prisme(bm, contour, z, haut)
    objet("ascenseur", bm, materiau("ascenseur", "#252B6A", rugosite=0.35), racine)

    # QR codes : petits cubes posés aux paliers
    index = {n["id"]: n for n in PLAN["noeuds"]}
    bm = bmesh.new()
    for r in PLAN["reperes"]:
        n = index[r["noeud"]]
        c = vers_blender(n["x"], n["y"], alt[n["niveau"]], centre)
        prisme(bm, [c + Vector((-.35, -.35, 0)), c + Vector((.35, -.35, 0)),
                    c + Vector((.35, .35, 0)), c + Vector((-.35, .35, 0))], c.z + 0.02, c.z + 0.5)
    objet("reperes-qr", bm, materiau("qr", "#111111"), racine)

    if avec_itineraire:
        chemin = plus_court_chemin(DEPART, ARRIVEE)
        courbe = bpy.data.curves.new("itineraire", "CURVE")
        courbe.dimensions = "3D"
        courbe.bevel_depth = 0.28
        courbe.bevel_resolution = 4
        sp = courbe.splines.new("POLY")
        sp.points.add(len(chemin) - 1)
        for p, nid in zip(sp.points, chemin):
            n = index[nid]
            v = vers_blender(n["x"], n["y"], alt[n["niveau"]] + 0.45, centre)
            p.co = (v.x, v.y, v.z, 1)
        ob = bpy.data.objects.new("itineraire", courbe)
        ob.data.materials.append(materiau("itineraire", "#FFED00", emission=1.5, rugosite=0.3))
        racine.objects.link(ob)
        for nom, nid, hexa in (("depart", DEPART, "#252B6A"), ("arrivee", ARRIVEE, "#252B6A")):
            n = index[nid]
            v = vers_blender(n["x"], n["y"], alt[n["niveau"]], centre)
            bpy.ops.mesh.primitive_cone_add(radius1=0.9, depth=2.0, location=(v.x, v.y, v.z + 1.6),
                                            rotation=(math.pi, 0, 0))
            pin = bpy.context.active_object
            pin.name = f"repere-{nom}"
            pin.data.materials.append(materiau(f"pin-{nom}", hexa))
            for c in pin.users_collection:
                c.objects.unlink(pin)
            racine.objects.link(pin)
        longueur = sum(next(l["longueur"] for l in PLAN["liaisons"]
                            if {l["de"], l["a"]} == {a, b}) for a, b in zip(chemin, chemin[1:]))
        print(f"Itinéraire {DEPART} → {ARRIVEE} : {len(chemin)} points, {longueur:.0f} m")
    return centre


def mettre_en_scene():
    scene = bpy.context.scene
    for moteur in ("BLENDER_EEVEE", "BLENDER_EEVEE_NEXT", "BLENDER_WORKBENCH"):
        try:
            scene.render.engine = moteur
            break
        except TypeError:
            continue
    if hasattr(scene, "eevee"):
        for attr, val in (("taa_render_samples", 64), ("use_shadows", True), ("use_raytracing", True)):
            if hasattr(scene.eevee, attr):
                setattr(scene.eevee, attr, val)
    scene.render.resolution_x = 1600
    scene.render.resolution_y = 2200
    scene.render.film_transparent = False
    scene.view_settings.view_transform = "Standard"

    monde = bpy.data.worlds.new("monde")
    monde.use_nodes = True
    fond = monde.node_tree.nodes["Background"]
    fond.inputs["Color"].default_value = rgb("#F7F8FC")
    fond.inputs["Strength"].default_value = 1.0
    scene.world = monde

    soleil = bpy.data.lights.new("soleil", "SUN")
    soleil.energy = 3.2
    soleil.angle = math.radians(8)
    ob = bpy.data.objects.new("soleil", soleil)
    ob.rotation_euler = (math.radians(40), math.radians(15), math.radians(-30))
    scene.collection.objects.link(ob)

    # Caméra orthographique isométrique cadrée sur tout le modèle
    deps = bpy.context.evaluated_depsgraph_get()
    pts = [o.matrix_world @ Vector(c) for o in scene.objects if o.type in ("MESH", "CURVE", "FONT")
           for c in o.evaluated_get(deps).bound_box]
    cam_data = bpy.data.cameras.new("camera")
    cam_data.type = "ORTHO"
    cam = bpy.data.objects.new("camera", cam_data)
    cam.rotation_euler = (math.radians(54.736), 0, math.radians(45))
    scene.collection.objects.link(cam)
    scene.camera = cam
    bpy.context.view_layer.update()
    rot = cam.matrix_world.to_3x3()
    droite, haut, avant = rot.col[0], rot.col[1], -rot.col[2]
    us = [p.dot(droite) for p in pts]
    vs = [p.dot(haut) for p in pts]
    cu, cv = (min(us) + max(us)) / 2, (min(vs) + max(vs)) / 2
    centre_monde = sum(pts, Vector()) / len(pts)
    profondeur = centre_monde.dot(avant)
    cam.location = droite * cu + haut * cv + avant * (profondeur - 150)
    cam_data.ortho_scale = max((max(us) - min(us)) * 2200 / 1600, max(vs) - min(vs)) * 1.06
    cam_data.clip_end = 1000


if __name__ == "__main__":
    # 1) Maquette à l'échelle réelle pour le web
    vider_scene()
    construire(ecart=None, avec_itineraire=False)
    bpy.ops.export_scene.gltf(filepath=str(FAC / "batiment.glb"), export_format="GLB", export_apply=True)
    # 2) Vue éclatée pour le pitch
    vider_scene()
    construire(ecart=ECART_ECLATE, avec_itineraire=True)
    mettre_en_scene()
    bpy.context.scene.render.filepath = str(FAC / "rendu-isometrique.png")
    bpy.ops.render.render(write_still=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(FAC / "batiment.blend"))
    print("Terminé :", FAC)
