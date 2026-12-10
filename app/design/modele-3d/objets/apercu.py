"""Banc d'aperçu d'une famille d'objets : construit chaque objet du module, les aligne et fait un rendu studio.

    Blender -b --factory-startup --python objets/apercu.py -- objets/salons.py /chemin/apercu.png [nom_objet] [largeur_px]

Le module doit exposer CATALOGUE = {"nom": fonction_creer, ...} et peut exposer
VARIANTES = [("nom", {param: valeur}), ...] pour montrer plusieurs réglages.
Chaque fonction creer(**params) renvoie un objet Blender (un seul objet maillage, déjà lié à la scène).
Affiche pour chaque objet : dimensions (m) et nombre de triangles.
"""
import sys, math, importlib.util
from pathlib import Path
import bpy
from mathutils import Vector

ICI = Path(__file__).resolve().parent
sys.path.insert(0, str(ICI))
a = sys.argv[sys.argv.index("--") + 1:]
module_path, sortie = Path(a[0]).resolve(), a[1]
filtre = a[2] if len(a) > 2 and a[2] not in ("", "-") else None
largeur_px = int(a[3]) if len(a) > 3 else 1600

bpy.ops.wm.read_factory_settings(use_empty=True)
spec = importlib.util.spec_from_file_location(module_path.stem, module_path)
mod = importlib.util.module_from_spec(spec)
spec.loader.exec_module(mod)

variantes = getattr(mod, "VARIANTES", None) or [(n, {}) for n in mod.CATALOGUE]
if filtre:
    variantes = [v for v in variantes if v[0] == filtre] or [(filtre, {})]

objets = []
x = 0.0
for nom, params in variantes:
    o = mod.CATALOGUE[nom](**params)
    bpy.context.view_layer.update()
    bb = [o.matrix_world @ Vector(c) for c in o.bound_box]
    xmin = min(v.x for v in bb); xmax = max(v.x for v in bb)
    o.location.x += x - xmin
    x += (xmax - xmin) + max(0.4, 0.25 * (xmax - xmin))
    objets.append(o)
    tri = sum(len(p.vertices) - 2 for p in o.data.polygons)
    dims = o.dimensions
    print(f"OBJET {nom} {params} : {dims.x:.2f} x {dims.y:.2f} x {dims.z:.2f} m, {tri} triangles, matériaux {[m.name for m in o.data.materials]}")

bpy.context.view_layer.update()
pts = [o.matrix_world @ Vector(c) for o in objets for c in o.bound_box]
mn = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
mx = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
centre = (mn + mx) / 2
taille = max((mx - mn).length, 1.0)

# sol, studio
bpy.ops.mesh.primitive_plane_add(size=taille * 8, location=(centre.x, centre.y, 0))
sol = bpy.context.active_object
ms = bpy.data.materials.new("Sol studio"); ms.use_nodes = True
ms.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.55, 0.56, 0.58, 1)
ms.node_tree.nodes["Principled BSDF"].inputs["Roughness"].default_value = 0.6
sol.data.materials.append(ms)
w = bpy.data.worlds.new("Studio"); bpy.context.scene.world = w; w.use_nodes = True
w.node_tree.nodes["Background"].inputs["Color"].default_value = (0.72, 0.75, 0.8, 1)
w.node_tree.nodes["Background"].inputs["Strength"].default_value = 0.6
sun = bpy.data.objects.new("Soleil", bpy.data.lights.new("Soleil", "SUN"))
sun.data.energy = 3.0; sun.data.angle = math.radians(8)
sun.rotation_euler = (math.radians(50), 0, math.radians(-35))
bpy.context.scene.collection.objects.link(sun)
area = bpy.data.objects.new("Boite", bpy.data.lights.new("Boite", "AREA"))
area.data.energy = 60 * taille ** 2; area.data.size = taille
area.location = centre + Vector((-taille * 0.6, -taille * 0.9, taille * 1.2))
area.rotation_euler = (centre - area.location).to_track_quat("-Z", "Y").to_euler()
bpy.context.scene.collection.objects.link(area)

cam_d = bpy.data.cameras.new("Cam"); cam_d.lens = 50
cam = bpy.data.objects.new("Cam", cam_d); bpy.context.scene.collection.objects.link(cam)
bpy.context.scene.camera = cam
sc = bpy.context.scene
sc.render.resolution_x = largeur_px
sc.render.resolution_y = int(largeur_px * 0.56)
direction = Vector((0.35, -1.0, 0.55)).normalized()
cam.location = centre + direction * taille * 1.6
cam.rotation_euler = (centre - cam.location).to_track_quat("-Z", "Y").to_euler()
# recadrage : on recule jusqu'à ce que tous les coins soient dans le champ
from bpy_extras.object_utils import world_to_camera_view
for _ in range(60):
    bpy.context.view_layer.update()
    ok = all(0.03 < c.x < 0.97 and 0.04 < c.y < 0.96 and c.z > 0 for c in (world_to_camera_view(sc, cam, p) for p in pts))
    if ok:
        break
    cam.location = centre + (cam.location - centre) * 1.12
for _ in range(30):  # puis on se rapproche au plus près
    old = cam.location.copy()
    cam.location = centre + (cam.location - centre) * 0.95
    bpy.context.view_layer.update()
    if not all(0.03 < c.x < 0.97 and 0.04 < c.y < 0.96 and c.z > 0 for c in (world_to_camera_view(sc, cam, p) for p in pts)):
        cam.location = old
        break

sc.render.engine = "CYCLES"
sc.cycles.samples = 48
sc.cycles.use_denoising = True
sc.view_settings.view_transform = "AgX"
try:
    prefs = bpy.context.preferences.addons["cycles"].preferences
    prefs.compute_device_type = "METAL"; prefs.get_devices()
    for d in prefs.devices:
        d.use = True
    sc.cycles.device = "GPU"
except Exception:
    pass
sc.render.filepath = sortie
bpy.ops.render.render(write_still=True)
print("APERCU", sortie)
