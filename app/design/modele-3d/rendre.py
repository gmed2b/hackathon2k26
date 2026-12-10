"""Rendus du modèle. Usage :
    Blender -b mega-serena.blend --python rendre.py -- <camera> <sortie.png> [pourcent] [echantillons] [eclate]
Mode « eclate » : la coque et les façades sont masquées, les ponts 7 à 12 sont écartés verticalement
et les calques du plan officiel sont affichés, pour montrer l'intérieur pont par pont.
"""
import bpy, sys
a = sys.argv[sys.argv.index("--") + 1:]
cam, sortie = a[0], a[1]
pct = int(a[2]) if len(a) > 2 else 100
ech = int(a[3]) if len(a) > 3 else 128
eclate = len(a) > 4 and a[4] == "eclate"
sc = bpy.context.scene
sc.camera = bpy.data.objects[cam]
sc.render.resolution_percentage = pct
sc.cycles.samples = ech
sc.render.filepath = sortie
lc = bpy.context.view_layer.layer_collection
def voir(nom, v):
    lc.children[nom].exclude = not v
if eclate:
    for n in ("Coque", "Superstructure", "Equipements"):
        voir(n, False)
    voir("Calques_plan", True)
    mer = bpy.data.objects["Mer"]; mer.hide_render = True
    ecart = {7: 0, 8: 9, 9: 18, 10: 27, 11: 36, 12: 45}
    for p, d in ecart.items():
        bpy.data.objects[f"Pont_{p}"].location.z = d
    for p in (3, 5, 6):
        bpy.data.objects[f"Pont_{p}"].location.z = -6
    # les dalles 3, 5 et 6 restent sous le navire ; le calque masque la dalle grise des ponts 8 à 12
else:
    voir("Calques_plan", False)
bpy.ops.render.render(write_still=True)
print("rendu", sortie)
