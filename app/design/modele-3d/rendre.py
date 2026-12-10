"""Rendus Cycles du modèle. Usage :
    Blender -b mega-serena.blend --python rendre.py -- <camera> <sortie.png> [pourcent] [echantillons] [mode]
Modes :
- (aucun) : navire assemblé, à la mer ;
- eclate : ponts écartés de leur « ecart_eclate_m » (comme la vue éclatée de l'application), sans la mer ni les
  œuvres vives, pour montrer l'intérieur de chaque pont ;
- interieur : navire assemblé, ponts au-dessus de « pont=N » masqués (vue plongeante dans un pont).
    Blender -b mega-serena.blend --python rendre.py -- Cam_eclatee rendus/eclate.png 100 128 eclate
    Blender -b mega-serena.blend --python rendre.py -- Cam_coupe rendus/pont9.png 100 128 interieur pont=9
"""
import bpy, sys
a = sys.argv[sys.argv.index("--") + 1:]
cam, sortie = a[0], a[1]
pct = int(a[2]) if len(a) > 2 else 100
ech = int(a[3]) if len(a) > 3 else 128
mode = a[4] if len(a) > 4 else ""
opts = dict(x.split("=", 1) for x in a[5:] if "=" in x)
sc = bpy.context.scene
sc.camera = bpy.data.objects[cam]
sc.render.resolution_percentage = pct
sc.cycles.samples = ech
sc.render.filepath = sortie
lc = bpy.context.view_layer.layer_collection
if "Calques_plan" in lc.children:
    lc.children["Calques_plan"].exclude = True
ponts = sorted((o for o in bpy.data.objects if o.name.startswith("Pont_") and "pont" in o.keys()), key=lambda o: o["pont"])


def cacher(nom):
    o = bpy.data.objects.get(nom)
    if o:
        o.hide_render = True


if mode == "eclate":
    for o in ponts:
        o.location.z += o["ecart_eclate_m"]
    for n in ("Mer", "Mer_lointaine", "Carene_oeuvres_vives"):
        cacher(n)
elif mode == "interieur":
    n = int(opts.get("pont", 9))
    for o in ponts:
        if o["pont"] > n:
            for e in [o] + list(o.children_recursive):
                e.hide_render = True
bpy.ops.render.render(write_still=True)
print("rendu", sortie)
